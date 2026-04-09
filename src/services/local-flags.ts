import {
  TAX_CONSTANTS,
  type FilingStatus,
  type NYFilingStatus,
} from "~/lib/tax-constants";
import type { ProfileFields } from "~/services/workspace";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type LocalFlags = {
  /** Federal standard deduction for the current filing status (dollars). */
  readonly federalStandardAmount: number;
  /** NY standard deduction for the current filing status (dollars). */
  readonly nyStandardAmount: number;
  /** Total federal itemized deductions so far (cents). 0 until claims exist. */
  readonly federalItemizedTotal: number;
  /** Total NY itemized deductions so far (cents). 0 until claims exist. */
  readonly nyItemizedTotal: number;
  /** Whether the federal itemized total exceeds the standard deduction. */
  readonly federalItemizedAhead: boolean;
  /** Whether the NY itemized total exceeds the standard deduction. */
  readonly nyItemizedAhead: boolean;
  /** Whether NYC UBT may apply based on gross income and business presence. */
  readonly ubtPossible: boolean;
  /** Rough UBT estimate (cents). 0 when UBT is not triggered. */
  readonly ubtEstimatedMinor: number;
  /** Gross business income from the profile (dollars). */
  readonly grossBusinessIncome: number;
  /** NYC UBT threshold (dollars). */
  readonly ubtThreshold: number;
  /** Whether MCTMT may apply based on MCTD income and business presence. */
  readonly mctmtPossible: boolean;
  /** Rough MCTMT estimate (cents). 0 when MCTMT is not triggered. */
  readonly mctmtEstimatedMinor: number;
  /** MCTD allocated income from the profile (dollars). */
  readonly mctdIncome: number;
  /** MCTMT threshold (dollars). */
  readonly mctmtThreshold: number;
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function federalStandard(filingStatus: string): number {
  const lookup = TAX_CONSTANTS.federal.standardDeduction;
  return lookup[filingStatus as FilingStatus] ?? lookup.single;
}

function nyStandard(filingStatus: string): number {
  const lookup = TAX_CONSTANTS.ny.standardDeduction;
  return lookup[filingStatus as NYFilingStatus] ?? lookup.single;
}

// ---------------------------------------------------------------------------
// Core computation — pure & deterministic
// ---------------------------------------------------------------------------

/**
 * Compute local-flag values from a workspace profile.
 *
 * `federalItemizedMinor` and `nyItemizedMinor` default to 0 so callers
 * can omit them until claims tables exist.
 */
export function computeLocalFlags(
  profile: ProfileFields,
  options: {
    readonly federalItemizedMinor?: number;
    readonly nyItemizedMinor?: number;
  } = {},
): LocalFlags {
  const federalItemizedMinor = options.federalItemizedMinor ?? 0;
  const nyItemizedMinor = options.nyItemizedMinor ?? 0;

  const fedStd = federalStandard(profile.filingStatus);
  const nyStd = nyStandard(profile.filingStatus);

  // Convert standard deductions from dollars to cents for comparison
  const fedStdMinor = fedStd * 100;
  const nyStdMinor = nyStd * 100;

  const gross = Number(profile.grossBusinessIncome ?? 0);
  const mctd = Number(profile.mctdIncome ?? 0);

  const { nyc, mctmt } = TAX_CONSTANTS;

  const ubtPossible =
    gross >= nyc.ubtThreshold && profile.businessInNYC !== "no";
  const mctmtPossible =
    mctd >= mctmt.threshold && profile.businessInMCTD !== "no";

  return {
    federalStandardAmount: fedStd,
    nyStandardAmount: nyStd,
    federalItemizedTotal: federalItemizedMinor,
    nyItemizedTotal: nyItemizedMinor,
    federalItemizedAhead: federalItemizedMinor >= fedStdMinor,
    nyItemizedAhead: nyItemizedMinor >= nyStdMinor,
    ubtPossible,
    ubtEstimatedMinor: ubtPossible
      ? Math.round(gross * nyc.ubtRate * 100)
      : 0,
    grossBusinessIncome: gross,
    ubtThreshold: nyc.ubtThreshold,
    mctmtPossible,
    mctmtEstimatedMinor: mctmtPossible
      ? Math.round(
          mctd *
            (profile.businessInMCTD === "yes"
              ? mctmt.rateZone1
              : mctmt.rateZone2) *
            100,
        )
      : 0,
    mctdIncome: mctd,
    mctmtThreshold: mctmt.threshold,
  };
}
