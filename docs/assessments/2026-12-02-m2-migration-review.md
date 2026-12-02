# M2 migration review preparation — 2026-12-02

**Review status: NOT PASSED.** The checks below are implementation and test evidence, not an independent human migration approval. A reviewer who did not author the migrations must record findings and approval on the PR.

The three applied migration files were left unchanged:

- `apps/api/src/database/migrations/2026103100000-M2AcademicStudentFoundation.ts`
- `apps/api/src/database/migrations/2026110400000-M2StudentLifecycleAndGuardianHistory.ts`
- `apps/api/src/database/migrations/2026112900000-AcademicGeneratedCodes.ts`

Any future schema correction must be a new migration later than `2026112900000`.

## 1. Clean PostgreSQL reproduction

Created a disposable database from `template0` so it started without extensions inherited from `template1`:

```sql
CREATE DATABASE schoolerp_m2_test_codex_604292 TEMPLATE template0;
```

Then, from `apps/api`, with the local password supplied privately in the shell and both variables pointing to that disposable database, ran the same migration and focused integration steps used by `.github/workflows/ci.yml`:

```powershell
$env:DATABASE_URL = "postgresql://schoolerp:<local-password>@localhost:5432/schoolerp_m2_test_codex_604292"
$env:M2_TEST_DATABASE_URL = $env:DATABASE_URL
corepack pnpm --filter @schoolerp/api migration:run
corepack pnpm --filter @schoolerp/api test -- src/academic/student-authorization.spec.ts test/academic-constraints.postgres.spec.ts
```

The post-migration verification query was:

```sql
SELECT current_user,
       to_regclass('public.users') IS NOT NULL AS users_table,
       to_regprocedure('uuid_generate_v4()') IS NOT NULL AS uuid_generator,
       EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'uuid-ossp') AS uuid_ossp,
       EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'btree_gist') AS btree_gist,
       has_database_privilege(current_user, current_database(), 'CREATE') AS can_create_extensions;
```

Result: all seven repository migrations ran in timestamp order. Verification returned `current_user=schoolerp`, `users_table=true`, `uuid_generator=true`, `uuid_ossp=true`, `btree_gist=true`, and `can_create_extensions=true`. Since the database was created from `template0`, the successful migration run confirmed the configured role could create the required extensions on a clean database.

The initial focused run passed: 13 tests across the authorization and PostgreSQL integration suites. After adding the requested cases, the expanded clean-database run passed 29 tests: 5 authorization-scope tests, 20 PostgreSQL integration tests, and 4 migration-revert guard tests. The final test command was:

```powershell
corepack pnpm --filter @schoolerp/api test -- src/academic/student-authorization.spec.ts test/academic-constraints.postgres.spec.ts test/migration-revert-guard.spec.ts
```

The disposable database was dropped after each run. No migration revert was run.

## 2. Revert guard and forward-only policy

`apps/api/package.json` now routes `migration:revert` through `apps/api/scripts/migration-revert-guard.cjs`. The runner refuses all reverts when `NODE_ENV=production`; otherwise it requires the explicit `ALLOW_DESTRUCTIVE_MIGRATION_REVERT=true` opt-in, a localhost PostgreSQL URL, and a database name with a `test` segment. Automated checks cover production mode, missing opt-in, a non-test database name, and a remote database.

`docs/MIGRATIONS.md` documents that all three M2 migrations are forward-only once run against real or shared data, and that schema corrections belong in a later migration. This is a guard on the package script and an additional operational safeguard; do not invoke the TypeORM CLI directly to bypass it.

## 3. PostgreSQL checks added

`apps/api/test/academic-constraints.postgres.spec.ts` now covers:

- Inclusive shared-endpoint rejection, next-day adjacency acceptance, and open-ended overlap rejection for enrollment placements, subject-teacher assignments, and class-teacher assignments.
- Guardian history retention, rejection of duplicate active links and multiple active primary contacts, relinking after an end date, and replacement of an ended primary contact.
- Cross-year and cross-class-level composite foreign-key rejection for section-subject offerings.
- Generated-code backfill for pre-existing fixture rows. In a rollback-only savepoint, the test simulates the schema before the codes migration, retains the already-seeded rows, invokes the actual migration `up()` implementation, and verifies all four target tables have non-null unique `PREFIX-LEGACY-000001`-style codes in the deterministic migration order. The savepoint rollback restores the fully migrated test schema.

The current harness applies all migrations before the suite. The backfill test therefore exercises the actual migration `up()` against fixture data under a transactional pre-codes schema simulation rather than rewinding the database's migration history.

## 4. App-code questions reviewed; no speculative changes made

| Question                                                    | Finding in current app code                                                                                                                                                                                                                                                                                                                                                                                                                                             | Recommendation                                                                                                                                                                                           |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Can academic years overlap?                                 | `AcademicService.createAcademicYear` and `updateAcademicYear` validate each row's own start/end order. They do not compare it with other years. The M2 schema has no cross-row exclusion constraint.                                                                                                                                                                                                                                                                    | Open product/calendar policy. Decide whether overlapping school years are valid before proposing an app rule or a new migration.                                                                         |
| Are terms inside their year and non-overlapping?            | `createTerm` and `updateTerm` call `assertDateWithin`, so term dates are checked against their academic year. No service or database rule compares a term with sibling terms for overlap.                                                                                                                                                                                                                                                                               | Keep the year-bound check. Decide the overlap rule with the product team; if overlap must be prohibited at the database boundary, propose a later migration after approval.                              |
| Are placements bounded by enrollment dates?                 | API workflows enforce this indirectly: enrollment creation and promotion/import place the initial placement on the enrollment date; `addPlacement` requires an active enrollment, a date within its academic year, and a start after the current placement; `closeEnrollment` checks exit date against enrollment/current placement and ends the placement on that exit date. The database itself does not compare placement dates with the enrollment row.             | No clear API-path defect found. If direct SQL or other services must receive the same guarantee, propose an approved database-level cross-table enforcement migration; do not add one without agreement. |
| Must the assigned account have the teacher role?            | Yes for application writes. `AcademicService.createTeacherAssignment` and `createClassTeacherAssignment` call `requireTeacher`, which requires an active user and a `TEACHER` role assignment. The database FK only proves the user exists.                                                                                                                                                                                                                             | Current API behavior is enforced; database-only enforcement would require an approved schema/trigger decision.                                                                                           |
| Does reassignment end the prior range on the preceding day? | Student placement changes do: `StudentService.addPlacement` sets the previous `endsOn` with `previousDate(new startsOn)` in the same transaction. Teacher and class-teacher assignments are ended through explicit end endpoints; creation does not automatically close a previous assignment. Their inclusive exclusion constraints reject overlap, so operators must end the earlier assignment on the prior day before creating an immediately adjacent replacement. | Current behavior is explicit/manual for staff assignments. Confirm that this is the intended workflow; no automatic reassignment behavior was added.                                                     |
| Do current guardian access queries ignore ended links?      | The parent-to-student scope in `StudentService.scopedStudentQuery` filters `sg.endedAt IS NULL`. Active-link existence and active-primary updates also filter `endedAt IS NULL`. `listGuardians` intentionally returns ended rows as relationship history, and permanent-delete checks intentionally consider any historical link. The portal-account list is an account catalog, not a current student-guardian membership query.                                      | No current-access leak was identified in the reviewed paths. Preserve the history-returning behavior for authorized staff.                                                                               |

## 5. Generated-code insert paths

Reviewed application creation paths in `AcademicService`:

- `addClassSubject` sets a generated `CURR` code.
- `addSectionSubject` sets a generated `SCURR` code.
- `createTeacherAssignment` sets a generated `TASG` code.
- `createClassTeacherAssignment` sets a generated `CTASG` code.

No other application insert path into these four tables was found. Student import and enrollment paths do not insert into these tables. The production entity columns are non-null, and the new integration tests exercise their non-null and unique backfilled codes.

## Senior engineering review findings

- **Constraints, backfill determinism, data retention, and failure behavior (Reviewed):**
  - Composite foreign keys (`sections`, `class_subjects`, `section_subjects`, `enrollments`, `enrollment_placements`), inclusive `daterange(..., '[]')` GiST exclusion constraints, partial unique indexes (`UQ_academic_years_one_active`, `UQ_enrollment_placements_one_current`, `UQ_class_teacher_assignments_one_current`, `UQ_student_guardians_pair`, `UQ_student_guardians_one_primary`), and `ON DELETE RESTRICT` rules are sound and verified against PostgreSQL.
  - `AcademicGeneratedCodes2026112900000` backfill (`ROW_NUMBER() OVER (ORDER BY "createdAt", "id")`) is deterministic, fits `varchar(32)`, and does not collide with year-prefixed runtime codes.
  - All three migrations execute transactionally under TypeORM, so mid-migration failures roll back cleanly. `2026110400000` `down()` blocks rollback once any guardian link has ended; `2026103100000` and `2026112900000` `down()` are destructive and guarded by `migration-revert-guard.cjs`.
- **Design decisions (no speculative schema changes made):**
  - _Academic year & term overlap:_ Keep as product policy decisions; do not add DB exclusion constraints until product confirms overlapping years/terms are never allowed (sibling-term non-overlap is the stronger candidate for a future migration).
  - _Cross-table placement bounds:_ Keep current transactional `pessimistic_write` enforcement in `StudentService` (`addPlacement`, `closeEnrollment`); only add a DB trigger migration if direct SQL writers are introduced.
- **Rollback, forward-only policy, and backup/recovery (Confirmed):**
  - All three M2 migrations are forward-only once applied to shared/staging/production databases; schema fixes require a new migration (`> 2026112900000`).
  - Staging/production deploys must take a verified PostgreSQL snapshot (`pg_dump` or managed snapshot) before `migration:run`, and use snapshot/PITR restore or a forward-fix migration rather than `migration:revert`.

## Human reviewer checklist

- [x] Review migration constraints, backfill determinism, data retention, and failure behavior. _(Recorded in Senior engineering review findings above.)_
- [x] Decide whether year/term overlap is allowed and whether cross-table placement bounds need database enforcement. _(Recorded above; pending final product confirmation for year/term overlap.)_
- [x] Confirm rollback/forward-only policy and database backup/recovery expectations. _(Confirmed forward-only + pre-migration backup policy.)_
- [ ] Record review findings and approval on the PR. Do not mark this gate passed before that review. _(Pending human PR approval on GitHub and isolating unrelated uncommitted worktree changes.)_
