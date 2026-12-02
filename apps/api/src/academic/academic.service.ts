import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Permission, UserRole } from "@schoolerp/contracts";
import { In, Like, Repository } from "typeorm";
import { AuditService } from "../audit/services/audit.service";
import { RoleAssignment } from "../auth/entities/role-assignment.entity";
import { AuthenticatedUser } from "../auth/auth.types";
import { User, UserStatus } from "../auth/entities/user.entity";
import {
  AcademicYear,
  AcademicYearStatus,
} from "./entities/academic-year.entity";
import { ClassLevel } from "./entities/class-level.entity";
import { ClassSubject } from "./entities/class-subject.entity";
import { ClassTeacherAssignment } from "./entities/class-teacher-assignment.entity";
import { Section } from "./entities/section.entity";
import { SectionSubject } from "./entities/section-subject.entity";
import { Subject } from "./entities/subject.entity";
import { TeacherAssignment } from "./entities/teacher-assignment.entity";
import { Term } from "./entities/term.entity";
import { Enrollment } from "./entities/enrollment.entity";
import { EnrollmentPlacement } from "./entities/enrollment-placement.entity";
import {
  AddSectionSubjectDto,
  CreateAcademicYearDto,
  CreateClassLevelDto,
  CreateClassSubjectDto,
  CreateClassTeacherAssignmentDto,
  EndAssignmentDto,
  CreateSectionDto,
  CreateSubjectDto,
  CreateTeacherAssignmentDto,
  CreateTermDto,
  PageQueryDto,
  SectionQueryDto,
  TeacherAssignmentQueryDto,
  TermQueryDto,
  UpdateAcademicYearDto,
  UpdateClassLevelDto,
  UpdateSectionDto,
  UpdateSubjectDto,
  UpdateTermDto,
} from "./dto/academic.dto";

export interface AuditRequestContext {
  ipAddress: string;
  userAgent?: string;
  correlationId?: string;
}

export interface PageResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalCapacity?: number;
}

@Injectable()
export class AcademicService {
  constructor(
    @InjectRepository(AcademicYear)
    private readonly years: Repository<AcademicYear>,
    @InjectRepository(Term)
    private readonly terms: Repository<Term>,
    @InjectRepository(ClassLevel)
    private readonly classLevels: Repository<ClassLevel>,
    @InjectRepository(Section)
    private readonly sections: Repository<Section>,
    @InjectRepository(Subject)
    private readonly subjects: Repository<Subject>,
    @InjectRepository(ClassSubject)
    private readonly classSubjects: Repository<ClassSubject>,
    @InjectRepository(SectionSubject)
    private readonly sectionSubjects: Repository<SectionSubject>,
    @InjectRepository(TeacherAssignment)
    private readonly teacherAssignments: Repository<TeacherAssignment>,
    @InjectRepository(ClassTeacherAssignment)
    private readonly classTeacherAssignments: Repository<ClassTeacherAssignment>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(RoleAssignment)
    private readonly roleAssignments: Repository<RoleAssignment>,
    @InjectRepository(Enrollment)
    private readonly enrollments: Repository<Enrollment>,
    @InjectRepository(EnrollmentPlacement)
    private readonly enrollmentPlacements: Repository<EnrollmentPlacement>,
    private readonly audit: AuditService,
  ) {}

  async enrollmentSummary(
    academicYearId: string,
    actor: AuthenticatedUser,
  ): Promise<{
    academicYear: Pick<AcademicYear, "id" | "name" | "startsOn" | "endsOn">;
    totals: Record<string, number>;
    sections: Array<Record<string, string | number | null>>;
  }> {
    const reportingRoles = new Set<UserRole>([
      UserRole.OWNER,
      UserRole.PRINCIPAL,
      UserRole.ADMIN,
    ]);
    if (!actor.roles.some((role) => reportingRoles.has(role))) {
      throw new ForbiddenException("You cannot access academic reports.");
    }

    const academicYear = await this.years.findOneBy({ id: academicYearId });
    if (!academicYear)
      throw new NotFoundException("Academic year was not found.");

    const rows = await this.enrollments
      .createQueryBuilder("enrollment")
      .innerJoin("enrollment.student", "student")
      .leftJoin(
        "enrollment.placements",
        "placement",
        `NOT EXISTS (
          SELECT 1 FROM "enrollment_placements" later_placement
          WHERE later_placement."enrollmentId" = enrollment."id"
            AND later_placement."startsOn" > placement."startsOn"
        )`,
      )
      .leftJoin("placement.section", "section")
      .leftJoin("section.classLevel", "classLevel")
      .select("classLevel.name", "className")
      .addSelect("section.name", "sectionName")
      .addSelect("COUNT(DISTINCT student.id)", "totalCount")
      .addSelect(
        "COUNT(DISTINCT student.id) FILTER (WHERE enrollment.status = 'ENROLLED')",
        "enrolledCount",
      )
      .addSelect(
        "COUNT(DISTINCT student.id) FILTER (WHERE enrollment.status = 'COMPLETED')",
        "completedCount",
      )
      .addSelect(
        "COUNT(DISTINCT student.id) FILTER (WHERE enrollment.status = 'WITHDRAWN')",
        "withdrawnCount",
      )
      .addSelect(
        "COUNT(DISTINCT student.id) FILTER (WHERE enrollment.status = 'TRANSFERRED')",
        "transferredCount",
      )
      .addSelect(
        "COUNT(DISTINCT student.id) FILTER (WHERE student.status = 'ARCHIVED')",
        "archivedCount",
      )
      .where("enrollment.academicYearId = :academicYearId", {
        academicYearId,
      })
      .groupBy("classLevel.sortOrder")
      .addGroupBy("classLevel.name")
      .addGroupBy("section.code")
      .addGroupBy("section.name")
      .orderBy("classLevel.sortOrder", "ASC", "NULLS LAST")
      .addOrderBy("classLevel.name", "ASC", "NULLS LAST")
      .addOrderBy("section.code", "ASC", "NULLS LAST")
      .getRawMany<{
        className: string | null;
        sectionName: string | null;
        totalCount: string;
        enrolledCount: string;
        completedCount: string;
        withdrawnCount: string;
        transferredCount: string;
        archivedCount: string;
      }>();

    const sections = rows.map((row) => ({
      className: row.className,
      sectionName: row.sectionName,
      totalCount: Number(row.totalCount),
      enrolledCount: Number(row.enrolledCount),
      completedCount: Number(row.completedCount),
      withdrawnCount: Number(row.withdrawnCount),
      transferredCount: Number(row.transferredCount),
      archivedCount: Number(row.archivedCount),
    }));
    const totals = sections.reduce(
      (result, row) => {
        for (const key of Object.keys(result) as Array<keyof typeof result>) {
          result[key] += row[key];
        }
        return result;
      },
      {
        totalCount: 0,
        enrolledCount: 0,
        completedCount: 0,
        withdrawnCount: 0,
        transferredCount: 0,
        archivedCount: 0,
      },
    );

    return {
      academicYear: {
        id: academicYear.id,
        name: academicYear.name,
        startsOn: academicYear.startsOn,
        endsOn: academicYear.endsOn,
      },
      totals,
      sections,
    };
  }

  async deleteRecord(
    kind:
      | "year"
      | "term"
      | "class-level"
      | "section"
      | "subject"
      | "class-subject"
      | "section-subject"
      | "teacher-assignment"
      | "class-teacher-assignment",
    id: string,
    actor: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<{ deleted: true }> {
    const metadata: Record<
      typeof kind,
      { repository: Repository<{ id: string }>; entity: string; action: string }
    > = {
      year: {
        repository: this.years,
        entity: "academic_year",
        action: "academic.year.deleted",
      },
      term: {
        repository: this.terms,
        entity: "term",
        action: "academic.term.deleted",
      },
      "class-level": {
        repository: this.classLevels,
        entity: "class_level",
        action: "academic.class_level.deleted",
      },
      section: {
        repository: this.sections,
        entity: "section",
        action: "academic.section.deleted",
      },
      subject: {
        repository: this.subjects,
        entity: "subject",
        action: "academic.subject.deleted",
      },
      "class-subject": {
        repository: this.classSubjects,
        entity: "class_subject",
        action: "academic.class_subject.deleted",
      },
      "section-subject": {
        repository: this.sectionSubjects,
        entity: "section_subject",
        action: "academic.section_subject.deleted",
      },
      "teacher-assignment": {
        repository: this.teacherAssignments,
        entity: "teacher_assignment",
        action: "academic.teacher_assignment.deleted",
      },
      "class-teacher-assignment": {
        repository: this.classTeacherAssignments,
        entity: "class_teacher_assignment",
        action: "academic.class_teacher_assignment.deleted",
      },
    };
    const { repository, entity, action } = metadata[kind];
    const record = await repository.findOneBy({ id } as never);
    if (!record) throw new NotFoundException("Academic record was not found.");
    if (
      kind === "year" &&
      (record as AcademicYear).status === AcademicYearStatus.ACTIVE
    ) {
      throw new ConflictException(
        "Close the active academic year before deleting it.",
      );
    }
    const refs: string[] = [];
    const label = (value: { code?: string; name?: string; id?: string }) =>
      value.code || value.name || value.id || id;
    if (kind === "year") {
      const [terms, sections, curricula, enrollments] = await Promise.all([
        this.terms.find({ where: { academicYearId: id } }),
        this.sections.find({ where: { academicYearId: id } }),
        this.classSubjects.find({
          where: { academicYearId: id },
          relations: { classLevel: true, subject: true },
        }),
        this.enrollments.find({
          where: { academicYearId: id },
          relations: { student: true },
        }),
      ]);
      refs.push(
        ...terms.map((item) => `term "${label(item)}"`),
        ...sections.map((item) => `section "${label(item)}"`),
        ...curricula.map(
          (item) =>
            `curriculum entry "${item.classLevel.name} / ${item.subject.name}"`,
        ),
        ...enrollments.map(
          (item) =>
            `student enrollment "${item.student.firstName} ${item.student.lastName}"`,
        ),
      );
    } else if (kind === "term") {
      // Terms have no academic records that reference them.
    } else if (kind === "class-level") {
      const [sections, curricula] = await Promise.all([
        this.sections.find({ where: { classLevelId: id } }),
        this.classSubjects.find({
          where: { classLevelId: id },
          relations: { academicYear: true, subject: true },
        }),
      ]);
      refs.push(
        ...sections.map((item) => `section "${label(item)}"`),
        ...curricula.map(
          (item) =>
            `curriculum entry "${item.academicYear.name} / ${item.subject.name}"`,
        ),
      );
    } else if (kind === "section") {
      const [offerings, classTeachers, placements] = await Promise.all([
        this.sectionSubjects.find({
          where: { sectionId: id },
          relations: { classSubject: { subject: true } },
        }),
        this.classTeacherAssignments.find({
          where: { sectionId: id },
          relations: { teacher: true },
        }),
        this.enrollmentPlacements.find({
          where: { sectionId: id },
          relations: { enrollment: { student: true } },
        }),
      ]);
      refs.push(
        ...offerings.map(
          (item) => `section subject "${item.classSubject.subject.name}"`,
        ),
        ...classTeachers.map(
          (item) =>
            `class teacher assignment "${item.teacher.displayName || item.teacher.email}"`,
        ),
        ...placements.map(
          (item) =>
            `student placement "${item.enrollment.student.firstName} ${item.enrollment.student.lastName}"`,
        ),
      );
    } else if (kind === "subject") {
      const curricula = await this.classSubjects.find({
        where: { subjectId: id },
        relations: { academicYear: true, classLevel: true },
      });
      refs.push(
        ...curricula.map(
          (item) =>
            `curriculum entry "${item.academicYear.name} / ${item.classLevel.name}"`,
        ),
      );
    } else if (kind === "class-subject") {
      const offerings = await this.sectionSubjects.find({
        where: { classSubjectId: id },
        relations: { section: true, classSubject: { subject: true } },
      });
      refs.push(
        ...offerings.map(
          (item) =>
            `section subject "${item.classSubject.subject.name}" in section "${item.section.name}"`,
        ),
      );
    } else if (kind === "section-subject") {
      const assignments = await this.teacherAssignments.find({
        where: { sectionSubjectId: id },
        relations: {
          teacher: true,
          sectionSubject: { classSubject: { subject: true }, section: true },
        },
      });
      refs.push(
        ...assignments.map(
          (item) =>
            `teacher assignment "${item.teacher.displayName || item.teacher.email}" for ${item.sectionSubject.classSubject.subject.name} in ${item.sectionSubject.section.name}`,
        ),
      );
    }
    if (refs.length) {
      const targetType: Record<typeof kind, string> = {
        year: "academic year",
        term: "term",
        "class-level": "class level",
        section: "section",
        subject: "subject",
        "class-subject": "curriculum entry",
        "section-subject": "section subject",
        "teacher-assignment": "teacher assignment",
        "class-teacher-assignment": "class teacher assignment",
      };
      throw new ConflictException(
        `Cannot delete ${targetType[kind]} "${label(record)}". It is referenced by: ${refs.slice(0, 8).join("; ")}${refs.length > 8 ? `; and ${refs.length - 8} more record(s)` : ""}. Delete those records first.`,
      );
    }
    try {
      await repository.remove(record);
    } catch (error) {
      const code = (error as { driverError?: { code?: string } })?.driverError
        ?.code;
      if (code === "23503")
        throw new ConflictException(
          "This record is still in use. Remove its dependent records first.",
        );
      throw error;
    }
    await this.record(actor, context, action, entity, id);
    return { deleted: true };
  }

  async listAcademicYears(
    query: PageQueryDto,
  ): Promise<PageResult<AcademicYear>> {
    const [items, total] = await this.years.findAndCount({
      order: { startsOn: "DESC", code: "ASC" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    });
    return this.page(items, query, total);
  }

  async createAcademicYear(
    input: CreateAcademicYearDto,
    actor: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<AcademicYear> {
    this.assertDateRange(input.startsOn, input.endsOn);
    const entity = this.years.create({
      ...input,
      code: await this.generateCode(
        "AY",
        input.startsOn.slice(0, 4),
        this.years,
      ),
      name: this.requiredText(input.name, "Academic year name"),
      status: AcademicYearStatus.PLANNED,
    });
    const saved = await this.saveUnique(this.years, entity);
    await this.record(
      actor,
      context,
      "academic.year.created",
      "academic_year",
      saved.id,
    );
    return saved;
  }

  async updateAcademicYear(
    id: string,
    input: UpdateAcademicYearDto,
    actor: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<AcademicYear> {
    this.assertHasChanges(input);
    const entity = await this.require(this.years, id, "Academic year");
    if (entity.status === AcademicYearStatus.CLOSED) {
      throw new ConflictException("A closed academic year cannot be edited.");
    }
    Object.assign(entity, this.cleanYearUpdate(input));
    this.assertDateRange(entity.startsOn, entity.endsOn);
    const saved = await this.saveUnique(this.years, entity);
    await this.record(
      actor,
      context,
      "academic.year.updated",
      "academic_year",
      id,
      {
        changedFields: Object.keys(input),
      },
    );
    return saved;
  }

  async activateAcademicYear(
    id: string,
    actor: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<AcademicYear> {
    const entity = await this.require(this.years, id, "Academic year");
    if (entity.status !== AcademicYearStatus.PLANNED) {
      throw new ConflictException(
        "Only a planned academic year can be activated.",
      );
    }
    const activeYear = await this.years.findOneBy({
      status: AcademicYearStatus.ACTIVE,
    });
    if (activeYear) {
      throw new ConflictException(
        "Close the current academic year before activating another year.",
      );
    }
    entity.status = AcademicYearStatus.ACTIVE;
    const saved = await this.saveUnique(this.years, entity);
    await this.record(
      actor,
      context,
      "academic.year.activated",
      "academic_year",
      id,
    );
    return saved;
  }

  async closeAcademicYear(
    id: string,
    actor: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<AcademicYear> {
    const entity = await this.require(this.years, id, "Academic year");
    if (entity.status !== AcademicYearStatus.ACTIVE) {
      throw new ConflictException(
        "Only an active academic year can be closed.",
      );
    }
    entity.status = AcademicYearStatus.CLOSED;
    const saved = await this.years.save(entity);
    await this.record(
      actor,
      context,
      "academic.year.closed",
      "academic_year",
      id,
    );
    return saved;
  }

  async listTerms(query: TermQueryDto): Promise<PageResult<Term>> {
    await this.require(this.years, query.academicYearId, "Academic year");
    const [items, total] = await this.terms.findAndCount({
      where: { academicYearId: query.academicYearId },
      order: { sequence: "ASC" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    });
    return this.page(items, query, total);
  }

  async createTerm(
    input: CreateTermDto,
    actor: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<Term> {
    const year = await this.require(
      this.years,
      input.academicYearId,
      "Academic year",
    );
    this.assertYearEditable(year);
    this.assertDateRange(input.startsOn, input.endsOn);
    this.assertDateWithin(input.startsOn, input.endsOn, year);
    const saved = await this.saveUnique(
      this.terms,
      this.terms.create({
        ...input,
        code: await this.generateCode(
          "TERM",
          year.startsOn.slice(0, 4),
          this.terms,
        ),
        name: this.requiredText(input.name, "Term name"),
      }),
    );
    await this.record(
      actor,
      context,
      "academic.term.created",
      "term",
      saved.id,
    );
    return saved;
  }

  async updateTerm(
    id: string,
    input: UpdateTermDto,
    actor: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<Term> {
    this.assertHasChanges(input);
    const entity = await this.require(this.terms, id, "Term");
    if (
      input.academicYearId &&
      input.academicYearId !== entity.academicYearId
    ) {
      throw new BadRequestException(
        "A term cannot be moved to another academic year.",
      );
    }
    const year = await this.require(
      this.years,
      entity.academicYearId,
      "Academic year",
    );
    this.assertYearEditable(year);
    Object.assign(entity, {
      ...input,
      code:
        input.code === undefined ? entity.code : this.normalizeCode(input.code),
      name:
        input.name === undefined
          ? entity.name
          : this.requiredText(input.name, "Term name"),
    });
    this.assertDateRange(entity.startsOn, entity.endsOn);
    this.assertDateWithin(entity.startsOn, entity.endsOn, year);
    const saved = await this.saveUnique(this.terms, entity);
    await this.record(actor, context, "academic.term.updated", "term", id, {
      changedFields: Object.keys(input),
    });
    return saved;
  }

  async listClassLevels(
    query: PageQueryDto,
  ): Promise<
    PageResult<
      ClassLevel & { academicYearScope: string[]; termScope: string[] }
    >
  > {
    const [items, total] = await this.classLevels.findAndCount({
      order: { sortOrder: "ASC", code: "ASC" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    });
    const classLevelIds = items.map((item) => item.id);
    const sections = classLevelIds.length
      ? await this.sections.find({
          where: { classLevelId: In(classLevelIds) },
          relations: { academicYear: true },
        })
      : [];
    const years = new Map(
      sections.map((section) => [section.academicYearId, section.academicYear]),
    );
    const terms = years.size
      ? await this.terms.find({
          where: { academicYearId: In([...years.keys()]) },
          order: { sequence: "ASC" },
        })
      : [];
    const enriched = items.map((item) => {
      const yearIds = new Set(
        sections
          .filter((section) => section.classLevelId === item.id)
          .map((section) => section.academicYearId),
      );
      return {
        ...item,
        academicYearScope: [...yearIds]
          .map((id) => years.get(id)?.name ?? "")
          .filter(Boolean),
        termScope: terms
          .filter((term) => yearIds.has(term.academicYearId))
          .map(
            (term) => `${years.get(term.academicYearId)?.name}: ${term.name}`,
          ),
      };
    });
    return this.page(enriched, query, total);
  }

  async createClassLevel(
    input: CreateClassLevelDto,
    actor: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<ClassLevel> {
    const saved = await this.saveUnique(
      this.classLevels,
      this.classLevels.create({
        ...input,
        code: await this.generateCode(
          "CLASS",
          String(new Date().getUTCFullYear()),
          this.classLevels,
        ),
        name: this.requiredText(input.name, "Class level name"),
        isActive: input.isActive ?? true,
      }),
    );
    await this.record(
      actor,
      context,
      "academic.class_level.created",
      "class_level",
      saved.id,
    );
    return saved;
  }

  async updateClassLevel(
    id: string,
    input: UpdateClassLevelDto,
    actor: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<ClassLevel> {
    this.assertHasChanges(input);
    const entity = await this.require(this.classLevels, id, "Class level");
    Object.assign(entity, {
      ...input,
      code:
        input.code === undefined ? entity.code : this.normalizeCode(input.code),
      name:
        input.name === undefined
          ? entity.name
          : this.requiredText(input.name, "Class level name"),
    });
    const saved = await this.saveUnique(this.classLevels, entity);
    await this.record(
      actor,
      context,
      "academic.class_level.updated",
      "class_level",
      id,
      {
        changedFields: Object.keys(input),
      },
    );
    return saved;
  }

  async listSections(query: SectionQueryDto): Promise<PageResult<Section>> {
    const filtered = this.sections
      .createQueryBuilder("section")
      .leftJoinAndSelect("section.classLevel", "classLevel")
      .leftJoinAndSelect("section.academicYear", "academicYear")
      .where("1=1");
    if (query.academicYearId)
      filtered.andWhere("section.academicYearId = :academicYearId", {
        academicYearId: query.academicYearId,
      });
    if (query.classLevelId)
      filtered.andWhere("section.classLevelId = :classLevelId", {
        classLevelId: query.classLevelId,
      });
    const [items, total] = await filtered
      .clone()
      .orderBy(
        query.sortBy === "capacity"
          ? "section.capacity"
          : query.sortBy === "class"
            ? "classLevel.sortOrder"
            : "section.academicYearId",
        query.sortBy ? (query.sortDirection ?? "ASC") : "DESC",
        query.sortBy === "capacity" ? "NULLS LAST" : undefined,
      )
      .addOrderBy("classLevel.sortOrder", "ASC")
      .addOrderBy("section.code", "ASC")
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize)
      .getManyAndCount();
    const aggregateQuery = this.sections
      .createQueryBuilder("section")
      .select("COALESCE(SUM(section.capacity), 0)", "totalCapacity")
      .where("1=1");
    if (query.academicYearId)
      aggregateQuery.andWhere("section.academicYearId = :academicYearId", {
        academicYearId: query.academicYearId,
      });
    if (query.classLevelId)
      aggregateQuery.andWhere("section.classLevelId = :classLevelId", {
        classLevelId: query.classLevelId,
      });
    const aggregate = await aggregateQuery.getRawOne<{
      totalCapacity: string;
    }>();
    return {
      ...this.page(items, query, total),
      totalCapacity: Number(aggregate?.totalCapacity ?? 0),
    };
  }

  async createSection(
    input: CreateSectionDto,
    actor: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<Section> {
    const year = await this.require(
      this.years,
      input.academicYearId,
      "Academic year",
    );
    this.assertYearEditable(year);
    const classLevel = await this.require(
      this.classLevels,
      input.classLevelId,
      "Class level",
    );
    if (!classLevel.isActive)
      throw new ConflictException("The class level is inactive.");
    const saved = await this.saveUnique(
      this.sections,
      this.sections.create({
        ...input,
        code: await this.generateCode(
          "SEC",
          year.startsOn.slice(0, 4),
          this.sections,
        ),
        name: this.requiredText(input.name, "Section name"),
        capacity: input.capacity ?? null,
        isActive: true,
      }),
    );
    await this.record(
      actor,
      context,
      "academic.section.created",
      "section",
      saved.id,
    );
    return saved;
  }

  async updateSection(
    id: string,
    input: UpdateSectionDto,
    actor: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<Section> {
    this.assertHasChanges(input);
    const entity = await this.require(this.sections, id, "Section");
    const year = await this.require(
      this.years,
      entity.academicYearId,
      "Academic year",
    );
    this.assertYearEditable(year);
    if (
      (input.academicYearId &&
        input.academicYearId !== entity.academicYearId) ||
      (input.classLevelId && input.classLevelId !== entity.classLevelId)
    ) {
      throw new BadRequestException(
        "A section cannot be moved to another academic year or class level.",
      );
    }
    Object.assign(entity, {
      code:
        input.code === undefined ? entity.code : this.normalizeCode(input.code),
      name:
        input.name === undefined
          ? entity.name
          : this.requiredText(input.name, "Section name"),
      capacity: input.capacity === undefined ? entity.capacity : input.capacity,
      isActive: input.isActive ?? entity.isActive,
    });
    const saved = await this.saveUnique(this.sections, entity);
    await this.record(
      actor,
      context,
      "academic.section.updated",
      "section",
      id,
      {
        changedFields: Object.keys(input),
      },
    );
    return saved;
  }

  async listSubjects(query: PageQueryDto): Promise<PageResult<Subject>> {
    const [items, total] = await this.subjects.findAndCount({
      order: { code: "ASC" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    });
    return this.page(items, query, total);
  }

  async createSubject(
    input: CreateSubjectDto,
    actor: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<Subject> {
    const saved = await this.saveUnique(
      this.subjects,
      this.subjects.create({
        ...input,
        code: await this.generateCode(
          "SUB",
          String(new Date().getUTCFullYear()),
          this.subjects,
        ),
        name: this.requiredText(input.name, "Subject name"),
        isActive: input.isActive ?? true,
      }),
    );
    await this.record(
      actor,
      context,
      "academic.subject.created",
      "subject",
      saved.id,
    );
    return saved;
  }

  async updateSubject(
    id: string,
    input: UpdateSubjectDto,
    actor: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<Subject> {
    this.assertHasChanges(input);
    const entity = await this.require(this.subjects, id, "Subject");
    Object.assign(entity, {
      ...input,
      code:
        input.code === undefined ? entity.code : this.normalizeCode(input.code),
      name:
        input.name === undefined
          ? entity.name
          : this.requiredText(input.name, "Subject name"),
    });
    const saved = await this.saveUnique(this.subjects, entity);
    await this.record(
      actor,
      context,
      "academic.subject.updated",
      "subject",
      id,
      {
        changedFields: Object.keys(input),
      },
    );
    return saved;
  }

  async listClassSubjects(
    academicYearId: string,
    classLevelId: string,
  ): Promise<ClassSubject[]> {
    await this.require(this.years, academicYearId, "Academic year");
    await this.require(this.classLevels, classLevelId, "Class level");
    return this.classSubjects.find({
      where: { academicYearId, classLevelId },
      relations: { subject: true },
      order: { sequence: "ASC", subjectId: "ASC" },
    });
  }

  async addClassSubject(
    academicYearId: string,
    classLevelId: string,
    input: CreateClassSubjectDto,
    actor: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<ClassSubject> {
    const year = await this.require(
      this.years,
      academicYearId,
      "Academic year",
    );
    this.assertYearEditable(year);
    const classLevel = await this.require(
      this.classLevels,
      classLevelId,
      "Class level",
    );
    if (!classLevel.isActive)
      throw new ConflictException("The class level is inactive.");
    const subject = await this.require(
      this.subjects,
      input.subjectId,
      "Subject",
    );
    if (!subject.isActive)
      throw new ConflictException("The subject is inactive.");
    const saved = await this.saveUnique(
      this.classSubjects,
      this.classSubjects.create({
        code: await this.generateCode(
          "CURR",
          year.startsOn.slice(0, 4),
          this.classSubjects,
        ),
        academicYearId,
        classLevelId,
        subjectId: input.subjectId,
        isRequired: input.isRequired ?? true,
        sequence: input.sequence ?? null,
      }),
    );
    await this.record(
      actor,
      context,
      "academic.class_subject.added",
      "class_subject",
      saved.id,
    );
    return this.classSubjects.findOneOrFail({
      where: { id: saved.id },
      relations: { subject: true },
    });
  }

  async listSectionSubjects(sectionId: string): Promise<SectionSubject[]> {
    await this.require(this.sections, sectionId, "Section");
    return this.sectionSubjects.find({
      where: { sectionId },
      relations: { classSubject: { subject: true } },
      order: { classLevelId: "ASC" },
    });
  }

  async addSectionSubject(
    sectionId: string,
    input: AddSectionSubjectDto,
    actor: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<SectionSubject> {
    const section = await this.require(this.sections, sectionId, "Section");
    const year = await this.require(
      this.years,
      section.academicYearId,
      "Academic year",
    );
    this.assertYearEditable(year);
    const curriculum = await this.require(
      this.classSubjects,
      input.classSubjectId,
      "Class subject",
    );
    if (
      curriculum.academicYearId !== section.academicYearId ||
      curriculum.classLevelId !== section.classLevelId
    ) {
      throw new BadRequestException(
        "The subject is not configured for this section's year and class level.",
      );
    }
    const saved = await this.saveUnique(
      this.sectionSubjects,
      this.sectionSubjects.create({
        code: await this.generateCode(
          "SCURR",
          year.startsOn.slice(0, 4),
          this.sectionSubjects,
        ),
        sectionId,
        classSubjectId: curriculum.id,
        academicYearId: section.academicYearId,
        classLevelId: section.classLevelId,
      }),
    );
    await this.record(
      actor,
      context,
      "academic.section_subject.added",
      "section_subject",
      saved.id,
    );
    return this.sectionSubjects.findOneOrFail({
      where: { id: saved.id },
      relations: { classSubject: { subject: true } },
    });
  }

  async listTeacherAssignments(
    query: TeacherAssignmentQueryDto,
    actor: AuthenticatedUser,
  ): Promise<PageResult<TeacherAssignment>> {
    const teacherUserId = this.assignmentTeacherFilter(
      query.teacherUserId,
      actor,
    );
    const qb = this.teacherAssignments
      .createQueryBuilder("assignment")
      .leftJoinAndSelect("assignment.teacher", "teacher")
      .leftJoinAndSelect("assignment.sectionSubject", "sectionSubject")
      .leftJoinAndSelect("sectionSubject.section", "section")
      .leftJoinAndSelect("section.academicYear", "academicYear")
      .leftJoinAndSelect("sectionSubject.classSubject", "classSubject")
      .leftJoinAndSelect("classSubject.subject", "subject")
      .orderBy("assignment.startsOn", "DESC")
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);
    if (teacherUserId)
      qb.andWhere("assignment.teacherUserId = :teacherUserId", {
        teacherUserId,
      });
    if (query.academicYearId) {
      qb.andWhere("section.academicYearId = :academicYearId", {
        academicYearId: query.academicYearId,
      });
    }
    if (!actor.permissions.includes(Permission.ACADEMIC_WRITE)) {
      qb.andWhere("assignment.startsOn <= CURRENT_DATE")
        .andWhere(
          "(assignment.endsOn IS NULL OR assignment.endsOn >= CURRENT_DATE)",
        )
        .andWhere("academicYear.status = :activeStatus", {
          activeStatus: AcademicYearStatus.ACTIVE,
        });
    }
    const [items, total] = await qb.getManyAndCount();
    return this.page(items, query, total);
  }

  async createTeacherAssignment(
    input: CreateTeacherAssignmentDto,
    actor: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<TeacherAssignment> {
    this.assertDateRange(input.startsOn, input.endsOn ?? null);
    const offering = await this.sectionSubjects.findOne({
      where: { id: input.sectionSubjectId },
      relations: { section: true },
    });
    if (!offering)
      throw new NotFoundException("Section subject was not found.");
    const year = await this.require(
      this.years,
      offering.academicYearId,
      "Academic year",
    );
    this.assertYearEditable(year);
    this.assertDateWithin(input.startsOn, input.endsOn ?? input.startsOn, year);
    await this.requireTeacher(input.teacherUserId);
    const saved = await this.saveUnique(
      this.teacherAssignments,
      this.teacherAssignments.create({
        code: await this.generateCode(
          "TASG",
          year.startsOn.slice(0, 4),
          this.teacherAssignments,
        ),
        sectionSubjectId: input.sectionSubjectId,
        teacherUserId: input.teacherUserId,
        startsOn: input.startsOn,
        endsOn: input.endsOn ?? null,
      }),
    );
    await this.record(
      actor,
      context,
      "academic.teacher_assignment.created",
      "teacher_assignment",
      saved.id,
    );
    return saved;
  }

  async endTeacherAssignment(
    id: string,
    input: EndAssignmentDto,
    actor: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<TeacherAssignment> {
    const assignment = await this.teacherAssignments.findOne({
      where: { id },
      relations: { sectionSubject: true },
    });
    if (!assignment) {
      throw new NotFoundException("Teacher assignment was not found.");
    }
    const year = await this.require(
      this.years,
      assignment.sectionSubject.academicYearId,
      "Academic year",
    );
    this.assertYearEditable(year);
    this.assertAssignmentEndDate(input.endsOn, assignment.startsOn, year);
    if (assignment.endsOn) {
      throw new ConflictException("This teacher assignment has already ended.");
    }
    assignment.endsOn = input.endsOn;
    const saved = await this.teacherAssignments.save(assignment);
    await this.record(
      actor,
      context,
      "academic.teacher_assignment.ended",
      "teacher_assignment",
      id,
    );
    return saved;
  }

  async listClassTeacherAssignments(
    query: TeacherAssignmentQueryDto,
    actor: AuthenticatedUser,
  ): Promise<PageResult<ClassTeacherAssignment>> {
    const teacherUserId = this.assignmentTeacherFilter(
      query.teacherUserId,
      actor,
    );
    const qb = this.classTeacherAssignments
      .createQueryBuilder("assignment")
      .leftJoinAndSelect("assignment.teacher", "teacher")
      .leftJoinAndSelect("assignment.section", "section")
      .leftJoinAndSelect("section.academicYear", "academicYear")
      .orderBy("assignment.startsOn", "DESC")
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);
    if (teacherUserId)
      qb.andWhere("assignment.teacherUserId = :teacherUserId", {
        teacherUserId,
      });
    if (query.academicYearId) {
      qb.andWhere("section.academicYearId = :academicYearId", {
        academicYearId: query.academicYearId,
      });
    }
    if (!actor.permissions.includes(Permission.ACADEMIC_WRITE)) {
      qb.andWhere("assignment.startsOn <= CURRENT_DATE")
        .andWhere(
          "(assignment.endsOn IS NULL OR assignment.endsOn >= CURRENT_DATE)",
        )
        .andWhere("academicYear.status = :activeStatus", {
          activeStatus: AcademicYearStatus.ACTIVE,
        });
    }
    const [items, total] = await qb.getManyAndCount();
    return this.page(items, query, total);
  }

  async createClassTeacherAssignment(
    input: CreateClassTeacherAssignmentDto,
    actor: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<ClassTeacherAssignment> {
    this.assertDateRange(input.startsOn, input.endsOn ?? null);
    const section = await this.require(
      this.sections,
      input.sectionId,
      "Section",
    );
    const year = await this.require(
      this.years,
      section.academicYearId,
      "Academic year",
    );
    this.assertYearEditable(year);
    this.assertDateWithin(input.startsOn, input.endsOn ?? input.startsOn, year);
    await this.requireTeacher(input.teacherUserId);
    const saved = await this.saveUnique(
      this.classTeacherAssignments,
      this.classTeacherAssignments.create({
        code: await this.generateCode(
          "CTASG",
          year.startsOn.slice(0, 4),
          this.classTeacherAssignments,
        ),
        sectionId: input.sectionId,
        teacherUserId: input.teacherUserId,
        startsOn: input.startsOn,
        endsOn: input.endsOn ?? null,
        reason: input.reason?.trim() || null,
      }),
    );
    await this.record(
      actor,
      context,
      "academic.class_teacher_assignment.created",
      "class_teacher_assignment",
      saved.id,
    );
    return saved;
  }

  async endClassTeacherAssignment(
    id: string,
    input: EndAssignmentDto,
    actor: AuthenticatedUser,
    context: AuditRequestContext,
  ): Promise<ClassTeacherAssignment> {
    const assignment = await this.classTeacherAssignments.findOne({
      where: { id },
      relations: { section: true },
    });
    if (!assignment) {
      throw new NotFoundException("Class-teacher assignment was not found.");
    }
    const year = await this.require(
      this.years,
      assignment.section.academicYearId,
      "Academic year",
    );
    this.assertYearEditable(year);
    this.assertAssignmentEndDate(input.endsOn, assignment.startsOn, year);
    if (assignment.endsOn) {
      throw new ConflictException(
        "This class-teacher assignment has already ended.",
      );
    }
    assignment.endsOn = input.endsOn;
    const saved = await this.classTeacherAssignments.save(assignment);
    await this.record(
      actor,
      context,
      "academic.class_teacher_assignment.ended",
      "class_teacher_assignment",
      id,
    );
    return saved;
  }

  private assignmentTeacherFilter(
    requestedTeacherId: string | undefined,
    actor: AuthenticatedUser,
  ): string | undefined {
    const canReadAll = actor.permissions.includes(Permission.ACADEMIC_WRITE);
    if (requestedTeacherId && !canReadAll && requestedTeacherId !== actor.id) {
      throw new ForbiddenException(
        "You may only view your own teaching assignments.",
      );
    }
    return canReadAll ? requestedTeacherId : actor.id;
  }

  private async requireTeacher(userId: string): Promise<User> {
    const user = await this.users.findOneBy({ id: userId });
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new BadRequestException(
        "The selected teacher account is not active.",
      );
    }
    const hasTeacherRole = await this.roleAssignments.exist({
      where: { userId, role: UserRole.TEACHER },
    });
    if (!hasTeacherRole) {
      throw new BadRequestException(
        "The selected account does not have the teacher role.",
      );
    }
    return user;
  }

  private cleanYearUpdate(input: UpdateAcademicYearDto): Partial<AcademicYear> {
    return {
      ...input,
      code:
        input.code === undefined ? undefined : this.normalizeCode(input.code),
      name:
        input.name === undefined
          ? undefined
          : this.requiredText(input.name, "Academic year name"),
    };
  }

  private assertYearEditable(year: AcademicYear): void {
    if (year.status === AcademicYearStatus.CLOSED) {
      throw new ConflictException("A closed academic year cannot be changed.");
    }
  }

  private assertDateRange(
    startsOn: string,
    endsOn: string | null | undefined,
  ): void {
    if (endsOn && endsOn < startsOn) {
      throw new BadRequestException(
        "The end date must be on or after the start date.",
      );
    }
  }

  private assertDateWithin(
    startsOn: string,
    endsOn: string | null | undefined,
    year: AcademicYear,
  ): void {
    const finalDate = endsOn ?? startsOn;
    if (startsOn < year.startsOn || finalDate > year.endsOn) {
      throw new BadRequestException(
        "Dates must fall within the academic year.",
      );
    }
  }

  private assertAssignmentEndDate(
    endsOn: string,
    startsOn: string,
    year: AcademicYear,
  ): void {
    if (endsOn < startsOn || endsOn < year.startsOn || endsOn > year.endsOn) {
      throw new BadRequestException(
        "The assignment end date must fall within its academic year and not precede its start date.",
      );
    }
  }

  private normalizeCode(value: string): string {
    return this.requiredText(value, "Code").toUpperCase();
  }

  private async generateCode<T extends { code: string }>(
    prefix: string,
    year: string,
    repository: Repository<T>,
  ): Promise<string> {
    const pattern = `${prefix}-${year}-%`;
    const existing = await repository
      .createQueryBuilder("record")
      .select("record.code", "code")
      .where("record.code LIKE :pattern", { pattern })
      .getRawMany<{ code: string }>();
    const highest = existing.reduce((max, item) => {
      const sequence = Number(item.code.slice(item.code.lastIndexOf("-") + 1));
      return Number.isFinite(sequence) ? Math.max(max, sequence) : max;
    }, 0);
    return `${prefix}-${year}-${String(highest + 1).padStart(3, "0")}`;
  }

  private requiredText(value: string, label: string): string {
    const normalized = value.trim();
    if (!normalized) throw new BadRequestException(`${label} cannot be blank.`);
    return normalized;
  }

  private assertHasChanges(input: object): void {
    if (Object.keys(input).length === 0) {
      throw new BadRequestException("Provide at least one field to update.");
    }
  }

  private page<T>(
    items: T[],
    query: PageQueryDto,
    total: number,
  ): PageResult<T> {
    return { items, page: query.page, pageSize: query.pageSize, total };
  }

  private async require<T extends { id: string }>(
    repository: Repository<T>,
    id: string,
    name: string,
  ): Promise<T> {
    const entity = await repository.findOneBy({ id } as never);
    if (!entity) throw new NotFoundException(`${name} was not found.`);
    return entity;
  }

  private async saveUnique<T extends object>(
    repository: Repository<T>,
    entity: T,
  ): Promise<T> {
    try {
      return await repository.save(entity);
    } catch (error) {
      const code = (error as { driverError?: { code?: string } })?.driverError
        ?.code;
      if (code === "23505" || code === "23P01") {
        throw new ConflictException(
          "The requested academic record conflicts with an existing record.",
        );
      }
      if (code === "23503") {
        throw new BadRequestException(
          "A referenced academic record does not exist.",
        );
      }
      throw error;
    }
  }

  private async record(
    actor: AuthenticatedUser,
    context: AuditRequestContext,
    action: string,
    entityName: string,
    entityId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    await this.audit.recordEvent({
      actorId: actor.id,
      actorRole: actor.roles.join(","),
      action,
      entityName,
      entityId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      correlationId: context.correlationId,
      metadata,
    });
  }
}
