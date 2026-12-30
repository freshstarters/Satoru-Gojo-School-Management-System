# Practical Staff Payroll & Atomic Ward Deduction Settlement

Gojo Institute runs monthly staff payroll with locked pay runs (`DRAFT` -> `APPROVED` -> `PAID`), printable WeasyPrint PDF payslips, staff self-service payslip access, and atomic settlement of Teacher's Ward monthly installments directly onto each linked ward's `StudentInvoice`.

## Roles & Access

| Action | Principal | Business Manager | Other Staff | Parent / Student |
|---|---|---|---|---|
| View & edit staff compensation roster | Yes (campus-scoped) | Yes (campus-scoped) | No | No |
| View Compensation Summary in Staff Inspector | Yes | Yes | No | No |
| Create, edit, or delete `DRAFT` payroll runs | Yes (campus-scoped) | Yes (campus-scoped) | No | No |
| Approve, reopen (`APPROVED -> DRAFT`), or mark `PAID` | Yes (campus-scoped) | Yes (campus-scoped) | No | No |
| Download PDF payslips for `APPROVED` (preview) & `PAID` | Yes (campus-scoped) | Yes (campus-scoped) | Own `PAID` only | No |
| View own paid payslips (`/payroll/my-payslips/`) | Yes | Yes | Own `PAID` only | No |

All unauthorized cross-staff payslip download attempts return `403` and emit an `AuditEvent` (`payslip_access_denied`).

## Data Model

- **`StaffCompensation`** (one-to-one with `StaffProfile`): stores `base_salary_lrd`, `allowances_lrd`, `flat_lra_tax_lrd`, `flat_nasscorp_lrd`, `payment_method` (`bank_transfer`, `cash`, `lonestar_mtn_momo`, `orange_money`, `cheque`), `account_reference`, and `effective_date`.
- **`StaffCompensationHistory`** (append-only): effective-date revision log capturing `base_salary_lrd`, `allowances_lrd`, `flat_lra_tax_lrd`, `flat_nasscorp_lrd`, `payment_method`, `account_reference`, `change_reason` (optional, defaulting to `"Initial compensation setup"` on first record), `changed_by`, and `created_at`. Existing `StaffCompensation` records receive a backfilled baseline entry.
- **`PayrollRun`**: scoped to a nullable `campus` (`null` represents a school-wide run for central staff with `StaffProfile.campus = null`), `academic_year`, `pay_month` (`YYYY-MM`), `status` (`DRAFT`, `APPROVED`, `PAID`), aggregate totals (`total_gross_lrd`, `total_deductions_lrd`, `total_net_lrd`), approval/payout metadata, and partial unique constraints locking `(campus, pay_month)` and school-wide `pay_month`.
- **`PayrollLine`**: per-staff row within a run storing salary, allowances, `ward_deduction_lrd`, `ward_deduction_capped`, itemized `ward_deduction_breakdown` (student, invoice, amount, and settled receipt references), `custom_deductions_lrd`, `custom_deduction_note`, flat LRA/NASSCORP deductions, `adjustment_net_lrd`, `adjustment_breakdown`, `net_pay_lrd`, payment method snapshot, and status.
- **`PayrollAdjustment`** (append-only correction log): supports `PAYOUT` (`+`) and `CLAWBACK` (`-`) adjustments settled either `OFF_CYCLE` (`PAID_OFF_CYCLE`, strictly immutable once created) or queued for `NEXT_DRAFT_RUN` (`PENDING` -> `APPLIED` when attached to a `DRAFT` run). Never unlocks or mutates any `PAID` `PayrollRun` or `PayrollLine`. Only `PENDING` adjustments may be voided (with mandatory reason).
- **`PaymentReceipt.payroll_line`**: nullable foreign key linking ward settlement receipts directly to the `PayrollLine` that settled them.

## Pay Run Lifecycle & Atomic Settlement

1. **Draft Generation (`POST /api/demo/v1/payroll/runs/`)**:
   - Rejects duplicate runs for the same `(campus, pay_month)` (or school-wide `pay_month`) with `400`.
   - Excludes `Inactive` staff automatically.
   - Skips active staff without `base_salary_lrd > 0` and returns them in `skipped_unconfigured_staff`.
   - Computes live Teacher's Ward monthly installments from active `StaffWardAssignment` rows, capped per ward at the invoice's remaining `balance_lrd` and in aggregate against available gross pay after flat statutory deductions (oldest assignment first, flagging `ward_deduction_capped` when reduced).
2. **Draft Adjustments (`PATCH` / `DELETE /api/demo/v1/payroll/runs/<run_id>/lines/<line_id>/`)**:
   - Editable only while `DRAFT`. Total deductions exceeding gross pay return `400`.
   - Individual staff lines (such as a newly deactivated staff member) can be removed while `DRAFT`.
3. **Approval & Reopen (`POST .../approve/`, `POST .../reopen/`)**:
   - `approve` hard-blocks (`400`) empty runs, negative net pay, or any line belonging to an `Inactive` staff member, then locks the run and lines as `APPROVED`.
   - `reopen` returns an `APPROVED` run back to `DRAFT` (logged to `AuditEvent`) so Finance can adjust or remove an inactive staff line without recreating the batch.
4. **Mark Paid (`POST .../mark-paid/`)**:
   - Runs inside `transaction.atomic()` with `select_for_update()` row locks on the run, lines, ward assignments, and ward invoices.
   - Hard-blocks (`400`) if any staff member in the run became `Inactive`.
   - Live-caps each ward installment against the ward invoice's current `balance_lrd`, creates a confirmed `PaymentReceipt` (`method='payroll_deduction'`, `tendered_currency='LRD'`), recomputes `StudentInvoice`, increments `StaffWardAssignment.settled_via_payroll_lrd` (marking `COMPLETED` when balance reaches `0.00`), recalculates `ExamClearance` and WAEC fee status, and locks the run as `PAID`.
   - `PaymentReceipt` rows created by a `PAID` payroll run cannot be voided via `POST /api/demo/v1/fees/payments/<id>/void/` (`400 payroll_receipt_locked`).
   - Atomically posts a linked `STAFF_PAYROLL` outflow entry in the Operational Cashbook equal to `PayrollRun.total_net_lrd` (see `docs/operational-cashbook.md`), locked against manual voiding (`400 payroll_expense_locked`).

## Append-Only Payroll Adjustments & Staff Self-Service Hub

- **Adjusting `PAID` Runs:** Finance can record a `PayrollAdjustment` referencing a locked `PAID` `PayrollRun` / `PayrollLine` without unlocking or mutating historical lines.
  - **`OFF_CYCLE` Payout:** Immediately sets `status = PAID_OFF_CYCLE` and atomically posts a confirmed `STAFF_PAYROLL` `ExpenseEntry` in the Operational Cashbook (locked against manual voiding).
  - **`OFF_CYCLE` Clawback:** Immediately sets `status = PAID_OFF_CYCLE` and is counted as `Cash-In` (`Payroll Clawback Recovery`) in Operational Cashbook summaries and CSV exports so `ExpenseEntry` remains strictly positive cash-out.
  - **`NEXT_DRAFT_RUN`:** Starts `PENDING` and auto-attaches during draft generation (or directly to an existing `DRAFT` run containing the staff member). If a queued clawback exceeds available net pay during draft generation, it is skipped (left `PENDING`) and surfaced in `skipped_adjustments` without blocking the campus batch. Deleting a `DRAFT` run or line returns attached adjustments back to `PENDING`.
- **My Payslips & Own-Wards Hub (`GET /api/demo/v1/payroll/my-payslips/`):** Supports `page`, `page_size` (default `12`, max `100`), and `show_all=true`; returns itemized `Gross`, `Allowances`, `Ward Deduction`, `LRA`, `NASSCORP`, `Other / Adj.`, and `Net Pay` columns, off-cycle adjustments, explicit loading/empty/error states for newly onboarded staff, and the authenticated staff member's own linked Teacher's Ward installments and balances.

## PDF Payslips & Endpoints

- `GET /api/demo/v1/payroll/compensation/`
- `PATCH /api/demo/v1/payroll/compensation/<staff_id>/`
- `GET /api/demo/v1/payroll/compensation/<staff_id>/history/`
- `GET, POST /api/demo/v1/payroll/adjustments/`
- `POST /api/demo/v1/payroll/adjustments/<adjustment_id>/void/`
- `GET, POST /api/demo/v1/payroll/runs/`
- `GET, DELETE /api/demo/v1/payroll/runs/<run_id>/`
- `PATCH, DELETE /api/demo/v1/payroll/runs/<run_id>/lines/<line_id>/`
- `POST /api/demo/v1/payroll/runs/<run_id>/approve/`
- `POST /api/demo/v1/payroll/runs/<run_id>/reopen/`
- `POST /api/demo/v1/payroll/runs/<run_id>/mark-paid/`
- `GET /api/demo/v1/payroll/lines/<line_id>/payslip.pdf`
- `GET /api/demo/v1/payroll/my-payslips/`

WeasyPrint renders A4 portrait PDFs itemizing base salary, allowances, each Teacher's Ward deduction (naming student, invoice, and receipt), custom deductions, applied payroll adjustments, flat LRA/NASSCORP lines, and Net Pay in LRD with a USD reference equivalent. Approved-but-unpaid finance downloads display an `APPROVED — PREVIEW` badge.
