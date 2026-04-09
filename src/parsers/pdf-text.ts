import { PDFParse } from "pdf-parse";
import type { ParserFn, ParseEnvelope, ParsedLineItem } from "~/parsers/types";
import { registerParser } from "~/parsers/registry";
import { suggestCategory } from "~/parsers/category-heuristic";
import { parseAmount } from "~/parsers/amount-parser";

// ---------------------------------------------------------------------------
// Date helpers
// ---------------------------------------------------------------------------

/** Common US date formats found in receipts, invoices, and statements. */
const DATE_PATTERNS: readonly RegExp[] = [
  /(\d{1,2}\/\d{1,2}\/\d{2,4})/,         // MM/DD/YYYY or M/D/YY
  /(\d{4}-\d{2}-\d{2})/,                   // YYYY-MM-DD (ISO)
  /(\d{1,2}-\d{1,2}-\d{2,4})/,             // MM-DD-YYYY
  /(\w{3,9}\s+\d{1,2},?\s+\d{4})/,         // January 15, 2025  /  Jan 15 2025
  /(\d{1,2}\s+\w{3,9}\s+\d{4})/,           // 15 January 2025
];

/**
 * Try to normalise a date string into ISO YYYY-MM-DD.
 * Returns `null` when the input cannot be recognised.
 */
function normaliseDate(raw: string): string | null {
  const trimmed = raw.trim();
  const d = new Date(trimmed);
  if (!Number.isNaN(d.getTime())) {
    return d.toISOString().slice(0, 10);
  }

  // Attempt MM/DD/YY -> YYYY-MM-DD
  const slashParts = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2})$/);
  if (slashParts) {
    const year = Number(slashParts[3]) + 2000;
    const month = slashParts[1].padStart(2, "0");
    const day = slashParts[2].padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  return null;
}

/** Extract the first recognisable date from `text`, or `null`. */
function extractDate(text: string): string | null {
  for (const pattern of DATE_PATTERNS) {
    const m = text.match(pattern);
    if (m?.[1]) {
      const normalised = normaliseDate(m[1]);
      if (normalised) return normalised;
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Evidence kind classification
// ---------------------------------------------------------------------------

function classifyDocumentKind(
  text: string,
): "receipt" | "invoice" | "statement" | "other" {
  const lc = text.toLowerCase();
  if (/\binvoice\b/.test(lc)) return "invoice";
  if (/\bstatement\b/.test(lc)) return "statement";
  if (/\breceipt\b|\btotal\b|\bsubtotal\b|\bthank you\b/.test(lc))
    return "receipt";
  return "other";
}

// ---------------------------------------------------------------------------
// Transaction line extraction
// ---------------------------------------------------------------------------

/**
 * Pattern for lines that look like transaction rows:
 *   date-ish  description  $amount
 * This covers the most common statement / receipt formats.
 */
const TRANSACTION_LINE_RE =
  /^(.{0,20}?\d{1,2}[-/]\d{1,2}[-/]\d{2,4})\s+(.+?)\s+\$?\s*([\d,]+\.\d{2})\s*$/;

/**
 * Fallback: any line containing a dollar amount.
 */
const AMOUNT_LINE_RE = /^(.+?)\s+\$?\s*([\d,]+\.\d{2})\s*$/;

type RawTransaction = {
  readonly date: string | null;
  readonly description: string;
  readonly amountMinor: number;
};

/** Try to extract structured transactions from the raw text lines. */
function extractTransactions(text: string): readonly RawTransaction[] {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const results: RawTransaction[] = [];
  const seenAmounts = new Set<string>();

  // Pass 1: lines matching date + description + amount
  for (const line of lines) {
    const m = TRANSACTION_LINE_RE.exec(line);
    if (m) {
      const date = extractDate(m[1]);
      const description = m[2].trim();
      const amount = parseAmount(m[3]);
      if (amount !== null && amount > 0) {
        const key = `${date}-${description}-${amount}`;
        if (!seenAmounts.has(key)) {
          seenAmounts.add(key);
          results.push({ date, description, amountMinor: amount });
        }
      }
    }
  }

  // If structured lines were found, return them
  if (results.length > 0) return results;

  // Pass 2 (fallback): lines with description + amount (no date required)
  for (const line of lines) {
    const m = AMOUNT_LINE_RE.exec(line);
    if (m) {
      const description = m[1].trim();
      const amount = parseAmount(m[2]);
      if (amount !== null && amount > 0) {
        const key = `${description}-${amount}`;
        if (!seenAmounts.has(key)) {
          seenAmounts.add(key);
          results.push({ date: null, description, amountMinor: amount });
        }
      }
    }
  }

  return results;
}

// ---------------------------------------------------------------------------
// Single-transaction fallback (receipt / simple invoice)
// ---------------------------------------------------------------------------

/**
 * When no individual transaction lines are found, attempt to extract a
 * single transaction from the whole document (e.g., a simple receipt with
 * one total).
 */
function extractSingleTransaction(
  text: string,
): RawTransaction | null {
  // Look for a "Total" line
  const totalMatch = text.match(
    /\b(?:total|amount\s*due|balance\s*due|grand\s*total)\s*:?\s*\$?\s*([\d,]+\.\d{2})/i,
  );
  const amount = totalMatch ? parseAmount(totalMatch[1]) : null;
  if (amount === null || amount <= 0) return null;

  const date = extractDate(text);
  // Use the first few non-empty lines as a description hint
  const firstLines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 3)
    .join(" ");

  return {
    date,
    description: firstLines,
    amountMinor: amount,
  };
}

// ---------------------------------------------------------------------------
// Build ParsedLineItems
// ---------------------------------------------------------------------------

function buildLineItem(
  tx: RawTransaction,
  documentKind: "receipt" | "invoice" | "statement" | "other",
  filename: string,
): ParsedLineItem {
  const description = tx.description || filename;
  const category = suggestCategory(description, description);

  const hasDate = tx.date !== null;
  const hasVendor = description.length > 0;
  const confidence: "high" | "medium" | "low" =
    hasDate && hasVendor ? "medium" : "low";

  return {
    title: description,
    vendor: description,
    date: tx.date ?? new Date().toISOString().slice(0, 10),
    amountMinor: tx.amountMinor,
    suggestedCategory: category,
    confidence,
    evidence: {
      type: "upload",
      label: "PDF text extraction",
      kind: documentKind,
    },
    notes: "Extracted via pdf-parse text extraction",
  };
}

// ---------------------------------------------------------------------------
// Main parser
// ---------------------------------------------------------------------------

function makeEmptyEnvelope(
  docId: string,
  rawText: string,
  warnings: readonly string[],
): ParseEnvelope {
  return {
    sourceDocumentId: docId,
    parserId: "pdf-text",
    parseTimestamp: new Date().toISOString(),
    confidence: "low",
    lineItems: [],
    rawText,
    warnings,
  };
}

const pdfTextParser: ParserFn = async (doc, fileData) => {
  // ------- Extract raw text from the PDF -------
  let rawText = "";
  const warnings: string[] = [];

  try {
    const pdf = new PDFParse({ data: new Uint8Array(fileData) });
    const textResult = await pdf.getText();
    rawText = textResult.text;
    await pdf.destroy();
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown error during PDF text extraction";
    return makeEmptyEnvelope(doc.id, "", [
      `PDF text extraction failed: ${message}`,
    ]);
  }

  // Handle empty / unreadable PDFs
  if (!rawText.trim()) {
    return makeEmptyEnvelope(doc.id, rawText, [
      "PDF contained no extractable text. It may be an image-only scan (requires OCR).",
    ]);
  }

  // ------- Parse transactions from text -------
  const documentKind = classifyDocumentKind(rawText);
  const transactions = extractTransactions(rawText);

  // If no structured transactions, try single-transaction fallback
  const finalTransactions =
    transactions.length > 0
      ? transactions
      : (() => {
          const single = extractSingleTransaction(rawText);
          if (single) {
            return [single] as const;
          }
          warnings.push(
            "No transaction patterns found in extracted text. The PDF may require a specialised parser.",
          );
          return [] as const;
        })();

  const filename = doc.filename ?? "unknown.pdf";
  const lineItems: readonly ParsedLineItem[] = finalTransactions.map((tx) =>
    buildLineItem(tx, documentKind, filename),
  );

  const overallConfidence: "high" | "medium" | "low" =
    lineItems.length > 0 && lineItems.every((li) => li.confidence !== "low")
      ? "medium"
      : "low";

  return {
    sourceDocumentId: doc.id,
    parserId: "pdf-text",
    parseTimestamp: new Date().toISOString(),
    confidence: overallConfidence,
    lineItems,
    rawText,
    warnings: warnings.length > 0 ? warnings : undefined,
    metadata: {
      documentKind,
      transactionCount: lineItems.length,
    },
  };
};

// Register the real parser, replacing the stub
registerParser("pdf-text", pdfTextParser);

export { pdfTextParser };
