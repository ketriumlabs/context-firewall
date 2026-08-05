/** Migration scaffold. There is exactly one version today (1), so the
 * migration map is empty — but the plumbing exists and is tested, because
 * "breaking a user's policy file silently" is the one unforgivable bug
 * this project's versioning policy calls out by name. When version 2
 * ships, add `2: (doc) => ({ ...upgraded })` here; migrate() walks the
 * chain from the file's version up to CURRENT_VERSION.
 */

export class UnknownFutureVersionError extends Error {
  constructor(
    public readonly filePath: string,
    public readonly fileVersion: number,
    public readonly supportedVersion: number,
  ) {
    super(
      `${filePath} is version ${fileVersion}, but this install of context-firewall only ` +
        `understands up to version ${supportedVersion}. Upgrade context-firewall before opening this file.`,
    );
    this.name = "UnknownFutureVersionError";
  }
}

export class MissingVersionError extends Error {
  constructor(public readonly filePath: string) {
    super(`${filePath} has no "version" field — cannot tell what format it's in.`);
    this.name = "MissingVersionError";
  }
}

type Migration = (doc: Record<string, unknown>) => Record<string, unknown>;

/** Keyed by the version a migration upgrades FROM. `migrations[1]` turns a
 * v1 doc into a v2 doc, and so on. Empty today — see module docstring. */
const migrations: Record<number, Migration> = {};

export function migrate(
  filePath: string,
  doc: Record<string, unknown>,
  currentVersion: number,
): Record<string, unknown> {
  const rawVersion = doc.version;
  if (typeof rawVersion !== "number") {
    throw new MissingVersionError(filePath);
  }
  if (rawVersion > currentVersion) {
    throw new UnknownFutureVersionError(filePath, rawVersion, currentVersion);
  }

  let version = rawVersion;
  let migrated = doc;
  while (version < currentVersion) {
    const step = migrations[version];
    if (!step) {
      throw new Error(
        `${filePath}: no migration registered to upgrade from version ${version} to ${version + 1}`,
      );
    }
    migrated = step(migrated);
    version += 1;
  }
  return migrated;
}
