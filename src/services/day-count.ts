/**
 * Day-counting utility for travel screening.
 *
 * Calculates trip durations and classifies destinations as domestic
 * or foreign using a simple heuristic (known US cities/states).
 */

import type { Trip } from "~/services/trip";

// ---------------------------------------------------------------------------
// US destination heuristic
// ---------------------------------------------------------------------------

/**
 * A non-exhaustive list of US state abbreviations, common US city names,
 * and keywords that indicate a domestic destination.
 */
const US_STATES = new Set([
  "al", "ak", "az", "ar", "ca", "co", "ct", "de", "fl", "ga",
  "hi", "id", "il", "in", "ia", "ks", "ky", "la", "me", "md",
  "ma", "mi", "mn", "ms", "mo", "mt", "ne", "nv", "nh", "nj",
  "nm", "ny", "nc", "nd", "oh", "ok", "or", "pa", "ri", "sc",
  "sd", "tn", "tx", "ut", "vt", "va", "wa", "wv", "wi", "wy",
  "dc",
  // Full state names (lowercase)
  "alabama", "alaska", "arizona", "arkansas", "california", "colorado",
  "connecticut", "delaware", "florida", "georgia", "hawaii", "idaho",
  "illinois", "indiana", "iowa", "kansas", "kentucky", "louisiana",
  "maine", "maryland", "massachusetts", "michigan", "minnesota",
  "mississippi", "missouri", "montana", "nebraska", "nevada",
  "new hampshire", "new jersey", "new mexico", "new york", "north carolina",
  "north dakota", "ohio", "oklahoma", "oregon", "pennsylvania",
  "rhode island", "south carolina", "south dakota", "tennessee", "texas",
  "utah", "vermont", "virginia", "washington", "west virginia",
  "wisconsin", "wyoming", "district of columbia",
]);

const US_CITIES = new Set([
  "new york", "nyc", "los angeles", "la", "chicago", "houston", "phoenix",
  "philadelphia", "san antonio", "san diego", "dallas", "san jose",
  "austin", "jacksonville", "fort worth", "columbus", "charlotte",
  "indianapolis", "san francisco", "sf", "seattle", "denver", "nashville",
  "oklahoma city", "el paso", "boston", "portland", "las vegas", "memphis",
  "louisville", "baltimore", "milwaukee", "albuquerque", "tucson", "fresno",
  "mesa", "sacramento", "atlanta", "kansas city", "colorado springs",
  "omaha", "raleigh", "long beach", "virginia beach", "miami", "oakland",
  "minneapolis", "tampa", "tulsa", "arlington", "new orleans", "honolulu",
  "pittsburgh", "detroit", "orlando", "st. louis", "saint louis",
  "anchorage", "salt lake city", "boise", "richmond",
]);

/**
 * Best-effort heuristic: returns `true` if the destination string likely
 * refers to a location outside the United States.
 *
 * The check is intentionally conservative — unknown destinations are
 * treated as foreign so they surface for human review.
 */
export function isLikelyForeign(destination: string): boolean {
  const lower = destination.toLowerCase().trim();

  if (lower.includes("us") || lower.includes("united states") || lower.includes("u.s.")) {
    return false;
  }

  // Check if any token is a US state abbreviation or full name
  const tokens = lower.split(/[,\s/]+/).filter(Boolean);
  for (const token of tokens) {
    if (US_STATES.has(token)) return false;
  }

  // Check multi-word state names against the full string
  for (const state of US_STATES) {
    if (state.includes(" ") && lower.includes(state)) return false;
  }

  // Check against known US cities
  for (const city of US_CITIES) {
    if (lower.includes(city)) return false;
  }

  return true;
}

// ---------------------------------------------------------------------------
// Day counting
// ---------------------------------------------------------------------------

export type DayCountResult = {
  readonly totalDays: number;
  readonly foreignDays: number;
  readonly domesticDays: number;
  readonly longestTrip: number;
};

/**
 * Calculate the number of calendar days covered by each trip and split
 * them into foreign vs domestic buckets.
 *
 * Day count is inclusive of both start and end dates (standard for the
 * IRS physical-presence test).
 */
export function countTripDays(trips: readonly Trip[]): DayCountResult {
  let totalDays = 0;
  let foreignDays = 0;
  let domesticDays = 0;
  let longestTrip = 0;

  for (const trip of trips) {
    const start = new Date(trip.startDate);
    const end = new Date(trip.endDate);
    const diffMs = end.getTime() - start.getTime();
    const days = Math.max(1, Math.round(diffMs / (1000 * 60 * 60 * 24)) + 1);

    totalDays += days;

    if (isLikelyForeign(trip.destination)) {
      foreignDays += days;
    } else {
      domesticDays += days;
    }

    if (days > longestTrip) {
      longestTrip = days;
    }
  }

  return { totalDays, foreignDays, domesticDays, longestTrip };
}
