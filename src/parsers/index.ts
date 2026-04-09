/**
 * Parser infrastructure — barrel export.
 *
 * Import from "~/parsers" to access types, the router, orchestrator,
 * and registry without reaching into individual files.
 */

// Types
export type {
  ParsedLineItem,
  ParseEnvelope,
  TravelEntity,
  ParserFn,
} from "~/parsers/types";

// Registry
export { registerParser, getParser, listParserIds } from "~/parsers/registry";

// Stubs (also re-exports registerStubs for startup wiring)
export { registerStubs } from "~/parsers/stubs";

// Router
export type { ParserRoute } from "~/parsers/router";
export { routeDocument } from "~/parsers/router";

// Orchestrator
export { parseDocument } from "~/parsers/orchestrator";

// CSV utilities
export { parseCsvRows, detectDelimiter } from "~/parsers/csv-parser";

// Fingerprinting
export { generateFingerprint } from "~/parsers/fingerprint";

// Category heuristic
export { suggestCategory } from "~/parsers/category-heuristic";

// Real parser implementations (self-register on import)
export { pdfTextParser } from "~/parsers/pdf-text";
export { imageOcrParser } from "~/parsers/image-ocr";
export { bookingParser } from "~/parsers/booking";
export { statementParser } from "~/parsers/statement";
export { receiptParser } from "~/parsers/receipt";

// Booking format detectors (useful for consumers)
export {
  detectAirbnbFormat,
  detectHotelFormat,
  detectAirlineFormat,
} from "~/parsers/booking";
