import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

export type DB = BetterSQLite3Database<typeof schema>;

const MIGRATIONS = path.join(process.cwd(), "drizzle");

/** Create a DB handle. `:memory:` is used by tests. Migrations run automatically. */
export function createDb(file: string): DB {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: MIGRATIONS });
  return db;
}

const globalForDb = globalThis as unknown as { __seatSnacksDb?: DB };

export function getDb(): DB {
  if (!globalForDb.__seatSnacksDb) {
    globalForDb.__seatSnacksDb = createDb(process.env.DB_FILE ?? path.join(process.cwd(), "data", "seat-snacks.db"));
  }
  return globalForDb.__seatSnacksDb;
}

export { schema };
