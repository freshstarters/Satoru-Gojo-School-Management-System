# Operational Cashbook & Cashflow Export

Gojo Institute tracks Cash-In versus Cash-Out through a lightweight Operational Cashbook designed for Business Managers, Principals, and external accountants without double-entry ERP complexity.

## Roles & Access

| Action | Principal | Business Manager | Other Staff | Parent / Student |
|---|---|---|---|---|
| View expenses & Cash-In/Cash-Out summary | Yes (campus-scoped) | Yes (campus-scoped) | No (`403`) | No (`403`) |
| Record manual operational expenses | Yes (campus-scoped) | Yes (campus-scoped) | No (`403`) | No (`403`) |
| Void manual expenses (with reason) | Yes (campus-scoped) | Yes (campus-scoped) | No (`403`) | No (`403`) |
| Export Unified Cashflow Ledger CSV | Yes (campus-scoped) | Yes (campus-scoped) | No (`403`) | No (`403`) |

Campus-scoped finance accounts cannot query, create, or void cross-campus or school-wide (`campus = null`) entries.

## Data Model

- **`ExpenseEntry`** (`demo.models.finance`):
  - `campus` (nullable FK to `Campus`; `null` represents school-wide/central expenses and school-wide payroll runs)
  - `academic_year` (FK to `AcademicYear`)
  - `category`: `UTILITIES_FUEL` (Utilities & Generator Fuel), `SUPPLIES_LAB` (Supplies & Lab), `MAINTENANCE` (Maintenance & Repairs), `TRANSPORT_FUEL` (Transport & Fuel), `STAFF_PAYROLL` (Staff Payroll), `ADMIN_MISC` (Admin & Misc)
  - `description`, `payee`, `expense_date`
  - `tendered_currency` (`LRD` or `USD`), `tendered_amount`, `fx_rate_lrd_per_usd`, `settled_amount_lrd`
  - `payment_method`: `cash`, `bank_transfer`, `lonestar_mtn_momo`, `orange_money`, `cheque`, `payroll_disbursement`
  - `reference_number` (required for non-cash methods; optional for `cash`; duplicate references allowed)
  - `payroll_run` (nullable FK to `PayrollRun`; protected by a partial unique constraint so each paid payroll run posts at most one confirmed `STAFF_PAYROLL` entry)
  - `status` (`CONFIRMED`, `VOIDED`), `void_reason`, `voided_by`, `voided_at`, `created_by`

## Rules & Accounting Basis

1. **Strict Cash-Basis Reconciliation:**
   - **Cash-In** sums gross confirmed tuition `PaymentReceipt` rows (excluding internal non-cash `payroll_deduction` ward offsets) plus settled off-cycle payroll clawback recoveries (`PayrollAdjustment` with `adjustment_type = "CLAWBACK"`, `settlement_mode = "OFF_CYCLE"`, `status = "PAID_OFF_CYCLE"`, reported as `payroll_clawbacks_in_lrd` and exported in CSV as `Payroll Clawback Recovery`). Ward offsets are reported separately as `payroll_ward_offsets_lrd` because they are already netted out of `PayrollRun.total_net_lrd`.
   - **Cash-Out** sums confirmed `ExpenseEntry` rows (manual operational categories, auto-posted `STAFF_PAYROLL` payroll runs, and off-cycle `PAYOUT` payroll adjustment entries) plus tuition overpayment cash refunds (`InvoiceCreditEvent` with `kind = "refund"`, categorized as `Tuition Refunds`) so `Net Cashflow = Cash-In - Cash-Out` reconciles actual cash on hand 1:1.
2. **Automatic Payroll Posting:** Transitioning a `PayrollRun` to `PAID` atomically posts a linked `STAFF_PAYROLL` `ExpenseEntry` equal to `PayrollRun.total_net_lrd`. Manual creation of `STAFF_PAYROLL` entries is rejected (`400`).
3. **Bounded FX Snapshot:** USD expenses reuse `resolve_fx_settlement` from `demo.service.finance_service`, validating overrides within `SchoolConfig.fx_override_tolerance_pct` (default `FX_OVERRIDE_TOLERANCE_PCT=15%`) around `SchoolConfig.lrd_per_usd` and storing the settled LRD amount immutably.
4. **Immutability & Non-Destructive Voids:** Confirmed expenses have no `PATCH` or `DELETE` endpoint. Errors are corrected by calling `POST /api/demo/v1/fees/expenses/<id>/void/` with a mandatory `reason`, which sets `status = VOIDED`, removes the row from Cash-Out totals, preserves the database row, and emits a high-priority `AuditEvent`. Payroll-linked rows cannot be manually voided (`400 payroll_expense_locked`).
5. **Offline Guardrails:** Creating expenses, voiding expenses, and exporting CSV all require an active online connection.

## Endpoints

- `GET, POST /api/demo/v1/fees/expenses/` — list (filtered by `date_from`, `date_to`, `month`, `campus_id`, `academic_year_id`, `category`, `status`, `q`, `updated_since`; paginated) or create a manual operational expense.
- `POST /api/demo/v1/fees/expenses/<id>/void/` — void a manual expense with mandatory `reason`.
- `GET /api/demo/v1/fees/cashbook/summary/` — Cash-In, Cash-Out (payroll + operational), Net Cashflow, category breakdown, and chronological monthly series.
- `GET /api/demo/v1/fees/cashbook/export.csv` — Unified Cashflow Ledger CSV combining confirmed Cash-In receipts and Cash-Out expenses with separate `Cash In (LRD)` and `Cash Out (LRD)` columns, neutralized against spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`). Pass `?include_voided=true` to append `VOIDED` rows at `0.00` with their void reason.

## Frontend

Inside **Tuition & Fees -> Cashbook**, Business Managers and Principals can switch between `All Dates`, `This Month`, `Last Month`, or custom date pickers; filter by campus, category, and status; view Cash-In, Cash-Out, and Net Cashflow KPI cards (with optional USD equivalents); review the category breakdown bars and monthly cashflow table; record new LRD/USD expenses; void manual entries with a mandatory reason; and download the CSV ledger (with an optional **Include voided in CSV** toggle). All Cashbook presets, date ranges, filters, pagination, and CSV void toggle state persist in URL query parameters (`cb_preset`, `cb_from`, `cb_to`, `cb_campus`, `cb_category`, `cb_status`, `cb_page`, `cb_voided_csv`).

## Local Seed

`python manage.py seed_gojo_demo` idempotently posts `STAFF_PAYROLL` outflows for seeded `PAID` payroll runs and adds sample LRD and USD operational expenses across all five manual categories, plus one `VOIDED` entry with a reason.
