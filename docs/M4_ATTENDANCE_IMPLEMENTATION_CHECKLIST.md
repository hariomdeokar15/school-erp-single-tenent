# M4 Attendance Implementation Checklist

**Created:** 2026-12-03 13:37 IST  
**Status:** Planning checklist; unchecked items are not complete.  
**Scope:** Attendance API and web workflow now; mobile-ready API contracts for a later mobile client.

This checklist prepares M4 after the team's decision to defer M1 Admissions and M3 Fees/Payments. M4 depends on M0 and M2 and can proceed without implementing M1 or M3. It supplements, and does not replace or edit, the existing numbered requirements documents.

## 1. Scope, ownership, and dependencies

- [ ] Confirm module owner, reviewer, and product decision maker. The roadmap assigns M4 to Om; confirm the team's current assignment before implementation.
- [ ] Use a separate M4 branch from the agreed M2 integration point. Do not mix M4 changes with the pending M2 review branch.
- [ ] Confirm M2's student, enrollment, placement, section, academic-year, and teacher-assignment contracts are stable enough for M4.
- [ ] Build the current attendance workflow for the web app. Do not build mobile screens now.
- [ ] Keep API contracts client-independent. Design for a later mobile client and safe offline synchronization, but keep mobile implementation and device testing in the future mobile phase unless the team explicitly reprioritizes it.
- [ ] Do not implement M5 messaging providers. M4 may produce an agreed absence event/hook; alerts and delivery retries belong to M5.
- [ ] Do not add fee, admission, or payment assumptions to attendance records.

## 2. Decisions required before implementation

- [ ] **Attendance unit:** Decide whether MVP records daily attendance, period attendance, or both. Define how a session is uniquely identified.
- [ ] **Statuses:** Approve the status set, such as present, absent, late, and excused. Define who may excuse an absence and what supporting reason is retained.
- [ ] **School calendar:** Define school days, holidays, weekends, time zone, and whether attendance can be recorded for a non-school day. M2 currently does not provide a full calendar/holiday module.
- [ ] **Roster source:** Define how the API resolves each session roster from the active enrollment placement for that date. Confirm behavior when a student transfers sections or has no valid placement.
- [ ] **Teacher scope:** Define whether a class teacher may mark the entire section daily, whether subject teachers may mark only their assigned period, and which administrators can override.
- [ ] **Session lifecycle:** Define draft/open/submitted/finalized states, when teachers can edit, who may reopen, and how late submissions are handled.
- [ ] **Corrections:** Define correction window, required reason, whether approval is needed, and how original values remain visible in history.
- [ ] **Bulk marking:** Confirm the default action is “mark all present, then mark exceptions,” and define how the UI handles a partially saved roster.
- [ ] **Parent visibility:** Confirm which attendance states and history a linked guardian can see, and when attendance becomes visible.
- [ ] **Reports:** Define daily/monthly attendance calculations, denominator rules for low-attendance reports, filters, permissions, date range limits, and export policy.
- [ ] **Offline sync contract:** Define client-generated idempotency keys, duplicate/replay handling, stale data conflicts, and the response returned for each record. Do not allow offline retries to overwrite a newer correction silently.
- [ ] **Retention:** Define attendance record and correction-history retention and data-export rules with the school/privacy reviewer.

## 3. Approve the attendance workflows

- [ ] Teacher opens today's assigned class/section or an authorized period session.
- [ ] API returns only the roster valid for that session date and the teacher's current assignment scope.
- [ ] Teacher marks the class present by default, changes exceptions, reviews counts, and submits.
- [ ] API validates the complete batch and saves it atomically or returns explicit per-record errors; no silent partial attendance.
- [ ] Teacher can see submission status and safely retry a timed-out request without duplicating or overwriting records.
- [ ] Authorized staff can inspect attendance and run agreed daily/monthly reports.
- [ ] Parent/guardian reads only linked children's published/visible attendance records.
- [ ] Correction workflow records who changed what, when, why, and whether approval was required; original record values remain reconstructable.
- [ ] Future mobile sync handles offline capture, reconnect, duplicate batches, and conflicts using the same API contract.

## 4. Database design and migration review

Design schema and constraints before writing a migration. Add a new M4 migration; never edit the applied M2 migration files.

- [ ] `attendance_sessions`: section, academic year, attendance date, optional period/subject context, lifecycle state, creator/finalizer, and timestamps.
- [ ] `attendance_records`: session and enrollment references, status, recorder/source metadata, timestamps, and safe idempotency metadata.
- [ ] `attendance_corrections`: append-only correction history with previous/new status, actor, reason, approval metadata, and timestamp.
- [ ] Define a unique session key for the approved daily/period model and a unique `(sessionId, enrollmentId)` record constraint.
- [ ] Add foreign keys and checks so attendance cannot refer to a student/enrollment outside the selected section and effective placement on the session date.
- [ ] Define how a concurrent section transfer, session submission, or correction is serialized or rejected safely.
- [ ] Index actual queries: section/date sessions, enrollment/session records, teacher assignment lookups, guardian-linked records, and report date ranges.
- [ ] Use date-only fields for school attendance dates and UTC timestamps for events; do not infer school dates from browser-local time.
- [ ] Review deletion behavior, retention, query plans, and migration locking. Preserve the existing M2 academic/student history.
- [ ] Review generated SQL and migration rollback/forward-fix plan with a second developer; use only disposable databases for rollback experiments.

## 5. API and authorization contract

- [ ] Agree shared DTOs, OpenAPI operations, stable error codes, pagination/filter bounds, and batch result shape before UI integration.
- [ ] Define operations for session lookup/create, roster retrieval, batch submission, finalization, correction, parent read, and reports. Treat endpoint paths as proposals until the contract is reviewed.
- [ ] Enforce teacher assignment scope server-side for the session date; do not trust a client-provided section, teacher, student, or enrollment ID without resolving and authorizing it.
- [ ] Enforce parent access through active guardian-child relationships only; return no unrelated child records or guardian contacts.
- [ ] Enforce staff permissions separately for marking, correction, reopening/finalizing, report access, and export.
- [ ] Rate-limit or bound large batch operations and report queries. Validate every record in a submitted batch.
- [ ] Use transactions and idempotency for batch writes and offline retries. Return a clear conflict when a newer correction or session version exists.
- [ ] Audit submission, finalization, correction, reopen, and export actions. Redact child data from logs and error details.
- [ ] Keep absence notification work decoupled from the request path; publish an event/outbox contract for M5 rather than calling a provider from M4.

## 6. Web UI checklist

- [ ] Teacher attendance landing page shows only assigned sessions and clearly indicates dates, sections, and submission state.
- [ ] Roster supports fast “mark all present, then exceptions” interaction with counts and a review step.
- [ ] Prevent accidental duplicate submit while still supporting safe retry after network timeout.
- [ ] Show explicit conflict/partial-validation errors and preserve unsaved work where safe.
- [ ] Provide authorized correction UI with reason and approval state; never make corrections look like ordinary edits.
- [ ] Add office attendance review and report screens according to the approved permissions.
- [ ] Add parent attendance view limited to linked children, only if parent visibility is approved for this release.
- [ ] Cover loading, empty, error, retry, forbidden, confirmation, and success states.
- [ ] Use en/hi/mr translation keys, DD/MM/YYYY display, keyboard navigation, screen-reader labels, contrast, and minimum touch targets.
- [ ] Measure the normal teacher flow against the product target: mark a standard class in under 30 seconds under normal connectivity.

## 7. Implementation sequence

1. [ ] Confirm M4 owner/reviewer and the stable M2 integration base.
2. [ ] Write the mandatory task assessment; finalize policies, state diagrams, permission matrix, data model, API examples, report definitions, and offline-sync contract.
3. [ ] Obtain human approval for child-data/retention decisions and any schema or permission changes before coding those critical areas.
4. [ ] Implement reviewed migration, constraints, and API DTOs/services with database and authorization tests.
5. [ ] Implement the web teacher workflow and integrate it against the agreed API contract.
6. [ ] Add corrections, authorized office review/reports, and the M5 absence-event contract.
7. [ ] Validate synthetic end-to-end workflows, concurrency, retries, report calculations, localization, and operational visibility.
8. [ ] Open a focused PR with migration review, API examples/screenshots using synthetic data, evidence, and known risks.

## 8. Verification checklist

- [ ] Unit tests cover session identity, valid/invalid transitions, status validation, correction rules, and attendance calculations.
- [ ] PostgreSQL tests cover duplicate session/record constraints, section/enrollment/placement consistency, concurrent submissions, and transaction rollback.
- [ ] Authorization tests cover assigned teacher access, unassigned teacher denial, parent linked-child-only access, and staff correction/report permissions.
- [ ] API tests cover complete batch save, invalid row rejection, idempotent retry, duplicate request, stale version conflict, and bounded batch size.
- [ ] Report tests cover dates with holidays/closures, transfers, late/absent/excused counts, zero denominator, and low-attendance thresholds as approved.
- [ ] Web tests cover fast bulk marking, accessible status changes, retry/conflict states, and correction confirmation.
- [ ] Future mobile contract tests cover offline batch replay and conflict responses; device UI testing remains for the mobile phase.
- [ ] Run formatting, lint, typecheck, API/web builds, unit/integration/authorization tests, PostgreSQL migration CI, and security scans on the exact PR commit.
- [ ] Review query plans and representative morning concurrency before release.

## 9. M4 Definition of Done

- [ ] Attendance definitions, statuses, session lifecycle, permissions, correction policy, and report calculations are approved and documented.
- [ ] Reviewed migration and database constraints apply cleanly to PostgreSQL without changing M2 history.
- [ ] Teachers can mark their assigned classes quickly through the web UI; server-side scope prevents unauthorized access.
- [ ] Corrections are controlled, reasoned, audited, and historically traceable.
- [ ] Parent views, if in scope, are relationship-scoped; reports match documented calculations.
- [ ] Retry/idempotency and offline-sync API behavior are defined and tested for future mobile use.
- [ ] Localization, accessibility, monitoring, and operational guidance are complete.
- [ ] Independent review and applicable CI/security gates pass. M4 is not fully complete until any agreed mobile client/offline UI work is delivered or formally scoped into a later release.

## References

- `ROADMAP_AND_TEAM_PLAN.md`
- `02_MODULE_REQUIREMENTS_AND_WORKFLOWS.md`
- `03_SYSTEM_ARCHITECTURE.md` through `09_REPORTS_AUTOMATION_AND_OPERATIONS.md`
- `M0_AUTHENTICATION_AND_ACCESS_CONTROL.md`, `M2_DATABASE_DESIGN.md`, `MIGRATIONS.md`

## Dated decision update — 2026-12-03 14:53 IST

- [x] **Attendance marking authority decided:** Only the currently assigned class teacher for the section may take/mark its attendance. A subject-teacher assignment by itself does not grant attendance-marking permission. The API must verify the class-teacher assignment and its effective date on every attendance write; hiding the control in the UI is not sufficient.
- [ ] Remaining decisions in section 2 are still open unless separately recorded as approved.

## Dated implementation decision — 2026-12-03 15:12 IST

- [x] Attendance is **daily only** for the first M4 slice; no period/subject attendance.
- [x] Only the active class teacher assigned to the section may take/mark the daily attendance. A subject-teacher assignment is not sufficient.
- [x] Corrections may be made by that section's class teacher, a principal, or the owner. Subject teachers do not gain correction access from subject assignment alone. Corrections must require a reason, be audit logged, and preserve the previous value.
- [x] A school-day/holiday calendar is a future module; M4 must not assume weekends or holidays. Session dates are manually selected and stored as date-only values. No calendar-based blocking is implemented.
- [x] Design API idempotency/version semantics for future offline mobile synchronization, but do not implement offline batch sync or mobile UI in this slice.
- [x] Vaibhav is the implementation owner. Vaibhav may perform the requested self-review, but because this work includes a sensitive-data migration, a separate human reviewer is still required before merge.
- [ ] Parent read access remains out of the initial slice until its release timing and visibility policy are agreed. The first slice is for authorized class teachers, principals, and owner operations.
- [ ] Initial statuses are proposed as `PRESENT`, `ABSENT`, `LATE`, and `EXCUSED`; confirm the final set before applying the migration.

## Dated decision update — 2026-12-03 15:16 IST

- [x] Initial status set approved: `PRESENT`, `ABSENT`, `LATE`, `EXCUSED`.
- [x] Parent attendance read view is deferred from the first M4 slice. It requires a separate visibility decision before implementation.
- [x] Daily session dates are manually selected; no holiday/calendar lookup is performed. Period/session subject fields are out of this slice.
- [ ] Independent reviewer remains to be named. Vaibhav owns implementation and may self-review, but self-review does not meet the independent review gate for the migration.

## Dated implementation progress — 2026-12-03 15:30 IST

- [x] Created isolated branch `feature/m4-daily-attendance` from the current M2 integration commit. M2 worktree remains untouched.
- [x] Added a new PostgreSQL migration for daily sessions, per-enrollment status records, correction history, and request idempotency keys. No existing M2 migration was edited.
- [x] Added server-side roster resolution using enrollment and placement effective dates, active class-teacher assignment checks, optimistic session versions, bounded full-roster writes, and request replay protection.
- [x] Added corrections restricted to the section's class teacher, principal, or owner; corrections require a reason, append immutable history, and create an audit event in the same transaction.
- [x] Added a web attendance flow, status counts, and correction-history display; added English, Hindi, and Marathi labels.
- [ ] Exact correction time window, evidence for `EXCUSED`, attendance reports, independent migration review, PostgreSQL migration run, and automated tests remain pending. Calendar, parent view, mobile UI, and offline batch client remain deferred.
- [x] `corepack pnpm typecheck` passed after building workspace packages. API build and web production build completed. Tests and migration execution have not been run.
