import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const guardPath = resolve(process.cwd(), "scripts/migration-revert-guard.cjs");

function runGuard(env: Record<string, string>) {
  return spawnSync(process.execPath, [guardPath], {
    encoding: "utf8",
    env: { PATH: process.env.PATH, ...env },
  });
}

describe("migration revert safety guard", () => {
  const disposableTestDatabase =
    "postgresql://schoolerp:test-only@localhost:5432/schoolerp_m2_test";

  it("always refuses in production, even with the opt-in flag", () => {
    const result = runGuard({
      NODE_ENV: "production",
      ALLOW_DESTRUCTIVE_MIGRATION_REVERT: "true",
      DATABASE_URL: disposableTestDatabase,
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("disabled when NODE_ENV=production");
  });

  it("refuses unless the explicit opt-in is enabled", () => {
    const result = runGuard({
      NODE_ENV: "development",
      DATABASE_URL: disposableTestDatabase,
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "Set ALLOW_DESTRUCTIVE_MIGRATION_REVERT=true",
    );
  });

  it("refuses even with opt-in when the database is not marked disposable", () => {
    const result = runGuard({
      NODE_ENV: "development",
      ALLOW_DESTRUCTIVE_MIGRATION_REVERT: "true",
      DATABASE_URL: "postgresql://schoolerp:test-only@localhost:5432/schoolerp",
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("with 'test' in its name");
  });

  it("refuses remote databases even when their name and opt-in match", () => {
    const result = runGuard({
      NODE_ENV: "development",
      ALLOW_DESTRUCTIVE_MIGRATION_REVERT: "true",
      DATABASE_URL:
        "postgresql://schoolerp:test-only@shared-db.example.test:5432/schoolerp_m2_test",
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("limited to localhost");
  });
});
