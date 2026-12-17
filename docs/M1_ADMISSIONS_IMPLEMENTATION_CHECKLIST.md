# M1 Admissions Implementation Checklist

**Created:** 2026-12-03 11:15 IST  
**Status:** Planning checklist; unchecked items are not complete.  
**Scope:** One-school admissions workflow; web UI now; client-independent API for a future mobile app.

This is a new working checklist. It supplements the existing product and engineering documents and does not replace or edit them. Check an item only after the team has agreed to it or the work and evidence exist.

## 1. M1 scope and dependencies

- [ ] Confirm the implementation owner, independent reviewer, and product decision maker. The roadmap currently names Hariom as the M1 owner; record the team's current assignment without silently changing the roadmap.
- [ ] Confirm the M2 foundation and its migration review path. M1 depends on M2's academic years, class levels, sections, students, guardians, enrollments, and placements.
- [ ] Create a clean M1 branch from the agreed M2 integration point. Do not reuse the mistaken `feature/m1-bug-fixes-and-improvements` branch until its base and history are checked.
- [ ] Keep M1 limited to admissions. Do not build fees/payments, an SMS/email provider, mobile screens, or a second student-master/import system as part of this module.
- [ ] Define how admission-fee requirements will connect to M3 later. M1 must not claim an invoice is paid or implement payment processing.
- [ ] Confirm the overlap between M1's documented existing-student import and M2's Excel student import. Prefer one agreed import path with an error report and audit trail.

## 2. Decisions required before implementation

Record the decision, owner, and date for each item. Do not silently infer policy for children or guardian data.

- [ ] **Application access:** Choose public application, staff-assisted application, or both. Define how a family safely saves and resumes a draft without exposing records by guessing an ID or link.
- [ ] **Contact verification:** M1 says guardian verifies a phone. Choose the verification channel/provider and OTP lifetime, attempt limits, resend limits, and abuse response. Confirm whether email verification is also required.
- [ ] **Guardian identity matching:** Define how staff link an application guardian to an existing M2 guardian. Never merge people solely because email or phone values match.
- [ ] **Consent:** Approve the notice and consent purpose, who may give consent, how the consent version and timestamp are recorded, and how correction or withdrawal is handled. Obtain qualified privacy/legal review before collecting real child data.
- [ ] **Document checklist:** Approve document categories, required/optional rules, accepted types and sizes, malware scanning, access roles, retention, replacement, and deletion policy. Collect only what is necessary.
- [ ] **Application number:** Define format, uniqueness, when it is assigned, and whether it is ever reused. Keep it separate from the permanent student number.
- [ ] **Student number:** Follow the M2 design recommendation unless the team decides otherwise: assign the permanent student number exactly once during successful admission conversion.
- [ ] **Decision policy:** Define who can request information, waitlist, approve, reject, reopen, withdraw, or resubmit an application; specify reasons and any required second approval.
- [ ] **Capacity and placement:** Define what happens if the requested academic year, class, or section is closed or full, and whether a principal-approved override is allowed and audited.
- [ ] **Family login:** Confirm that the guardian's parent account is the portal account for young children. Define when an existing parent account is linked; do not create a child login by default.
- [ ] **Localization and dates:** Confirm en/hi/mr coverage, school default language, DD/MM/YYYY display, and timezone/date-only rules.

## 3. Approve the workflow and state transitions

- [ ] Draw and approve the family flow: choose language -> start/resume -> verify contact -> enter child and guardian details -> upload required documents -> review consent -> submit -> receive status updates.
- [ ] Draw and approve the staff flow: paginated queue -> review application and documents -> request information or record a decision -> approve -> convert exactly once.
- [ ] Agree on the application states and allowed transitions. Suggested starting vocabulary (confirm before coding): `DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `INFORMATION_REQUESTED`, `WAITLISTED`, `APPROVED`, `REJECTED`, `WITHDRAWN`, `CONVERTED`.
- [ ] Define whether an approved application stays `APPROVED` while conversion is pending, and how a failed conversion is retried or escalated.
- [ ] Define which state changes require a reason, who may make them, whether the family is notified, and what is immutable after submission.
- [ ] Keep a review/decision history; do not overwrite prior decisions when an application is reopened or resubmitted.
- [ ] Confirm the conversion output: one canonical M2 student, guardian relationship(s), one enrollment for the selected academic year, and the first enrollment placement.

## 4. Database design and migration review

Design the schema and constraints before writing the migration. Use a new M1 migration; do not edit the three reviewed/applied M2 migrations.

- [ ] `admission_applications`: unique application number, state, requested academic year/class/section references, timestamps, version/locking field, and minimal necessary child data.
- [ ] `application_guardians`: application-scoped guardian details, relationship, contact verification state, and primary-contact indicator; do not make this a second permanent guardian master.
- [ ] `application_documents`: private storage key/reference, document category, file metadata/checksum, scan status, uploader, timestamps, and replacement/supersession information. Never store public URLs or document bytes in normal audit metadata.
- [ ] `consent_records`: application/guardian reference, consent purpose and notice version, actor, timestamp, and any approved withdrawal/correction record.
- [ ] `admission_review_history`: append-only reviewer, action, reason, timestamp, and safe minimal metadata.
- [ ] `admission_conversions`: unique application reference/idempotency constraint plus links to the created M2 student and enrollment; prevent a second conversion under concurrency or retry.
- [ ] Verification credentials, if needed, store only token/OTP hashes with expiry, used state, and bounded attempt counters. Never persist raw bearer tokens or OTPs.
- [ ] Add foreign keys, checks, unique constraints, and indexes for actual queue/search/relationship queries. Document deletion behavior and retention decisions.
- [ ] Use transactions for the conversion and rely on database uniqueness for concurrency safety. Do not rely on a frontend button being disabled.
- [ ] Review migration SQL, lock impact, rollback/forward-fix behavior, data sensitivity, and compatibility with the M2 schema. Test only on disposable databases.
- [ ] Have a second developer review the migration before merge. Treat the M1 migration as forward-only after real data exists; correct it with a new migration.

## 5. API and security contract

- [ ] Define DTOs, stable error codes, pagination/filter bounds, OpenAPI documentation, and shared client contracts before the UI depends on the API.
- [ ] Define separate public/family and staff endpoint policies. Public draft/resume access must use unguessable, expiring, rate-limited credentials and must not reveal whether another family's application exists.
- [ ] Enforce role + action + application/object scope in NestJS. UI visibility is not authorization.
- [ ] Require the agreed admissions permission for staff queue, detail, review, and decisions. Explicitly decide whether principal/admin approval has separate permissions.
- [ ] Recheck current application state and actor permission inside every mutation; reject stale, duplicate, or invalid transitions.
- [ ] Make submission and conversion idempotent. Ensure duplicate requests and concurrent approvals cannot create duplicate M2 records.
- [ ] Audit submission, consent, document changes/access where required, review decisions, and conversion. Keep logs/errors free of child data, OTPs, tokens, and document contents.
- [ ] Rate-limit application creation, resume, contact verification, document upload requests, and repeated decisions. Fail safely if the rate-limit dependency is unavailable.
- [ ] Authorize upload and download on every request. Use private storage, short-lived upload/download authorization, file size/type checks, malware scanning, and safe filenames.
- [ ] Keep API behavior client-independent so the future mobile app can use the same `/api/v1` contract. No browser-only business rules or secrets.

## 6. Web screens and user experience

- [ ] Family application start/resume and language selection.
- [ ] Save/resume progress with clear expiry and recovery behavior.
- [ ] Child and guardian information forms with validation and plain-language explanations.
- [ ] Required-document checklist and safe upload/replacement progress.
- [ ] Consent review with the approved notice version and a clear confirmation step.
- [ ] Submission confirmation and status view that does not disclose internal reviewer notes.
- [ ] Admissions staff queue with search, status filters, pagination, and accessible empty/loading/error/retry states.
- [ ] Staff application details with documents, verification/consent status, review history, request-information, waitlist, approve, reject, and conversion status according to permissions.
- [ ] Confirmations for irreversible decisions and visible reasons/status after changes.
- [ ] Add every user-visible string to en/hi/mr; check keyboard navigation, screen-reader labels, contrast, touch targets, and narrow-screen layouts.
- [ ] Keep mobile app UI deferred; validate API examples are usable by a later mobile client.

## 7. Implementation sequence

1. [ ] Finish the decisions in section 2 and write the M1 task assessment required by `10_AI_CODING_RULES_MASTER.md`.
2. [ ] Review M2 API/service contracts and draft the M1 workflow, schema diagram, state-transition table, permission matrix, and API examples.
3. [ ] Obtain required human approval for consent, child-data collection, document handling, and admission conversion before coding those critical paths.
4. [ ] Implement reviewed migration and database constraints; validate on a fresh disposable PostgreSQL database.
5. [ ] Implement API DTOs, service/state machine, audit, authorization, contact verification, private document flow, and transactional idempotent conversion with tests.
6. [ ] Build the web screens against the agreed API contract; use synthetic data only.
7. [ ] Integrate and verify the end-to-end flow; update API docs and operational notes without deleting prior documentation.
8. [ ] Open a focused PR with migration notes, test evidence, screenshots using synthetic data, and known risks; obtain independent review and CI/security approval.

## 8. Verification checklist

- [ ] Unit tests cover state transitions, validation, application numbering, guardian matching, and conversion behavior.
- [ ] PostgreSQL integration tests cover constraints, foreign keys, duplicate submissions, concurrent/retried conversion, and transaction rollback on partial failure.
- [ ] Authorization tests prove permitted admissions staff access and deny anonymous access to staff data, unrelated guardians, teachers, and unprivileged staff.
- [ ] Public-flow tests cover token guessing resistance, expiry, replay, OTP limits, resend behavior, and generic responses where account/application existence must remain private.
- [ ] File tests cover invalid type/size, malware failure, private storage, unauthorized download, expired access, and replacement/deletion policy.
- [ ] Consent tests cover missing consent, version recorded, unauthorized actor, and any approved withdrawal/correction behavior.
- [ ] End-to-end test uses synthetic data to submit, review, approve, convert, retry conversion, and confirm exactly one student, guardian link, enrollment, and placement.
- [ ] Check en/hi/mr, accessibility basics, low-bandwidth/retry behavior, audit redaction, and error/correlation IDs.
- [ ] Run format, lint, typecheck, API/web builds, unit/integration/authorization tests, migration CI, and security scans on the exact PR commit. Record actual outcomes.
- [ ] Do not call the module complete until reviewers accept remaining risks and the Definition of Done below is evidenced.

## 9. M1 Definition of Done

- [ ] Approved requirements, state machine, consent/document decisions, and permissions are documented.
- [ ] Reviewed migration applies cleanly to PostgreSQL and preserves M2 ownership of permanent student/guardian/enrollment records.
- [ ] A guardian can complete or safely resume the web application flow; admissions staff can review it with server-enforced permissions.
- [ ] Consent and required document access are private, auditable, and limited to approved purposes.
- [ ] Approval converts transactionally and exactly once into canonical M2 records; retries and concurrent requests are safe.
- [ ] Positive, negative, authorization, database, and synthetic end-to-end evidence passes.
- [ ] en/hi/mr, OpenAPI/shared contracts, user guidance, operational visibility, and retention notes are complete.
- [ ] Independent human review and all required CI/security gates pass; no unresolved critical risk is hidden by the UI.

## References

- `ROADMAP_AND_TEAM_PLAN.md`
- `00_README.md`, `01_PRODUCT_AND_PROCESS_SCOPE.md`, `02_MODULE_REQUIREMENTS_AND_WORKFLOWS.md`
- `03_SYSTEM_ARCHITECTURE.md` through `06_SECURITY_PRIVACY_COMPLIANCE.md`
- `07_WEB_MOBILE_UX_PERFORMANCE.md` through `11_PROJECT_TRACKING_AND_GOVERNANCE.md`
- `M0_AUTHENTICATION_AND_ACCESS_CONTROL.md`, `M2_DATABASE_DESIGN.md`, `MIGRATIONS.md`

## Dated status update — 2026-12-03 13:35 IST

The team agreed to defer M1 Admissions and M3 Fees and Payments because they are not immediate needs. M1 is **deferred, not complete or cancelled**. Keep this checklist as the preparation record; do not implement its unchecked items until the team reprioritizes M1 and confirms the required product, privacy, and security decisions. M2 remains the source of canonical student, guardian, enrollment, and placement records for any future admission conversion.
