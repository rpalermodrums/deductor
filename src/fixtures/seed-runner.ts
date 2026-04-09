// ---------------------------------------------------------------------------
// Seed runner — inserts fixture data into a workspace.
//
// This is a standalone function (not a CLI script) that can be called from
// tests, CLI scripts, or the server layer. It uses the fixture libraries
// to create deterministic claim, trip, and evidence records.
// ---------------------------------------------------------------------------

import { ClaimService } from "~/services/claim";
import { TripService } from "~/services/trip";
import { EvidenceService } from "~/services/evidence";
import { GmailAccountService } from "~/services/gmail-account";
import { FIXTURE_CLAIMS, FIXTURE_CLAIM_TRIP_LINKS } from "./claims";
import { FIXTURE_TRIPS } from "./trips";
import { FIXTURE_EVIDENCE } from "./evidence";

export type SeedOptions = {
  readonly claims?: boolean;
  readonly trips?: boolean;
  readonly gmailAccounts?: boolean;
};

const DEFAULT_OPTIONS: Required<SeedOptions> = {
  claims: true,
  trips: true,
  gmailAccounts: false,
};

/**
 * Demo Gmail accounts created when gmailAccounts option is true.
 * These are stub accounts (no real OAuth tokens) for development use.
 */
const FIXTURE_GMAIL_ACCOUNTS = [
  "fixtures-primary@gmail.com",
  "fixtures-alt@gmail.com",
] as const;

/**
 * Seed fixture data into the given workspace.
 *
 * Trips are created first so that claims can reference them via tripId.
 * Evidence is created after claims since it references claimId.
 *
 * Idempotent: skips records whose fingerprint/key already exists.
 */
export async function seedFixtures(
  workspaceId: string,
  options?: SeedOptions,
): Promise<{ tripsCreated: number; claimsCreated: number; evidenceCreated: number }> {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  let tripsCreated = 0;
  let claimsCreated = 0;
  let evidenceCreated = 0;

  // --- Trips ---
  if (opts.trips) {
    for (const tripFixture of FIXTURE_TRIPS) {
      const existing = TripService.getByKey(workspaceId, tripFixture.key);
      if (existing) continue;

      TripService.create({ workspaceId, ...tripFixture });
      tripsCreated++;
    }
  }

  // --- Claims + Evidence ---
  if (opts.claims) {
    for (const claimFixture of FIXTURE_CLAIMS) {
      const existing = ClaimService.findByFingerprint(workspaceId, claimFixture.fingerprint);
      if (existing) continue;

      // Resolve tripId from the fixture trip-link map
      const tripKey = FIXTURE_CLAIM_TRIP_LINKS[claimFixture.fingerprint];
      const tripId = tripKey
        ? TripService.getByKey(workspaceId, tripKey)?.id ?? null
        : null;

      const claim = ClaimService.create({
        workspaceId,
        ...claimFixture,
        tripId,
      });
      claimsCreated++;

      // Attach evidence if defined for this claim
      const evidenceFixtures = FIXTURE_EVIDENCE[claimFixture.fingerprint];
      if (evidenceFixtures) {
        for (const evFixture of evidenceFixtures) {
          EvidenceService.create({ claimId: claim.id, ...evFixture });
          evidenceCreated++;
        }
      }
    }
  }

  // --- Gmail accounts (stubs) ---
  if (opts.gmailAccounts) {
    for (const email of FIXTURE_GMAIL_ACCOUNTS) {
      GmailAccountService.connect(workspaceId, email);
    }
  }

  return { tripsCreated, claimsCreated, evidenceCreated };
}
