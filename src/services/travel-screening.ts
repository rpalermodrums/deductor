/**
 * Travel screening service — flags potential FEIE eligibility and
 * itinerant-risk patterns.
 *
 * TRV-03: These are screening alerts only, NOT tax calculations.
 * They surface indicators for human review, not authoritative
 * determinations.
 */

import type { Trip } from "~/services/trip";
import type { Workspace } from "~/services/workspace";
import { countTripDays, isLikelyForeign } from "~/services/day-count";

// ---------------------------------------------------------------------------
// Result types
// ---------------------------------------------------------------------------

export type FeieScreening = {
  readonly triggered: boolean;
  readonly totalForeignDays: number;
  readonly threshold: number; // 330 days for physical presence test
  readonly explanation: string;
  readonly status: "not-applicable" | "possible" | "likely";
};

export type ItinerantRisk = {
  readonly triggered: boolean;
  readonly explanation: string;
  readonly riskFactors: readonly string[];
  readonly status: "clear" | "review" | "warning";
};

export type TravelScreeningResult = {
  readonly feieScreening: FeieScreening;
  readonly itinerantRisk: ItinerantRisk;
};

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** IRS physical presence test threshold: 330 days in a foreign country. */
const FEIE_PHYSICAL_PRESENCE_THRESHOLD = 330;

/** Foreign-day count above which we flag the FEIE screening as "possible". */
const FEIE_FLAG_THRESHOLD = 200;

/** Minimum number of trips to multiple destinations that suggests itinerancy. */
const ITINERANT_MIN_TRIPS = 3;

/** Minimum trip length (days) to count as a "long" trip for itinerant risk. */
const ITINERANT_LONG_TRIP_DAYS = 30;

// ---------------------------------------------------------------------------
// FEIE screening
// ---------------------------------------------------------------------------

function screenFeie(workspace: Workspace, trips: readonly Trip[]): FeieScreening {
  const { foreignDays } = countTripDays(trips);
  const profileFlagsMost = workspace.outsideUS === "most";

  // Not applicable if no foreign travel at all and profile says none
  if (foreignDays === 0 && workspace.outsideUS === "none") {
    return {
      triggered: false,
      totalForeignDays: 0,
      threshold: FEIE_PHYSICAL_PRESENCE_THRESHOLD,
      explanation: "No foreign travel detected. FEIE screening not applicable.",
      status: "not-applicable",
    };
  }

  // Likely: either profile says "most" time outside US or foreign days >= threshold
  if (profileFlagsMost || foreignDays >= FEIE_PHYSICAL_PRESENCE_THRESHOLD) {
    return {
      triggered: true,
      totalForeignDays: foreignDays,
      threshold: FEIE_PHYSICAL_PRESENCE_THRESHOLD,
      explanation:
        foreignDays >= FEIE_PHYSICAL_PRESENCE_THRESHOLD
          ? `${foreignDays} foreign days detected — meets the 330-day physical presence threshold. FEIE may apply.`
          : `Profile indicates most time spent outside the US (${foreignDays} foreign days logged). FEIE may apply.`,
      status: "likely",
    };
  }

  // Possible: notable foreign travel but below threshold
  if (foreignDays > FEIE_FLAG_THRESHOLD) {
    return {
      triggered: true,
      totalForeignDays: foreignDays,
      threshold: FEIE_PHYSICAL_PRESENCE_THRESHOLD,
      explanation:
        `${foreignDays} foreign days detected — below the 330-day threshold but significant foreign presence. Review whether a qualifying 12-month period exists.`,
      status: "possible",
    };
  }

  // Some foreign travel but not enough to flag
  return {
    triggered: false,
    totalForeignDays: foreignDays,
    threshold: FEIE_PHYSICAL_PRESENCE_THRESHOLD,
    explanation:
      foreignDays > 0
        ? `${foreignDays} foreign days detected — below screening threshold. FEIE unlikely to apply.`
        : "No foreign travel detected. FEIE screening not applicable.",
    status: "not-applicable",
  };
}

// ---------------------------------------------------------------------------
// Itinerant risk screening
// ---------------------------------------------------------------------------

function screenItinerantRisk(
  workspace: Workspace,
  trips: readonly Trip[],
): ItinerantRisk {
  const riskFactors: string[] = [];

  // Factor: no home base declared
  const noHomeBase =
    workspace.homeBase === "none" || workspace.homeBase === "";
  if (noHomeBase) {
    riskFactors.push("No home base declared in tax profile.");
  }

  // Factor: did not maintain a home base
  const notMaintained = workspace.maintainedHomeBase === "no";
  if (notMaintained) {
    riskFactors.push("Home base was not maintained during the tax year.");
  }

  // Factor: multiple long trips to different destinations
  const longTrips = trips.filter((t) => {
    const start = new Date(t.startDate);
    const end = new Date(t.endDate);
    const days = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1);
    return days >= ITINERANT_LONG_TRIP_DAYS;
  });

  if (longTrips.length >= 2) {
    riskFactors.push(
      `${longTrips.length} trips of ${ITINERANT_LONG_TRIP_DAYS}+ days detected.`,
    );
  }

  // Factor: many trips to distinct destinations
  const uniqueDestinations = new Set(
    trips.map((t) => t.destination.toLowerCase().trim()),
  );
  if (trips.length >= ITINERANT_MIN_TRIPS && uniqueDestinations.size >= ITINERANT_MIN_TRIPS) {
    riskFactors.push(
      `${trips.length} trips to ${uniqueDestinations.size} distinct destinations.`,
    );
  }

  // Factor: foreign destinations with no maintained home
  const foreignTrips = trips.filter((t) => isLikelyForeign(t.destination));
  if (foreignTrips.length > 0 && (noHomeBase || notMaintained)) {
    riskFactors.push(
      `${foreignTrips.length} foreign trip(s) without a maintained home base.`,
    );
  }

  // Determine status
  if (riskFactors.length === 0) {
    return {
      triggered: false,
      explanation: "No itinerant-risk indicators detected.",
      riskFactors,
      status: "clear",
    };
  }

  const isWarning =
    (noHomeBase || notMaintained) && riskFactors.length >= 2;

  return {
    triggered: true,
    explanation: isWarning
      ? "Multiple indicators suggest the taxpayer may lack a fixed tax home (itinerant status). IRS may deny travel deductions."
      : "Some itinerant-risk factors detected. Review travel pattern to confirm a fixed tax home exists.",
    riskFactors,
    status: isWarning ? "warning" : "review",
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export const TravelScreeningService = {
  /**
   * Run FEIE and itinerant-risk screening against the workspace
   * profile and trip data. Returns advisory flags only — not
   * authoritative tax determinations.
   */
  screen(workspace: Workspace, trips: readonly Trip[]): TravelScreeningResult {
    return {
      feieScreening: screenFeie(workspace, trips),
      itinerantRisk: screenItinerantRisk(workspace, trips),
    };
  },
} as const;
