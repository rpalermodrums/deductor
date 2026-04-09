/**
 * Risky-category rules — TAX-03
 *
 * Authoritative Rule objects for categories that require extra scrutiny:
 * business meals, travel (flights, lodging, local transit), devices/equipment,
 * phone/internet, and home office.
 *
 * Ported exactly from the parity evaluator at src/services/evaluation.ts.
 */

import type { Rule, RuleContext, RuleResult } from "../types";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function result(
  ruleId: string,
  ruleName: string,
  deductiblePercent: number,
  ruleStatus: RuleResult["ruleStatus"],
  explanation: string,
  flags: readonly string[] = [],
): RuleResult {
  return {
    ruleId,
    ruleName,
    jurisdiction: "federal",
    deductiblePercent,
    ruleStatus,
    explanation,
    flags,
    unresolvedFacts: [],
  };
}

// ---------------------------------------------------------------------------
// Business meals
// ---------------------------------------------------------------------------

const mealsRule: Rule = {
  id: "federal-meals",
  name: "Business meals (50% limit)",
  jurisdiction: "federal",
  applicableCategories: ["Business meals"],
  taxYear: 2025,
  version: "2025-v1",
  evaluate(ctx: RuleContext): RuleResult {
    const { claim } = ctx;

    if (!claim.businessPurpose) {
      return result(
        this.id,
        this.name,
        0,
        "review",
        "Meals need a business purpose note before they should be treated as deductible.",
        ["missing purpose"],
      );
    }

    return result(
      this.id,
      this.name,
      50,
      "partial",
      "Meals default to a partial deduction in this demo.",
    );
  },
};

// ---------------------------------------------------------------------------
// Travel — shared evaluate logic
// ---------------------------------------------------------------------------

function evaluateTravel(
  ruleId: string,
  ruleName: string,
  ctx: RuleContext,
): RuleResult {
  const { claim, trip } = ctx;
  const category = claim.finalCategory || claim.suggestedCategory;

  if (!trip) {
    return result(
      ruleId,
      ruleName,
      0,
      "review",
      "Travel-like claims need a trip before the rule engine can classify them.",
      ["travel review"],
    );
  }

  const totalDays = Math.max(
    1,
    (trip.businessDays || 0) + (trip.personalDays || 0),
  );
  const businessRatio = Math.round(
    ((trip.businessDays || 0) / totalDays) * 100,
  );

  if (trip.primaryPurpose === "personal") {
    return result(ruleId, ruleName, 0, "blocked", "Trip marked personal.");
  }

  if (
    trip.primaryPurpose === "business" &&
    trip.taxHomeMaintained === "yes"
  ) {
    if (category === "Lodging") {
      if (trip.duplicateLivingCosts === "yes") {
        return result(
          ruleId,
          ruleName,
          100,
          "allow",
          "Lodging looks supportable in this demo because a home base was maintained and duplicate living costs were indicated.",
        );
      }
      if (trip.duplicateLivingCosts === "no") {
        return result(
          ruleId,
          ruleName,
          0,
          "review",
          "Lodging needs clearer facts because duplicate living costs were not indicated.",
          ["living-cost ambiguity"],
        );
      }
      // duplicateLivingCosts is neither "yes" nor "no" (e.g. "unsure")
      return result(
        ruleId,
        ruleName,
        0,
        "review",
        "Lodging needs the duplicate-living-cost question resolved.",
        ["living-cost ambiguity"],
      );
    }

    // Non-lodging travel on a business trip with maintained tax home
    return result(
      ruleId,
      ruleName,
      100,
      "allow",
      "Trip is currently set up as primarily business with a maintained tax home.",
    );
  }

  if (trip.primaryPurpose === "mixed") {
    const ruleStatus: RuleResult["ruleStatus"] =
      category === "Lodging" && trip.duplicateLivingCosts !== "yes"
        ? "review"
        : "partial";
    return result(
      ruleId,
      ruleName,
      businessRatio,
      ruleStatus,
      "Mixed-purpose trip. Demo allocates using business days and still asks for human review.",
      ["mixed trip"],
    );
  }

  // Fallback: unclear tax home / purpose
  return result(
    ruleId,
    ruleName,
    0,
    "review",
    "Travel facts are incomplete. Resolve tax home and trip purpose first.",
    ["tax home unclear"],
  );
}

// ---------------------------------------------------------------------------
// Flights
// ---------------------------------------------------------------------------

const flightsRule: Rule = {
  id: "federal-flights",
  name: "Flights / long-distance travel",
  jurisdiction: "federal",
  applicableCategories: ["Flights / long-distance travel"],
  taxYear: 2025,
  version: "2025-v1",
  evaluate(ctx: RuleContext): RuleResult {
    return evaluateTravel(this.id, this.name, ctx);
  },
};

// ---------------------------------------------------------------------------
// Lodging
// ---------------------------------------------------------------------------

const lodgingRule: Rule = {
  id: "federal-lodging",
  name: "Lodging",
  jurisdiction: "federal",
  applicableCategories: ["Lodging"],
  taxYear: 2025,
  version: "2025-v1",
  evaluate(ctx: RuleContext): RuleResult {
    return evaluateTravel(this.id, this.name, ctx);
  },
};

// ---------------------------------------------------------------------------
// Local transit
// ---------------------------------------------------------------------------

const localTransitRule: Rule = {
  id: "federal-local-transit",
  name: "Local transit",
  jurisdiction: "federal",
  applicableCategories: ["Local transit"],
  taxYear: 2025,
  version: "2025-v1",
  evaluate(ctx: RuleContext): RuleResult {
    return evaluateTravel(this.id, this.name, ctx);
  },
};

// ---------------------------------------------------------------------------
// Devices / equipment
// ---------------------------------------------------------------------------

const devicesRule: Rule = {
  id: "federal-devices",
  name: "Devices / equipment",
  jurisdiction: "federal",
  applicableCategories: ["Devices / equipment"],
  taxYear: 2025,
  version: "2025-v1",
  evaluate(ctx: RuleContext): RuleResult {
    const { claim } = ctx;

    if (claim.businessUsePercent == null) {
      return result(
        this.id,
        this.name,
        0,
        "review",
        "Set a business-use percentage before the demo treats this as deductible.",
        ["business-use needed"],
      );
    }

    const percent = claim.businessUsePercent;

    if (claim.amountMinor > 250000) {
      return result(
        this.id,
        this.name,
        percent,
        "review",
        "Higher-cost equipment may need an expense-vs-capitalization decision.",
        ["capitalization review"],
      );
    }

    return result(
      this.id,
      this.name,
      percent,
      percent === 100 ? "allow" : "partial",
      "Device deductibility follows the chosen business-use percentage in this demo.",
    );
  },
};

// ---------------------------------------------------------------------------
// Phone / internet
// ---------------------------------------------------------------------------

const phoneInternetRule: Rule = {
  id: "federal-phone-internet",
  name: "Phone / internet",
  jurisdiction: "federal",
  applicableCategories: ["Phone / internet"],
  taxYear: 2025,
  version: "2025-v1",
  evaluate(ctx: RuleContext): RuleResult {
    const { claim } = ctx;

    if (claim.businessUsePercent == null) {
      return result(
        this.id,
        this.name,
        0,
        "review",
        "Phone and internet need a business allocation.",
        ["allocation needed"],
      );
    }

    const percent = claim.businessUsePercent;
    return result(
      this.id,
      this.name,
      percent,
      percent === 100 ? "allow" : "partial",
      "Utility-type costs are allocated by business-use percentage in this demo.",
    );
  },
};

// ---------------------------------------------------------------------------
// Home office
// ---------------------------------------------------------------------------

const homeOfficeRule: Rule = {
  id: "federal-home-office",
  name: "Home office",
  jurisdiction: "federal",
  applicableCategories: ["Home office"],
  taxYear: 2025,
  version: "2025-v1",
  evaluate(ctx: RuleContext): RuleResult {
    const { claim } = ctx;
    const percent =
      claim.businessUsePercent == null ? 100 : claim.businessUsePercent;

    return result(
      this.id,
      this.name,
      percent,
      percent === 100 ? "allow" : "partial",
      "Straightforward business-expense category in the demo rules.",
    );
  },
};

// ---------------------------------------------------------------------------
// Exported array
// ---------------------------------------------------------------------------

export const RISKY_CATEGORY_RULES: Rule[] = [
  mealsRule,
  flightsRule,
  lodgingRule,
  localTransitRule,
  devicesRule,
  phoneInternetRule,
  homeOfficeRule,
];
