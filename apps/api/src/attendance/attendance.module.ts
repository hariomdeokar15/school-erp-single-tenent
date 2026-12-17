import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuditModule } from "../audit/audit.module";
import { ClassTeacherAssignment } from "../academic/entities/class-teacher-assignment.entity";
import { Enrollment } from "../academic/entities/enrollment.entity";
import { EnrollmentPlacement } from "../academic/entities/enrollment-placement.entity";
import { Section } from "../academic/entities/section.entity";
import { Student } from "../academic/entities/student.entity";
import { AttendanceController } from "./attendance.controller";
import { AttendanceService } from "./attendance.service";
import { AttendanceBatchRequest } from "./entities/attendance-batch-request.entity";
import { AttendanceCorrection } from "./entities/attendance-correction.entity";
import { AttendanceRecord } from "./entities/attendance-record.entity";
import { AttendanceSession } from "./entities/attendance-session.entity";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Section,
      Enrollment,
      EnrollmentPlacement,
      Student,
      ClassTeacherAssignment,
      AttendanceSession,
      AttendanceRecord,
      AttendanceCorrection,
      AttendanceBatchRequest,
    ]),
    AuditModule,
  ],
  controllers: [AttendanceController],
  providers: [AttendanceService],
})
export class AttendanceModule {}
