// ---------------------------------------------------------------------------
// Evidence fixtures — evidence records linked to claim fixtures by fingerprint.
//
// Each entry maps a claim fingerprint to its evidence items. The seed runner
// creates these after inserting the parent claim.
// ---------------------------------------------------------------------------

import type { CreateEvidenceInput } from "~/services/evidence";

/** An evidence fixture without the runtime-supplied claimId. */
export type EvidenceFixture = Omit<CreateEvidenceInput, "claimId">;

/**
 * Map from claim fingerprint to its evidence items.
 * Only claims that have evidence need entries here.
 */
export const FIXTURE_EVIDENCE: Readonly<Record<string, readonly EvidenceFixture[]>> = {
  fix_aws_monthly_2025_03: [
    { type: "gmail", label: "AWS invoice email", kind: "invoice" },
  ],
  fix_dinner_client_2025_04_12: [
    { type: "gmail", label: "OpenTable reservation", kind: "reservation" },
  ],
  fix_flight_sf_2025_07: [
    { type: "gmail", label: "United confirmation email", kind: "receipt" },
  ],
  fix_amex_sf_flight_2025_07: [
    { type: "upload", label: "Amex card statement line", kind: "statement" },
  ],
  fix_hotel_sf_2025_07: [
    { type: "upload", label: "Hotel folio PDF", kind: "folio" },
  ],
  fix_tmobile_2025_06: [
    { type: "upload", label: "Phone bill statement", kind: "statement" },
  ],
  fix_macbook_2025_05: [
    { type: "upload", label: "Apple receipt PDF", kind: "receipt" },
  ],
  fix_charity_2025_11: [
    { type: "gmail", label: "Donation receipt email", kind: "receipt" },
  ],
  fix_ny_est_tax_2025_q3: [
    { type: "upload", label: "Payment confirmation", kind: "statement" },
  ],
  fix_wework_2025_04: [
    { type: "gmail", label: "WeWork receipt", kind: "receipt" },
  ],
  fix_medical_copay_2025_03: [
    { type: "upload", label: "Medical invoice", kind: "invoice" },
  ],
} as const;
