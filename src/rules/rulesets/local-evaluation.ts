/**
 * Local rule evaluation service — runs NY/NYC rules against a workspace profile.
 *
 * TAX-06: This helper filters rules by jurisdiction and evaluates them
 * at the workspace level rather than per-claim. It is designed for the
 * NY/NYC review screens that show UBT, MCTMT, and standard-vs-itemized
 * summaries based on the workspace tax profile.
 *
 * Unlike the main RulesEngine (which evaluates claims), this service
 * produces workspace-level screening results.
 */

import type { Workspace } from "~/services/workspace";
import type { Rule, RuleContext, RuleResult, Ruleset } from "../types";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type LocalRuleResult = {
  readonly ruleId: string;
  readonly ruleName: string;
  readonly jurisdiction: "ny" | "nyc";
  readonly ruleStatus: RuleResult["ruleStatus"];
  readonly explanation: string;
  readonly flags: readonly string[];
  readonly unresolvedFacts: readonly string[];
};

// ---------------------------------------------------------------------------
// Sentinel claim for workspace-level evaluation
// ---------------------------------------------------------------------------

/**
 * A synthetic "sentinel" claim used when evaluating workspace-level rules.
 *
 * NY/NYC local rules inspect the workspace profile, not individual claim
 * data. We provide a minimal Claim to satisfy the RuleContext interface.
 * Cast through `unknown` because we only need the fields the local rules
 * actually read (businessUsePercent, finalCategory, suggestedCategory, status).
 */
function makeSentinelClaim(workspaceId: string): RuleContext["claim"] {
  return {
    id: "__workspace-sentinel__",
    workspaceId,
    fingerprint: "__sentinel__",
    title: "Workspace-level rule evaluation",
    vendor: "",
    date: new Date().toISOString().slice(0, 10),
    amountMinor: 0,
    suggestedCategory: "Other business expense",
    finalCategory: null,
    confidence: "high",
    status: "unreviewed",
    client: "",
    tripId: null,
    businessPurpose: "",
    businessUsePercent: 100,
    notes: "",
    sourceDocumentId: null,
    importJobId: null,
    duplicateHintKey: null,
    claimType: "business",
    archived: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  } as RuleContext["claim"];
}

// ---------------------------------------------------------------------------
// Core evaluation
// ---------------------------------------------------------------------------

/**
 * Evaluate NY and NYC local rules against a workspace profile.
 *
 * Filters the ruleset to 'ny' and 'nyc' jurisdiction rules and evaluates
 * each one using the workspace profile data. Returns results for all
 * applicable local rules.
 */
export function evaluateLocalRules(
  workspace: Workspace,
  ruleset: Ruleset,
): readonly LocalRuleResult[] {
  const localRules = ruleset.rules.filter(
    (rule): rule is Rule & { readonly jurisdiction: "ny" | "nyc" } =>
      rule.jurisdiction === "ny" || rule.jurisdiction === "nyc",
  );

  if (localRules.length === 0) {
    return [];
  }

  const sentinelClaim = makeSentinelClaim(workspace.id);

  const ctx: RuleContext = {
    claim: sentinelClaim,
    trip: null,
    workspace,
    allClaims: [],
  };

  return localRules.map((rule): LocalRuleResult => {
    const result = rule.evaluate(ctx);

    return {
      ruleId: result.ruleId,
      ruleName: result.ruleName,
      jurisdiction: rule.jurisdiction,
      ruleStatus: result.ruleStatus,
      explanation: result.explanation,
      flags: result.flags,
      unresolvedFacts: result.unresolvedFacts,
    };
  });
}

/**
 * Convenience: evaluate local rules and return only those with
 * actionable status (review or blocked).
 */
export function evaluateLocalFlags(
  workspace: Workspace,
  ruleset: Ruleset,
): readonly LocalRuleResult[] {
  const allResults = evaluateLocalRules(workspace, ruleset);
  return allResults.filter(
    (r) => r.ruleStatus === "review" || r.ruleStatus === "blocked",
  );
}
