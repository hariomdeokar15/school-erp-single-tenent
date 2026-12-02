const { spawnSync } = require("node:child_process");

function getRevertRefusal(env = process.env) {
  if (env.NODE_ENV?.toLowerCase() === "production") {
    return "Migration reverts are disabled when NODE_ENV=production.";
  }

  if (env.ALLOW_DESTRUCTIVE_MIGRATION_REVERT !== "true") {
    return "Set ALLOW_DESTRUCTIVE_MIGRATION_REVERT=true only for a disposable local test database.";
  }

  let databaseUrl;
  try {
    databaseUrl = new URL(env.DATABASE_URL);
  } catch {
    return "A valid DATABASE_URL is required for a migration revert.";
  }

  if (!["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname)) {
    return "Migration reverts are limited to localhost disposable test databases.";
  }

  let databaseName;
  try {
    databaseName = decodeURIComponent(databaseUrl.pathname.slice(1));
  } catch {
    return "DATABASE_URL must contain a valid database name.";
  }

  if (!/(^|[_-])test([_-]|$)/i.test(databaseName)) {
    return "DATABASE_URL must target a disposable database with 'test' in its name.";
  }

  return null;
}

if (require.main === module) {
  const refusal = getRevertRefusal();
  if (refusal) {
    process.stderr.write(`${refusal}\n`);
    process.exitCode = 1;
  } else {
    const cliPath = require.resolve("typeorm/cli-ts-node-commonjs");
    const result = spawnSync(
      process.execPath,
      [cliPath, "migration:revert", "-d", "src/database/data-source.ts"],
      { stdio: "inherit", shell: false },
    );
    if (result.error) {
      process.stderr.write(
        `Could not start TypeORM: ${result.error.message}\n`,
      );
      process.exitCode = 1;
    } else {
      process.exitCode = result.status ?? 1;
    }
  }
}

module.exports = { getRevertRefusal };
