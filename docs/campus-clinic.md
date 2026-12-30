# Campus Clinic & Infirmary Logs

Gojo Institute tracks student clinic and infirmary visits with live medical safety alerts drawn from `StudentWelfare` (blood group, allergies, medical notes, and emergency contact), optional consent-aware guardian alert dispatch, and full audit logging.

## Role Access & Campus Scoping

| Action | Principal | VP Student Affairs | Registrar | Support Staff | VP Instruction / VP Admin / Business Manager | Teacher | Parent |
|---|---|---|---|---|---|---|---|
| List / view clinic visits | Yes (campus-scoped) | Yes (campus-scoped) | Yes (campus-scoped) | Yes (campus-scoped) | Read-only (campus-scoped) | Read-only (assigned students only) | Read-only (linked children only) |
| Create / update / delete visit | Yes (campus-scoped) | Yes (campus-scoped) | Yes (campus-scoped) | Yes (campus-scoped) | No | No | No |

Teachers can only read clinic visits for students enrolled in their assigned classrooms (homeroom, subject, or timetable assignments). Parents can only view clinic visits for linked children; attempting to read an unlinked student returns `403 Forbidden` and writes a `portal_access_denied` audit event.

## Data Model (`demo.ClinicVisit`)

Each visit links to a `Student`, `Campus`, and `AcademicYear` and stores:

- `visited_at` — visit timestamp (displayed in `Africa/Monrovia`)
- `complaint` — chief complaint
- `vital_notes` — temperature, pulse, blood pressure, or observation notes
- `treatment` — first aid, rest care, or referral notes
- `disposition` — `RETURNED_TO_CLASS` (Returned to Class), `RESTED_IN_INFIRMARY` (Rested in Infirmary), `SENT_HOME` (Sent Home), or `HOSPITAL_REFERRAL` (Hospital Referral)
- `guardian_notified` and `notified_at` — tracks whether a guardian was notified
- `recorded_by` — staff account that recorded the visit

Every create, update, and delete operation logs an immutable `AuditEvent` under `module="clinic"` and `entity_type="ClinicVisit"` with before/after snapshots.

## Guardian Notification Dispatch

Logging or updating a clinic visit separates two explicit controls:

1. **Guardian notified (manual flag):** Records phone calls or in-person confirmations directly.
2. **Send SMS & Email alert:** Dispatches to all linked active guardians (primary first) via the fail-closed SMS and email adapters (`core.integrations.sms_adapter.send_sms` and `core.integrations.email_adapter.send_email`).

Clinic alerts respect each guardian's `sms_consent` and `email_consent` preferences, are not blocked by `SmsWallet` balance, and log every attempt to `NotificationLog` (`reference_type="clinic_visit"`). When provider credentials are missing or delivery fails, the adapter fails closed and `guardian_notified` is not automatically set to `true`.

## API Endpoints (`/api/demo/v1/`)

- `GET /api/demo/v1/clinic/visits/` — Paginated, filterable visit list (`q`, `campus_id`, `academic_year_id`, `student_id`, `disposition`, `has_allergy_alert`, `guardian_notified`, `date_from`, `date_to`, `updated_since`) plus `summary` counts and `permissions`.
- `POST /api/demo/v1/clinic/visits/` — Create a clinic visit (idempotent).
- `GET / PATCH / DELETE /api/demo/v1/clinic/visits/<visit_id>/` — Retrieve, edit, or delete a clinic visit (idempotent writes).
- `GET / POST /api/demo/v1/students/<student_id>/clinic-visits/` — Student-scoped clinic visit history with live `welfare` snapshot. Parents have read-only access for linked children.
- `GET /api/demo/v1/portal/parent/children/<student_id>/overview/` — Includes read-only `welfare_summary` and `recent_clinic_visits` for linked children.

## Frontend Workspace

- **Students Directory -> `Clinic` subtab (`?view=clinic`):** Summary stat cards, campus/disposition/allergy/date/search filters, red medical alert indicators for allergies and blood group badges, `+ Log Clinic Visit` modal, edit modal, and delete confirmation dialog.
- **Log Clinic Visit modal:** Immediately fetches `GET /students/<id>/welfare/` when a student is selected and renders a live red safety alert banner displaying blood group, allergies, emergency contact, and medical notes before submission.
- **Student Inspector Drawer -> `Welfare & Pickup`:** Displays live allergy banner and the student's chronological clinic visit history with an inline `+ Log Clinic Visit` button for authorized staff.
- **Parent Portal -> Overview:** Displays a read-only **Campus Clinic & Welfare** card with blood group, allergy alert banner, and recent infirmary visits.

## Local Seed

`python manage.py seed_gojo_demo` (when `DEBUG=True` and `SEED_GOJO_PASSWORD` is set) idempotently populates `StudentWelfare` alerts (blood groups, allergies, medical notes) and sample `ClinicVisit` records across all four dispositions, including visits for a guardian-linked student so the Parent Portal overview displays live records.
