import fs from "node:fs";
import path from "node:path";
import { config } from "./config";

const SUBDIRS = ["uploads", "attachments", "exports"] as const;

/**
 * Ensures the data directory and required subdirectories exist.
 * Safe to call multiple times (mkdir is idempotent with `recursive`).
 */
export function bootstrapDataDir(): void {
  for (const sub of SUBDIRS) {
    fs.mkdirSync(path.join(config.DATA_DIR, sub), { recursive: true });
  }
}

export function getDataDir(): string {
  return config.DATA_DIR;
}

export function getUploadsDir(): string {
  return path.join(config.DATA_DIR, "uploads");
}

export function getAttachmentsDir(): string {
  return path.join(config.DATA_DIR, "attachments");
}

export function getExportsDir(): string {
  return path.join(config.DATA_DIR, "exports");
}
