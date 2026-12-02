# Task Assessment — Student Import Enrollment and Guardian Data

Risk: Critical

Documentation read:

- `docs/AI_PROJECT_CONTEXT.md`
- `docs/02_MODULE_REQUIREMENTS_AND_WORKFLOWS.md`
- `docs/04_DATA_MODEL_AND_DATABASE_RULES.md`
- `docs/05_API_AND_INTEGRATION_CONTRACTS.md`
- `docs/06_SECURITY_PRIVACY_COMPLIANCE.md`
- `docs/10_AI_CODING_RULES_MASTER.md`
- `docs/11_PROJECT_TRACKING_AND_GOVERNANCE.md`

Scope:

- Files/modules: existing M2 student CSV parser/API/web UI.
- Tables/migrations: existing students, enrollments, enrollment placements, guardians, student-guardian links, parent users/role assignments, email verification tokens/outbox, and audit events; no schema changes.
- Endpoint/contracts: extend authenticated `POST /api/v1/students/import`, still protected by `STUDENT_WRITE`.
- Web/mobile impact: add academic placement and primary guardian columns to the downloadable CSV template; add a staff attestation for guardian authority/required consent and richer results. Mobile is unchanged.
- Providers: existing encrypted email outbox only.

Do not change:

- Existing numbered source documents `docs/00` through `docs/12`.
- Admission conversion, fee/payment, or unrelated academic workflows.
- Student passwords or direct delivery of credentials; portal accounts must use the current one-time setup email flow.
- Database schema or runtime dependencies.

Risks and controls:

- Unauthorized child record access through guardian links -> only staff with `STUDENT_WRITE`; guardian email possession is verified with a one-use, expiring setup link; import result contains no guardian email or raw row values.
- Incorrect class assignment -> use human-readable academic-year/class/section codes; validate active status and code relationships server-side; validate enrollment date within year; lock sections and enforce capacity during each row transaction.
- Duplicate/inconsistent family accounts -> normalize guardian emails; reuse active Parent accounts; create a new Parent account only when no account exists; rely on DB uniqueness and atomic per-row transactions.
- Partial import confusion -> each row is its own transaction and receives a status; failed rows do not create partial student/enrollment/guardian records.
- Child data minimization/consent -> accept only primary guardian contact fields needed for access; require staff attestation and audit it; school must verify legal-guardian authority/consent before including a guardian for portal access; this feature does not collect or independently prove consent documents.
- Email outage -> outbox queues invitation; import reports queued status, not delivery confirmation.

Implementation plan:

1. Expand bounded CSV schema and validate optional enrollment and guardian field groups.
2. Resolve school codes to active academic records in the API and create student, optional enrollment/placement, and optional guardian link transactionally per row.
3. Reuse existing Parent account or provision account with random inaccessible secret and enqueue one-time setup email for new account.
4. Update CSV template/UI and en/hi/mr guidance/results.
5. Run typecheck/build and self-review transaction, authorization, audit, privacy, and error boundaries.

Test plan:

- Unit/integration/security/E2E tests should cover mixed rows, duplicates, dates, unknown/inactive classes, section capacity, shared guardians, account email collisions, outbox failures, wrong role, and transaction rollback; automated tests are not run in this coding pass.
- Human verification is required using synthetic records in a non-production database.

Questions/assumptions:

- Academic columns are supplied together: `academicYearCode`, `classCode`, `sectionCode`, and `enrollmentDate`.
- Guardian columns are supplied together: `guardianFirstName`, `guardianLastName`, `guardianEmail`, and `relationship`; phone is optional.
- Staff only include guardian data after the school has verified the legal guardian and required consent outside this import flow.
- Existing Excel-compatible UTF-8 CSV import remains; native `.xlsx` is unsupported.

Human approval required: Yes — the user accepted the proposed enrollment and guardian import extension.
