# Task Assessment — Student Spreadsheet Import

Risk: High

Documentation read:

- `docs/AI_PROJECT_CONTEXT.md`
- `docs/02_MODULE_REQUIREMENTS_AND_WORKFLOWS.md`
- `docs/04_DATA_MODEL_AND_DATABASE_RULES.md`
- `docs/05_API_AND_INTEGRATION_CONTRACTS.md`
- `docs/06_SECURITY_PRIVACY_COMPLIANCE.md`
- `docs/10_AI_CODING_RULES_MASTER.md`
- `docs/11_PROJECT_TRACKING_AND_GOVERNANCE.md`

Scope:

- Files/modules: M2 student API and web student page; add a dependency-free CSV parser for spreadsheets exported by Excel.
- Tables/migrations: existing `students` and append-only audit events; no schema changes.
- Endpoints/contracts: authenticated `POST /api/v1/students/import`, protected by `STUDENT_WRITE`.
- Web/mobile impact: add a web template download, CSV upload and row-error summary. Mobile is unchanged.
- Providers: none.

Do not change:

- Existing numbered source documents `docs/00` through `docs/12`.
- Student admission/enrollment, guardian account, password, or consent workflows.
- Existing runtime dependencies; native `.xlsx` parsing is out of scope because available parser choices have security advisories. Excel users can save the template as UTF-8 CSV.

Risks and controls:

- Child personal data exposure -> small upload cap, bounded rows/columns, no raw values in reports or logs, existing server-side permission guard, audit per imported record.
- Malformed CSV/resource exhaustion -> byte/row/column bounds and strict CSV parsing without XML/ZIP parsers.
- Duplicate or partially imported records -> prevalidate duplicates and insert all valid rows in one database transaction; unique constraints remain authoritative.
- Incorrect student records -> strict headers, required-field/length/date validation, row-level rejection report.

Implementation plan:

1. Add a bounded RFC 4180-style CSV parser and server validation.
2. Add a protected import endpoint that persists valid rows transactionally and writes audit events.
3. Add an Excel-compatible CSV template download and upload/result UI with localized strings.
4. Typecheck and review changed files for PII/logging and transaction boundaries.

Test plan:

- Unit, integration, authorization/security, E2E/staging and en/hi/mr checks are required before release; automated tests are not run in this coding pass.

Questions/assumptions:

- CSV saved from Excel is acceptable for this implementation; native `.xlsx` workbooks are not parsed.
- Bulk import creates student master records only. Enrollment and guardian/family portal linking remain in existing workflows.

Human approval required: Yes — user explicitly requested implementation.
