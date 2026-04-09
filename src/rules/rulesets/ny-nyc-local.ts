/**
 * NY / NYC local rules — authoritative overlays for New York State
 * and New York City jurisdictions.
 *
 * TAX-06: These rules evaluate at the workspace-profile level, screening
 * for NY standard-vs-itemized treatment, NY SALT differences, UBT
 * (Unincorporated Business Tax), and MCTMT (Metropolitan Commuter
 * Transportation Mobility Tax).
 *
 * All thresholds and rates are sourced from TAX_CONSTANTS (versioned).
 */

import {
  TAX_CONSTANTS,
  type FilingStatus,
  type NYFilingStatus,
} from "~/lib/tax-constants";
import type { Rule, RuleContext, RuleResult } from "../types";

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
// NY rules (jurisdiction: 'ny')
// ---------------------------------------------------------------------------

/**
 * NY standard vs. itemized comparison rule.
 *
 * NY has its own, lower standard deduction. A taxpayer who takes the
 * federal standard deduction may still benefit from itemizing on the
 * NY return (or vice-versa). This rule flags when the NY itemized
 * total exceeds the NY standard deduction, indicating the filer
 * should itemize at the state level.
 *
 * Because this is a workspace-level screen (not per-claim), the rule
 * applies to all categories and uses the workspace profile data.
 */
const nyStandardVsItemizedRule: Rule = {
  id: "ny-standard-vs-itemized",
  name: "NY standard vs. itemized deduction comparison",
  jurisdiction: "ny",
  applicableCategories: "*",
  taxYear: 2025,
  version: "2025-v1",
  evaluate: (ctx: RuleContext): RuleResult => {
    const { workspace, claim } = ctx;
    const filingStatus = workspace.filingStatus;

    const fedStd = federalStandard(filingStatus);
    const nyStd = nyStandard(filingStatus);

    const flags: string[] = [];
    const unresolvedFacts: string[] = [];

    // Flag the meaningful difference between federal and NY standard
    // deductions — NY's is substantially lower
    if (nyStd < fedStd) {
      flags.push("ny-standard-below-federal");
    }

    // If the claim is itemized, note that it may be deductible at the
    // NY level even when the federal return uses the standard deduction
    const category = claim.finalCategory || claim.suggestedCategory;
    const isItemized =
      category === "Charitable giving" ||
      category === "Medical / dental" ||
      category === "State / local taxes paid" ||
      category === "Mortgage interest" ||
      category === "Real estate tax" ||
      category === "Casualty loss";

    if (isItemized) {
      return {
        ruleId: "ny-standard-vs-itemized",
        ruleName: "NY standard vs. itemized deduction comparison",
        jurisdiction: "ny",
        deductiblePercent: 100,
        ruleStatus: "review",
        explanation:
          `NY standard deduction ($${nyStd.toLocaleString()}) is lower than the federal standard ($${fedStd.toLocaleString()}) for ${filingStatus} filers. ` +
          `This itemized deduction may provide a benefit on the NY return even if the federal return uses the standard deduction.`,
        flags,
        unresolvedFacts,
      };
    }

    // For non-itemized claims, this rule is informational — allow through
    return {
      ruleId: "ny-standard-vs-itemized",
      ruleName: "NY standard vs. itemized deduction comparison",
      jurisdiction: "ny",
      deductiblePercent: claim.businessUsePercent ?? 100,
      ruleStatus: "allow",
      explanation:
        `NY standard deduction is $${nyStd.toLocaleString()} for ${filingStatus} filers (federal: $${fedStd.toLocaleString()}).`,
      flags,
      unresolvedFacts,
    };
  },
};

/**
 * NY SALT treatment rule.
 *
 * New York does not allow a deduction for state and local taxes paid
 * (SALT) on the NY return — unlike the federal Schedule A which allows
 * it (subject to the $10,000 cap). This rule flags claims in the
 * "State / local taxes paid" category as non-deductible at the NY level.
 */
const nySaltRule: Rule = {
  id: "ny-salt-treatment",
  name: "NY SALT treatment — no state deduction for SALT",
  jurisdiction: "ny",
  applicableCategories: ["State / local taxes paid"],
  taxYear: 2025,
  version: "2025-v1",
  evaluate: (): RuleResult => {
    return {
      ruleId: "ny-salt-treatment",
      ruleName: "NY SALT treatment — no state deduction for SALT",
      jurisdiction: "ny",
      deductiblePercent: 0,
      ruleStatus: "blocked",
      explanation:
        "New York does not allow a deduction for state and local taxes paid on the NY return. " +
        "This amount may still be deductible on the federal Schedule A (subject to the $10,000 SALT cap).",
      flags: ["ny-salt-disallowed"],
      unresolvedFacts: [],
    };
  },
};

// ---------------------------------------------------------------------------
// NYC rules (jurisdiction: 'nyc')
// ---------------------------------------------------------------------------

/**
 * NYC Unincorporated Business Tax (UBT) screening rule.
 *
 * Self-employed individuals doing business in NYC with gross business
 * income at or above the UBT threshold ($95,000 for 2025) are subject
 * to a 4% UBT on net business income.
 *
 * This is a workspace-level screen: it checks profile fields
 * (grossBusinessIncome, businessInNYC) rather than individual claim data.
 */
const nycUbtRule: Rule = {
  id: "nyc-ubt-screening",
  name: "NYC Unincorporated Business Tax (UBT) screening",
  jurisdiction: "nyc",
  applicableCategories: "*",
  taxYear: 2025,
  version: "2025-v1",
  evaluate: (ctx: RuleContext): RuleResult => {
    const { workspace } = ctx;
    const gross = Number(workspace.grossBusinessIncome ?? 0);
    const businessInNYC = workspace.businessInNYC;
    const { ubtThreshold, ubtRate } = TAX_CONSTANTS.nyc;

    const flags: string[] = [];
    const unresolvedFacts: string[] = [];

    // Check if UBT applies
    const meetsThreshold = gross >= ubtThreshold;
    const notExcluded = businessInNYC !== "no";
    const ubtApplies = meetsThreshold && notExcluded;

    if (businessInNYC === "unsure") {
      unresolvedFacts.push("business-in-nyc-unconfirmed");
    }

    if (ubtApplies) {
      const estimatedUbt = Math.round(gross * ubtRate);
      flags.push("ubt-likely");

      return {
        ruleId: "nyc-ubt-screening",
        ruleName: "NYC Unincorporated Business Tax (UBT) screening",
        jurisdiction: "nyc",
        deductiblePercent: ctx.claim.businessUsePercent ?? 100,
        ruleStatus: "review",
        explanation:
          `Gross business income ($${gross.toLocaleString()}) meets the NYC UBT threshold ($${ubtThreshold.toLocaleString()}). ` +
          `Business in NYC: ${businessInNYC}. ` +
          `Estimated UBT at ${(ubtRate * 100).toFixed(0)}%: ~$${estimatedUbt.toLocaleString()}. ` +
          `Each deductible business expense reduces UBT liability.`,
        flags,
        unresolvedFacts,
      };
    }

    // UBT does not apply
    if (!meetsThreshold) {
      return {
        ruleId: "nyc-ubt-screening",
        ruleName: "NYC Unincorporated Business Tax (UBT) screening",
        jurisdiction: "nyc",
        deductiblePercent: ctx.claim.businessUsePercent ?? 100,
        ruleStatus: "allow",
        explanation:
          `Gross business income ($${gross.toLocaleString()}) is below the NYC UBT threshold ($${ubtThreshold.toLocaleString()}). UBT does not apply.`,
        flags,
        unresolvedFacts,
      };
    }

    // businessInNYC === "no"
    return {
      ruleId: "nyc-ubt-screening",
      ruleName: "NYC Unincorporated Business Tax (UBT) screening",
      jurisdiction: "nyc",
      deductiblePercent: ctx.claim.businessUsePercent ?? 100,
      ruleStatus: "allow",
      explanation:
        `No business conducted in NYC (businessInNYC: ${businessInNYC}). UBT does not apply.`,
      flags,
      unresolvedFacts,
    };
  },
};

/**
 * MCTMT (Metropolitan Commuter Transportation Mobility Tax) screening rule.
 *
 * Self-employed individuals with net earnings from self-employment
 * allocated to the MCTD (Metropolitan Commuter Transportation District)
 * at or above the threshold ($50,000 for 2025) are subject to the MCTMT.
 *
 * Rate depends on zone:
 *  - Zone 1 (NYC, Rockland, Nassau, Suffolk, Westchester): 0.60%
 *  - Zone 2 (Dutchess, Orange, Putnam): 0.34%
 *
 * Profile field businessInMCTD encodes zone: "yes" = Zone 1,
 * other truthy values (e.g. "zone2") = Zone 2, "no" = not applicable.
 */
const nycMctmtRule: Rule = {
  id: "nyc-mctmt-screening",
  name: "MCTMT (Metropolitan Commuter Transportation Mobility Tax) screening",
  jurisdiction: "nyc",
  applicableCategories: "*",
  taxYear: 2025,
  version: "2025-v1",
  evaluate: (ctx: RuleContext): RuleResult => {
    const { workspace } = ctx;
    const mctdIncome = Number(workspace.mctdIncome ?? 0);
    const businessInMCTD = workspace.businessInMCTD;
    const { threshold, rateZone1, rateZone2 } = TAX_CONSTANTS.mctmt;

    const flags: string[] = [];
    const unresolvedFacts: string[] = [];

    // Check if MCTMT applies
    const meetsThreshold = mctdIncome >= threshold;
    const notExcluded = businessInMCTD !== "no";
    const mctmtApplies = meetsThreshold && notExcluded;

    if (businessInMCTD === "unsure") {
      unresolvedFacts.push("business-in-mctd-unconfirmed");
    }

    if (mctmtApplies) {
      // Zone 1 if "yes", Zone 2 otherwise (matches local-flags logic)
      const isZone1 = businessInMCTD === "yes";
      const rate = isZone1 ? rateZone1 : rateZone2;
      const zoneName = isZone1 ? "Zone 1" : "Zone 2";
      const estimatedMctmt = Math.round(mctdIncome * rate);
      flags.push("mctmt-likely");

      return {
        ruleId: "nyc-mctmt-screening",
        ruleName:
          "MCTMT (Metropolitan Commuter Transportation Mobility Tax) screening",
        jurisdiction: "nyc",
        deductiblePercent: ctx.claim.businessUsePercent ?? 100,
        ruleStatus: "review",
        explanation:
          `MCTD-allocated income ($${mctdIncome.toLocaleString()}) meets the MCTMT threshold ($${threshold.toLocaleString()}). ` +
          `${zoneName} rate: ${(rate * 100).toFixed(2)}%. ` +
          `Estimated MCTMT: ~$${estimatedMctmt.toLocaleString()}.`,
        flags,
        unresolvedFacts,
      };
    }

    // MCTMT does not apply
    if (!meetsThreshold) {
      return {
        ruleId: "nyc-mctmt-screening",
        ruleName:
          "MCTMT (Metropolitan Commuter Transportation Mobility Tax) screening",
        jurisdiction: "nyc",
        deductiblePercent: ctx.claim.businessUsePercent ?? 100,
        ruleStatus: "allow",
        explanation:
          `MCTD-allocated income ($${mctdIncome.toLocaleString()}) is below the MCTMT threshold ($${threshold.toLocaleString()}). MCTMT does not apply.`,
        flags,
        unresolvedFacts,
      };
    }

    // businessInMCTD === "no"
    return {
      ruleId: "nyc-mctmt-screening",
      ruleName:
        "MCTMT (Metropolitan Commuter Transportation Mobility Tax) screening",
      jurisdiction: "nyc",
      deductiblePercent: ctx.claim.businessUsePercent ?? 100,
      ruleStatus: "allow",
      explanation:
        `No business conducted in MCTD (businessInMCTD: ${businessInMCTD}). MCTMT does not apply.`,
      flags,
      unresolvedFacts,
    };
  },
};

// ---------------------------------------------------------------------------
// Exported collection
// ---------------------------------------------------------------------------

export const NY_NYC_LOCAL_RULES: readonly Rule[] = [
  // NY state-level rules (more specific: SALT category match first)
  nySaltRule,
  nyStandardVsItemizedRule,
  // NYC rules (workspace-level screens)
  nycUbtRule,
  nycMctmtRule,
];
