import crypto from "node:crypto";

/**
 * Generate a deterministic, truncated SHA-256 fingerprint for dedup.
 *
 * The fingerprint is built from the vendor name (lowercased, trimmed),
 * the ISO date, and the amount in minor units. Two line items with the
 * same vendor + date + amount will always produce the same fingerprint.
 */
export function generateFingerprint(
  vendor: string,
  date: string,
  amountMinor: number,
): string {
  const normalized = [
    vendor.trim().toLowerCase(),
    date.trim(),
    String(amountMinor),
  ].join("|");

  return crypto
    .createHash("sha256")
    .update(normalized)
    .digest("hex")
    .slice(0, 24);
}
