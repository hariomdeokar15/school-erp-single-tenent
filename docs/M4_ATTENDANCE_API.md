# M4 Daily Attendance API (First Web Slice)

**Status:** Implementation draft; migration and authorization need independent review before merge.  
**Date:** 2026-12-03  
**Base path:** `/api/v1`  
**Authentication:** Bearer access token. All dates are ISO `YYYY-MM-DD` school dates.

## Access rules

- A teacher may read and initially submit attendance only for a section with an effective class-teacher assignment on that date. A subject-teacher assignment does not grant attendance access.
- Owner and principal accounts may view attendance for sections in the academic year covering the selected date and correct submitted records.
- The class teacher assigned to the section on the attendance date may correct that section's records.
- Initial submission is a complete section roster. Partial saves are rejected.
- Once submitted, a status change must use the correction endpoint. Corrections require a reason, append an immutable history row, and write an audit event in the same database transaction.
- Parent/student reads, attendance exports/reports, calendar/holiday checks, and notifications are not included in this first slice.

## `GET /attendance/overview?date=2026-12-03&page=1&pageSize=50&sectionId=<uuid>`

Owner and principal only. Returns school-wide and per-section status totals plus paginated student-level attendance rows for the selected date. `sectionId` is optional and filters the student detail page; the totals remain school-wide. Page size is limited to 100. Future attendance dates are rejected.

## `GET /attendance/my-sections?date=2026-12-03`

Lists active sections for which the caller is the effective class teacher on the selected date. Owner/principal accounts receive active sections in the academic year covering that date.

## `GET /attendance/sections/{sectionId}/daily?date=2026-12-03`

Returns the roster based on active student, enrolled enrollment, and placement effective on that date. Unmarked students have `status: null`.

```json
{
  "session": null,
  "section": {
    "id": "<section-uuid>",
    "code": "SEC-2026-001",
    "name": "A",
    "className": "1st STD"
  },
  "date": "2026-12-03",
  "records": [
    {
      "enrollmentId": "<enrollment-uuid>",
      "studentNumber": "STU-2026-010",
      "firstName": "Aarav",
      "lastName": "Patil",
      "status": null,
      "attendanceRecordId": null,
      "corrections": []
    }
  ]
}
```

## `POST /attendance/sections/{sectionId}/daily`

Creates the day's attendance from the full roster. `expectedVersion` is `0` before first submission; a different version is rejected with a conflict. Generate a new UUID `requestId` for each action. An exact retry with the same request ID and payload returns the existing result; reusing that ID with different content is rejected.

```json
{
  "date": "2026-12-03",
  "requestId": "<client-generated-uuid>",
  "expectedVersion": 0,
  "records": [
    { "enrollmentId": "<enrollment-uuid>", "status": "PRESENT" },
    { "enrollmentId": "<another-enrollment-uuid>", "status": "ABSENT" }
  ]
}
```

Allowed statuses: `PRESENT`, `ABSENT`, `LATE`, `EXCUSED`. Maximum batch size is 500 records. The API rejects duplicate enrollment IDs, incomplete rosters, stale versions, and second submissions. This gives a future mobile client request replay and stale-write primitives; the offline queue/sync client is not implemented here.

## `PATCH /attendance/records/{recordId}/correction`

The assigned class teacher, principal, or owner can correct a submitted status. The API requires a nonblank reason of at least 8 characters. The previous and new status, actor, reason, and timestamp are retained in the append-only correction history.

```json
{
  "status": "LATE",
  "reason": "Arrival time was entered incorrectly"
}
```

## `GET /attendance/records/{recordId}/corrections`

Returns correction history to an actor authorized to read the section/date.

## Pending decisions and release work

- The exact time cutoff for class-teacher corrections has not been decided. Current implementation has no elapsed-time cutoff; class-teacher access is limited by the assignment effective on the attendance date. Decide a time window before production use.
- Decide whether `EXCUSED` needs a reason/evidence during initial submission. Correction reasons are already mandatory.
- Define minimum daily/monthly and low-attendance reports, including denominators, calendar effects, transfer behavior, and export rules.
- Run the migration and integration/authorization tests on a disposable PostgreSQL database; obtain independent migration/security review. Builds/typechecks alone do not satisfy the release gate.
