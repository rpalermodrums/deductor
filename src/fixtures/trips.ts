// ---------------------------------------------------------------------------
// Trip fixtures — representative trip records for testing and development.
//
// Covers: purely business, mixed-purpose, personal, and needs-review trips.
// Keys are deterministic strings used for linking claims to trips.
// ---------------------------------------------------------------------------

import type { CreateTripInput } from "~/services/trip";

/** A fixture trip without the runtime-supplied workspaceId. */
export type TripFixture = Omit<CreateTripInput, "workspaceId">;

export const FIXTURE_TRIPS: readonly TripFixture[] = [
  // 1. Business trip — mostly clean, reviewed
  {
    key: "fix_sf_jul_2025",
    title: "NYC → San Francisco → NYC",
    origin: "NYC",
    destination: "San Francisco",
    startDate: "2025-07-08",
    endDate: "2025-07-12",
    primaryPurpose: "business",
    businessDays: 4,
    personalDays: 1,
    taxHomeMaintained: "yes",
    duplicateLivingCosts: "yes",
    notes: "Client onsite meetings. Mostly clean travel facts.",
    status: "reviewed",
  },

  // 2. Mixed trip — needs allocation review
  {
    key: "fix_lisbon_apr_2025",
    title: "NYC → Lisbon → NYC",
    origin: "NYC",
    destination: "Lisbon",
    startDate: "2025-04-02",
    endDate: "2025-04-18",
    primaryPurpose: "mixed",
    businessDays: 8,
    personalDays: 8,
    taxHomeMaintained: "unsure",
    duplicateLivingCosts: "unsure",
    notes: "Private stays + coworking. Need home base and duplicate living cost facts.",
    status: "needs-review",
  },

  // 3. Personal trip — should not generate deductions
  {
    key: "fix_cancun_dec_2025",
    title: "NYC → Cancun → NYC",
    origin: "NYC",
    destination: "Cancun",
    startDate: "2025-12-20",
    endDate: "2025-12-28",
    primaryPurpose: "personal",
    businessDays: 0,
    personalDays: 8,
    taxHomeMaintained: "yes",
    duplicateLivingCosts: "no",
    notes: "Holiday vacation. No business purpose.",
    status: "reviewed",
  },

  // 4. Long mixed trip — needs review
  {
    key: "fix_mexico_sep_2025",
    title: "NYC → Mexico City",
    origin: "NYC",
    destination: "Mexico City",
    startDate: "2025-09-03",
    endDate: "2025-10-01",
    primaryPurpose: "mixed",
    businessDays: 15,
    personalDays: 13,
    taxHomeMaintained: "yes",
    duplicateLivingCosts: "yes",
    notes: "Long stay with coworking and recurring lodging. Needs tighter allocation.",
    status: "needs-review",
  },
] as const;
