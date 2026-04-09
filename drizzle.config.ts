import { defineConfig } from "drizzle-kit";
import path from "node:path";
import os from "node:os";

const dbPath = path.join(
  os.homedir(),
  ".deduction-finder",
  "deduction-finder.db",
);

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: dbPath,
  },
});
