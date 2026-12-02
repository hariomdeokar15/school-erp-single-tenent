import { randomUUID } from "crypto";
import { DataSource, DataSourceOptions, QueryRunner } from "typeorm";
import { ForbiddenException } from "@nestjs/common";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AcademicService } from "../src/academic/academic.service";
import { AcademicYear } from "../src/academic/entities/academic-year.entity";
import { Enrollment } from "../src/academic/entities/enrollment.entity";
import { UserRole } from "@schoolerp/contracts";
import { dataSourceOptions } from "../src/database/data-source";
import { AcademicGeneratedCodes2026112900000 } from "../src/database/migrations/2026112900000-AcademicGeneratedCodes";

const databaseUrl = process.env.M2_TEST_DATABASE_URL;
const allowedDatabaseName = /^schoolerp_m2_test(?:_codex_[0-9]+)?$/;

describe.skipIf(!databaseUrl)("M2 PostgreSQL constraints", () => {
  let dataSource: DataSource;
  let runner: QueryRunner;
  const ids = {
    activeYear: randomUUID(),
    plannedYear: randomUUID(),
    classLevel: randomUUID(),
    otherClassLevel: randomUUID(),
    activeSection: randomUUID(),
    otherYearSection: randomUUID(),
    otherClassSection: randomUUID(),
    subject: randomUUID(),
    classSubject: randomUUID(),
    otherClassSubject: randomUUID(),
    sectionSubject: randomUUID(),
    teacherUser: randomUUID(),
    teacherAssignment: randomUUID(),
    classTeacherAssignment: randomUUID(),
    student: randomUUID(),
    enrollment: randomUUID(),
    placement: randomUUID(),
    guardian: randomUUID(),
    otherGuardian: randomUUID(),
    guardianLink: randomUUID(),
  };

  beforeAll(async () => {
    const url = new URL(databaseUrl!);
    if (
      !["localhost", "127.0.0.1", "::1"].includes(url.hostname) ||
      !allowedDatabaseName.test(url.pathname.slice(1))
    ) {
      throw new Error(
        `M2 integration tests require a dedicated localhost M2 test database; refusing ${url.hostname}${url.pathname}`,
      );
    }
    dataSource = new DataSource({
      ...dataSourceOptions,
      url: databaseUrl,
      migrations: [],
      synchronize: false,
      logging: false,
    } as DataSourceOptions);
    await dataSource.initialize();
    runner = dataSource.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();

    await runner.query(
      `INSERT INTO "academic_years" ("id", "code", "name", "startsOn", "endsOn", "status")
       VALUES ($1, $2, 'M2 Test Active Year', '2026-06-16', '2027-03-31', 'ACTIVE')`,
      [ids.activeYear, `M2A-${ids.activeYear.slice(0, 8)}`],
    );
    await runner.query(
      `INSERT INTO "academic_years" ("id", "code", "name", "startsOn", "endsOn", "status")
       VALUES ($1, $2, 'M2 Test Planned Year', '2027-06-16', '2028-03-31', 'PLANNED')`,
      [ids.plannedYear, `M2P-${ids.plannedYear.slice(0, 8)}`],
    );
    await runner.query(
      `INSERT INTO "class_levels" ("id", "code", "name", "sortOrder")
       VALUES ($1, $2, 'M2 Test Class', $3)`,
      [
        ids.classLevel,
        `M2C-${ids.classLevel.slice(0, 8)}`,
        Math.floor(Math.random() * 10_000) + 1,
      ],
    );
    await runner.query(
      `INSERT INTO "class_levels" ("id", "code", "name", "sortOrder")
       VALUES ($1, $2, 'M2 Test Other Class', $3)`,
      [
        ids.otherClassLevel,
        `M2D-${ids.otherClassLevel.slice(0, 8)}`,
        Math.floor(Math.random() * 10_000) + 10_001,
      ],
    );
    await runner.query(
      `INSERT INTO "sections" ("id", "academicYearId", "classLevelId", "code", "name")
       VALUES ($1, $2, $3, 'A', 'Section A')`,
      [ids.activeSection, ids.activeYear, ids.classLevel],
    );
    await runner.query(
      `INSERT INTO "sections" ("id", "academicYearId", "classLevelId", "code", "name")
       VALUES ($1, $2, $3, 'A', 'Section A')`,
      [ids.otherYearSection, ids.plannedYear, ids.classLevel],
    );
    await runner.query(
      `INSERT INTO "sections" ("id", "academicYearId", "classLevelId", "code", "name")
       VALUES ($1, $2, $3, 'A', 'Other Class Section')`,
      [ids.otherClassSection, ids.activeYear, ids.otherClassLevel],
    );
    await runner.query(
      `INSERT INTO "subjects" ("id", "code", "name")
       VALUES ($1, $2, 'M2 Test Subject')`,
      [ids.subject, `M2S-${ids.subject.slice(0, 8)}`],
    );
    await runner.query(
      `INSERT INTO "class_subjects" ("id", "code", "academicYearId", "classLevelId", "subjectId")
       VALUES ($1, $2, $3, $4, $5), ($6, $7, $3, $8, $5)`,
      [
        ids.classSubject,
        `M2CS-${ids.classSubject.slice(0, 8)}`,
        ids.activeYear,
        ids.classLevel,
        ids.subject,
        ids.otherClassSubject,
        `M2CS-${ids.otherClassSubject.slice(0, 8)}`,
        ids.otherClassLevel,
      ],
    );
    await runner.query(
      `INSERT INTO "section_subjects" ("id", "code", "sectionId", "classSubjectId", "academicYearId", "classLevelId")
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        ids.sectionSubject,
        `M2SS-${ids.sectionSubject.slice(0, 8)}`,
        ids.activeSection,
        ids.classSubject,
        ids.activeYear,
        ids.classLevel,
      ],
    );
    await runner.query(
      `INSERT INTO "users" ("id", "email", "displayName", "passwordHash")
       VALUES ($1, $2, 'M2 Test Teacher', 'test-fixture-not-a-real-password-hash')`,
      [
        ids.teacherUser,
        `m2-teacher-${ids.teacherUser.slice(0, 8)}@example.test`,
      ],
    );
    await runner.query(
      `INSERT INTO "teacher_assignments" ("id", "code", "sectionSubjectId", "teacherUserId", "startsOn", "endsOn")
       VALUES ($1, $2, $3, $4, '2026-06-16', '2026-06-30')`,
      [
        ids.teacherAssignment,
        `M2TA-${ids.teacherAssignment.slice(0, 8)}`,
        ids.sectionSubject,
        ids.teacherUser,
      ],
    );
    await runner.query(
      `INSERT INTO "class_teacher_assignments" ("id", "code", "sectionId", "teacherUserId", "startsOn", "endsOn")
       VALUES ($1, $2, $3, $4, '2026-06-16', '2026-06-30')`,
      [
        ids.classTeacherAssignment,
        `M2CTA-${ids.classTeacherAssignment.slice(0, 8)}`,
        ids.activeSection,
        ids.teacherUser,
      ],
    );
    await runner.query(
      `INSERT INTO "students" ("id", "studentNumber", "firstName", "lastName")
       VALUES ($1, $2, 'M2', 'Constraint Test')`,
      [ids.student, `M2-${ids.student.slice(0, 12)}`],
    );
    await runner.query(
      `INSERT INTO "enrollments" ("id", "studentId", "academicYearId", "enrollmentDate")
       VALUES ($1, $2, $3, '2026-06-16')`,
      [ids.enrollment, ids.student, ids.activeYear],
    );
    await runner.query(
      `INSERT INTO "enrollment_placements" ("id", "enrollmentId", "academicYearId", "sectionId", "startsOn")
       VALUES ($1, $2, $3, $4, '2026-06-16')`,
      [ids.placement, ids.enrollment, ids.activeYear, ids.activeSection],
    );
    await runner.query(
      `INSERT INTO "guardians" ("id", "firstName", "lastName")
       VALUES ($1, 'First', 'Guardian'), ($2, 'Second', 'Guardian')`,
      [ids.guardian, ids.otherGuardian],
    );
    await runner.query(
      `INSERT INTO "student_guardians" ("id", "studentId", "guardianId", "relationship", "isPrimaryContact")
       VALUES ($1, $2, $3, 'parent', TRUE)`,
      [ids.guardianLink, ids.student, ids.guardian],
    );
  }, 30_000);

  afterAll(async () => {
    if (runner?.isTransactionActive) await runner.rollbackTransaction();
    if (runner?.isReleased === false) await runner.release();
    if (dataSource?.isInitialized) await dataSource.destroy();
  });

  async function violatesConstraint(query: string, params: unknown[]) {
    await runner.query("SAVEPOINT m2_constraint_case");
    let rejected = false;
    try {
      await runner.query(query, params);
    } catch {
      rejected = true;
    }
    await runner.query("ROLLBACK TO SAVEPOINT m2_constraint_case");
    expect(rejected).toBe(true);
  }

  async function inSavepoint(name: string, operation: () => Promise<void>) {
    await runner.query(`SAVEPOINT ${name}`);
    try {
      await operation();
    } finally {
      await runner.query(`ROLLBACK TO SAVEPOINT ${name}`);
      await runner.query(`RELEASE SAVEPOINT ${name}`);
    }
  }

  it("accepts a valid year, section, student, enrollment, and placement", async () => {
    const rows = await runner.query(
      `SELECT COUNT(*)::int AS count FROM "enrollment_placements" WHERE "id" = $1`,
      [ids.placement],
    );
    expect(rows[0].count).toBe(1);
  });

  it("returns the enrollment summary grouped by the latest class and section", async () => {
    const service = Object.assign(Object.create(AcademicService.prototype), {
      years: runner.manager.getRepository(AcademicYear),
      enrollments: runner.manager.getRepository(Enrollment),
    }) as AcademicService;
    const summary = await service.enrollmentSummary(ids.activeYear, {
      id: randomUUID(),
      email: "m2-report@example.test",
      displayName: "M2 Report Test",
      sessionId: randomUUID(),
      mustChangePassword: false,
      emailVerified: true,
      roles: [UserRole.OWNER],
      permissions: [],
    });
    expect(summary.totals.totalCount).toBe(1);
    expect(summary.totals.enrolledCount).toBe(1);
    expect(summary.sections[0]).toMatchObject({
      className: "M2 Test Class",
      sectionName: "Section A",
      totalCount: 1,
    });
  });

  it("denies the enrollment report to a teacher account", async () => {
    const service = Object.create(AcademicService.prototype) as AcademicService;
    await expect(
      service.enrollmentSummary(ids.activeYear, {
        id: randomUUID(),
        email: "m2-teacher@example.test",
        displayName: "M2 Teacher Test",
        sessionId: randomUUID(),
        mustChangePassword: false,
        emailVerified: true,
        roles: [UserRole.TEACHER],
        permissions: [],
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("rejects an invalid academic-year date range", async () => {
    await violatesConstraint(
      `INSERT INTO "academic_years" ("code", "name", "startsOn", "endsOn", "status")
       VALUES ($1, 'Invalid Year', '2027-03-31', '2026-06-16', 'PLANNED')`,
      [`M2BAD-${randomUUID().slice(0, 8)}`],
    );
  });

  it("rejects a second active academic year", async () => {
    await violatesConstraint(
      `UPDATE "academic_years" SET "status" = 'ACTIVE' WHERE "id" = $1`,
      [ids.plannedYear],
    );
  });

  it("rejects duplicate student enrollment in the same year", async () => {
    await violatesConstraint(
      `INSERT INTO "enrollments" ("studentId", "academicYearId", "enrollmentDate")
       VALUES ($1, $2, '2026-06-16')`,
      [ids.student, ids.activeYear],
    );
  });

  it("rejects a placement whose section belongs to a different year", async () => {
    await violatesConstraint(
      `INSERT INTO "enrollment_placements" ("enrollmentId", "academicYearId", "sectionId", "startsOn")
       VALUES ($1, $2, $3, '2026-07-01')`,
      [ids.enrollment, ids.activeYear, ids.otherYearSection],
    );
  });

  it("rejects overlapping placement history, including a shared endpoint", async () => {
    await inSavepoint("placement_shared_endpoint", async () => {
      await runner.query(
        `UPDATE "enrollment_placements" SET "endsOn" = '2026-07-15' WHERE "id" = $1`,
        [ids.placement],
      );
      await violatesConstraint(
        `INSERT INTO "enrollment_placements" ("enrollmentId", "academicYearId", "sectionId", "startsOn")
         VALUES ($1, $2, $3, '2026-07-15')`,
        [ids.enrollment, ids.activeYear, ids.activeSection],
      );
    });
  });

  it("accepts a placement beginning the day after the prior range ends", async () => {
    await inSavepoint("placement_adjacent_ranges", async () => {
      await runner.query(
        `UPDATE "enrollment_placements" SET "endsOn" = '2026-07-15' WHERE "id" = $1`,
        [ids.placement],
      );
      const inserted = await runner.query(
        `INSERT INTO "enrollment_placements" ("enrollmentId", "academicYearId", "sectionId", "startsOn")
         VALUES ($1, $2, $3, '2026-07-16') RETURNING "id"`,
        [ids.enrollment, ids.activeYear, ids.activeSection],
      );
      expect(inserted).toHaveLength(1);
    });
  });

  it("treats a null placement end date as open-ended", async () => {
    await violatesConstraint(
      `INSERT INTO "enrollment_placements" ("enrollmentId", "academicYearId", "sectionId", "startsOn")
       VALUES ($1, $2, $3, '2026-06-17')`,
      [ids.enrollment, ids.activeYear, ids.activeSection],
    );
  });

  it("rejects teacher-assignment ranges sharing an endpoint day", async () => {
    await violatesConstraint(
      `INSERT INTO "teacher_assignments" ("code", "sectionSubjectId", "teacherUserId", "startsOn", "endsOn")
       VALUES ($1, $2, $3, '2026-06-30', '2026-07-15')`,
      [`M2TA-${randomUUID().slice(0, 8)}`, ids.sectionSubject, ids.teacherUser],
    );
  });

  it("accepts adjacent teacher-assignment ranges", async () => {
    await inSavepoint("teacher_adjacent_ranges", async () => {
      const inserted = await runner.query(
        `INSERT INTO "teacher_assignments" ("code", "sectionSubjectId", "teacherUserId", "startsOn", "endsOn")
         VALUES ($1, $2, $3, '2026-07-01', '2026-07-15') RETURNING "id"`,
        [
          `M2TA-${randomUUID().slice(0, 8)}`,
          ids.sectionSubject,
          ids.teacherUser,
        ],
      );
      expect(inserted).toHaveLength(1);
    });
  });

  it("treats a null teacher-assignment end date as open-ended", async () => {
    await inSavepoint("teacher_open_range", async () => {
      await runner.query(
        `UPDATE "teacher_assignments" SET "endsOn" = NULL WHERE "id" = $1`,
        [ids.teacherAssignment],
      );
      await violatesConstraint(
        `INSERT INTO "teacher_assignments" ("code", "sectionSubjectId", "teacherUserId", "startsOn")
         VALUES ($1, $2, $3, '2026-07-01')`,
        [
          `M2TA-${randomUUID().slice(0, 8)}`,
          ids.sectionSubject,
          ids.teacherUser,
        ],
      );
    });
  });

  it("rejects class-teacher ranges sharing an endpoint day", async () => {
    await violatesConstraint(
      `INSERT INTO "class_teacher_assignments" ("code", "sectionId", "teacherUserId", "startsOn", "endsOn")
       VALUES ($1, $2, $3, '2026-06-30', '2026-07-15')`,
      [`M2CTA-${randomUUID().slice(0, 8)}`, ids.activeSection, ids.teacherUser],
    );
  });

  it("accepts adjacent class-teacher assignment ranges", async () => {
    await inSavepoint("class_teacher_adjacent_ranges", async () => {
      const inserted = await runner.query(
        `INSERT INTO "class_teacher_assignments" ("code", "sectionId", "teacherUserId", "startsOn", "endsOn")
         VALUES ($1, $2, $3, '2026-07-01', '2026-07-15') RETURNING "id"`,
        [
          `M2CTA-${randomUUID().slice(0, 8)}`,
          ids.activeSection,
          ids.teacherUser,
        ],
      );
      expect(inserted).toHaveLength(1);
    });
  });

  it("treats a null class-teacher assignment end date as open-ended", async () => {
    await inSavepoint("class_teacher_open_range", async () => {
      await runner.query(
        `UPDATE "class_teacher_assignments" SET "endsOn" = NULL WHERE "id" = $1`,
        [ids.classTeacherAssignment],
      );
      await violatesConstraint(
        `INSERT INTO "class_teacher_assignments" ("code", "sectionId", "teacherUserId", "startsOn")
         VALUES ($1, $2, $3, '2026-07-01')`,
        [
          `M2CTA-${randomUUID().slice(0, 8)}`,
          ids.activeSection,
          ids.teacherUser,
        ],
      );
    });
  });

  it("rejects duplicate active guardian links and a second active primary", async () => {
    await violatesConstraint(
      `INSERT INTO "student_guardians" ("studentId", "guardianId", "relationship")
       VALUES ($1, $2, 'parent')`,
      [ids.student, ids.guardian],
    );
    await violatesConstraint(
      `INSERT INTO "student_guardians" ("studentId", "guardianId", "relationship", "isPrimaryContact")
       VALUES ($1, $2, 'parent', TRUE)`,
      [ids.student, ids.otherGuardian],
    );
  });

  it("retains ended guardian history and allows relinking and a new primary", async () => {
    await inSavepoint("guardian_ended_history", async () => {
      await runner.query(
        `UPDATE "student_guardians" SET "endedAt" = now() WHERE "id" = $1`,
        [ids.guardianLink],
      );
      await runner.query(
        `INSERT INTO "student_guardians" ("studentId", "guardianId", "relationship")
         VALUES ($1, $2, 'parent')`,
        [ids.student, ids.guardian],
      );
      await runner.query(
        `INSERT INTO "student_guardians" ("studentId", "guardianId", "relationship", "isPrimaryContact")
         VALUES ($1, $2, 'parent', TRUE)`,
        [ids.student, ids.otherGuardian],
      );
      const rows = await runner.query(
        `SELECT COUNT(*) FILTER (WHERE "guardianId" = $2)::int AS relink_count,
                COUNT(*) FILTER (WHERE "guardianId" = $2 AND "endedAt" IS NOT NULL)::int AS ended_count,
                COUNT(*) FILTER (WHERE "isPrimaryContact" = TRUE AND "endedAt" IS NULL)::int AS active_primary_count
         FROM "student_guardians" WHERE "studentId" = $1`,
        [ids.student, ids.guardian],
      );
      expect(rows[0]).toMatchObject({
        relink_count: 2,
        ended_count: 1,
        active_primary_count: 1,
      });
    });
  });

  it("enforces the section-subject composite year and class foreign keys", async () => {
    await violatesConstraint(
      `INSERT INTO "section_subjects" ("code", "sectionId", "classSubjectId", "academicYearId", "classLevelId")
       VALUES ($1, $2, $3, $4, $5)`,
      [
        `M2SS-${randomUUID().slice(0, 8)}`,
        ids.otherYearSection,
        ids.classSubject,
        ids.activeYear,
        ids.classLevel,
      ],
    );
    await violatesConstraint(
      `INSERT INTO "section_subjects" ("code", "sectionId", "classSubjectId", "academicYearId", "classLevelId")
       VALUES ($1, $2, $3, $4, $5)`,
      [
        `M2SS-${randomUUID().slice(0, 8)}`,
        ids.activeSection,
        ids.otherClassSubject,
        ids.activeYear,
        ids.classLevel,
      ],
    );
  });

  it("backfills existing offering and assignment rows when the codes migration runs", async () => {
    await inSavepoint("generated_code_backfill", async () => {
      const tables = [
        ["class_subjects", "CURR"],
        ["section_subjects", "SCURR"],
        ["teacher_assignments", "TASG"],
        ["class_teacher_assignments", "CTASG"],
      ] as const;

      // Simulate the schema immediately before the codes migration. These
      // fixture rows already exist, so the actual migration backfills them.
      for (const [table] of tables) {
        await runner.query(`DROP INDEX "UQ_${table}_code"`);
        await runner.query(`ALTER TABLE "${table}" DROP COLUMN "code"`);
      }

      await new AcademicGeneratedCodes2026112900000().up(runner);

      for (const [table, prefix] of tables) {
        const counts = await runner.query(
          `SELECT COUNT(*)::int AS total,
                  COUNT("code")::int AS populated,
                  COUNT(DISTINCT "code")::int AS distinct_codes
           FROM "${table}"`,
        );
        expect(counts[0].total).toBeGreaterThan(0);
        expect(counts[0].populated).toBe(counts[0].total);
        expect(counts[0].distinct_codes).toBe(counts[0].total);

        const backfilled = await runner.query(
          `SELECT "code", ROW_NUMBER() OVER (ORDER BY "createdAt", "id")::int AS sequence
           FROM "${table}" ORDER BY "createdAt", "id"`,
        );
        expect(backfilled).toHaveLength(counts[0].total);
        for (const row of backfilled as Array<{
          code: string;
          sequence: number;
        }>) {
          expect(row.code).toBe(
            `${prefix}-LEGACY-${String(row.sequence).padStart(6, "0")}`,
          );
        }
      }
    });
  });
});
