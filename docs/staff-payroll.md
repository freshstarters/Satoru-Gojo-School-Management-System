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
- **`PayrollRun`**: scoped to a nullable `campus` (`null` represents a school-wide run for central staff with `StaffProfile.campus = null`), `academic_year`, `pay_month` (`YYYY-MM`), `status` (`DRAFT`, `APPROVED`, `PAID`), aggregate totals (`total_gross_lrd`, `total_deductions_lrd`, `total_net_lrd`), approval/payout metadata, and partial unique constraints locking `(campus, pay_month)` and school-wide `pay_month`.
- **`PayrollLine`**: per-staff row within a run storing salary, allowances, `ward_deduction_lrd`, `ward_deduction_capped`, itemized `ward_deduction_breakdown` (student, invoice, amount, and settled receipt references), `custom_deductions_lrd`, `custom_deduction_note`, flat LRA/NASSCORP deductions, `net_pay_lrd`, payment method snapshot, and status.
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

## PDF Payslips & Endpoints

- `GET /api/demo/v1/payroll/compensation/`
- `PATCH /api/demo/v1/payroll/compensation/<staff_id>/`
- `GET, POST /api/demo/v1/payroll/runs/`
- `GET, DELETE /api/demo/v1/payroll/runs/<run_id>/`
- `PATCH, DELETE /api/demo/v1/payroll/runs/<run_id>/lines/<line_id>/`
- `POST /api/demo/v1/payroll/runs/<run_id>/approve/`
- `POST /api/demo/v1/payroll/runs/<run_id>/reopen/`
- `POST /api/demo/v1/payroll/runs/<run_id>/mark-paid/`
- `GET /api/demo/v1/payroll/lines/<line_id>/payslip.pdf`
- `GET /api/demo/v1/payroll/my-payslips/`

WeasyPrint renders A4 portrait PDFs itemizing base salary, allowances, each Teacher's Ward deduction (naming student, invoice, and receipt), custom deductions, flat LRA/NASSCORP lines, and Net Pay in LRD with a USD reference equivalent. Approved-but-unpaid finance downloads display an `APPROVED — PREVIEW` badge.
