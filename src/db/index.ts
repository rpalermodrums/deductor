import path from "node:path";
import fs from "node:fs";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import { config } from "../lib/config";

let dbInstance: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function getDb(dbPath?: string): ReturnType<typeof drizzle<typeof schema>> {
  if (dbInstance) {
    return dbInstance;
  }

  const resolvedPath = dbPath ?? path.join(config.DATA_DIR, "deduction-finder.db");
  const dir = path.dirname(resolvedPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const sqlite = new Database(resolvedPath);
  sqlite.pragma("journal_mode = WAL");

  dbInstance = drizzle(sqlite, { schema });
  return dbInstance;
}
