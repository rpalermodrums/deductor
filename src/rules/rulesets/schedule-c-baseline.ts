/**
 * Schedule C baseline rules — straightforward business categories.
 *
 * TAX-02: These rules cover the "easy" business categories that map
 * directly to a Schedule C line without complex logic (no meals,
 * travel, devices, phone/internet, or home office).
 *
 * Each rule:
 *  1. Matches claims in its specific category
 *  2. Applies businessUsePercent (default 100%)
 *  3. Returns allow or partial based on the percent
 *  4. References the exact Schedule C line in its explanation
 */

import type { Rule, RuleContext, RuleResult } from "../types";

// ---------------------------------------------------------------------------
// Helper — shared evaluation logic for straightforward Schedule C rules
// ---------------------------------------------------------------------------

function makeScheduleCRule(opts: {
  readonly id: string;
  readonly category: string;
  readonly scheduleCLine: string;
  readonly scheduleCDescription: string;
}): Rule {
  const { id, category, scheduleCLine, scheduleCDescription } = opts;
  const name = `${category} — Schedule C ${scheduleCLine} (${scheduleCDescription})`;

  return {
    id,
    name,
    jurisdiction: "federal",
    applicableCategories: [category],
    taxYear: 2025,
    version: "2025-v1",
    evaluate: (ctx: RuleContext): RuleResult => {
      const percent = ctx.claim.businessUsePercent ?? 100;
      return {
        ruleId: id,
        ruleName: name,
        jurisdiction: "federal",
        deductiblePercent: percent,
        ruleStatus: percent === 100 ? "allow" : "partial",
        explanation:
          `${category} costs are deductible as ${scheduleCDescription.toLowerCase()} on Schedule C ${scheduleCLine}. Business use: ${percent}%.`,
        flags: percent < 100 ? ["partial-business-use"] : [],
        unresolvedFacts: [],
      };
    },
  };
}

// ---------------------------------------------------------------------------
// Individual rules
// ---------------------------------------------------------------------------

const softwareRule = makeScheduleCRule({
  id: "federal-schedule-c-software",
  category: "Software / SaaS",
  scheduleCLine: "Line 27a",
  scheduleCDescription: "Other expenses",
});

const suppliesRule = makeScheduleCRule({
  id: "federal-schedule-c-supplies",
  category: "Supplies / office",
  scheduleCLine: "Line 18",
  scheduleCDescription: "Office expense",
});

const paymentProcessingRule = makeScheduleCRule({
  id: "federal-schedule-c-payment-processing",
  category: "Payment processing / platform fees",
  scheduleCLine: "Line 10",
  scheduleCDescription: "Commissions and fees",
});

const professionalServicesRule = makeScheduleCRule({
  id: "federal-schedule-c-professional-services",
  category: "Professional services",
  scheduleCLine: "Line 17",
  scheduleCDescription: "Legal and professional services",
});

const coworkingRule = makeScheduleCRule({
  id: "federal-schedule-c-coworking",
  category: "Coworking / office space",
  scheduleCLine: "Line 20b",
  scheduleCDescription: "Rent or lease of other business property",
});

const otherBusinessRule = makeScheduleCRule({
  id: "federal-schedule-c-other-business",
  category: "Other business expense",
  scheduleCLine: "Line 27a",
  scheduleCDescription: "Other expenses",
});

// ---------------------------------------------------------------------------
// Exported collection
// ---------------------------------------------------------------------------

export const SCHEDULE_C_BASELINE_RULES: readonly Rule[] = [
  softwareRule,
  suppliesRule,
  paymentProcessingRule,
  professionalServicesRule,
  coworkingRule,
  otherBusinessRule,
];
