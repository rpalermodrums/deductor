/**
 * Default 2025 ruleset — placeholder.
 *
 * This catch-all ruleset delegates to a single federal rule that mirrors
 * the existing parity evaluator's logic. Individual rule families
 * (TAX-02 through TAX-06) will replace this with authoritative,
 * category-specific rules.
 */

import { getCategoryGroup } from "~/lib/categories";
import type { Ruleset, RuleContext, RuleResult } from "../types";
import { FEDERAL_ITEMIZED_RULES } from "./federal-itemized";
import { NY_NYC_LOCAL_RULES } from "./ny-nyc-local";
import { RISKY_CATEGORY_RULES } from "./risky-categories";
import { SCHEDULE_C_BASELINE_RULES } from "./schedule-c-baseline";

/**
 * Catch-all federal rule that reproduces the parity evaluator's
 * default treatment: 100% deductible for business, review for itemized,
 * blocked for excluded.
 */
function catchAllEvaluate(ctx: RuleContext): RuleResult {
  const { claim } = ctx;
  const category = claim.finalCategory || claim.suggestedCategory;
  const group = getCategoryGroup(category);

  if (group === "excluded" || category === "Personal / nondeductible") {
    return {
      ruleId: "federal-catch-all",
      ruleName: "Catch-all (excluded)",
      jurisdiction: "federal",
      deductiblePercent: 0,
      ruleStatus: "blocked",
      explanation: "Marked personal or nondeductible.",
      flags: [],
      unresolvedFacts: [],
    };
  }

  if (group === "itemized") {
    const isUnreviewed = (claim.status || "unreviewed") === "unreviewed";
    return {
      ruleId: "federal-catch-all",
      ruleName: "Catch-all (itemized)",
      jurisdiction: "federal",
      deductiblePercent: 100,
      ruleStatus: isUnreviewed ? "review" : "allow",
      explanation: isUnreviewed
        ? "Itemized candidate found. Accept or reject after confirming it belongs in the itemized lane."
        : "Accepted as an itemized deduction candidate.",
      flags: [],
      unresolvedFacts: [],
    };
  }

  // Business: default treatment
  const percent =
    claim.businessUsePercent == null ? 100 : claim.businessUsePercent;
  return {
    ruleId: "federal-catch-all",
    ruleName: "Catch-all (business)",
    jurisdiction: "federal",
    deductiblePercent: percent,
    ruleStatus: percent === 100 ? "allow" : "partial",
    explanation: "General business treatment via catch-all rule.",
    flags: [],
    unresolvedFacts: [],
  };
}

export const DEFAULT_RULESET_2025: Ruleset = {
  version: "2025-v1",
  taxYear: 2025,
  rules: [
    // TAX-02: Schedule C baseline — straightforward business categories
    ...SCHEDULE_C_BASELINE_RULES,
    // TAX-03: Risky categories — meals, travel, devices, utilities, home office
    ...RISKY_CATEGORY_RULES,
    // TAX-05: Federal Schedule A itemized deduction rules
    ...FEDERAL_ITEMIZED_RULES,
    // Catch-all must come last (wildcard) so specific rules take priority
    {
      id: "federal-catch-all",
      name: "Federal catch-all",
      jurisdiction: "federal",
      applicableCategories: "*",
      taxYear: 2025,
      version: "2025-v1",
      evaluate: catchAllEvaluate,
    },
    // TAX-06: NY / NYC local rules — state and city overlays
    ...NY_NYC_LOCAL_RULES,
  ],
} as const;
