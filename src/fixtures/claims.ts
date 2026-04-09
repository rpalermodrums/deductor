// ---------------------------------------------------------------------------
// Claim fixtures — representative claims for testing and development.
//
// Covers all major categories: business expenses, itemized deductions,
// travel-linked claims, duplicate-hint pairs, partial business use, and
// rejected/accepted status variations.
//
// NOTE: Fingerprints are deterministic strings (not UUIDs). The actual
// claim IDs are generated at insert time by ClaimService.create().
// ---------------------------------------------------------------------------

import type { CreateClaimInput } from "~/services/claim";

/** A fixture claim without the runtime-supplied workspaceId. */
export type ClaimFixture = Omit<CreateClaimInput, "workspaceId">;

export const FIXTURE_CLAIMS: readonly ClaimFixture[] = [
  // 1. Standard business expense — SaaS (accepted, high confidence)
  {
    fingerprint: "fix_aws_monthly_2025_03",
    title: "AWS March invoice",
    vendor: "Amazon Web Services",
    date: "2025-03-01",
    amountMinor: 9500,
    suggestedCategory: "Software / SaaS",
    confidence: "high",
    status: "accepted",
    client: "Gig A",
    businessPurpose: "Cloud infrastructure for client project",
    businessUsePercent: 100,
    claimType: "business",
  },

  // 2. Business meal — needs attendee note (unreviewed, medium confidence)
  {
    fingerprint: "fix_dinner_client_2025_04_12",
    title: "Dinner with client — Per Se",
    vendor: "Per Se",
    date: "2025-04-12",
    amountMinor: 34500,
    suggestedCategory: "Business meals",
    confidence: "medium",
    status: "unreviewed",
    client: "Gig B",
    businessPurpose: "",
    notes: "Needs attendee names and business purpose documentation",
    claimType: "business",
  },

  // 3. Travel-linked claim — flight (will be linked to a trip at seed time)
  {
    fingerprint: "fix_flight_sf_2025_07",
    duplicateHintKey: "fix_dup_sf_flight",
    title: "United flight — SFO client trip",
    vendor: "United Airlines",
    date: "2025-07-08",
    amountMinor: 48700,
    suggestedCategory: "Flights / long-distance travel",
    confidence: "medium",
    status: "unreviewed",
    client: "Gig B",
    notes: "Pending trip review for deductibility",
    claimType: "business",
  },

  // 4. Duplicate counterpart — card statement line for the same flight
  {
    fingerprint: "fix_amex_sf_flight_2025_07",
    duplicateHintKey: "fix_dup_sf_flight",
    title: "Amex posted — United Airlines",
    vendor: "AMEX / United",
    date: "2025-07-08",
    amountMinor: 48700,
    suggestedCategory: "Flights / long-distance travel",
    confidence: "medium",
    client: "Gig B",
    notes: "Likely duplicate of airline receipt",
    claimType: "business",
  },

  // 5. Lodging — travel-linked (will be linked to trip at seed time)
  {
    fingerprint: "fix_hotel_sf_2025_07",
    title: "Hotel Zetta — client week",
    vendor: "Hotel Zetta",
    date: "2025-07-09",
    amountMinor: 72000,
    suggestedCategory: "Lodging",
    confidence: "medium",
    status: "unreviewed",
    client: "Gig B",
    claimType: "business",
  },

  // 6. Partial business use — phone bill
  {
    fingerprint: "fix_tmobile_2025_06",
    title: "T-Mobile monthly bill",
    vendor: "T-Mobile",
    date: "2025-06-15",
    amountMinor: 9500,
    suggestedCategory: "Phone / internet",
    confidence: "medium",
    status: "accepted",
    client: "Shared",
    businessUsePercent: 70,
    claimType: "business",
  },

  // 7. Equipment — partial business use, high value
  {
    fingerprint: "fix_macbook_2025_05",
    title: "Apple MacBook Pro 14\"",
    vendor: "Apple",
    date: "2025-05-20",
    amountMinor: 199900,
    suggestedCategory: "Devices / equipment",
    confidence: "medium",
    client: "Shared",
    businessUsePercent: 85,
    notes: "Review expense-now vs capitalization",
    claimType: "business",
  },

  // 8. Itemized deduction — charitable giving
  {
    fingerprint: "fix_charity_2025_11",
    title: "Donation to Code.org",
    vendor: "Code.org",
    date: "2025-11-01",
    amountMinor: 50000,
    suggestedCategory: "Charitable giving",
    confidence: "high",
    status: "accepted",
    claimType: "itemized",
  },

  // 9. Itemized deduction — state tax payment
  {
    fingerprint: "fix_ny_est_tax_2025_q3",
    title: "NY estimated tax Q3",
    vendor: "New York State",
    date: "2025-09-15",
    amountMinor: 420000,
    suggestedCategory: "State / local taxes paid",
    confidence: "high",
    status: "accepted",
    claimType: "itemized",
  },

  // 10. Rejected claim — personal expense incorrectly flagged
  {
    fingerprint: "fix_personal_gym_2025_08",
    title: "Equinox membership",
    vendor: "Equinox",
    date: "2025-08-01",
    amountMinor: 21500,
    suggestedCategory: "Health / wellness",
    confidence: "low",
    status: "rejected",
    notes: "Personal expense — not deductible",
    claimType: "business",
  },

  // 11. Coworking space — accepted business expense
  {
    fingerprint: "fix_wework_2025_04",
    title: "WeWork hot desk — April",
    vendor: "WeWork",
    date: "2025-04-01",
    amountMinor: 4500,
    suggestedCategory: "Coworking / office space",
    confidence: "high",
    status: "accepted",
    client: "Gig A",
    claimType: "business",
  },

  // 12. Itemized deduction — medical
  {
    fingerprint: "fix_medical_copay_2025_03",
    title: "Doctor visit co-pay",
    vendor: "NYC Medical Associates",
    date: "2025-03-10",
    amountMinor: 15000,
    suggestedCategory: "Medical / dental",
    confidence: "high",
    status: "accepted",
    claimType: "itemized",
  },
] as const;

/**
 * Mapping of fixture fingerprints to trip keys. Used by the seed runner
 * to link travel-related claims to their corresponding trip fixtures.
 */
export const FIXTURE_CLAIM_TRIP_LINKS: Readonly<Record<string, string>> = {
  fix_flight_sf_2025_07: "fix_sf_jul_2025",
  fix_amex_sf_flight_2025_07: "fix_sf_jul_2025",
  fix_hotel_sf_2025_07: "fix_sf_jul_2025",
};
