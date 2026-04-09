// ---------------------------------------------------------------------------
// Fixture library — barrel export
//
// Available fixtures:
//
//   FIXTURE_CLAIMS          12 representative claims covering business expenses,
//                           itemized deductions, travel-linked, duplicates,
//                           partial business use, and rejected claims.
//
//   FIXTURE_CLAIM_TRIP_LINKS  Mapping of claim fingerprints to trip keys for
//                             travel-linked claims.
//
//   FIXTURE_TRIPS           4 trips: business, mixed (x2), and personal.
//
//   FIXTURE_EVIDENCE        Evidence records keyed by claim fingerprint.
//                           Covers gmail receipts, upload statements, etc.
//
//   FIXTURE_WORKSPACE_PROFILES  5 workspace profiles: NYC freelancer, NY
//                               non-NYC resident, non-resident, digital nomad,
//                               and blank slate.
//
// Seed runner:
//
//   seedFixtures(workspaceId, options?)
//     Inserts fixture data into a workspace. Options allow selective seeding
//     of claims, trips, and Gmail account stubs. Idempotent — skips records
//     whose fingerprint or key already exists.
//
// CLI scripts (run with npx tsx):
//
//   npx tsx src/fixtures/seed-cli.ts           Seed fixtures into default workspace
//   npx tsx src/fixtures/seed-cli.ts --demo    Seed full demo dataset instead
//   npx tsx src/fixtures/seed-cli.ts --gmail   Include stub Gmail accounts
//   npx tsx src/fixtures/reset-cli.ts          Reset workspace to blank
//
// npm scripts:
//
//   npm run db:seed       Seed fixture data
//   npm run db:reset      Reset to blank workspace
//   npm run db:fresh      Reset + migrate + seed (clean start)
// ---------------------------------------------------------------------------

export { FIXTURE_CLAIMS, FIXTURE_CLAIM_TRIP_LINKS } from "./claims";
export type { ClaimFixture } from "./claims";

export { FIXTURE_TRIPS } from "./trips";
export type { TripFixture } from "./trips";

export { FIXTURE_EVIDENCE } from "./evidence";
export type { EvidenceFixture } from "./evidence";

export { FIXTURE_WORKSPACE_PROFILES } from "./workspace";
export type { WorkspaceProfileFixture } from "./workspace";

export { seedFixtures } from "./seed-runner";
export type { SeedOptions } from "./seed-runner";
