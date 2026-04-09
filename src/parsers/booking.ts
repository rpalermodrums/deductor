import type { SourceDocument } from "~/services/source-document";
import type {
  ParserFn,
  ParseEnvelope,
  ParsedLineItem,
  TravelEntity,
} from "~/parsers/types";
import { registerParser } from "~/parsers/registry";
import { parseCsvRows } from "~/parsers/csv-parser";
import { parseAmount } from "~/parsers/amount-parser";

// ---------------------------------------------------------------------------
// Booking-format detection helpers
// ---------------------------------------------------------------------------

/** Normalize a header value for comparison (lowercase, trimmed, alphanumeric only). */
function norm(h: string): string {
  return h.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

function headersContainAll(
  normalized: readonly string[],
  required: readonly string[],
): boolean {
  return required.every((r) => normalized.includes(r));
}

/**
 * Detect Airbnb-style CSV exports.
 * Expected columns include: checkin, checkout, location, total, status
 */
export function detectAirbnbFormat(headers: readonly string[]): boolean {
  const n = headers.map(norm);
  return headersContainAll(n, ["checkin", "checkout", "location"]);
}

/**
 * Detect hotel booking CSV exports.
 * Expected columns include: arrival, departure, hotel, total (or rate)
 */
export function detectHotelFormat(headers: readonly string[]): boolean {
  const n = headers.map(norm);
  return headersContainAll(n, ["arrival", "departure", "hotel"]);
}

/**
 * Detect airline booking CSV exports.
 * Expected columns include: date, route, flight (or fare)
 */
export function detectAirlineFormat(headers: readonly string[]): boolean {
  const n = headers.map(norm);
  return headersContainAll(n, ["date", "route"]);
}

// ---------------------------------------------------------------------------
// Field access helpers
// ---------------------------------------------------------------------------

/** Try to parse a date string into an ISO date (YYYY-MM-DD). Returns empty string on failure. */
function parseDate(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

/** Look up a field value by header name (case-insensitive, first match wins). */
function fieldByHeader(
  headers: readonly string[],
  row: readonly string[],
  ...candidates: readonly string[]
): string {
  const normalizedHeaders = headers.map(norm);
  for (const candidate of candidates) {
    const idx = normalizedHeaders.indexOf(norm(candidate));
    if (idx !== -1 && idx < row.length) {
      return row[idx].trim();
    }
  }
  return "";
}

/** Parse a monetary field to cents using the shared amount parser, defaulting to 0. */
function parseCents(raw: string): number {
  return parseAmount(raw) ?? 0;
}

// ---------------------------------------------------------------------------
// Per-format row processors
// ---------------------------------------------------------------------------

type RowResult = {
  readonly lineItem: ParsedLineItem;
  readonly travelEntity: TravelEntity;
};

function processAirbnbRow(
  headers: readonly string[],
  row: readonly string[],
): RowResult | null {
  const location = fieldByHeader(headers, row, "Location");
  const checkIn = parseDate(fieldByHeader(headers, row, "Check-in", "Checkin"));
  const checkOut = parseDate(
    fieldByHeader(headers, row, "Check-out", "Checkout"),
  );
  const totalRaw = fieldByHeader(headers, row, "Total", "Amount", "Price");
  const status = fieldByHeader(headers, row, "Status");
  const bookingRef = fieldByHeader(
    headers,
    row,
    "Confirmation Code",
    "Booking Ref",
    "Reference",
    "Confirmation",
  );

  if (!location && !checkIn) return null;

  // Skip cancelled bookings
  if (status && /cancel/i.test(status)) return null;

  const amountMinor = parseCents(totalRaw);
  const title = location ? `Airbnb — ${location}` : "Airbnb booking";

  return {
    lineItem: {
      title,
      vendor: "Airbnb",
      date: checkIn || new Date().toISOString().slice(0, 10),
      amountMinor,
      suggestedCategory: "Lodging",
      confidence: "medium",
      tripHint: location || undefined,
      evidence: {
        type: "upload",
        label: "Airbnb CSV export",
        kind: "booking",
      },
      duplicateHintKey: bookingRef
        ? `airbnb-${bookingRef}`
        : `airbnb-${checkIn}-${location}`,
      notes: status ? `Status: ${status}` : undefined,
    },
    travelEntity: {
      origin: "Unknown",
      destination: location || "Unknown",
      startDate: checkIn,
      endDate: checkOut || checkIn,
      primaryPurpose: "mixed",
      carrier: "Airbnb",
      bookingRef: bookingRef || undefined,
    },
  };
}

function processHotelRow(
  headers: readonly string[],
  row: readonly string[],
): RowResult | null {
  const hotel = fieldByHeader(headers, row, "Hotel", "Property", "Name");
  const arrival = parseDate(
    fieldByHeader(headers, row, "Arrival", "Check-in", "Checkin"),
  );
  const departure = parseDate(
    fieldByHeader(headers, row, "Departure", "Check-out", "Checkout"),
  );
  const totalRaw = fieldByHeader(
    headers,
    row,
    "Total",
    "Rate",
    "Amount",
    "Price",
  );
  const bookingRef = fieldByHeader(
    headers,
    row,
    "Confirmation",
    "Booking Ref",
    "Reference",
    "Reservation",
  );
  const location = fieldByHeader(
    headers,
    row,
    "Location",
    "City",
    "Destination",
  );

  if (!hotel && !arrival) return null;

  const amountMinor = parseCents(totalRaw);
  const destination = location || hotel || "Unknown";
  const title = hotel ? `Hotel — ${hotel}` : "Hotel booking";

  return {
    lineItem: {
      title,
      vendor: hotel || "Hotel",
      date: arrival || new Date().toISOString().slice(0, 10),
      amountMinor,
      suggestedCategory: "Lodging",
      confidence: "medium",
      tripHint: destination,
      evidence: {
        type: "upload",
        label: "Hotel booking CSV",
        kind: "booking",
      },
      duplicateHintKey: bookingRef
        ? `hotel-${bookingRef}`
        : `hotel-${arrival}-${hotel}`,
    },
    travelEntity: {
      origin: "Unknown",
      destination,
      startDate: arrival,
      endDate: departure || arrival,
      primaryPurpose: "mixed",
      carrier: hotel || undefined,
      bookingRef: bookingRef || undefined,
    },
  };
}

function processAirlineRow(
  headers: readonly string[],
  row: readonly string[],
): RowResult | null {
  const date = parseDate(
    fieldByHeader(headers, row, "Date", "Departure Date", "Travel Date"),
  );
  const route = fieldByHeader(headers, row, "Route", "Itinerary", "Segment");
  const flight = fieldByHeader(
    headers,
    row,
    "Flight",
    "Flight Number",
    "Flight No",
  );
  const fareRaw = fieldByHeader(
    headers,
    row,
    "Fare",
    "Total",
    "Amount",
    "Price",
  );
  const carrier = fieldByHeader(
    headers,
    row,
    "Airline",
    "Carrier",
    "Operator",
  );
  const bookingRef = fieldByHeader(
    headers,
    row,
    "PNR",
    "Confirmation",
    "Booking Ref",
    "Reference",
    "Record Locator",
  );
  const returnDate = parseDate(
    fieldByHeader(headers, row, "Return Date", "Return"),
  );

  if (!route && !date) return null;

  const amountMinor = parseCents(fareRaw);

  // Try to extract origin/destination from route (e.g. "JFK-LAX" or "JFK to LAX")
  const routeParts = route.split(/[-\u2013\u2014>→]|(?:\s+to\s+)/i).map((s) => s.trim());
  const origin = routeParts[0] || "Unknown";
  const destination =
    routeParts.length > 1 ? routeParts[routeParts.length - 1] : "Unknown";

  const vendorName = carrier || "Airline";
  const flightLabel = flight ? ` ${flight}` : "";
  const title = `${vendorName}${flightLabel} — ${route || "flight"}`;

  return {
    lineItem: {
      title,
      vendor: vendorName,
      date: date || new Date().toISOString().slice(0, 10),
      amountMinor,
      suggestedCategory: "Flights / long-distance travel",
      confidence: "medium",
      tripHint: destination !== "Unknown" ? destination : undefined,
      evidence: {
        type: "upload",
        label: "Airline booking CSV",
        kind: "booking",
      },
      duplicateHintKey: bookingRef
        ? `airline-${bookingRef}`
        : `airline-${date}-${route}`,
    },
    travelEntity: {
      origin,
      destination,
      startDate: date,
      endDate: returnDate || date,
      primaryPurpose: "mixed",
      carrier: vendorName,
      bookingRef: bookingRef || undefined,
    },
  };
}

// ---------------------------------------------------------------------------
// Main booking parser
// ---------------------------------------------------------------------------

type BookingFormat = "airbnb" | "hotel" | "airline" | "unknown";

function detectFormat(headers: readonly string[]): BookingFormat {
  if (detectAirbnbFormat(headers)) return "airbnb";
  if (detectHotelFormat(headers)) return "hotel";
  if (detectAirlineFormat(headers)) return "airline";
  return "unknown";
}

const bookingParser: ParserFn = async (
  doc: SourceDocument,
  fileData: Buffer,
): Promise<ParseEnvelope> => {
  const text = fileData.toString("utf-8");
  const rows = parseCsvRows(text);

  const warnings: string[] = [];

  if (rows.length < 2) {
    return {
      sourceDocumentId: doc.id,
      parserId: "booking",
      parseTimestamp: new Date().toISOString(),
      confidence: "low",
      lineItems: [],
      travelEntities: [],
      rawText: text,
      warnings: ["File contains no data rows"],
    };
  }

  const headers = rows[0];
  const format = detectFormat(headers);

  if (format === "unknown") {
    return {
      sourceDocumentId: doc.id,
      parserId: "booking",
      parseTimestamp: new Date().toISOString(),
      confidence: "low",
      lineItems: [],
      travelEntities: [],
      rawText: text,
      warnings: [
        `Unrecognized booking CSV format. Headers: ${headers.join(", ")}`,
      ],
    };
  }

  const processor =
    format === "airbnb"
      ? processAirbnbRow
      : format === "hotel"
        ? processHotelRow
        : processAirlineRow;

  const lineItems: ParsedLineItem[] = [];
  const travelEntities: TravelEntity[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];

    // Skip rows that are clearly too short to be valid
    if (row.length < 2) {
      warnings.push(`Row ${i + 1}: skipped (too few fields)`);
      continue;
    }

    try {
      const result = processor(headers, row);
      if (result) {
        lineItems.push(result.lineItem);
        travelEntities.push(result.travelEntity);
      }
    } catch {
      warnings.push(`Row ${i + 1}: failed to parse`);
    }
  }

  const confidence =
    lineItems.length === 0 ? "low" : lineItems.length >= 3 ? "high" : "medium";

  return {
    sourceDocumentId: doc.id,
    parserId: "booking",
    parseTimestamp: new Date().toISOString(),
    confidence,
    lineItems,
    travelEntities: travelEntities.length > 0 ? travelEntities : undefined,
    rawText: text,
    warnings: warnings.length > 0 ? warnings : undefined,
    metadata: { detectedFormat: format, rowCount: rows.length - 1 },
  };
};

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

registerParser("booking", bookingParser);

export { bookingParser };
