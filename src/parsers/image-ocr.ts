import OpenAI from "openai";
import type { ParserFn, ParseEnvelope, ParsedLineItem } from "~/parsers/types";
import { registerParser } from "~/parsers/registry";
import { config } from "~/lib/config";
import { suggestCategory } from "~/parsers/category-heuristic";

/**
 * Shape returned by the LLM when it finds a single transaction.
 * When multiple transactions exist the LLM wraps them in { transactions: [...] }.
 */
type ExtractedTransaction = {
  readonly vendor?: string;
  readonly date?: string;
  readonly amount?: number;
  readonly description?: string;
  readonly documentType?: string;
};

type ExtractionResult =
  | ExtractedTransaction
  | { readonly transactions: readonly ExtractedTransaction[] };

const EXTRACTION_PROMPT = [
  "Extract transaction data from this receipt/document image.",
  "Return a JSON object with fields: vendor (string), date (ISO string YYYY-MM-DD),",
  "amount (number in dollars), description (string),",
  'documentType (receipt|invoice|statement|other).',
  'If multiple transactions, return an array under "transactions".',
].join(" ");

function hasTransactions(
  result: ExtractionResult,
): result is { readonly transactions: readonly ExtractedTransaction[] } {
  return (
    "transactions" in result &&
    Array.isArray((result as Record<string, unknown>).transactions)
  );
}

/** Convert a dollar amount (possibly fractional) to integer cents. */
function dollarsToCents(dollars: number): number {
  return Math.round(dollars * 100);
}

/** Map the LLM's documentType string to the evidence kind union. */
function toEvidenceKind(
  raw?: string,
): "receipt" | "invoice" | "statement" | "other" {
  const normalized = (raw ?? "").toLowerCase().trim();
  if (normalized === "receipt") return "receipt";
  if (normalized === "invoice") return "invoice";
  if (normalized === "statement") return "statement";
  return "other";
}

function transactionToLineItem(
  tx: ExtractedTransaction,
): ParsedLineItem {
  const vendor = tx.vendor ?? "Unknown vendor";
  const description = tx.description ?? "";
  const category = suggestCategory(vendor, description);
  const kind = toEvidenceKind(tx.documentType);

  return {
    title: description || vendor,
    vendor,
    date: tx.date ?? new Date().toISOString().slice(0, 10),
    amountMinor: tx.amount != null ? dollarsToCents(tx.amount) : 0,
    suggestedCategory: category,
    confidence: tx.amount != null && tx.vendor ? "medium" : "low",
    evidence: {
      type: "upload",
      label: "Image OCR extraction",
      kind,
    },
    notes: "Extracted via OpenAI vision",
  };
}

function makeEmptyEnvelope(
  docId: string,
  warnings: readonly string[],
): ParseEnvelope {
  return {
    sourceDocumentId: docId,
    parserId: "image-ocr",
    parseTimestamp: new Date().toISOString(),
    confidence: "low",
    lineItems: [],
    warnings,
  };
}

const imageOcrParser: ParserFn = async (doc, fileData) => {
  const apiKey = config.OPENAI_API_KEY;

  // Graceful degradation: no API key
  if (!apiKey) {
    return makeEmptyEnvelope(doc.id, [
      "OpenAI API key not configured. Image extraction requires an API key.",
    ]);
  }

  const openai = new OpenAI({ apiKey });

  const base64Image = fileData.toString("base64");
  const mimeType = doc.mimeType ?? "image/jpeg";

  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: EXTRACTION_PROMPT },
            {
              type: "image_url",
              image_url: {
                url: `data:${mimeType};base64,${base64Image}`,
              },
            },
          ],
        },
      ],
      response_format: { type: "json_object" },
    });

    const raw = response.choices[0]?.message?.content;
    if (!raw) {
      return makeEmptyEnvelope(doc.id, [
        "OpenAI returned an empty response for image extraction.",
      ]);
    }

    const parsed: ExtractionResult = JSON.parse(raw) as ExtractionResult;

    const transactions: readonly ExtractedTransaction[] = hasTransactions(parsed)
      ? parsed.transactions
      : [parsed as ExtractedTransaction];

    const lineItems: readonly ParsedLineItem[] = transactions.map(transactionToLineItem);

    const overallConfidence: "high" | "medium" | "low" =
      lineItems.length > 0 && lineItems.every((li) => li.confidence !== "low")
        ? "medium"
        : "low";

    return {
      sourceDocumentId: doc.id,
      parserId: "image-ocr",
      parseTimestamp: new Date().toISOString(),
      confidence: overallConfidence,
      lineItems,
      rawText: raw,
      metadata: { model: "gpt-4o-mini", mimeType },
    };
  } catch (error: unknown) {
    // Never throw — return a low-confidence envelope with the error
    const message =
      error instanceof Error ? error.message : "Unknown error during image extraction";
    return makeEmptyEnvelope(doc.id, [
      `Image extraction failed: ${message}`,
    ]);
  }
};

// Register the real parser, replacing the stub
registerParser("image-ocr", imageOcrParser);

export { imageOcrParser };
