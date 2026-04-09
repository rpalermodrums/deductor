import type { ParserFn, ParseEnvelope } from "~/parsers/types";
import { registerParser } from "~/parsers/registry";

function makeStub(parserId: string, label: string): ParserFn {
  return async (doc) => {
    const envelope: ParseEnvelope = {
      sourceDocumentId: doc.id,
      parserId,
      parseTimestamp: new Date().toISOString(),
      confidence: "low",
      lineItems: [],
      warnings: [`${label} not yet implemented — stub result`],
    };
    return envelope;
  };
}

export const stubPdfParser: ParserFn = makeStub("pdf-text", "PDF parser");
export const stubImageOcrParser: ParserFn = makeStub(
  "image-ocr",
  "Image OCR parser",
);
export const stubStatementParser: ParserFn = makeStub(
  "statement",
  "Statement parser",
);
export const stubBookingParser: ParserFn = makeStub(
  "booking",
  "Booking parser",
);
export const stubReceiptParser: ParserFn = makeStub(
  "receipt",
  "Receipt parser",
);
export const stubJsonImportParser: ParserFn = makeStub(
  "json-import",
  "JSON import parser",
);

/**
 * Register all stubs into the central registry.
 * Call this once at startup; real parsers can later overwrite entries.
 */
export function registerStubs(): void {
  registerParser("pdf-text", stubPdfParser);
  registerParser("image-ocr", stubImageOcrParser);
  registerParser("statement", stubStatementParser);
  registerParser("booking", stubBookingParser);
  registerParser("receipt", stubReceiptParser);
  registerParser("json-import", stubJsonImportParser);
}
