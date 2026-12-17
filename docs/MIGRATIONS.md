# Database migrations

## M2 migration safety

The following M2 migrations are treated as forward-only after they have run against real or shared data:

- `2026103100000-M2AcademicStudentFoundation.ts` creates the academic and student tables. Its `down()` method drops those tables and their records.
- `2026110400000-M2StudentLifecycleAndGuardianHistory.ts` adds ended guardian-link history. Its `down()` method refuses to run after any link has ended because doing so would lose that history.
- `2026112900000-AcademicGeneratedCodes.ts` backfills generated codes. Its `down()` method removes the code columns and their values.

Do not edit an applied migration to correct a schema. Add a new migration with a timestamp later than `2026112900000` and migrate forward. Back up real databases before applying schema changes.

## Revert command safety

`corepack pnpm --filter @schoolerp/api migration:revert` is guarded. It always refuses when `NODE_ENV=production`. It also requires all of the following:

- `ALLOW_DESTRUCTIVE_MIGRATION_REVERT=true`
- `DATABASE_URL` points to `localhost`, `127.0.0.1`, or `::1`
- The database name contains `test` as a separate name segment, such as `schoolerp_m2_test`

The opt-in is off by default. Only use this command on a disposable database created for migration testing. Never use it on production, staging, shared development databases, or databases containing data you need to keep. The name/host check is an additional guard, not a substitute for verifying the target before running a destructive operation.

## M4 attendance migration

`2026120300000-M4DailyAttendance.ts` adds daily attendance records and append-only correction history. Treat it as forward-only after attendance data has been written to a real or shared database. Do not edit it after application; correct schema issues with a later migration. Its `down()` method refuses to run when attendance session, record, correction, or request rows exist. Any revert experiment must still use the guarded command against a disposable local test database.
