# Task Assessment — M4 Attendance First Slice

**Date:** 2026-12-03 14:54 IST  
**Risk:** Critical  
**Status:** Assessment prepared; implementation is waiting on product decisions below.

## Documentation read

- `docs/02_MODULE_REQUIREMENTS_AND_WORKFLOWS.md` — M4 daily/period attendance, teacher scope, corrections, offline queue, alerts, reports.
- `docs/03_SYSTEM_ARCHITECTURE.md` — modular monolith and client-independent API.
- `docs/04_DATA_MODEL_AND_DATABASE_RULES.md` — attendance session/record/correction model and database constraints.
- `docs/05_API_AND_INTEGRATION_CONTRACTS.md` — versioned API, validation, bounded pagination, stable errors.
- `docs/06_SECURITY_PRIVACY_COMPLIANCE.md` — teacher and parent object scope, child-data minimization, audit and retention.
- `docs/07_WEB_MOBILE_UX_PERFORMANCE.md` — all-present-then-exceptions UX, accessibility, offline states, teacher time target.
- `docs/08_DELIVERY_TESTING_DEPLOYMENT.md` and `docs/09_REPORTS_AUTOMATION_AND_OPERATIONS.md` — test and release gates, attendance reports/monitoring.
- `docs/10_AI_CODING_RULES_MASTER.md` — mandatory assessment, migrations, sensitive data, and human-review rules.
- `docs/M0_AUTHENTICATION_AND_ACCESS_CONTROL.md`, `docs/M2_DATABASE_DESIGN.md`, and `docs/M4_ATTENDANCE_IMPLEMENTATION_CHECKLIST.md`.

## Scope

- **Files/modules:** New M4 API module and web attendance screens, shared API contracts/i18n, tests, and a new M4 migration after schema decisions are approved.
- **Tables/migrations:** Attendance sessions, per-enrollment records, and append-only correction history are proposed; exact columns and constraints are not yet approved.
- **Endpoints/contracts:** Session/roster reads, attendance batch write, correction, parent read if approved, and reports; endpoint contracts are not yet approved.
- **Web/mobile impact:** Web implementation now. Design the API for a future mobile client; do not build mobile screens now.
- **Providers:** No SMS/email/push provider in this slice. Absence alerts belong to M5; M4 may expose an event/outbox contract only after review.

## Do not change

- Do not edit applied M2 migrations or write attendance into M2 student/enrollment tables.
- Do not grant attendance marking to subject teachers; the recorded M4 decision limits marking to the active class teacher for the section.
- Do not implement admission, fees, payment, attendance notifications, or mobile UI in this slice.
- Do not use real student data in fixtures, screenshots, logs, or prompts.
- Do not add schema/API behavior for unresolved product policies by assumption.

## Risks and controls

- **Wrong student/date/section roster:** Resolve the active enrollment placement for the session date in the API and verify section/year consistency.
- **Teacher overreach:** Check active class-teacher assignment for the section and session date on every write; a subject assignment alone grants no write access.
- **Duplicate or partial marking:** Use a database uniqueness constraint and transactional, idempotent batch writes; return explicit errors for invalid rows.
- **Silent edits or disputes:** Preserve correction history and require the approved reason/approval policy; audit actions without copying excess child data into audit metadata.
- **Offline replay conflicts:** Define request IDs/version conflicts before implementation; reject stale writes rather than overwrite a newer record silently.
- **Privacy/retention risk:** Minimize attendance fields, scope parent reads to active guardian relationships, and obtain the school's retention decision before storing records.

## Implementation plan

1. [ ] Confirm M4 owner/reviewer; the roadmap currently assigns M4 to Om.
2. [ ] Resolve the policy decisions below and update the M4 checklist with dated decisions.
3. [ ] Review M2 enrollment/placement and class-teacher assignment APIs/entities to lock data ownership and effective-date checks.
4. [ ] Write and review the M4 state model, permission matrix, schema, constraints, API examples, and report definitions.
5. [ ] Obtain human approval for the sensitive attendance data model and new migration before writing migration/API code.
6. [ ] Implement the reviewed migration and API with authorization, transaction/idempotency, audit, and integration tests.
7. [ ] Build the web attendance flow against the approved API contract, then verify the complete synthetic-data workflow.
8. [ ] Submit a focused PR for independent review; keep all M4 work separate from the M2 review branch.

## Test plan

- Unit tests for session identity, allowed statuses/transitions, correction rules, and report calculations.
- PostgreSQL integration tests for roster/placement consistency, duplicate constraints, transactions, concurrent writes, and safe retry.
- Authorization tests for assigned class teacher allowed; subject-only teacher, unassigned teacher, unrelated guardian, and unrelated staff denied.
- API tests for batch validation, idempotency, retry after timeout, stale-version conflict, and bounds.
- Web tests for fast all-present-then-exceptions flow, clear errors, retry, and correction confirmation.
- CI: format, lint, typecheck, API/web build, unit/integration tests, migration job, and security scan.
- Mobile offline UI/device tests are deferred; the API sync contract must still have replay/conflict tests if included in this slice.

## Decisions needed before coding

- Attendance unit: daily only, periods only, or both.
- Allowed statuses and which statuses need a reason/authorization.
- Session lifecycle, finalization, correction window, and who may reopen/correct.
- Whether parent attendance visibility is in this first M4 slice and when a record becomes visible.
- School-day/holiday source and attendance-date policy.
- Whether API offline batch sync is included now or only designed for later mobile implementation.
- M4 owner/reviewer confirmation because the roadmap assigns this module to Om.

## Assumptions

- M2 remains the source of truth for students, enrollments, sections, placements, guardians, and class-teacher assignments.
- The only confirmed M4-specific policy so far is that the active class teacher, not a subject teacher by subject assignment, marks attendance.
- M1 and M3 remain deferred; M4 must not depend on either.

## Dated decision update — 2026-12-03 15:12 IST

- Daily-only attendance is approved for this first slice.
- Only the active class teacher for a section may mark its attendance. A class-teacher assignment is checked for the attendance date; subject assignments alone grant no attendance write access.
- Class teachers may correct their own section; principals and the owner may correct across sections. Every correction must include a reason, be audited, and preserve history.
- No school-day/holiday calendar is implemented. Store a manually selected school date; do not infer holidays from weekdays.
- Design idempotent/versioned API semantics for future offline synchronization; do not implement offline batches or mobile UI now.
- Vaibhav is implementation owner. A separate independent human reviewer remains required before merge; self-review alone does not satisfy the project migration-review gate.
- Parent attendance reads are excluded from this first slice pending a separate visibility decision.
- Statuses `PRESENT`, `ABSENT`, `LATE`, and `EXCUSED` are a proposed set and must be confirmed before schema migration.
- User authorized starting M4 implementation. The API/data model is Critical under the project rules; keep the migration and scope changes on the isolated M4 branch and obtain independent review before merge.
- Initial status set approved: `PRESENT`, `ABSENT`, `LATE`, `EXCUSED`.
- Parent attendance reads are deferred from the first slice; daily sessions are manually dated without calendar lookup.
- Vaibhav is the implementation owner. A separate independent reviewer must be named before merge; self-review is not sufficient.

## Dated implementation progress — 2026-12-03 15:30 IST

Implementation is underway on isolated branch `feature/m4-daily-attendance`. The new migration and API/web first slice are added; existing M2 migration files are unchanged. Typecheck passed after building workspace packages, and API/web builds completed. The PostgreSQL migration and automated tests have not been run. Remaining product policy questions include the exact class-teacher correction time window and whether an `EXCUSED` status needs supporting evidence.
