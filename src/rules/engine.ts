/**
 * Rules engine — evaluates claims against a versioned ruleset and
 * persists results for audit trail.
 *
 * This engine sits alongside the parity EvaluationService. It will
 * become the authoritative evaluation path once TAX-02 through TAX-06
 * populate the individual rule families and TAX-07 flips the switch.
 */

import { eq } from "drizzle-orm";
import { getDb } from "~/db";
import { evaluationResults } from "~/db/schema";
import { getCategoryGroup } from "~/lib/categories";
import { ClaimService, type Claim } from "~/services/claim";
import { TripService } from "~/services/trip";
import { WorkspaceService } from "~/services/workspace";
import type { RuleContext, RuleResult, Ruleset } from "./types";

// ---------------------------------------------------------------------------
// Persisted result type (matches the DB row)
// ---------------------------------------------------------------------------

export type EvaluationResult = typeof evaluationResults.$inferSelect;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Return rules from a ruleset that apply to a given category,
 * ordered most-specific first (explicit category match before wildcard).
 */
function applicableRules(ruleset: Ruleset, category: string) {
  const specific: Ruleset["rules"][number][] = [];
  const wildcard: Ruleset["rules"][number][] = [];

  for (const rule of ruleset.rules) {
    if (rule.applicableCategories === "*") {
      wildcard.push(rule);
    } else if (rule.applicableCategories.includes(category)) {
      specific.push(rule);
    }
  }

  return [...specific, ...wildcard];
}

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

export const RulesEngine = {
  /**
   * Evaluate a single claim against all applicable rules in the ruleset.
   *
   * Strategy: find the most specific matching rule and use its result.
   * If no rule matches, return a default "review" result.
   */
  evaluate(
    claim: Claim,
    ruleset: Ruleset,
    ctx: Omit<RuleContext, "claim">,
  ): RuleResult {
    const category = claim.finalCategory || claim.suggestedCategory;
    const rules = applicableRules(ruleset, category);

    if (rules.length === 0) {
      return {
        ruleId: "fallback",
        ruleName: "No matching rule",
        jurisdiction: "federal",
        deductiblePercent: 0,
        ruleStatus: "review",
        explanation:
          "No rule in the active ruleset matched this claim. Manual review required.",
        flags: ["no-rule-match"],
        unresolvedFacts: [],
      };
    }

    // Evaluate the most specific (first) matching rule
    const ruleCtx: RuleContext = { ...ctx, claim };
    return rules[0].evaluate(ruleCtx);
  },

  /**
   * Evaluate all visible (non-archived) claims in a workspace.
   */
  evaluateAll(
    workspaceId: string,
    ruleset: Ruleset,
  ): Array<{ readonly claim: Claim; readonly result: RuleResult }> {
    const allClaims = ClaimService.list(workspaceId);
    const visibleClaims = allClaims.filter((c) => !c.archived);
    const trips = TripService.list(workspaceId);
    const tripById = new Map(trips.map((t) => [t.id, t]));
    const workspace = WorkspaceService.getById(workspaceId);

    if (!workspace) {
      throw new Error(`Workspace not found: ${workspaceId}`);
    }

    return visibleClaims.map((claim) => {
      const trip = claim.tripId ? (tripById.get(claim.tripId) ?? null) : null;
      const result = this.evaluate(claim, ruleset, {
        trip,
        workspace,
        allClaims,
      });
      return { claim, result };
    });
  },

  /**
   * Persist evaluation results to the DB for audit trail.
   * Replaces any existing results for the workspace + ruleset version.
   */
  persistResults(
    workspaceId: string,
    results: ReadonlyArray<{
      readonly claimId: string;
      readonly result: RuleResult;
    }>,
    ruleset: Ruleset,
  ): void {
    const db = getDb();

    // Delete prior results for this workspace + ruleset version
    // (re-evaluation replaces old results)
    const existing = db
      .select({ id: evaluationResults.id })
      .from(evaluationResults)
      .where(eq(evaluationResults.workspaceId, workspaceId))
      .all();

    if (existing.length > 0) {
      db.delete(evaluationResults)
        .where(eq(evaluationResults.workspaceId, workspaceId))
        .run();
    }

    // Insert fresh results
    for (const { claimId, result } of results) {
      const claim = ClaimService.getById(claimId);
      const category = claim
        ? claim.finalCategory || claim.suggestedCategory
        : "unknown";
      const group = getCategoryGroup(category);
      const amountMinor = claim?.amountMinor ?? 0;
      const deductibleMinor = Math.round(
        amountMinor * (result.deductiblePercent / 100),
      );

      const userStatus = claim?.status ?? "unreviewed";
      const effectiveStatus =
        userStatus === "accepted"
          ? result.ruleStatus === "review"
            ? "accepted-with-review"
            : "accepted"
          : userStatus === "rejected"
            ? "rejected"
            : result.ruleStatus === "blocked"
              ? "blocked"
              : "pending";

      db.insert(evaluationResults)
        .values({
          id: crypto.randomUUID(),
          claimId,
          workspaceId,
          rulesetVersion: ruleset.version,
          taxYear: ruleset.taxYear,
          jurisdiction: result.jurisdiction,
          category,
          group,
          deductiblePercent: result.deductiblePercent,
          deductibleMinor,
          ruleStatus: result.ruleStatus,
          effectiveStatus,
          explanation: result.explanation,
          flags: JSON.stringify(result.flags),
          unresolvedFacts: JSON.stringify(result.unresolvedFacts),
        })
        .run();
    }
  },

  /**
   * Load persisted results for a workspace.
   */
  getPersistedResults(workspaceId: string): EvaluationResult[] {
    const db = getDb();
    return db
      .select()
      .from(evaluationResults)
      .where(eq(evaluationResults.workspaceId, workspaceId))
      .all();
  },
} as const;
