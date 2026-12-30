# Tuition, Dual-Currency LRD/USD Fees, Receipts & Exam Clearance

Gojo Institute bills tuition and school fees in Liberian Dollars (LRD) with optional USD reference equivalents, supports dual-currency (LRD or USD) payment recording with immutable FX snapshots, issues sequential PDF receipts, enforces non-destructive receipt voiding, and evaluates Exam Clearance automatically or via time-bound overrides.

## Roles & Access

| Action | Principal | Business Manager | Registrar | Parent | Student | Other roles |
|---|---|---|---|---|---|---|
| View Fee Schedules | Yes | Yes | Yes | No | No | No |
| Create / edit / deactivate Fee Schedules | No | Yes (assigned campus) | No | No | No | No |
| View Student Invoices & Exam Clearance | Yes | Yes | Yes (LRD amounts masked) | Own children only | Own only | No |
| Generate batch invoices, apply discounts/waivers, or void invoices | No | Yes | No | No | No | No |
| Carry forward or refund overpayment credit | No | Yes (assigned campus) | No | No | No | No |
| View Payment Ledger & download Receipt PDFs | Yes | Yes | No | Own children only | Own only | No |
| Record LRD/USD payments or override Exam Clearance | No | Yes | No | No | No | No |
| Void confirmed receipts (mandatory reason + audit) | Yes | Yes | No | No | No | No |

Only the Principal can edit academic grading thresholds/weights and `fx_override_tolerance_pct` in School Settings; the Business Manager can edit only FX rate, clearance thresholds, and portal hold gating.

## Fee Schedules (Morning & Evening)

`GET` and `POST /api/demo/v1/fees/schedules/`, and `PATCH` and `DELETE /api/demo/v1/fees/schedules/<id>/`, manage itemized fee schedules per `(academic_year, campus, division, session)` where `session` is `morning` or `evening`. Each schedule stores:

- `tuition_lrd`
- `registration_id_lrd`
- `uniform_books_lrd`
- `waec_exam_lrd`
- `pta_activity_lrd` (exposed together with `waec_exam_lrd` as `waec_pta_lrd`)
- `lab_ict_lrd`
- `medical_lrd`
- `other_fees` (list of `{ "label", "amount_lrd" }` custom lines)

Morning and Evening schedules store independent amounts so Evening classes can be billed at lower rates. Both batch invoice generation (`POST /api/demo/v1/fees/invoices/generate-batch/`) and Admissions enrollment (`POST /api/demo/v1/admissions/<id>/enroll/`) pull itemized amounts from the active schedule matching the student's classroom session.

## Student Invoices, Discounts & Overdue Status

`GET` and `POST /api/demo/v1/fees/invoices/`, and `GET` and `PATCH /api/demo/v1/fees/invoices/<id>/`, track `total_lrd`, `discount_lrd`, `paid_lrd`, `credit_applied_lrd`, `balance_lrd`, `credit_lrd`, `payment_progress_pct`, `due_date`, and `status` (`open`, `partial`, `overdue`, `paid`, `waived`, `void`). Lists support `page` and `page_size` (default `50`, max `200`).

- Invoices with `balance_lrd > 0` and `due_date < today` are transitioned to `overdue` by a scheduled daily Celery Beat task (`demo.tasks.sync_overdue_invoices`) rather than during `GET` requests.
- Applying a discount (`discount_lrd > 0`) or `waived` status requires a written `discount_reason`.
- An invoice cannot be marked `void` or `waived` while confirmed (unvoided) payment receipts exist on it.
- Discounts cannot reduce the net invoice below already-settled payments (`paid_lrd + credit_applied_lrd`).
- Summary totals exclude `void` and `waived` invoices from billed/collected/outstanding figures and report `total_waived_lrd`, `total_credit_lrd`, and `total_refunded_lrd` for reconciliation.

## Dual-Currency Payments, Immutable FX Snapshots & PDF Receipts

`GET` and `POST /api/demo/v1/fees/payments/` (paginated with `page` and `page_size`) record payments via `cash`, `bank_deposit` (requires `bank_name` and `reference_number`), `lonestar_mtn_momo` (requires `reference_number`), or `orange_money` (requires `reference_number`).

- **Duplicate reference protection:** confirmed non-cash receipts (`bank_deposit`, `lonestar_mtn_momo`, `orange_money`) enforce case-insensitive uniqueness on `(method, reference_number)` via both pre-check and a partial database `UniqueConstraint`, returning `400 duplicate_reference`.
- **LRD payments:** settle 1:1 into `settled_amount_lrd` and store the active `fx_rate_lrd_per_usd` for reference.
- **USD payments:** convert using the active school FX rate (or an explicit positive `fx_rate_lrd_per_usd` override within `SchoolConfig.fx_override_tolerance_pct`, defaulting to `FX_OVERRIDE_TOLERANCE_PCT=15%`, around `SchoolConfig.lrd_per_usd`) and store `tendered_currency`, `tendered_amount`, `fx_rate_lrd_per_usd`, and `settled_amount_lrd` immutably so later FX rate changes never alter historical receipts.
- **Overpayment credit ledger:** payments exceeding `balance_lrd` are rejected unless `allow_overpayment` is `true`, in which case `balance_lrd` floors at `0.00` and the excess is tracked in `credit_lrd`. `POST /api/demo/v1/fees/invoices/<id>/credit/` records immutable `InvoiceCreditEvent` rows to either `carry_forward` credit to another open invoice of the same student (updating `credit_applied_lrd` without inflating cash collections) or `refund` it.
- **Receipts & PDFs:** sequential invoice (`INV-<YEAR>-NNNNN`) and receipt (`RCP-YYYY-NNNNN`) numbers are allocated under PostgreSQL transaction-scoped advisory locks (`pg_advisory_xact_lock`). `GET /api/demo/v1/fees/receipts/<id>.pdf` renders a printable WeasyPrint PDF receipt.

## Non-Destructive Receipt Voiding

Receipts are never hard-deleted. `POST /api/demo/v1/fees/payments/<id>/void/` requires a mandatory `reason`, refuses voiding if overpayment credit from that invoice has already been carried forward or refunded (`400 credit_already_settled`), marks the receipt `voided` with `voided_by` and `voided_at`, recomputes `paid_lrd`, `credit_applied_lrd`, `balance_lrd`, `credit_lrd`, and invoice `status`, re-evaluates `ExamClearance` and `WaecCandidate.exam_fee_status`, and writes a high-priority `AuditEvent`.

## Exam Clearance Engine

Exam Clearance (`cleared`, `conditional`, `hold`) is automatically evaluated from the student's academic-year payment progress against `SchoolConfig` thresholds (`sem1_clearance_threshold_pct`, `sem2_clearance_threshold_pct`, and `conditional_clearance_threshold_pct`). When `StaffWardPolicy.auto_clear_exams` is enabled, students with an active Teacher's Ward assignment sponsored by an active staff member automatically receive `cleared` (staff-backed) status.

`POST /api/demo/v1/fees/clearance/override/` allows the Business Manager or Principal to issue a time-bound manual override (`cleared`, `conditional`, `hold`, mandatory `reason`, optional `expires_at`) or restore automatic calculation (`status: "auto"`). Expired overrides automatically revert to the computed status on read across Finance and portal report card checks (`hold_blocks_portal_report_card`).

## Named Scholarships & Fee Concessions

The Principal and Business Manager can define reusable named scholarship programs under `/api/demo/v1/fees/scholarships/programs/` (`FIXED_LRD`, `PERCENT_TUITION`, or `PERCENT_TOTAL`). Programs referenced by existing awards are deactivated rather than deleted.

Assigning or revoking a student scholarship (`/api/demo/v1/fees/scholarships/assignments/` and `/api/demo/v1/fees/scholarships/assignments/<id>/revoke/`) requires an active (non-void, non-waived) `StudentInvoice` for the target academic year, stacks cleanly with manual discounts (`manual_discount_lrd`) and other distinct programs (non-compounding against base Tuition or Total Fees), rejects any concession that would create a negative balance or post-payment orphan credit, recalculates `StudentInvoice` and `ExamClearance` atomically, and writes an `AuditEvent`.

## Hybrid Teacher's Ward Program

The school configures Teacher's Ward policy rules under `/api/demo/v1/fees/staff-wards/policy/`: maximum wards per staff member, maximum monthly salary deduction percentage of `StaffCompensation.base_salary_lrd`, optional ward discount percentage, discount scope (`TUITION_ONLY` or `TOTAL_FEES`), installment months, and `auto_clear_exams`.

- Assigning a ward (`/api/demo/v1/fees/staff-wards/assignments/`) validates active staff status, ward-count cap, and combined monthly deduction ceiling against `StaffCompensation.base_salary_lrd` (configurable via `PATCH /api/demo/v1/fees/staff-wards/compensation/<staff_id>/`, which also records an effective-date `StaffCompensationHistory` entry).
- Student and active-staff selection in the Award Scholarship and Assign Teacher's Ward modals use server-searched async pickers (`AsyncSelect`, `page_size=25` with debounced `?q=` search and `employment_status=active` filter for staff) so rosters with 10,000+ students never preload large pages.
- Finance URL parameters persist active subtabs, filters, pagination, date presets, and selected payroll run (`tab`, `q`, `campus`, `session`, `status`, `clearance`, `page`, `ledger_page`, `invoice`, `sch_status`, `ward_status`, `payroll_section`, `run`, `payroll_campus`, `payroll_status`, `cb_*`). Unrelated subtab parameters are pruned when switching subtabs while preserving shared `q`.
- Scholarship and Teacher's Ward badges in `StudentInspectorDrawer` are role-aware deep-links (routing Principal/Business Manager/Registrar to `/fees?tab=scholarships&q=<student_code>` with `&ward_status=STAFF_INACTIVE_REVIEW` when flagged, VP Administration to `/teachers?view=wards&q=<student_code>`, and rendering static badges for roles without access). Linked Wards rows in `TeacherInspectorDrawer` deep-link directly to `/students/<id>`.
- Deactivating a staff member immediately transitions their active ward assignments to `STAFF_INACTIVE_REVIEW`, removes staff-backed exam clearance protection while keeping the applied discount pending review, and logs an `AuditEvent` per ward.
- Business Manager or Principal resolves `STAFF_INACTIVE_REVIEW` via `POST /api/demo/v1/fees/staff-wards/assignments/<id>/resolve/` to either transition the ward to standard guardian billing (with an option to keep or remove the ward discount), settle via final pay (atomically posting a confirmed `payroll_deduction` `PaymentReceipt`), or reactivate the ward once the staff member is active again.
- On the Teachers directory and inspector, linked ward names and status badges are visible to staff readers, while base salary and LRD deduction figures are restricted strictly to Principal and Business Manager.

## Local Seed

`python manage.py seed_gojo_demo` (when `DEBUG=True` and `SEED_GOJO_PASSWORD` is set) idempotently seeds Morning and Evening `FeeSchedule` rows for every campus and division (with lower Evening amounts for the same lines), `paid`/`partial`/`open` `StudentInvoice` rows, LRD and USD-tendered `CONFIRMED` receipts, one `VOIDED` receipt with audit metadata, mixed `ExamClearance` statuses (`cleared`, `conditional` including a manual override, and `hold`), default `StaffWardPolicy`, staff base salaries (`StaffCompensation`), 5 named `ScholarshipProgram` rows, sample `StudentScholarship` grants, and sample active `StaffWardAssignment` rows.
