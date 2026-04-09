import {
  IMPORT_LIBRARY,
  TRIP_LIBRARY,
  type ClaimSeed,
  type TripSeed,
  type UploadMatcher,
} from "./seed-data";
import { ClaimService } from "~/services/claim";
import { TripService } from "~/services/trip";
import { EvidenceService } from "~/services/evidence";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Ensure a trip exists for the given workspace and trip key.
 * Returns the trip's ID if a matching key is found in TRIP_LIBRARY,
 * or null if no trip key was provided.
 */
function ensureTrip(
  workspaceId: string,
  tripKey: string | undefined,
): string | null {
  if (!tripKey) return null;

  const existing = TripService.getByKey(workspaceId, tripKey);
  if (existing) return existing.id;

  const template = TRIP_LIBRARY[tripKey];
  if (!template) return null;

  const trip = TripService.create({
    workspaceId,
    key: template.key,
    title: template.title,
    origin: template.origin,
    destination: template.destination,
    startDate: template.startDate,
    endDate: template.endDate,
    primaryPurpose: template.primaryPurpose,
    businessDays: template.businessDays,
    personalDays: template.personalDays,
    taxHomeMaintained: template.taxHomeMaintained,
    duplicateLivingCosts: template.duplicateLivingCosts,
    notes: template.notes,
    status: template.status,
  });

  return trip.id;
}

/**
 * Seed a list of claim seeds for a workspace, creating evidence and
 * trip records as needed. Skips claims whose fingerprints already exist
 * (idempotent).
 */
function seedClaims(
  workspaceId: string,
  seeds: readonly ClaimSeed[],
): number {
  let created = 0;

  for (const seed of seeds) {
    const existing = ClaimService.findByFingerprint(
      workspaceId,
      seed.fingerprint,
    );
    if (existing) continue;

    const tripId = ensureTrip(workspaceId, seed.tripKey);

    const claim = ClaimService.create({
      workspaceId,
      fingerprint: seed.fingerprint,
      title: seed.title,
      vendor: seed.vendor,
      date: seed.date,
      amountMinor: seed.amountMinor,
      suggestedCategory: seed.suggestedCategory,
      confidence: seed.confidence,
      status: seed.status ?? "unreviewed",
      client: seed.client ?? "",
      tripId,
      businessPurpose: seed.businessPurpose ?? "",
      businessUsePercent: seed.businessUsePercent ?? 100,
      notes: seed.notes ?? "",
      duplicateHintKey: seed.duplicateHintKey ?? null,
      claimType: seed.claimType ?? "business",
    });

    for (const ev of seed.evidence) {
      EvidenceService.create({
        claimId: claim.id,
        type: ev.type,
        label: ev.label,
        kind: ev.kind,
      });
    }

    created++;
  }

  return created;
}

// ---------------------------------------------------------------------------
// DemoAdapter
// ---------------------------------------------------------------------------

export const DemoAdapter = {
  /**
   * Seed claims and trips from the import library for a Gmail account.
   * Returns counts of newly created records.
   */
  seedGmailImport(
    workspaceId: string,
    email: string,
  ): { claimsCreated: number; tripsCreated: number } {
    const seeds = IMPORT_LIBRARY.gmail[email];
    if (!seeds) {
      return { claimsCreated: 0, tripsCreated: 0 };
    }

    const tripsBefore = TripService.list(workspaceId).length;
    const claimsCreated = seedClaims(workspaceId, seeds);
    const tripsAfter = TripService.list(workspaceId).length;

    return {
      claimsCreated,
      tripsCreated: tripsAfter - tripsBefore,
    };
  },

  /**
   * Seed claims from filename-matched upload data.
   * Matches the filename against each upload matcher's regex and seeds
   * claims from the first match. Returns count of newly created claims.
   */
  seedUploadImport(
    workspaceId: string,
    filename: string,
  ): { claimsCreated: number } {
    const matcher = IMPORT_LIBRARY.uploadMatchers.find((m) =>
      m.test.test(filename),
    );
    if (!matcher) {
      return { claimsCreated: 0 };
    }

    const claimsCreated = seedClaims(workspaceId, matcher.seeds);
    return { claimsCreated };
  },

  /** Get the full TRIP_LIBRARY entries as an array. */
  getTripSeeds(): TripSeed[] {
    return Object.values(TRIP_LIBRARY);
  },

  /** Get the upload matchers for display or testing. */
  getUploadMatchers(): UploadMatcher[] {
    return [...IMPORT_LIBRARY.uploadMatchers];
  },
} as const;
