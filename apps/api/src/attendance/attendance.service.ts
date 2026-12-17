import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { createHash } from "node:crypto";
import { DataSource, EntityManager, In, Repository } from "typeorm";
import { AuditService } from "../audit/services/audit.service";
import { AuthenticatedUser } from "../auth/auth.types";
import { UserRole } from "@schoolerp/contracts";
import { ClassTeacherAssignment } from "../academic/entities/class-teacher-assignment.entity";
import {
  Enrollment,
  EnrollmentStatus,
} from "../academic/entities/enrollment.entity";
import { EnrollmentPlacement } from "../academic/entities/enrollment-placement.entity";
import { Section } from "../academic/entities/section.entity";
import { Student, StudentStatus } from "../academic/entities/student.entity";
import { AttendanceCorrection } from "./entities/attendance-correction.entity";
import { AttendanceRecord } from "./entities/attendance-record.entity";
import { AttendanceSession } from "./entities/attendance-session.entity";
import { AttendanceBatchRequest } from "./entities/attendance-batch-request.entity";
import {
  CorrectAttendanceDto,
  AttendanceOverviewQueryDto,
  SaveDailyAttendanceDto,
} from "./dto/attendance.dto";

export interface AttendanceAuditContext {
  ipAddress: string;
  userAgent?: string;
  correlationId?: string;
}

@Injectable()
export class AttendanceService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Section) private readonly sections: Repository<Section>,
    @InjectRepository(AttendanceSession)
    private readonly sessions: Repository<AttendanceSession>,
    @InjectRepository(AttendanceRecord)
    private readonly records: Repository<AttendanceRecord>,
    @InjectRepository(AttendanceCorrection)
    private readonly corrections: Repository<AttendanceCorrection>,
    @InjectRepository(ClassTeacherAssignment)
    private readonly assignments: Repository<ClassTeacherAssignment>,
    private readonly audit: AuditService,
  ) {}

  async mySections(actor: AuthenticatedUser, date: string) {
    this.assertDate(date);
    if (this.isOfficeRole(actor)) {
      return this.sections
        .createQueryBuilder("section")
        .leftJoinAndSelect("section.classLevel", "classLevel")
        .leftJoinAndSelect("section.academicYear", "academicYear")
        .where("section.isActive = true")
        .andWhere(
          "academicYear.startsOn <= :date AND academicYear.endsOn >= :date",
          { date },
        )
        .orderBy("classLevel.sortOrder", "ASC")
        .addOrderBy("section.name", "ASC")
        .getMany();
    }
    if (!actor.roles.includes(UserRole.TEACHER)) {
      throw new ForbiddenException("You cannot access attendance sections.");
    }
    return this.sections
      .createQueryBuilder("section")
      .leftJoinAndSelect("section.classLevel", "classLevel")
      .leftJoinAndSelect("section.academicYear", "academicYear")
      .innerJoin(
        ClassTeacherAssignment,
        "assignment",
        `assignment."sectionId" = section.id AND assignment."teacherUserId" = :userId
         AND assignment."startsOn" <= :date AND (assignment."endsOn" IS NULL OR assignment."endsOn" >= :date)`,
        { userId: actor.id, date },
      )
      .where("section.isActive = true")
      .andWhere(
        "academicYear.startsOn <= :date AND academicYear.endsOn >= :date",
        { date },
      )
      .orderBy("classLevel.sortOrder", "ASC")
      .addOrderBy("section.name", "ASC")
      .getMany();
  }

  async getDailyAttendance(
    sectionId: string,
    date: string,
    actor: AuthenticatedUser,
  ) {
    this.assertDate(date);
    const section = await this.requireSection(sectionId, date);
    await this.assertCanRead(sectionId, date, actor);
    const [session, roster] = await Promise.all([
      this.sessions.findOneBy({ sectionId, attendanceDate: date }),
      this.getRoster(this.dataSource.manager, sectionId, date),
    ]);
    const saved = session
      ? await this.records.find({ where: { sessionId: session.id } })
      : [];
    const correctionRows = saved.length
      ? await this.corrections.find({
          where: { attendanceRecordId: In(saved.map((row) => row.id)) },
          order: { createdAt: "ASC" },
        })
      : [];
    const correctionsByRecord = new Map<string, AttendanceCorrection[]>();
    for (const correction of correctionRows) {
      const rows = correctionsByRecord.get(correction.attendanceRecordId) ?? [];
      rows.push(correction);
      correctionsByRecord.set(correction.attendanceRecordId, rows);
    }
    const byEnrollment = new Map(saved.map((row) => [row.enrollmentId, row]));
    return {
      session: session ? { id: session.id, version: session.version } : null,
      section: {
        id: section.id,
        code: section.code,
        name: section.name,
        className: section.classLevel.name,
      },
      date,
      records: roster.map((row) => ({
        enrollmentId: row.enrollmentId,
        studentNumber: row.studentNumber,
        firstName: row.firstName,
        lastName: row.lastName,
        status: byEnrollment.get(row.enrollmentId)?.status ?? null,
        attendanceRecordId: byEnrollment.get(row.enrollmentId)?.id ?? null,
        corrections:
          correctionsByRecord.get(
            byEnrollment.get(row.enrollmentId)?.id ?? "",
          ) ?? [],
      })),
    };
  }

  async getSchoolOverview(
    query: AttendanceOverviewQueryDto,
    actor: AuthenticatedUser,
  ) {
    this.assertDate(query.date);
    if (!this.isOfficeRole(actor)) {
      throw new ForbiddenException(
        "Only the owner or principal may view school-wide attendance details.",
      );
    }
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 50;

    const sectionRows = await this.createOverviewQuery(query.date)
      .select("section.id", "sectionId")
      .addSelect("section.code", "sectionCode")
      .addSelect("section.name", "sectionName")
      .addSelect("classLevel.name", "className")
      .addSelect("COUNT(enrollment.id)", "studentCount")
      .addSelect(
        `COUNT(enrollment.id) FILTER (WHERE attendanceRecord.status = 'PRESENT')`,
        "presentCount",
      )
      .addSelect(
        `COUNT(enrollment.id) FILTER (WHERE attendanceRecord.status = 'ABSENT')`,
        "absentCount",
      )
      .addSelect(
        `COUNT(enrollment.id) FILTER (WHERE attendanceRecord.status = 'LATE')`,
        "lateCount",
      )
      .addSelect(
        `COUNT(enrollment.id) FILTER (WHERE attendanceRecord.status = 'EXCUSED')`,
        "excusedCount",
      )
      .addSelect(
        `COUNT(enrollment.id) FILTER (WHERE enrollment.id IS NOT NULL AND attendanceRecord.id IS NULL)`,
        "unmarkedCount",
      )
      .groupBy("section.id")
      .addGroupBy("section.code")
      .addGroupBy("section.name")
      .addGroupBy("classLevel.name")
      .addGroupBy("classLevel.sortOrder")
      .orderBy("classLevel.sortOrder", "ASC")
      .addOrderBy("section.name", "ASC")
      .getRawMany<{
        sectionId: string;
        sectionCode: string;
        sectionName: string;
        className: string;
        studentCount: string;
        presentCount: string;
        absentCount: string;
        lateCount: string;
        excusedCount: string;
        unmarkedCount: string;
      }>();

    const filters = this.createOverviewQuery(query.date).andWhere(
      "enrollment.id IS NOT NULL",
    );
    if (query.sectionId) {
      filters.andWhere("section.id = :sectionId", {
        sectionId: query.sectionId,
      });
    }
    const total = Number(
      (
        await filters
          .clone()
          .select("COUNT(DISTINCT enrollment.id)", "total")
          .getRawOne<{ total: string }>()
      )?.total ?? 0,
    );
    const items = await filters
      .select("enrollment.id", "enrollmentId")
      .addSelect("student.studentNumber", "studentNumber")
      .addSelect("student.firstName", "firstName")
      .addSelect("student.lastName", "lastName")
      .addSelect("section.id", "sectionId")
      .addSelect("section.code", "sectionCode")
      .addSelect("section.name", "sectionName")
      .addSelect("classLevel.name", "className")
      .addSelect("attendanceRecord.status", "status")
      .orderBy("classLevel.sortOrder", "ASC")
      .addOrderBy("section.name", "ASC")
      .addOrderBy("student.lastName", "ASC")
      .addOrderBy("student.firstName", "ASC")
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getRawMany();

    const sections = sectionRows.map((row) => ({
      sectionId: row.sectionId,
      sectionCode: row.sectionCode,
      sectionName: row.sectionName,
      className: row.className,
      studentCount: Number(row.studentCount),
      present: Number(row.presentCount),
      absent: Number(row.absentCount),
      late: Number(row.lateCount),
      excused: Number(row.excusedCount),
      unmarked: Number(row.unmarkedCount),
    }));
    const totals = sections.reduce(
      (result, section) => ({
        students: result.students + section.studentCount,
        present: result.present + section.present,
        absent: result.absent + section.absent,
        late: result.late + section.late,
        excused: result.excused + section.excused,
        unmarked: result.unmarked + section.unmarked,
      }),
      { students: 0, present: 0, absent: 0, late: 0, excused: 0, unmarked: 0 },
    );

    return {
      date: query.date,
      totals,
      sections,
      items,
      page,
      pageSize,
      total,
    };
  }

  private createOverviewQuery(date: string) {
    return this.sections
      .createQueryBuilder("section")
      .innerJoin("section.academicYear", "year")
      .innerJoin("section.classLevel", "classLevel")
      .leftJoin(
        EnrollmentPlacement,
        "placement",
        `placement."sectionId" = section.id
          AND placement."academicYearId" = section."academicYearId"
          AND placement."startsOn" <= :attendanceDate
          AND (placement."endsOn" IS NULL OR placement."endsOn" >= :attendanceDate)`,
        { attendanceDate: date },
      )
      .leftJoin(
        Enrollment,
        "enrollment",
        `enrollment.id = placement."enrollmentId"
          AND enrollment."academicYearId" = section."academicYearId"
          AND enrollment.status = :enrolledStatus
          AND enrollment."enrollmentDate" <= :attendanceDate
          AND (enrollment."exitDate" IS NULL OR enrollment."exitDate" >= :attendanceDate)`,
        { enrolledStatus: EnrollmentStatus.ENROLLED, attendanceDate: date },
      )
      .leftJoin(
        Student,
        "student",
        `student.id = enrollment."studentId" AND student.status = :activeStudentStatus`,
        { activeStudentStatus: StudentStatus.ACTIVE },
      )
      .leftJoin(
        AttendanceSession,
        "attendanceSession",
        `attendanceSession."sectionId" = section.id
          AND attendanceSession."attendanceDate" = :attendanceDate`,
        { attendanceDate: date },
      )
      .leftJoin(
        AttendanceRecord,
        "attendanceRecord",
        `attendanceRecord."sessionId" = attendanceSession.id
          AND attendanceRecord."enrollmentId" = enrollment.id`,
      )
      .where("section.isActive = true")
      .andWhere("year.startsOn <= :attendanceDate", { attendanceDate: date })
      .andWhere("year.endsOn >= :attendanceDate", { attendanceDate: date })
      .andWhere("student.id IS NOT NULL");
  }

  async saveDailyAttendance(
    sectionId: string,
    input: SaveDailyAttendanceDto,
    actor: AuthenticatedUser,
    context: AttendanceAuditContext,
  ) {
    this.assertDate(input.date);
    await this.assertCanMark(sectionId, input.date, actor);
    const payloadHash = createHash("sha256")
      .update(
        JSON.stringify({
          sectionId,
          date: input.date,
          expectedVersion: input.expectedVersion,
          records: [...input.records].sort((a, b) =>
            a.enrollmentId.localeCompare(b.enrollmentId),
          ),
        }),
      )
      .digest("hex");

    await this.dataSource.transaction(async (manager) => {
      const section = await manager.getRepository(Section).findOne({
        where: { id: sectionId },
        lock: { mode: "pessimistic_write" },
      });
      if (!section || !section.isActive)
        throw new NotFoundException("Section was not found or is inactive.");
      await this.assertCanMarkInTransaction(
        manager,
        sectionId,
        input.date,
        actor,
      );

      const priorRequest = await manager
        .getRepository(AttendanceBatchRequest)
        .findOneBy({ requestId: input.requestId });
      if (priorRequest) {
        if (
          priorRequest.actorId !== actor.id ||
          priorRequest.payloadHash !== payloadHash
        ) {
          throw new ConflictException(
            "This request ID was already used for a different attendance batch.",
          );
        }
        return;
      }

      const sessionRepository = manager.getRepository(AttendanceSession);
      let session = await sessionRepository.findOneBy({
        sectionId,
        attendanceDate: input.date,
      });
      const actualVersion = session?.version ?? 0;
      if (actualVersion !== input.expectedVersion) {
        throw new ConflictException(
          "Attendance changed since it was loaded. Refresh before saving.",
        );
      }
      const roster = await this.getRoster(manager, sectionId, input.date);
      const submittedIds = input.records.map((row) => row.enrollmentId);
      if (new Set(submittedIds).size !== submittedIds.length) {
        throw new ConflictException(
          "The attendance batch contains a duplicate student.",
        );
      }
      if (
        submittedIds.length !== roster.length ||
        roster.some((row) => !submittedIds.includes(row.enrollmentId))
      ) {
        throw new ConflictException(
          "The class roster changed. Refresh it and submit the complete roster.",
        );
      }

      if (session) {
        const existing = await manager
          .getRepository(AttendanceRecord)
          .find({ where: { sessionId: session.id } });
        if (existing.length) {
          throw new ConflictException(
            "Attendance is already recorded. Use the correction workflow to change a status.",
          );
        }
      } else {
        session = await sessionRepository.save(
          sessionRepository.create({
            sectionId,
            attendanceDate: input.date,
            version: 1,
            markedBy: actor.id,
          }),
        );
      }
      await manager.getRepository(AttendanceRecord).save(
        input.records.map((row) =>
          manager.getRepository(AttendanceRecord).create({
            sessionId: session!.id,
            enrollmentId: row.enrollmentId,
            status: row.status,
            markedBy: actor.id,
          }),
        ),
      );
      session.version = actualVersion + 1;
      session.markedBy = actor.id;
      await sessionRepository.save(session);
      await manager.getRepository(AttendanceBatchRequest).save({
        requestId: input.requestId,
        actorId: actor.id,
        payloadHash,
        sessionId: session.id,
      });
      await this.audit.recordEvent(
        {
          actorId: actor.id,
          actorRole: actor.roles.join(","),
          action: "attendance.daily.submitted",
          entityName: "attendance_session",
          entityId: session.id,
          ...context,
          metadata: {
            sectionId,
            date: input.date,
            recordCount: roster.length,
            version: session.version,
          },
        },
        manager,
      );
    });
    return this.getDailyAttendance(sectionId, input.date, actor);
  }

  async correctRecord(
    recordId: string,
    input: CorrectAttendanceDto,
    actor: AuthenticatedUser,
    context: AttendanceAuditContext,
  ) {
    const reason = input.reason.trim();
    if (reason.length < 8)
      throw new ConflictException(
        "Explain the correction in at least 8 characters.",
      );
    return this.dataSource.transaction(async (manager) => {
      const record = await manager.getRepository(AttendanceRecord).findOne({
        where: { id: recordId },
        lock: { mode: "pessimistic_write" },
      });
      if (!record)
        throw new NotFoundException("Attendance record was not found.");
      const session = await manager.getRepository(AttendanceSession).findOne({
        where: { id: record.sessionId },
        lock: { mode: "pessimistic_write" },
      });
      if (!session)
        throw new NotFoundException("Attendance session was not found.");
      await this.assertCanCorrect(
        manager,
        session.sectionId,
        session.attendanceDate,
        actor,
      );
      if (record.status === input.status)
        throw new ConflictException("The selected status is already recorded.");
      const previousStatus = record.status;
      await manager.getRepository(AttendanceCorrection).save({
        attendanceRecordId: record.id,
        previousStatus,
        newStatus: input.status,
        actorId: actor.id,
        reason,
      });
      record.status = input.status;
      await manager.getRepository(AttendanceRecord).save(record);
      session.version += 1;
      await manager.getRepository(AttendanceSession).save(session);
      await this.audit.recordEvent(
        {
          actorId: actor.id,
          actorRole: actor.roles.join(","),
          action: "attendance.record.corrected",
          entityName: "attendance_record",
          entityId: record.id,
          ...context,
          metadata: {
            sectionId: session.sectionId,
            date: session.attendanceDate,
            previousStatus,
            newStatus: input.status,
          },
        },
        manager,
      );
      return {
        id: record.id,
        status: record.status,
        sessionVersion: session.version,
      };
    });
  }

  async correctionHistory(recordId: string, actor: AuthenticatedUser) {
    const record = await this.records.findOne({ where: { id: recordId } });
    if (!record)
      throw new NotFoundException("Attendance record was not found.");
    const session = await this.sessions.findOneBy({ id: record.sessionId });
    if (!session)
      throw new NotFoundException("Attendance session was not found.");
    await this.assertCanRead(session.sectionId, session.attendanceDate, actor);
    return this.corrections.find({
      where: { attendanceRecordId: recordId },
      order: { createdAt: "ASC" },
    });
  }

  private async getRoster(
    manager: EntityManager,
    sectionId: string,
    date: string,
  ) {
    return manager
      .getRepository(Enrollment)
      .createQueryBuilder("enrollment")
      .innerJoin("enrollment.student", "student")
      .innerJoin(
        EnrollmentPlacement,
        "placement",
        `placement."enrollmentId" = enrollment.id
        AND placement."academicYearId" = enrollment."academicYearId"
        AND placement."sectionId" = :sectionId
        AND placement."startsOn" <= :date
        AND (placement."endsOn" IS NULL OR placement."endsOn" >= :date)`,
        { sectionId, date },
      )
      .select("enrollment.id", "enrollmentId")
      .addSelect("student.studentNumber", "studentNumber")
      .addSelect("student.firstName", "firstName")
      .addSelect("student.lastName", "lastName")
      .where("enrollment.status = :enrolled", {
        enrolled: EnrollmentStatus.ENROLLED,
      })
      .andWhere("enrollment.enrollmentDate <= :date", { date })
      .andWhere(
        "(enrollment.exitDate IS NULL OR enrollment.exitDate >= :date)",
        { date },
      )
      .andWhere("student.status = :active", { active: StudentStatus.ACTIVE })
      .orderBy("student.lastName", "ASC")
      .addOrderBy("student.firstName", "ASC")
      .getRawMany<{
        enrollmentId: string;
        studentNumber: string;
        firstName: string;
        lastName: string;
      }>();
  }

  private async requireSection(sectionId: string, date: string) {
    const section = await this.sections.findOne({
      where: { id: sectionId },
      relations: { classLevel: true, academicYear: true },
    });
    if (!section || !section.isActive)
      throw new NotFoundException("Section was not found or is inactive.");
    if (
      section.academicYear.startsOn > date ||
      section.academicYear.endsOn < date
    ) {
      throw new ConflictException(
        "The selected date is outside this section's academic year.",
      );
    }
    return section;
  }

  private async assertCanMark(
    sectionId: string,
    date: string,
    actor: AuthenticatedUser,
  ) {
    if (!actor.roles.includes(UserRole.TEACHER))
      throw new ForbiddenException(
        "Only the assigned class teacher may initially mark attendance.",
      );
    const assigned = await this.assignments
      .createQueryBuilder("assignment")
      .innerJoin("assignment.section", "section")
      .innerJoin("section.academicYear", "year")
      .where("assignment.sectionId = :sectionId", { sectionId })
      .andWhere("assignment.teacherUserId = :userId", { userId: actor.id })
      .andWhere("assignment.startsOn <= :date", { date })
      .andWhere("(assignment.endsOn IS NULL OR assignment.endsOn >= :date)", {
        date,
      })
      .andWhere("year.startsOn <= :date AND year.endsOn >= :date", { date })
      .getExists();
    if (!assigned)
      throw new ForbiddenException(
        "Only the active class teacher for this section may mark attendance.",
      );
  }

  private async assertCanRead(
    sectionId: string,
    date: string,
    actor: AuthenticatedUser,
  ) {
    if (this.isOfficeRole(actor)) return;
    if (!actor.roles.includes(UserRole.TEACHER))
      throw new ForbiddenException("You cannot read this attendance roster.");
    const assigned = await this.assignments
      .createQueryBuilder("assignment")
      .where("assignment.sectionId = :sectionId", { sectionId })
      .andWhere("assignment.teacherUserId = :userId", { userId: actor.id })
      .andWhere("assignment.startsOn <= :date", { date })
      .andWhere("(assignment.endsOn IS NULL OR assignment.endsOn >= :date)", {
        date,
      })
      .getExists();
    if (!assigned)
      throw new ForbiddenException(
        "You may only read attendance for your assigned section.",
      );
  }

  private async assertCanCorrect(
    manager: EntityManager,
    sectionId: string,
    date: string,
    actor: AuthenticatedUser,
  ) {
    if (this.isOfficeRole(actor)) return;
    if (!actor.roles.includes(UserRole.TEACHER))
      throw new ForbiddenException(
        "You cannot correct this attendance record.",
      );
    const assigned = await manager
      .getRepository(ClassTeacherAssignment)
      .createQueryBuilder("assignment")
      .where("assignment.sectionId = :sectionId", { sectionId })
      .andWhere("assignment.teacherUserId = :userId", { userId: actor.id })
      .andWhere("assignment.startsOn <= :date", { date })
      .andWhere("(assignment.endsOn IS NULL OR assignment.endsOn >= :date)", {
        date,
      })
      .getExists();
    if (!assigned)
      throw new ForbiddenException(
        "Only the active class teacher for this section may correct attendance.",
      );
  }

  private async assertCanMarkInTransaction(
    manager: EntityManager,
    sectionId: string,
    date: string,
    actor: AuthenticatedUser,
  ) {
    if (!actor.roles.includes(UserRole.TEACHER))
      throw new ForbiddenException(
        "Only the assigned class teacher may initially mark attendance.",
      );
    const assigned = await manager
      .getRepository(ClassTeacherAssignment)
      .createQueryBuilder("assignment")
      .where("assignment.sectionId = :sectionId", { sectionId })
      .andWhere("assignment.teacherUserId = :userId", { userId: actor.id })
      .andWhere("assignment.startsOn <= :date", { date })
      .andWhere("(assignment.endsOn IS NULL OR assignment.endsOn >= :date)", {
        date,
      })
      .getExists();
    if (!assigned)
      throw new ForbiddenException(
        "Only the active class teacher for this section may mark attendance.",
      );
  }

  private isOfficeRole(actor: AuthenticatedUser) {
    return (
      actor.roles.includes(UserRole.OWNER) ||
      actor.roles.includes(UserRole.PRINCIPAL)
    );
  }

  private assertDate(date: string) {
    const parsed = new Date(`${date}T00:00:00Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== date
    ) {
      throw new ConflictException(
        "Attendance date must be a valid YYYY-MM-DD date.",
      );
    }
    if (date > this.schoolDate()) {
      throw new ConflictException("Future attendance dates are not allowed.");
    }
  }

  private schoolDate() {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const values = Object.fromEntries(
      parts.map((part) => [part.type, part.value]),
    );
    return `${values.year}-${values.month}-${values.day}`;
  }
}
