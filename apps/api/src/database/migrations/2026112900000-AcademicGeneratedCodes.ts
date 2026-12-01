import { MigrationInterface, QueryRunner } from "typeorm";

export class AcademicGeneratedCodes2026112900000 implements MigrationInterface {
  name = "AcademicGeneratedCodes2026112900000";

  async up(queryRunner: QueryRunner): Promise<void> {
    const tables = [
      ["class_subjects", "CURR"],
      ["section_subjects", "SCURR"],
      ["teacher_assignments", "TASG"],
      ["class_teacher_assignments", "CTASG"],
    ] as const;
    for (const [table, prefix] of tables) {
      await queryRunner.query(`ALTER TABLE "${table}" ADD COLUMN "code" character varying(32)`);
      await queryRunner.query(`WITH numbered AS (SELECT "id", row_number() OVER (ORDER BY "createdAt", "id") AS seq FROM "${table}") UPDATE "${table}" AS target SET "code" = '${prefix}-LEGACY-' || lpad(numbered.seq::text, 6, '0') FROM numbered WHERE target."id" = numbered."id"`);
      await queryRunner.query(`ALTER TABLE "${table}" ALTER COLUMN "code" SET NOT NULL`);
      await queryRunner.query(`CREATE UNIQUE INDEX "UQ_${table}_code" ON "${table}" ("code")`);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ["class_subjects", "section_subjects", "teacher_assignments", "class_teacher_assignments"]) {
      await queryRunner.query(`DROP INDEX "UQ_${table}_code"`);
      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN "code"`);
    }
  }
}
