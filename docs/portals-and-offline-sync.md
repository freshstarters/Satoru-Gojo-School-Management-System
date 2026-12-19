# Guardian and student portals, mobile money, and offline synchronization

Gojo Institute provides dedicated consumer-facing portal views for parents and students, interactive Liberian mobile money collections, and offline resilience with conflict resolution.

## Guardian and student portals

### Guardian portal

Authenticated parents and guardians access a dedicated standalone portal shell (`/portal/parent`) scoped strictly to their linked children:

- **Child switcher**: Guardians with multiple enrolled children can switch between active profiles with immediate updates across all portal tabs.
- **Overview**: Summarizes attendance rate, latest academic standing and class rank, outstanding LRD/USD tuition balance, exam clearance status, WAEC readiness (for Grade 9 / Grade 12 candidates), bus route assignment, active library loans, and recent conduct notes.
- **Attendance**: Displays daily roll-call records (`Present`, `Late`, `Absent`, `Excused`) with status filtering and summary counts.
- **Academic evaluations & Report Card PDF**: Displays 6-period evaluation scores, semester examination averages, class rank, WAEC readiness details, and a downloadable PDF Report Card with scope selection (`Annual`, `Semester 1`, `Semester 2`, `Marking Period`). When the school setting `hold_blocks_portal_report_card` is enabled and a child's exam clearance is `Hold`, on-screen grades remain visible while PDF report card downloads are withheld with a Business Manager clearance hold notice (`403 clearance_hold`).
- **Tuition ledger & receipts**: Itemizes billed tuition against verified payments received in LRD (with optional USD equivalent toggle), displays exam clearance status, and provides downloadable PDF payment receipts (`/api/demo/v1/fees/receipts/<id>.pdf`).
- **Timetable, Bus Route & Library**: Shows the child's weekly 6-period classroom schedule, assigned school bus route and ordered stop times, checked-out library book loans, and grade/department-matched PDF study materials.
- **Notices & SMS/Email consent**: Shows published school announcements and lets guardians toggle SMS/WhatsApp and Email consent preferences (`PATCH /api/demo/v1/portal/parent/preferences/`).
- **Parent inquiries & staff triage**: Guardians can submit and track inquiries (`Academic`, `Fees & Clearance`, `Welfare`, `Transport`, `General`) linked to a specific child or general family matters. Incoming inquiries surface in the staff `Parent Inquiries` triage subtab under Announcements (with live unread count synced to the sidebar Announcements badge) where Principal, Registrar, Vice Principals, Business Manager, and assigned teachers can update status (`Open`, `In Review`, `Resolved`) and post replies.
- **Strict isolation**: All `/api/demo/v1/portal/parent/*`, report card, receipt, and inquiry endpoints enforce guardian-child ownership server-side, returning `403 Forbidden` and recording a `portal_access_denied` audit event on cross-family access attempts.

### Student portal

Authenticated active and graduated students access a dedicated standalone read-only portal shell (`/portal/student`) backed by `GET /api/demo/v1/portal/student/me/` and scoped strictly to their own records (withdrawn student accounts are blocked with `403 Forbidden`):

- **Overview**: Summarizes attendance rate, published academic standing, LRD/USD tuition balance and exam clearance status, homeroom and session, WAEC readiness (for Grade 9 / Grade 12 candidates), library loan counts, assigned bus route, recent conduct notes, and recent announcements.
- **Weekly 6-period timetable**: Displays the student's morning or evening session schedule across Monday–Friday with period times, subjects, instructors, and rooms. On mobile viewports, weekday pills switch between single-day columns to prevent horizontal overflow.
- **Attendance**: Shows attendance percentages, Present/Late/Absent/Excused counts, status filtering, and daily roll-call records.
- **Published grades & Report Card PDF**: Shows only published (locked) marking period scores and remarks. Subject and overall averages are computed strictly from locked periods, and class rank is withheld until every period in the academic year is locked so draft scores cannot leak. Report card PDF downloads enforce clearance hold (`403 clearance_hold` when `hold_blocks_portal_report_card` is enabled and clearance is `Hold`) and published-scope gating (`403 period_unpublished` for unlocked periods or empty semester scopes). On mobile viewports, subjects render as stacked cards with period score chips.
- **Library & PDF study materials**: Lists borrowed textbooks with codes, due dates, and overdue badges, plus grade- and department-matched PDF study materials with inline preview and download actions.
- **Fees, receipts & Exam Clearance**: Shows read-only LRD/USD invoices, exam clearance status, and downloadable PDF payment receipts (`/api/demo/v1/fees/receipts/<id>.pdf`). Students cannot void receipts or access billing management endpoints (`403 Forbidden`).
- **Bus route & stops**: Displays the assigned school bus route, vehicle details, driver/conductor contacts, highlighted pickup stop, and ordered stop schedule.
- **Announcements**: Displays published school announcements strictly matched to the student's campus, division, grade, and WAEC candidate status (enforced in both `portal/student/me/` and `/api/demo/v1/announcements/`).
- **Strict isolation**: Non-student roles receive `403 Forbidden` on `portal/student/me/`, and cross-student report card or receipt PDF requests return `403 Forbidden` with a `portal_access_denied` audit event.

## Liberian mobile money collections

The tuition workflow supports direct collections through Lonestar Cell MTN Mobile Money and Orange Money Liberia.

- **Carrier selection**: Operators or guardians specify either Lonestar MTN MoMo (USSD service code `*156#`) or Orange Money Liberia (USSD service code `*144#`).
- **Collection prompt**: Dispatches an interactive USSD push prompt to the subscriber's Liberian mobile number (`+231`).
- **Settlement and receipts**: Upon subscriber PIN confirmation, the system confirms payment, updates the invoice balance, generates a unique numbered payment receipt, and grants the student semester examination clearance.

## Admissions conversion wizard

Accepted applicants in the admissions pipeline transition into enrolled students through a guided enrollment workflow:
- Verifies entrance exam scores and applicant profile.
- Assigns an official student identification number (`GI-YYYY-NNNN` format), campus, division, and homeroom section.
- Links guardian account contacts and binds the student to the active grade-level fee schedule.
- Immediately reflects the student across directory searches, grade registers, and enrollment counters.

## Progressive web app offline mode and synchronization

For campuses operating with intermittent power and internet connectivity, client state is preserved through Service Worker asset caching and IndexedDB data storage.

- **Status indicator**: The top navigation bar displays real-time connectivity status (online, offline with pending mutation count, or synchronization conflict).
- **Offline outbox queue**: Create, update, and delete actions performed while offline (such as marking homeroom attendance or recording conduct notes) are saved locally and queued with an idempotency key.
- **Synchronization**: Once network connectivity is restored, queued mutations drain in first-in, first-out sequence.
- **Conflict resolution**: When concurrent mutations trigger a version conflict, the interface presents a side-by-side comparison between the local mutation and the remote server state, allowing the operator to keep the local change, accept the server value, or record a manual merge.
