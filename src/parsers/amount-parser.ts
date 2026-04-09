/**
 * Utility for extracting dollar amounts from text strings.
 *
 * Returns values in minor units (cents) to avoid floating-point issues.
 */

/**
 * Parse the first dollar-amount pattern found in `text`.
 *
 * Recognises forms like `$412.18`, `412.18`, `$1,234.56`, `1234`.
 * Returns the value in cents, or `null` when no amount is found.
 */
export function parseAmount(text: string): number | null {
  const match = text.match(/\$?\s*([\d,]+\.?\d{0,2})/);
  if (!match?.[1]) return null;

  const raw = match[1].replace(/,/g, "");
  const parsed = parseFloat(raw);
  if (Number.isNaN(parsed)) return null;

  return Math.round(parsed * 100);
}

/**
 * Extract *all* dollar amounts from a block of text.
 * Returns each amount in cents.
 */
export function parseAllAmounts(text: string): readonly number[] {
  const regex = /\$\s*([\d,]+\.\d{2})/g;
  const results: number[] = [];
  for (const m of text.matchAll(regex)) {
    const raw = m[1].replace(/,/g, "");
    const parsed = parseFloat(raw);
    if (!Number.isNaN(parsed)) {
      results.push(Math.round(parsed * 100));
    }
  }
  return results;
}
