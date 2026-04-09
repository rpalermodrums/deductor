import type { SourceDocument } from "~/services/source-document";
import type { ParserFn } from "~/parsers/types";
import { getParser } from "~/parsers/registry";

export type ParserRoute = {
  readonly parserId: string;
  readonly parserFn: ParserFn;
  readonly label: string;
};

/** Filename patterns used to sub-classify CSV documents. */
const STATEMENT_PATTERNS = [
  /statement/i,
  /card/i,
  /amex/i,
  /chase/i,
  /citi/i,
  /capital\s*one/i,
  /discover/i,
  /bank/i,
];

const BOOKING_PATTERNS = [
  /booking/i,
  /airbnb/i,
  /hotel/i,
  /reservation/i,
  /itinerary/i,
];

function matchesAny(filename: string, patterns: readonly RegExp[]): boolean {
  return patterns.some((p) => p.test(filename));
}

/**
 * Resolve CSV documents to a more specific parser based on filename hints.
 */
function routeCsv(filename: string): { parserId: string; label: string } {
  if (matchesAny(filename, STATEMENT_PATTERNS)) {
    return { parserId: "statement", label: "CSV statement parser" };
  }
  if (matchesAny(filename, BOOKING_PATTERNS)) {
    return { parserId: "booking", label: "CSV booking parser" };
  }
  return { parserId: "receipt", label: "CSV receipt parser (generic)" };
}

/** MIME type to parser mapping. */
const MIME_ROUTES: ReadonlyMap<
  string,
  { parserId: string; label: string }
> = new Map([
  ["application/pdf", { parserId: "pdf-text", label: "PDF text parser" }],
  ["image/jpeg", { parserId: "image-ocr", label: "Image OCR parser" }],
  ["image/png", { parserId: "image-ocr", label: "Image OCR parser" }],
  ["image/webp", { parserId: "image-ocr", label: "Image OCR parser" }],
  ["image/heic", { parserId: "image-ocr", label: "Image OCR parser" }],
  [
    "application/json",
    { parserId: "json-import", label: "JSON import parser" },
  ],
]);

/**
 * Deterministic router that selects the appropriate parser for a source document.
 *
 * Routing rules:
 *  1. application/pdf        -> pdf-text
 *  2. image/jpeg|png|webp|heic -> image-ocr
 *  3. text/csv               -> statement | booking | receipt (by filename)
 *  4. application/json       -> json-import
 *  5. null for unsupported types
 */
export function routeDocument(doc: SourceDocument): ParserRoute | null {
  const mime = doc.mimeType ?? "";
  const filename = doc.filename ?? "";

  // CSV gets special sub-routing by filename
  if (mime === "text/csv") {
    const { parserId, label } = routeCsv(filename);
    const parserFn = getParser(parserId);
    if (!parserFn) return null;
    return { parserId, parserFn, label };
  }

  const route = MIME_ROUTES.get(mime);
  if (!route) return null;

  const parserFn = getParser(route.parserId);
  if (!parserFn) return null;

  return { parserId: route.parserId, parserFn, label: route.label };
}
