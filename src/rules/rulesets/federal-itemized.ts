/**
 * Federal Schedule A itemized deduction rules — TAX-05.
 *
 * Implements authoritative rules for each itemized category:
 *   - Charitable giving (cash: up to 60% of AGI)
 *   - Medical / dental (only amount exceeding 7.5% of AGI)
 *   - State / local taxes paid (SALT cap: $10,000 / $5,000 MFS)
 *   - Mortgage interest (deductible on first $750,000 / $375,000 MFS)
 *   - Real estate tax (included in SALT cap)
 *   - Casualty loss (federally declared disasters only)
 *
 * AGI proxy: workspace.grossBusinessIncome (imperfect but useful for
 * screening thresholds when no formal AGI is available).
 *
 * SALT cap tracking: state/local taxes paid + real estate tax share a
 * combined cap of $10,000 ($5,000 for MFS). Rules compute cumulative
 * SALT from allClaims and flag when the cap is approached or exceeded.
 */

import type { Rule, RuleContext, RuleResult } from "../types";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** SALT cap by filing status (dollars). */
const SALT_CAP_DEFAULT = 10_000;
const SALT_CAP_MFS = 5_000;

/** Medical deduction threshold as a fraction of AGI. */
const MEDICAL_AGI_THRESHOLD = 0.075;

/** Charitable cash contribution ceiling as a fraction of AGI. */
const CHARITABLE_CASH_AGI_CEILING = 0.6;

/** Mortgage acquisition debt limit by filing status (dollars). */
const MORTGAGE_DEBT_LIMIT_DEFAULT = 750_000;
const MORTGAGE_DEBT_LIMIT_MFS = 375_000;

/** Categories that count toward the SALT cap. */
const SALT_CATEGORIES = ["State / local taxes paid", "Real estate tax"] as const;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Return the effective AGI proxy (grossBusinessIncome) in dollars, or null. */
function agiProxy(ctx: RuleContext): number | null {
  const income = ctx.workspace.grossBusinessIncome;
  return income && income > 0 ? income : null;
}

/** Return the SALT cap in dollars for the workspace filing status. */
function saltCap(ctx: RuleContext): number {
  return ctx.workspace.filingStatus === "mfs"
    ? SALT_CAP_MFS
    : SALT_CAP_DEFAULT;
}

/**
 * Compute the cumulative SALT total (in cents) across all non-archived,
 * accepted-or-unreviewed claims in SALT categories, excluding the
 * current claim so the rule can reason about "before + this claim".
 */
function cumulativeSaltMinorExcluding(ctx: RuleContext): number {
  const currentId = ctx.claim.id;
  return ctx.allClaims
    .filter((c) => {
      if (c.id === currentId || c.archived) return false;
      if (c.status === "rejected") return false;
      const cat = c.finalCategory || c.suggestedCategory;
      return (SALT_CATEGORIES as readonly string[]).includes(cat);
    })
    .reduce((sum, c) => sum + (c.amountMinor ?? 0), 0);
}

// ---------------------------------------------------------------------------
// 1. Charitable giving
// ---------------------------------------------------------------------------

const charitableGivingRule: Rule = {
  id: "federal-itemized-charitable",
  name: "Charitable giving — Schedule A (cash contributions)",
  jurisdiction: "federal",
  applicableCategories: ["Charitable giving"],
  taxYear: 2025,
  version: "2025-v1",
  evaluate: (ctx: RuleContext): RuleResult => {
    const { claim } = ctx;
    const isUnreviewed = (claim.status || "unreviewed") === "unreviewed";

    const agi = agiProxy(ctx);
    const flags: string[] = [];
    const unresolvedFacts: string[] = [];

    // Check AGI ceiling for cash contributions (60% of AGI)
    if (agi !== null) {
      const ceilingCents = Math.round(agi * CHARITABLE_CASH_AGI_CEILING * 100);
      if ((claim.amountMinor ?? 0) > ceilingCents) {
        flags.push("charitable-exceeds-60pct-agi");
      }
    } else {
      unresolvedFacts.push(
        "No AGI available — cannot verify 60% cash contribution ceiling.",
      );
    }

    if (isUnreviewed) {
      return {
        ruleId: charitableGivingRule.id,
        ruleName: charitableGivingRule.name,
        jurisdiction: "federal",
        deductiblePercent: 100,
        ruleStatus: "review",
        explanation:
          "Charitable contribution detected. Accept after confirming donation recipient qualifies as a 501(c)(3) organization.",
        flags,
        unresolvedFacts,
      };
    }

    return {
      ruleId: charitableGivingRule.id,
      ruleName: charitableGivingRule.name,
      jurisdiction: "federal",
      deductiblePercent: 100,
      ruleStatus: flags.length > 0 ? "review" : "allow",
      explanation:
        flags.length > 0
          ? "Accepted charitable contribution — review flagged items before filing."
          : "Accepted charitable contribution (Schedule A).",
      flags,
      unresolvedFacts,
    };
  },
};

// ---------------------------------------------------------------------------
// 2. Medical / dental
// ---------------------------------------------------------------------------

const medicalDentalRule: Rule = {
  id: "federal-itemized-medical",
  name: "Medical / dental — Schedule A (7.5% AGI floor)",
  jurisdiction: "federal",
  applicableCategories: ["Medical / dental"],
  taxYear: 2025,
  version: "2025-v1",
  evaluate: (ctx: RuleContext): RuleResult => {
    const { claim } = ctx;
    const isUnreviewed = (claim.status || "unreviewed") === "unreviewed";

    const agi = agiProxy(ctx);
    const flags: string[] = [];
    const unresolvedFacts: string[] = [];

    if (agi === null) {
      unresolvedFacts.push(
        "No AGI available — cannot compute 7.5% floor. Set gross business income in Tax Profile.",
      );
    } else {
      // Only the amount exceeding 7.5% of AGI is deductible.
      // We flag this at the claim level; the summary-level floor
      // computation is handled by the itemized summary service.
      const floorCents = Math.round(agi * MEDICAL_AGI_THRESHOLD * 100);
      flags.push(`medical-agi-floor-${floorCents}`);
    }

    if (isUnreviewed) {
      return {
        ruleId: medicalDentalRule.id,
        ruleName: medicalDentalRule.name,
        jurisdiction: "federal",
        deductiblePercent: 100,
        ruleStatus: "review",
        explanation:
          "Medical/dental expense detected. Only the amount exceeding 7.5% of AGI is deductible on Schedule A. Accept after confirming this is a qualifying medical expense.",
        flags,
        unresolvedFacts,
      };
    }

    return {
      ruleId: medicalDentalRule.id,
      ruleName: medicalDentalRule.name,
      jurisdiction: "federal",
      deductiblePercent: 100,
      ruleStatus: unresolvedFacts.length > 0 ? "review" : "allow",
      explanation:
        "Accepted medical/dental expense (Schedule A). Note: only the cumulative amount exceeding 7.5% of AGI is deductible.",
      flags,
      unresolvedFacts,
    };
  },
};

// ---------------------------------------------------------------------------
// 3. State / local taxes paid
// ---------------------------------------------------------------------------

const stateLocalTaxRule: Rule = {
  id: "federal-itemized-salt-taxes",
  name: "State / local taxes paid — Schedule A (SALT cap)",
  jurisdiction: "federal",
  applicableCategories: ["State / local taxes paid"],
  taxYear: 2025,
  version: "2025-v1",
  evaluate: (ctx: RuleContext): RuleResult => {
    const { claim } = ctx;
    const isUnreviewed = (claim.status || "unreviewed") === "unreviewed";

    const cap = saltCap(ctx);
    const capCents = cap * 100;
    const priorSaltCents = cumulativeSaltMinorExcluding(ctx);
    const thisCents = claim.amountMinor ?? 0;
    const totalSaltCents = priorSaltCents + thisCents;

    const flags: string[] = [];

    if (totalSaltCents > capCents) {
      flags.push("salt-cap-exceeded");
    } else if (totalSaltCents > capCents * 0.8) {
      flags.push("salt-cap-approaching");
    }

    const capFormatted = cap.toLocaleString("en-US");
    const totalFormatted = (totalSaltCents / 100).toLocaleString("en-US", {
      minimumFractionDigits: 2,
    });

    if (isUnreviewed) {
      return {
        ruleId: stateLocalTaxRule.id,
        ruleName: stateLocalTaxRule.name,
        jurisdiction: "federal",
        deductiblePercent: 100,
        ruleStatus: "review",
        explanation:
          `State/local tax payment detected. SALT deduction capped at $${capFormatted}. Cumulative SALT (incl. real estate tax): $${totalFormatted}. Accept after confirming this is a qualifying state or local tax payment.`,
        flags,
        unresolvedFacts: [],
      };
    }

    return {
      ruleId: stateLocalTaxRule.id,
      ruleName: stateLocalTaxRule.name,
      jurisdiction: "federal",
      deductiblePercent: 100,
      ruleStatus: flags.includes("salt-cap-exceeded") ? "partial" : "allow",
      explanation:
        flags.includes("salt-cap-exceeded")
          ? `Accepted state/local tax payment, but cumulative SALT ($${totalFormatted}) exceeds the $${capFormatted} cap. Excess is not deductible on Schedule A.`
          : `Accepted state/local tax payment (Schedule A). Cumulative SALT: $${totalFormatted} of $${capFormatted} cap.`,
      flags,
      unresolvedFacts: [],
    };
  },
};

// ---------------------------------------------------------------------------
// 4. Mortgage interest
// ---------------------------------------------------------------------------

const mortgageInterestRule: Rule = {
  id: "federal-itemized-mortgage",
  name: "Mortgage interest — Schedule A",
  jurisdiction: "federal",
  applicableCategories: ["Mortgage interest"],
  taxYear: 2025,
  version: "2025-v1",
  evaluate: (ctx: RuleContext): RuleResult => {
    const { claim } = ctx;
    const isUnreviewed = (claim.status || "unreviewed") === "unreviewed";

    const debtLimit =
      ctx.workspace.filingStatus === "mfs"
        ? MORTGAGE_DEBT_LIMIT_MFS
        : MORTGAGE_DEBT_LIMIT_DEFAULT;

    const debtLimitFormatted = debtLimit.toLocaleString("en-US");
    const flags: string[] = [];

    // We cannot verify actual mortgage principal from a claim, so we note
    // the debt limit for the user's awareness and allow if accepted.

    if (isUnreviewed) {
      return {
        ruleId: mortgageInterestRule.id,
        ruleName: mortgageInterestRule.name,
        jurisdiction: "federal",
        deductiblePercent: 100,
        ruleStatus: "review",
        explanation:
          `Mortgage interest payment detected. Deductible on acquisition debt up to $${debtLimitFormatted}. Accept after confirming this is interest on a qualifying home mortgage.`,
        flags,
        unresolvedFacts: [
          `Verify mortgage acquisition debt does not exceed $${debtLimitFormatted}.`,
        ],
      };
    }

    return {
      ruleId: mortgageInterestRule.id,
      ruleName: mortgageInterestRule.name,
      jurisdiction: "federal",
      deductiblePercent: 100,
      ruleStatus: "allow",
      explanation:
        `Accepted mortgage interest payment (Schedule A). Deductible on first $${debtLimitFormatted} of acquisition debt.`,
      flags,
      unresolvedFacts: [],
    };
  },
};

// ---------------------------------------------------------------------------
// 5. Real estate tax
// ---------------------------------------------------------------------------

const realEstateTaxRule: Rule = {
  id: "federal-itemized-real-estate-tax",
  name: "Real estate tax — Schedule A (SALT cap)",
  jurisdiction: "federal",
  applicableCategories: ["Real estate tax"],
  taxYear: 2025,
  version: "2025-v1",
  evaluate: (ctx: RuleContext): RuleResult => {
    const { claim } = ctx;
    const isUnreviewed = (claim.status || "unreviewed") === "unreviewed";

    const cap = saltCap(ctx);
    const capCents = cap * 100;
    const priorSaltCents = cumulativeSaltMinorExcluding(ctx);
    const thisCents = claim.amountMinor ?? 0;
    const totalSaltCents = priorSaltCents + thisCents;

    const flags: string[] = [];

    if (totalSaltCents > capCents) {
      flags.push("salt-cap-exceeded");
    } else if (totalSaltCents > capCents * 0.8) {
      flags.push("salt-cap-approaching");
    }

    const capFormatted = cap.toLocaleString("en-US");
    const totalFormatted = (totalSaltCents / 100).toLocaleString("en-US", {
      minimumFractionDigits: 2,
    });

    if (isUnreviewed) {
      return {
        ruleId: realEstateTaxRule.id,
        ruleName: realEstateTaxRule.name,
        jurisdiction: "federal",
        deductiblePercent: 100,
        ruleStatus: "review",
        explanation:
          `Real estate tax payment detected. Included in SALT cap ($${capFormatted}). Cumulative SALT (incl. state/local taxes): $${totalFormatted}. Accept after confirming this is a qualifying real estate tax.`,
        flags,
        unresolvedFacts: [],
      };
    }

    return {
      ruleId: realEstateTaxRule.id,
      ruleName: realEstateTaxRule.name,
      jurisdiction: "federal",
      deductiblePercent: 100,
      ruleStatus: flags.includes("salt-cap-exceeded") ? "partial" : "allow",
      explanation:
        flags.includes("salt-cap-exceeded")
          ? `Accepted real estate tax, but cumulative SALT ($${totalFormatted}) exceeds the $${capFormatted} cap. Excess is not deductible on Schedule A.`
          : `Accepted real estate tax payment (Schedule A). Cumulative SALT: $${totalFormatted} of $${capFormatted} cap.`,
      flags,
      unresolvedFacts: [],
    };
  },
};

// ---------------------------------------------------------------------------
// 6. Casualty loss
// ---------------------------------------------------------------------------

const casualtyLossRule: Rule = {
  id: "federal-itemized-casualty",
  name: "Casualty loss — Schedule A (federally declared disaster)",
  jurisdiction: "federal",
  applicableCategories: ["Casualty loss"],
  taxYear: 2025,
  version: "2025-v1",
  evaluate: (ctx: RuleContext): RuleResult => {
    const { claim } = ctx;
    const isUnreviewed = (claim.status || "unreviewed") === "unreviewed";

    // Casualty losses are only deductible if attributable to a federally
    // declared disaster. We always flag for review since we cannot
    // verify the disaster declaration reference automatically.
    const flags: string[] = ["casualty-needs-disaster-declaration"];

    if (isUnreviewed) {
      return {
        ruleId: casualtyLossRule.id,
        ruleName: casualtyLossRule.name,
        jurisdiction: "federal",
        deductiblePercent: 100,
        ruleStatus: "review",
        explanation:
          "Casualty loss detected. Only losses from federally declared disasters are deductible on Schedule A. Provide the FEMA disaster declaration number before accepting.",
        flags,
        unresolvedFacts: [
          "FEMA disaster declaration reference required.",
        ],
      };
    }

    return {
      ruleId: casualtyLossRule.id,
      ruleName: casualtyLossRule.name,
      jurisdiction: "federal",
      deductiblePercent: 100,
      ruleStatus: "review",
      explanation:
        "Accepted casualty loss — manual review still required to verify FEMA disaster declaration applies.",
      flags,
      unresolvedFacts: [
        "FEMA disaster declaration reference required.",
      ],
    };
  },
};

// ---------------------------------------------------------------------------
// Exported collection
// ---------------------------------------------------------------------------

export const FEDERAL_ITEMIZED_RULES: readonly Rule[] = [
  charitableGivingRule,
  medicalDentalRule,
  stateLocalTaxRule,
  mortgageInterestRule,
  realEstateTaxRule,
  casualtyLossRule,
];
