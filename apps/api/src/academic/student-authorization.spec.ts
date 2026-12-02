import { Permission, UserRole } from "@schoolerp/contracts";
import { Brackets } from "typeorm";
import { describe, expect, it, vi } from "vitest";
import { AuthenticatedUser } from "../auth/auth.types";
import { StudentService } from "./student.service";

function makeService() {
  const queryBuilder = {
    andWhere: vi.fn().mockReturnThis(),
    setParameter: vi.fn().mockReturnThis(),
    getOne: vi.fn().mockResolvedValue(null),
  };
  const students = { createQueryBuilder: vi.fn(() => queryBuilder) };
  const service = new StudentService(
    students as never,
    undefined as never,
    undefined as never,
    undefined as never,
    undefined as never,
    undefined as never,
    undefined as never,
    undefined as never,
    undefined as never,
  );
  return { service, queryBuilder };
}

function actor(role: UserRole): AuthenticatedUser {
  return {
    id: "22222222-2222-4222-8222-222222222222",
    email: "scope@example.test",
    displayName: "Scope Test",
    sessionId: "33333333-3333-4333-8333-333333333333",
    mustChangePassword: false,
    emailVerified: true,
    roles: [role],
    permissions: [Permission.STUDENT_READ],
  };
}

async function scopeConditions(
  role: UserRole,
): Promise<{ conditions: string[]; parameters: unknown[] }> {
  const { service, queryBuilder } = makeService();
  await service
    .get("44444444-4444-4444-8444-444444444444", actor(role))
    .catch(() => undefined);

  const conditions = queryBuilder.andWhere.mock.calls.map(([condition]) => {
    if (!(condition instanceof Brackets)) return String(condition);
    const nestedConditions: string[] = [];
    condition.whereFactory({
      where: (sql: string) => nestedConditions.push(sql),
      orWhere: (sql: string) => nestedConditions.push(sql),
    } as never);
    return nestedConditions.join("\n");
  });
  return {
    conditions,
    parameters: queryBuilder.setParameter.mock.calls.map((call) => call[0]),
  };
}

describe("student record access scopes", () => {
  it("limits teachers to students in their active teaching assignments", async () => {
    const { conditions, parameters } = await scopeConditions(UserRole.TEACHER);
    const sql = conditions.join("\n");
    expect(sql).toContain('"class_teacher_assignments"');
    expect(sql).toContain('"teacher_assignments"');
    expect(sql).toContain('"academic_years"');
    expect(parameters).toContain("scopeUserId");
  });

  it("limits parents to students with a current guardian link", async () => {
    const { conditions, parameters } = await scopeConditions(UserRole.PARENT);
    const sql = conditions.join("\n");
    expect(sql).toContain('"student_guardians"');
    expect(sql).toContain('sg."endedAt" IS NULL');
    expect(sql).toContain('g."userId" = :scopeUserId');
    expect(parameters).toContain("scopeUserId");
  });

  it("limits students to their own linked student record", async () => {
    const { conditions, parameters } = await scopeConditions(UserRole.STUDENT);
    expect(conditions.join("\n")).toContain('student."userId" = :scopeUserId');
    expect(parameters).toContain("scopeUserId");
  });

  it("denies roles without an explicit student relationship scope", async () => {
    const { conditions } = await scopeConditions(UserRole.ACCOUNTANT);
    expect(conditions).toContain("1 = 0");
  });

  it("allows an explicitly broad school administrator role", async () => {
    const { conditions } = await scopeConditions(UserRole.PRINCIPAL);
    expect(conditions.join("\n")).not.toContain("1 = 0");
    expect(conditions.join("\n")).not.toContain('"student_guardians"');
  });
});
