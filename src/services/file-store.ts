import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { config } from "~/lib/config";

function uploadsDir(): string {
  return path.join(config.DATA_DIR, "uploads");
}

export const FileStoreService = {
  /**
   * Write a file buffer to the local store.
   * Returns the relative storage path (within DATA_DIR), SHA-256 checksum, and size.
   */
  write(
    filename: string,
    data: Buffer,
  ): { storagePath: string; sha256: string; sizeBytes: number } {
    const sha256 = crypto.createHash("sha256").update(data).digest("hex");
    const sizeBytes = data.byteLength;

    const ext = path.extname(filename);
    const safeFilename = `${crypto.randomUUID()}${ext}`;
    const storagePath = path.join("uploads", safeFilename);
    const absolutePath = path.join(config.DATA_DIR, storagePath);

    // Ensure the uploads directory exists
    fs.mkdirSync(uploadsDir(), { recursive: true });
    fs.writeFileSync(absolutePath, data);

    return { storagePath, sha256, sizeBytes };
  },

  /**
   * Read a file from the store by its relative storage path.
   */
  read(storagePath: string): Buffer {
    const absolutePath = path.join(config.DATA_DIR, storagePath);
    return fs.readFileSync(absolutePath);
  },

  /**
   * Check if a file with the given checksum already exists on disk
   * by scanning the uploads directory.
   */
  existsByChecksum(sha256: string): boolean {
    const dir = uploadsDir();
    if (!fs.existsSync(dir)) {
      return false;
    }

    const files = fs.readdirSync(dir);
    for (const file of files) {
      const filePath = path.join(dir, file);
      const stat = fs.statSync(filePath);
      if (!stat.isFile()) continue;

      const fileData = fs.readFileSync(filePath);
      const hash = crypto.createHash("sha256").update(fileData).digest("hex");
      if (hash === sha256) {
        return true;
      }
    }

    return false;
  },

  /**
   * Delete a file from the store by its relative storage path.
   */
  delete(storagePath: string): void {
    const absolutePath = path.join(config.DATA_DIR, storagePath);
    if (fs.existsSync(absolutePath)) {
      fs.unlinkSync(absolutePath);
    }
  },
} as const;
