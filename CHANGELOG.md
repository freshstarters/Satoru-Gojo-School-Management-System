# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [alpha1.2] - 2026-12-18

### Added
- **Admissions Pipeline Workspace**: Added `AdmissionsScreen`, `/admissions/:applicantId` route, `admissions` API client, `ApplicantFormModal`, `ApplicantInspectorDrawer`, `EnrollApplicantModal`, and `admissionsBadges` (`bb503bd`, `7f47148`, `src/App.tsx`, `src/screens/AdmissionsScreen.tsx`, `src/service/admissions.ts`, `src/components/admissions/`).
- **Tuition & Fees Workspace**: Added `FeesScreen`, `finance` API client, `FeeScheduleModal`, `BatchInvoiceModal`, `InvoiceInspectorDrawer`, `RecordPaymentModal`, `VoidReceiptModal`, clearance settings in `SettingsScreen`, and student fee links (`9a1ba79`, `0b43b3a`, `689a4e7`, `src/screens/FeesScreen.tsx`, `src/service/finance.ts`, `src/components/finance/`).
- **Library & Textbooks Workspace**: Added `LibraryScreen`, `library` API client, `BookModal`, `IssueLoanModal`, `UploadMaterialModal`, and active loan display in `StudentsScreen` (`5022830`, `c43c947`, `src/screens/LibraryScreen.tsx`, `src/service/library.ts`, `src/components/library/`).
- **School Bus Routes Workspace**: Added `TransportScreen`, `transport` API client, `RouteModal`, `RouteDetailDrawer`, `AssignStudentModal`, and bus assignment display in `StudentsScreen` (`cf883de`, `e92f4e3`, `src/screens/TransportScreen.tsx`, `src/service/transport.ts`, `src/components/transport/`).
- **Announcements & Communications Workspace**: Added `AnnouncementsScreen`, `communications` API client, `AnnouncementFormModal`, `AnnouncementInspectorDrawer`, `PublishAnnouncementModal`, `ParentInquiriesPanel`, `ParentInquiryDrawer`, `NotificationLogsPanel`, `SmsWalletTopUpModal`, and `canSeeSmsWallet` role check (`73eb7aa`, `98a86f5`, `src/screens/AnnouncementsScreen.tsx`, `src/service/communications.ts`, `src/components/announcements/`, `src/navigation.ts`).
- **AI Assist**: Added `AiAssistModal`, `GojoAiButton`, `aiModalBus`, and `ai` API client wired into `Topbar`, `DashboardScreen`, `AnnouncementsScreen`, and workspace screens (`dd65bb7`, `b2e2a27`, `db3d796`, `1fffbaf`, `src/components/ai/`, `src/service/ai.ts`, `src/components/Topbar.tsx`).
- **Reusable Avatar Component**: Added `Avatar` component for consistent user, student, teacher, and parent profile rendering (`269bd18`, `src/components/Avatar.tsx`).

### Changed
- **UI Consistency, Shell & Error Handling**: Standardized modals, drawers, and badges across domain components, refined `Sidebar`, `Topbar`, `AuthStageShell`, and `WorkspaceScreen`, added `is_dev` on `PublicUser` and `Dev` role label, and added `serverRecord` to `ApiError` (`269bd18`, `2e82fa8`, `b9b5d9b`, `1fffbaf`, `src/navigation.ts`, `src/service/apiClient.ts`, `src/components/Sidebar.tsx`, `src/components/Topbar.tsx`).
- **Grades, Promotions & Directory Polish**: Refined `GradesScreen`, `StudentsScreen`, `PromotionWizardModal`, `ParentsScreen`, `TeachersScreen`, `DashboardScreen`, and API clients (`4f9443b`, `689a4e7`, `1fffbaf`).

### Documentation & Maintenance
- **Feature & Project Docs**: Added `docs/admissions-pipeline.md`, `docs/tuition-and-fees.md`, `docs/library-and-textbooks.md`, `docs/school-bus-routes.md`, `docs/announcements-and-notifications.md`, and `docs/ai-assist.md`, and updated `docs/BACKLOG.md`, `docs/PRD.md`, `docs/SCOPE.md`, and existing feature docs (`d52987c`, `6304405`, `8a01c66`, `11f6c50`, `9ae09ed`, `1e7de61`, `fd8c5c8`, `f1c41cf`, `dddd7f5`).
