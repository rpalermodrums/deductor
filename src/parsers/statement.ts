import type { ParserFn, ParsedLineItem, ParseEnvelope } from "~/parsers/types";
import { registerParser } from "~/parsers/registry";
import { parseCsvRows } from "~/parsers/csv-parser";
import { generateFingerprint } from "~/parsers/fingerprint";
import { suggestCategory } from "~/parsers/category-heuristic";

// ──────────────────────────────────────────────
// Header detection — map flexible column names
// ──────────────────────────────────────────────

type ColumnMap = {
  readonly date: number;
  readonly description: number;
  readonly amount: number;
  readonly category: number | null;
  readonly postDate: number | null;
};

const DATE_ALIASES = [
  "date",
  "transaction date",
  "trans date",
  "trans. date",
  "posting date",
  "post date",
];
const DESC_ALIASES = [
  "description",
  "memo",
  "details",
  "payee",
  "transaction description",
  "name",
  "merchant",
];
const AMOUNT_ALIASES = [
  "amount",
  "debit",
  "charge",
  "total",
  "transaction amount",
];
const CATEGORY_ALIASES = ["category", "type", "classification"];
const POST_DATE_ALIASES = ["post date", "posting date"];

function findColumn(
  headers: readonly string[],
  aliases: readonly string[],
): number | null {
  const idx = headers.findIndex((h) =>
    aliases.includes(h.trim().toLowerCase()),
  );
  return idx >= 0 ? idx : null;
}

function detectColumns(headerRow: readonly string[]): ColumnMap | null {
  const date = findColumn(headerRow, DATE_ALIASES);
  const description = findColumn(headerRow, DESC_ALIASES);
  const amount = findColumn(headerRow, AMOUNT_ALIASES);

  if (date === null || description === null || amount === null) return null;

  return {
    date,
    description,
    amount,
    category: findColumn(headerRow, CATEGORY_ALIASES),
    postDate: findColumn(headerRow, POST_DATE_ALIASES),
  };
}

// ──────────────────────────────────────────────
// Date / amount helpers
// ──────────────────────────────────────────────

/** Attempt to normalise a date string to ISO (YYYY-MM-DD). */
function normalizeDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Already ISO-ish: 2025-04-09
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }

  // MM/DD/YYYY or MM-DD-YYYY
  const mdyMatch = trimmed.match(
    /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/,
  );
  if (mdyMatch) {
    const mm = mdyMatch[1] ?? "";
    const dd = mdyMatch[2] ?? "";
    const yyyy = mdyMatch[3] ?? "";
    return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
  }

  // MM/DD/YY
  const mdyShort = trimmed.match(
    /^(\d{1,2})[/-](\d{1,2})[/-](\d{2})$/,
  );
  if (mdyShort) {
    const mm = mdyShort[1] ?? "";
    const dd = mdyShort[2] ?? "";
    const yy = mdyShort[3] ?? "";
    const century = Number(yy) > 70 ? "19" : "20";
    return `${century}${yy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
  }

  return null;
}

/**
 * Parse an amount string to minor units (cents).
 * Handles:
 *  - Optional leading $ or other currency symbols
 *  - Negative amounts: -$12.34, ($12.34), -12.34
 *  - Comma thousands separators
 */
function parseAmountMinor(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const isNeg =
    trimmed.startsWith("-") ||
    trimmed.startsWith("(") ||
    trimmed.endsWith("-");
  const cleaned = trimmed.replace(/[^0-9.]/g, "");
  const value = parseFloat(cleaned);
  if (Number.isNaN(value)) return null;

  const cents = Math.round(value * 100);
  return isNeg ? -cents : cents;
}

// ──────────────────────────────────────────────
// Find the header row
// ──────────────────────────────────────────────

function findHeaderRowIndex(
  rows: readonly (readonly string[])[],
): { index: number; columns: ColumnMap } | null {
  // Try each of the first 10 rows as a potential header
  const limit = Math.min(rows.length, 10);
  for (let i = 0; i < limit; i++) {
    const row = rows[i];
    if (!row) continue;
    const columns = detectColumns(row);
    if (columns) return { index: i, columns };
  }
  return null;
}

// ──────────────────────────────────────────────
// Parser implementation
// ──────────────────────────────────────────────

const statementParser: ParserFn = async (doc, fileData) => {
  const text = fileData.toString("utf-8");
  const warnings: string[] = [];
  const lineItems: ParsedLineItem[] = [];

  const rows = parseCsvRows(text);

  if (rows.length === 0) {
    return makeEnvelope(doc.id, text, lineItems, [
      "Empty or unreadable CSV file",
    ]);
  }

  const header = findHeaderRowIndex(rows);
  if (!header) {
    return makeEnvelope(doc.id, text, lineItems, [
      "Could not detect a header row with Date, Description, and Amount columns",
    ]);
  }

  const { index: headerIdx, columns } = header;
  const dataRows = rows.slice(headerIdx + 1);

  for (let r = 0; r < dataRows.length; r++) {
    const row = dataRows[r];
    if (!row) continue;

    // Skip rows that are too short to contain required columns
    const minCol = Math.max(columns.date, columns.description, columns.amount);
    if (row.length <= minCol) {
      warnings.push(
        `Row ${headerIdx + 2 + r}: skipped — not enough columns`,
      );
      continue;
    }

    const rawDate = row[columns.date] ?? "";
    const rawDesc = row[columns.description] ?? "";
    const rawAmount = row[columns.amount] ?? "";

    const date = normalizeDate(rawDate);
    if (!date) {
      warnings.push(
        `Row ${headerIdx + 2 + r}: skipped — could not parse date "${rawDate}"`,
      );
      continue;
    }

    const amountMinor = parseAmountMinor(rawAmount);
    if (amountMinor === null) {
      warnings.push(
        `Row ${headerIdx + 2 + r}: skipped — could not parse amount "${rawAmount}"`,
      );
      continue;
    }

    const vendor = rawDesc.trim();
    const category = suggestCategory(vendor, rawDesc);
    const fingerprint = generateFingerprint(vendor, date, amountMinor);

    const item: ParsedLineItem = {
      title: vendor,
      vendor,
      date,
      amountMinor,
      suggestedCategory: category,
      confidence: "medium",
      evidence: {
        type: doc.kind === "upload" ? "upload" : "gmail",
        label: doc.label,
        kind: "statement",
      },
      duplicateHintKey: fingerprint,
      claimType: "business",
    };

    lineItems.push(item);
  }

  if (lineItems.length === 0 && warnings.length === 0) {
    warnings.push("No data rows found after header");
  }

  return makeEnvelope(doc.id, text, lineItems, warnings);
};

function makeEnvelope(
  sourceDocumentId: string,
  rawText: string,
  lineItems: readonly ParsedLineItem[],
  warnings: readonly string[],
): ParseEnvelope {
  const confidence =
    lineItems.length === 0
      ? "low"
      : warnings.length > lineItems.length / 2
        ? "medium"
        : "high";

  return {
    sourceDocumentId,
    parserId: "statement",
    parseTimestamp: new Date().toISOString(),
    confidence,
    lineItems,
    rawText,
    warnings: warnings.length > 0 ? warnings : undefined,
  };
}

// Register into the central registry (replaces the stub)
registerParser("statement", statementParser);

export { statementParser };
