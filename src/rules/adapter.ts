/**
 * Adapter — bridges the new rules engine to the existing ClaimEvaluation
 * interface used by the parity EvaluationService.
 *
 * This allows gradual migration: calling code can use evaluateWithRules()
 * and get back a ClaimEvaluation, the same shape the rest of the app expects.
 * TAX-07 will flip the active evaluation path to use this adapter.
 */

import { getCategoryGroup } from "~/lib/categories";
import type { ClaimEvaluation } from "~/services/evaluation";
import type { Claim } from "~/services/claim";
import type { Workspace } from "~/services/workspace";
import type { Trip } from "~/services/trip";
import { RulesEngine } from "./engine";
import type { Ruleset } from "./types";

export type AdapterContext = {
  readonly trip?: Trip | null;
  readonly workspace: Workspace;
  readonly allClaims: readonly Claim[];
};

/**
 * Evaluate a claim using the rules engine and convert the result
 * to the existing ClaimEvaluation shape.
 */
export function evaluateWithRules(
  claim: Claim,
  ruleset: Ruleset,
  ctx: AdapterContext,
): ClaimEvaluation {
  const result = RulesEngine.evaluate(claim, ruleset, ctx);

  const category = claim.finalCategory || claim.suggestedCategory;
  const group = getCategoryGroup(category);
  const amountMinor = claim.amountMinor || 0;
  const deductibleMinor = Math.round(
    amountMinor * (result.deductiblePercent / 100),
  );

  const userStatus = claim.status || "unreviewed";
  const effectiveStatus: ClaimEvaluation["effectiveStatus"] =
    userStatus === "accepted"
      ? result.ruleStatus === "review"
        ? "accepted-with-review"
        : "accepted"
      : userStatus === "rejected"
        ? "rejected"
        : result.ruleStatus === "blocked"
          ? "blocked"
          : "pending";

  return {
    group,
    category,
    percent: result.deductiblePercent,
    deductibleMinor,
    ruleStatus: result.ruleStatus,
    effectiveStatus,
    flags: [...result.flags],
    explanation: result.explanation,
  };
}
