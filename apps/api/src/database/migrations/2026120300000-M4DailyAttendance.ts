import { MigrationInterface, QueryRunner } from "typeorm";

export class M4DailyAttendance2026120300000 implements MigrationInterface {
  name = "M4DailyAttendance2026120300000";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "attendance_status" AS ENUM ('PRESENT', 'ABSENT', 'LATE', 'EXCUSED')`,
    );
    await queryRunner.query(`
      CREATE TABLE "attendance_sessions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "sectionId" uuid NOT NULL,
        "attendanceDate" date NOT NULL,
        "version" integer NOT NULL DEFAULT 1,
        "markedBy" uuid NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_attendance_sessions" PRIMARY KEY ("id"),
        CONSTRAINT "FK_attendance_sessions_section" FOREIGN KEY ("sectionId") REFERENCES "sections"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_attendance_sessions_marker" FOREIGN KEY ("markedBy") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "UQ_attendance_sessions_section_date" UNIQUE ("sectionId", "attendanceDate"),
        CONSTRAINT "CHK_attendance_sessions_version" CHECK ("version" > 0)
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "attendance_records" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "sessionId" uuid NOT NULL,
        "enrollmentId" uuid NOT NULL,
        "status" "attendance_status" NOT NULL,
        "markedBy" uuid NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_attendance_records" PRIMARY KEY ("id"),
        CONSTRAINT "FK_attendance_records_session" FOREIGN KEY ("sessionId") REFERENCES "attendance_sessions"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_attendance_records_enrollment" FOREIGN KEY ("enrollmentId") REFERENCES "enrollments"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_attendance_records_marker" FOREIGN KEY ("markedBy") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "UQ_attendance_records_session_enrollment" UNIQUE ("sessionId", "enrollmentId")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_attendance_records_enrollment" ON "attendance_records" ("enrollmentId")`,
    );
    await queryRunner.query(`
      CREATE TABLE "attendance_corrections" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "attendanceRecordId" uuid NOT NULL,
        "previousStatus" "attendance_status" NOT NULL,
        "newStatus" "attendance_status" NOT NULL,
        "actorId" uuid NOT NULL,
        "reason" character varying(500) NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_attendance_corrections" PRIMARY KEY ("id"),
        CONSTRAINT "FK_attendance_corrections_record" FOREIGN KEY ("attendanceRecordId") REFERENCES "attendance_records"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_attendance_corrections_actor" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "CHK_attendance_corrections_changed" CHECK ("previousStatus" <> "newStatus")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_attendance_corrections_record_created" ON "attendance_corrections" ("attendanceRecordId", "createdAt")`,
    );
    await queryRunner.query(`
      CREATE FUNCTION "prevent_attendance_correction_mutation"() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'Attendance correction history is append-only';
      END;
      $$ LANGUAGE plpgsql
    `);
    await queryRunner.query(`
      CREATE TRIGGER "TR_attendance_corrections_append_only"
      BEFORE UPDATE OR DELETE ON "attendance_corrections"
      FOR EACH ROW EXECUTE FUNCTION "prevent_attendance_correction_mutation"()
    `);
    await queryRunner.query(`
      CREATE TABLE "attendance_batch_requests" (
        "requestId" uuid NOT NULL,
        "actorId" uuid NOT NULL,
        "payloadHash" character(64) NOT NULL,
        "sessionId" uuid NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_attendance_batch_requests" PRIMARY KEY ("requestId"),
        CONSTRAINT "FK_attendance_batch_requests_actor" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_attendance_batch_requests_session" FOREIGN KEY ("sessionId") REFERENCES "attendance_sessions"("id") ON DELETE RESTRICT
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const [{ count }] = await queryRunner.query(
      `SELECT (SELECT COUNT(*) FROM "attendance_sessions") + (SELECT COUNT(*) FROM "attendance_records") + (SELECT COUNT(*) FROM "attendance_corrections") + (SELECT COUNT(*) FROM "attendance_batch_requests") AS count`,
    );
    if (Number(count) > 0) {
      throw new Error(
        "M4 attendance migration contains attendance data and is forward-only after real data exists.",
      );
    }
    await queryRunner.query(`DROP TABLE "attendance_batch_requests"`);
    await queryRunner.query(`DROP TABLE "attendance_corrections"`);
    await queryRunner.query(
      `DROP FUNCTION "prevent_attendance_correction_mutation"()`,
    );
    await queryRunner.query(`DROP TABLE "attendance_records"`);
    await queryRunner.query(`DROP TABLE "attendance_sessions"`);
    await queryRunner.query(`DROP TYPE "attendance_status"`);
  }
}
