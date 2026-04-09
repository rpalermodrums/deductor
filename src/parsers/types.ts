import type { SourceDocument } from "~/services/source-document";

/**
 * A single parsed line item extracted from a source document.
 * Every parser must produce zero or more of these.
 */
export type ParsedLineItem = {
  readonly title: string;
  readonly vendor: string;
  readonly date: string; // ISO date
  readonly amountMinor: number; // cents
  readonly suggestedCategory: string;
  readonly confidence: "high" | "medium" | "low";
  readonly businessUsePercent?: number;
  readonly client?: string;
  readonly tripHint?: string; // destination or trip-related hint
  readonly notes?: string;
  readonly evidence: {
    readonly type: "upload" | "gmail";
    readonly label: string;
    readonly kind:
      | "receipt"
      | "invoice"
      | "statement"
      | "booking"
      | "reservation"
      | "other";
  };
  readonly duplicateHintKey?: string;
  readonly claimType?: "business" | "itemized";
};

/**
 * Universal parse result envelope that ALL parsers must return.
 * Contains the parsed line items plus metadata about the parse itself.
 */
export type ParseEnvelope = {
  readonly sourceDocumentId: string;
  readonly parserId: string; // e.g., 'pdf-text', 'image-ocr', 'statement', 'booking', 'receipt'
  readonly parseTimestamp: string; // ISO
  readonly confidence: "high" | "medium" | "low"; // overall parse confidence
  readonly lineItems: readonly ParsedLineItem[];
  readonly travelEntities?: readonly TravelEntity[];
  readonly rawText?: string; // extracted text for FTS indexing
  readonly warnings?: readonly string[];
  readonly metadata?: Readonly<Record<string, unknown>>;
};

/**
 * A travel entity extracted from booking/itinerary documents.
 */
export type TravelEntity = {
  readonly origin: string;
  readonly destination: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly primaryPurpose?: "business" | "personal" | "mixed";
  readonly carrier?: string;
  readonly bookingRef?: string;
};

/**
 * The function signature that every parser implementation must satisfy.
 */
export type ParserFn = (
  doc: SourceDocument,
  fileData: Buffer,
) => Promise<ParseEnvelope>;
