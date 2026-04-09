import type { ParserFn, ParsedLineItem, ParseEnvelope } from "~/parsers/types";
import { registerParser } from "~/parsers/registry";
import { generateFingerprint } from "~/parsers/fingerprint";
import { suggestCategory } from "~/parsers/category-heuristic";
import { parseCsvRows } from "~/parsers/csv-parser";

// ──────────────────────────────────────────────
// Text-based receipt extraction helpers
// ──────────────────────────────────────────────

/** Try to pull a date from free-form text. */
function extractDate(text: string): string | null {
  // ISO: 2025-04-09
  const iso = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (iso) return iso[1] ?? null;

  // MM/DD/YYYY or MM-DD-YYYY
  const mdy = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/);
  if (mdy) {
    const mm = mdy[1] ?? "";
    const dd = mdy[2] ?? "";
    const yyyy = mdy[3] ?? "";
    return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
  }

  // MM/DD/YY
  const mdyShort = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2})\b/);
  if (mdyShort) {
    const mm = mdyShort[1] ?? "";
    const dd = mdyShort[2] ?? "";
    const yy = mdyShort[3] ?? "";
    const century = Number(yy) > 70 ? "19" : "20";
    return `${century}${yy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
  }

  return null;
}

/** Try to pull a total amount from free-form text. */
function extractTotal(text: string): number | null {
  // Match lines that look like "Total: $12.34" or "TOTAL $1,234.56"
  const totalLine = text.match(
    /\b(?:total|grand\s*total|amount\s*due|balance\s*due|charged?)\s*[:=]?\s*\$?([\d,]+\.\d{2})\b/i,
  );
  if (totalLine) {
    const cleaned = (totalLine[1] ?? "").replace(/,/g, "");
    const value = parseFloat(cleaned);
    if (!Number.isNaN(value)) return Math.round(value * 100);
  }

  // Fallback: find the largest dollar amount in the text
  const amounts = [...text.matchAll(/\$\s?([\d,]+\.\d{2})/g)];
  if (amounts.length > 0) {
    const values = amounts
      .map((m) => parseFloat((m[1] ?? "").replace(/,/g, "")))
      .filter((v) => !Number.isNaN(v));
    if (values.length > 0) {
      const max = Math.max(...values);
      return Math.round(max * 100);
    }
  }

  return null;
}

/**
 * Extract the vendor / merchant name.
 * Heuristic: first non-empty line that isn't purely a date or amount.
 */
function extractVendor(lines: readonly string[]): string {
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // Skip lines that are just dates or numbers
    if (/^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/.test(trimmed)) continue;
    if (/^\$?[\d,.]+$/.test(trimmed)) continue;
    if (/^(total|subtotal|tax|tip|date|receipt|invoice)/i.test(trimmed))
      continue;
    return trimmed;
  }
  return "Unknown vendor";
}

// ──────────────────────────────────────────────
// Attempt structured CSV receipt parse
// ──────────────────────────────────────────────

/**
 * If the receipt happens to be a simple CSV with recognisable columns
 * (e.g., a single-line export from a POS), parse it structurally.
 * Returns null when the text does not look like a columnar CSV receipt.
 */
function tryCsvReceipt(
  text: string,
  docId: string,
  docKind: string,
  docLabel: string,
): ParseEnvelope | null {
  const rows = parseCsvRows(text);
  if (rows.length < 2) return null;

  const header = rows[0];
  if (!header) return null;
  const lowerHeader = header.map((h) => h.toLowerCase().trim());

  const dateIdx = lowerHeader.findIndex((h) =>
    ["date", "transaction date", "trans date"].includes(h),
  );
  const descIdx = lowerHeader.findIndex((h) =>
    ["description", "merchant", "vendor", "payee", "name", "memo"].includes(h),
  );
  const amountIdx = lowerHeader.findIndex((h) =>
    ["amount", "total", "charge"].includes(h),
  );

  // Need at least description + amount
  if (descIdx < 0 || amountIdx < 0) return null;

  const lineItems: ParsedLineItem[] = [];
  const warnings: string[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row) continue;
    const vendor = row[descIdx]?.trim() ?? "Unknown";
    const rawAmount = row[amountIdx]?.trim() ?? "";
    const rawDate = dateIdx >= 0 ? (row[dateIdx]?.trim() ?? "") : "";

    const cleaned = rawAmount.replace(/[^0-9.\-()]/g, "");
    const isNeg =
      rawAmount.startsWith("-") ||
      rawAmount.startsWith("(") ||
      rawAmount.endsWith("-");
    const value = parseFloat(cleaned.replace(/[()]/g, ""));
    if (Number.isNaN(value)) {
      warnings.push(`Row ${i + 1}: could not parse amount "${rawAmount}"`);
      continue;
    }
    const amountMinor = Math.round(value * 100) * (isNeg ? -1 : 1);

    const date = rawDate ? normalizeSimpleDate(rawDate) : null;
    const dateStr = date ?? new Date().toISOString().slice(0, 10);

    if (!date) {
      warnings.push(`Row ${i + 1}: could not parse date, using today`);
    }

    const category = suggestCategory(vendor, vendor);
    const fingerprint = generateFingerprint(vendor, dateStr, amountMinor);

    lineItems.push({
      title: vendor,
      vendor,
      date: dateStr,
      amountMinor,
      suggestedCategory: category,
      confidence: "medium",
      evidence: {
        type: docKind === "upload" ? "upload" : "gmail",
        label: docLabel,
        kind: "receipt",
      },
      duplicateHintKey: fingerprint,
      claimType: "business",
    });
  }

  if (lineItems.length === 0) return null;

  return {
    sourceDocumentId: docId,
    parserId: "receipt",
    parseTimestamp: new Date().toISOString(),
    confidence: warnings.length > 0 ? "medium" : "high",
    lineItems,
    rawText: text,
    warnings: warnings.length > 0 ? warnings : undefined,
  };
}

function normalizeSimpleDate(raw: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const mdy = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (mdy) {
    const mm = mdy[1] ?? "";
    const dd = mdy[2] ?? "";
    const yyyy = mdy[3] ?? "";
    return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
  }
  const mdyShort = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2})$/);
  if (mdyShort) {
    const mm = mdyShort[1] ?? "";
    const dd = mdyShort[2] ?? "";
    const yy = mdyShort[3] ?? "";
    const century = Number(yy) > 70 ? "19" : "20";
    return `${century}${yy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
  }
  return null;
}

// ──────────────────────────────────────────────
// Main receipt parser
// ──────────────────────────────────────────────

const receiptParser: ParserFn = async (doc, fileData) => {
  const text = fileData.toString("utf-8");
  const warnings: string[] = [];

  // First, try structured CSV receipt parsing
  const csvResult = tryCsvReceipt(text, doc.id, doc.kind, doc.label);
  if (csvResult) return csvResult;

  // Fall back to free-form text extraction (single-receipt heuristic)
  const lines = text.split(/\r?\n/);
  const vendor = extractVendor(lines);
  const date = extractDate(text);
  const amountMinor = extractTotal(text);

  if (!date) {
    warnings.push("Could not extract date from receipt — using today");
  }
  if (amountMinor === null) {
    warnings.push("Could not extract total amount from receipt");
  }

  const dateStr = date ?? new Date().toISOString().slice(0, 10);
  const amount = amountMinor ?? 0;

  if (amountMinor === null && !date) {
    return {
      sourceDocumentId: doc.id,
      parserId: "receipt",
      parseTimestamp: new Date().toISOString(),
      confidence: "low",
      lineItems: [],
      rawText: text,
      warnings: [
        "Could not extract meaningful data from receipt (no date or amount found)",
      ],
    };
  }

  const category = suggestCategory(vendor, text);
  const fingerprint = generateFingerprint(vendor, dateStr, amount);

  const item: ParsedLineItem = {
    title: vendor,
    vendor,
    date: dateStr,
    amountMinor: amount,
    suggestedCategory: category,
    confidence: amountMinor !== null && date ? "medium" : "low",
    evidence: {
      type: doc.kind === "upload" ? "upload" : "gmail",
      label: doc.label,
      kind: "receipt",
    },
    duplicateHintKey: fingerprint,
    claimType: "business",
  };

  return {
    sourceDocumentId: doc.id,
    parserId: "receipt",
    parseTimestamp: new Date().toISOString(),
    confidence: amountMinor !== null && date ? "medium" : "low",
    lineItems: [item],
    rawText: text,
    warnings: warnings.length > 0 ? warnings : undefined,
  };
};

// Register into the central registry (replaces the stub)
registerParser("receipt", receiptParser);

export { receiptParser };
