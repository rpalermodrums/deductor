/**
 * Server-side bootstrap: validates config, creates data directories,
 * and logs feature-flag state. Import this module for its side effects
 * before the server starts handling requests.
 */

import { config } from "./config";
import { bootstrapDataDir } from "./data-dir";
import { flags } from "./flags";

export function bootstrap(): void {
  // Config is already validated by module-level Zod parse in config.ts.
  // Ensure local data directories exist.
  bootstrapDataDir();

  console.log(`[bootstrap] DATA_DIR  = ${config.DATA_DIR}`);
  console.log(`[bootstrap] PORT      = ${String(config.PORT)}`);
  console.log(`[bootstrap] flags     = ${JSON.stringify(flags)}`);
}
