# Guardian and student portals, mobile money, and offline synchronization

Gojo Institute provides dedicated consumer-facing portal views for parents and students, interactive Liberian mobile money collections, and offline resilience with conflict resolution.

## Guardian and student portals

### Guardian portal

Authenticated parents and guardians access a dedicated standalone portal shell (`/portal/parent`) scoped strictly to their linked children:

- **Child switcher**: Guardians with multiple enrolled children can switch between active profiles with immediate updates across all portal tabs.
- **Overview**: Summarizes attendance rate, latest academic standing and class rank, outstanding LRD/USD tuition balance, exam clearance status, WAEC readiness (for Grade 9 / Grade 12 candidates), bus route assignment, active library loans, recent conduct notes, and a read-only **Campus Clinic & Welfare** card (blood group, allergy alert banner, and recent infirmary visits).
- **Attendance**: Displays daily roll-call records (`Present`, `Late`, `Absent`, `Excused`) with status filtering and summary counts.
- **Academic evaluations & Report Card PDF**: Displays 6-period evaluation scores, semester examination averages, class rank, WAEC readiness details, and a downloadable PDF Report Card with scope selection (`Annual`, `Semester 1`, `Semester 2`, `Marking Period`). When the school setting `hold_blocks_portal_report_card` is enabled and a child's exam clearance is `Hold`, on-screen grades remain visible while PDF report card downloads are withheld with a Business Manager clearance hold notice (`403 clearance_hold`).
- **Tuition ledger & receipts**: Itemizes billed tuition against verified payments received in LRD (with optional USD equivalent toggle), displays exam clearance status, and provides downloadable PDF payment receipts (`/api/demo/v1/fees/receipts/<id>.pdf`).
- **Timetable, Bus Route & Library**: Shows the child's weekly 6-period classroom schedule, assigned school bus route and ordered stop times, checked-out library book loans, and grade/department-matched PDF study materials.
- **Notices & SMS/Email consent**: Shows published school announcements and lets guardians toggle SMS/WhatsApp and Email consent preferences (`PATCH /api/demo/v1/portal/parent/preferences/`).
- **Parent inquiries & staff triage**: Guardians can submit and track inquiries (`Academic`, `Fees & Clearance`, `Welfare`, `Transport`, `General`) linked to a specific child or general family matters. Incoming inquiries surface in the staff `Parent Inquiries` triage subtab under Announcements (with live unread count synced to the sidebar Announcements badge and subtab pill badge) where Principal, Registrar, Vice Principals, Business Manager, and assigned teachers can update status (`Open`, `In Review`, `Resolved`) and post replies. Staff replies and status changes set `is_unread_by_parent`, surfacing a pill badge on the Parent Portal `Inquiries` subtab and a `New update` badge on the thread row; opening the inquiry or posting a follow-up reply clears the parent unread flag automatically.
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

For campuses operating with intermittent power and internet connectivity, client state is preserved through Service Worker app-shell caching, bandwidth-efficient delta synchronization, and resilient offline connectivity handling.

### Delta sync API contract

- **`?updated_since=<ISO-8601>` query parameter**: Supported across all `/api/demo/v1/` list endpoints via the shared `UpdatedSinceFilterMixin`. Filtering is inclusive (`updated_at >= updated_since`, or `created_at >= updated_since OR voided_at >= updated_since` for payment receipts) and returns rows ordered stably ascending by `(timestamp, id)` so paginated delta pulls cannot skip or duplicate records mutated mid-request. Malformed timestamps return `400 validation_error`.
- **`X-Sync-Timestamp` header**: Every `GET` response under `/api/demo/v1/` includes a UTC ISO-8601 `X-Sync-Timestamp` header (exposed via `CORS_EXPOSE_HEADERS`) captured prior to query execution so clients always store a skew-free server cursor.
- **Soft-archive tombstones**: When `?updated_since` is supplied without an explicit `status`, `archive`, or `is_active` query parameter, list endpoints automatically include withdrawn/graduated students, archived/declined admissions, archived announcements, inactive fee schedules, inactive bus routes, and voided payment receipts updated since the cursor. Explicit filters remain honored when passed alongside `?updated_since`.
- **Cleared-score tombstones (`GradeEntry`)**: Clearing a grade score updates the existing `GradeEntry` row in place (`score = null`, `teacher_remark = ""`, `updated_at` bumped) instead of hard-deleting it. Averages, summaries, report cards, transcripts, and portals exclude cleared tombstones (`score IS NOT NULL`). `GET /api/demo/v1/grades/sheet/` exposes `entry_updated_at`, `updated_at`, and `cleared_periods` on each row and supports `?updated_since` to pull only changed active and cleared entries.
- **Bulk export job history**: `GET /api/demo/v1/reports/jobs/` lists recent bulk report card export jobs visible to the signed-in staff member and supports `?updated_since`.
- **Performance & caching**: Uses persistent PostgreSQL connections (`DB_CONN_MAX_AGE` with `CONN_HEALTH_CHECKS`), `GZipMiddleware`, short-TTL response caching for reference and dashboard endpoints, and signal-driven `invalidate_dashboard_cache()` invalidation on domain model writes.

### App shell caching and connectivity indicator

- **Installable Web App Manifest & Workbox Service Worker**: Configured via `vite-plugin-pwa` with `registerType: 'autoUpdate'`, standalone display mode, theme color `#2563eb`, background color `#eef2f7`, and rasterized PNG icons generated from the Gojo Institute Shield Crest (`pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`, and `apple-touch-icon.png`). Workbox precaches the application shell with `navigateFallback: '/index.html'`, caches Google Fonts via `CacheFirst`, and keeps `/api/` and `/media/` strictly `NetworkOnly`.
- **Lightweight lazy-loaded shell**: `ParentPortalLayout`, `StudentPortalLayout`, and all workspace screens are lazy-loaded, keeping the entry JS bundle under 500 kB, paired with an in-memory GET cache with in-flight request deduplication (wiped on logout) and sidebar hover/idle chunk preloading.
- **Silent-when-online status indicator**: `useNetworkStatus` tracks browser `online`/`offline` events, debounced (>200 ms) active write requests, explicit sync notifications, and the last-synced timestamp from `X-Sync-Timestamp`. `NetworkStatusPill` (mounted in the staff topbar, both portals, and the auth shell) renders nothing while online and idle, expanding into a labeled `Offline` or `Syncing` pill with a Monrovia last-synced tooltip only when connectivity drops or a sync is active.
- **Offline cold-boot behavior**: Authentication remains strictly fail-closed. When reloaded offline with no active session, the precached application shell renders the sign-in screen with an offline notice rather than a blank page.

### IndexedDB read cache, offline mutation outbox, and conflict resolution

- **User- and scope-partitioned storage (`src/offline/db.ts`)**: Uses IndexedDB (via `idb`) partitioned per authenticated user (`gojo-offline-<appScope>-<userId>`) with four object stores: `responses` (URL-keyed GET payloads), `collections` (normalized entity records merged from delta syncs), `sync_cursors` (`updated_since` cursors per resource), and `sync_outbox` (persistent FIFO mutation queue storing UUID `idempotencyKey`, `method`, `url`, `payload`, `baseUpdatedAt`, `resourceKey`, `tempId`/`dependsOnTempId`, `status`, `retryCount`, and `conflictServerRecord`).
- **Stale-while-revalidate read layer & two-wave prefetch (`src/offline/syncEngine.ts`, `src/offline/prefetch.ts`)**: Online reads return cached IndexedDB data immediately and revalidate in the background; clean views refresh silently while forms with unsaved edits preserve local input and show a `"Newer data available — Reload"` notice. On login, a two-wave role-scoped prefetch warms Dashboard, core reference data, Attendance, and Grades immediately, followed by remaining permitted staff panes (or portal endpoints) in batches of four after 300 ms.
- **Persistent FIFO mutation outbox**: Offline writes across Attendance, Grades (sending `If-Unmatched-Since` from `entry_updated_at` and sheet load timestamps), Students (including conduct, welfare, and pickups), Admissions, Library books/loans, Announcements, Inquiries, Transport, WAEC, Teachers, Parents, Classes, Settings, and Cash/Bank Deposit tuition payments are applied optimistically to IndexedDB and queued with a client-generated UUID `Idempotency-Key`. Offline creates receive temporary `offline-<uuid>` IDs that are automatically remapped to server UUIDs during FIFO replay. Resource- and dependency-scoped blocking pauses only mutations targeting the same conflicted/failed entity or temp ID while unrelated items continue draining with exponential backoff on reconnect.
- **Conflict resolution UI (`src/components/offline/`)**: When the server returns `409 SYNC_CONFLICT` with `server_record`, a persistent top workspace `ConflictBanner` and clickable `NetworkStatusPill` badge surface the conflict across staff and portal layouts. `SyncStatusDrawer` lists pending, syncing, conflicted, and failed queue items and opens `ConflictResolutionModal` with side-by-side **Server Version** vs. **Your Offline Edit** inspection and `Keep Server`, `Keep Mine`, and `Merge Selected` actions.
- **Offline security guardrails & logout wipe**: Destructive `VOID receipt` actions, live Mobile Money collections (`lonestar_mtn_momo` / `orange_money`), batch invoicing, announcement publishing, SMS alert dispatches, AI requests, report exports, and binary uploads require an active online connection and are gracefully blocked offline. Offline Cash and Bank Deposit payments appear provisionally as `Pending sync` with PDF receipt download disabled until synced. Manual sign-out warns before discarding unsynced outbox items, and confirming sign-out (or receiving a genuine `401`/`403` session expiry on refresh) immediately wipes every `gojo-offline-*` IndexedDB database so shared school computers never retain student data.
