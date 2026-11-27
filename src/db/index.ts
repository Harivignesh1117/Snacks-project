import { createClient } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

/**
 * libSQL (SQLite-compatible) database.
 * - Locally: a SQLite file, ./data/seat-snacks.db (or DB_FILE).
 * - Hosted (Vercel): a Turso database via TURSO_DATABASE_URL + TURSO_AUTH_TOKEN.
 * - Tests: ":memory:".
 */
export type DB = LibSQLDatabase<typeof schema>;

const MIGRATIONS = path.join(process.cwd(), "drizzle");

export function databaseUrl() {
  if (process.env.TURSO_DATABASE_URL) return process.env.TURSO_DATABASE_URL;
  const file = process.env.DB_FILE ?? path.join(process.cwd(), "data", "seat-snacks.db");
  return `file:${file}`;
}

/** Open a database. Migrations run unless `migrations: false` (Vercel runs them at build time instead). */
export async function createDb(url: string, opts: { authToken?: string; migrations?: boolean } = {}): Promise<DB> {
  const local = url.startsWith("file:");
  if (local) fs.mkdirSync(path.dirname(url.slice("file:".length)), { recursive: true });
  const client = createClient({ url, authToken: opts.authToken });
  if (local || url === ":memory:") {
    await client.execute("PRAGMA foreign_keys = ON");
    if (local) {
      await client.execute("PRAGMA journal_mode = WAL");
      await client.execute("PRAGMA busy_timeout = 5000");
    }
  }
  const db = drizzle(client, { schema });
  if (opts.migrations !== false) await migrate(db, { migrationsFolder: MIGRATIONS });
  return db;
}

const globalForDb = globalThis as unknown as { __seatSnacksDb?: Promise<DB> };

/** Shared handle for the running app (one per server instance). */
export function getDb(): Promise<DB> {
  if (!globalForDb.__seatSnacksDb) {
    globalForDb.__seatSnacksDb = createDb(databaseUrl(), {
      authToken: process.env.TURSO_AUTH_TOKEN,
      // on Vercel the schema is migrated during the build (scripts/migrate.ts)
      migrations: process.env.VERCEL !== "1",
    }).catch((e) => {
      globalForDb.__seatSnacksDb = undefined; // retry on the next request
      throw e;
    });
  }
  return globalForDb.__seatSnacksDb;
}

export { schema };
