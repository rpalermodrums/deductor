/**
 * Issue generation service — TAX-07
 *
 * Transforms authoritative rule evaluation results into typed unresolved
 * issues. Consumes RulesEngine.evaluateAll() and travel screening to
 * produce a unified list of issues for the overview, export gating, and
 * next-actions surfaces.
 */

import type { Claim } from "~/services/claim";
import { TripService } from "~/services/trip";
import { WorkspaceService } from "~/services/workspace";
import { TravelScreeningService } from "~/services/travel-screening";
import { RulesEngine, DEFAULT_RULESET_2025 } from "~/rules";
import { evaluateLocalFlags } from "~/rules/rulesets/local-evaluation";
import type { RuleResult } from "~/rules";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type UnresolvedIssue = {
  readonly id: string;
  readonly workspaceId: string;
  readonly claimId?: string; // undefined for workspace-level issues
  readonly severity: "blocker" | "warning" | "info";
  readonly category: string; // e.g., 'missing-purpose', 'salt-cap', 'travel-review', 'ubt-screening'
  readonly title: string;
  readonly description: string;
  readonly suggestedAction: string;
  readonly ruleId?: string;
};

// ---------------------------------------------------------------------------
// Severity mapping
// ---------------------------------------------------------------------------

function severityFromStatus(
  ruleStatus: RuleResult["ruleStatus"],
): UnresolvedIssue["severity"] {
  switch (ruleStatus) {
    case "blocked":
      return "blocker";
    case "review":
      return "warning";
    case "partial":
      return "info";
    default:
      return "info";
  }
}

// ---------------------------------------------------------------------------
// Issue generators
// ---------------------------------------------------------------------------

/**
 * Build issues from a single rule result + the claim that produced it.
 */
function fromRuleResult(
  workspaceId: string,
  result: RuleResult,
  claim?: Claim,
): UnresolvedIssue[] {
  const issues: UnresolvedIssue[] = [];

  // Claims with ruleStatus === 'review' produce individual claim issues
  if (result.ruleStatus === "review" && claim) {
    const issueCategory = categorizeFlags(result.flags);
    issues.push({
      id: `rule-${result.ruleId}-${claim.id}`,
      workspaceId,
      claimId: claim.id,
      severity: severityFromStatus(result.ruleStatus),
      category: issueCategory,
      title: `${claim.title}: needs review`,
      description: result.explanation,
      suggestedAction: suggestedActionForFlags(result.flags, result.ruleId),
      ruleId: result.ruleId,
    });
  }

  // Claims with ruleStatus === 'blocked' also produce issues
  if (result.ruleStatus === "blocked" && claim) {
    issues.push({
      id: `rule-${result.ruleId}-${claim.id}`,
      workspaceId,
      claimId: claim.id,
      severity: "blocker",
      category: "blocked",
      title: `${claim.title}: blocked`,
      description: result.explanation,
      suggestedAction:
        "Review this claim and either reject it or update the underlying facts.",
      ruleId: result.ruleId,
    });
  }

  // Per-fact issues from unresolvedFacts
  for (const fact of result.unresolvedFacts) {
    issues.push({
      id: `fact-${result.ruleId}-${claim?.id ?? "workspace"}-${hashFact(fact)}`,
      workspaceId,
      claimId: claim?.id,
      severity: "warning",
      category: "unresolved-fact",
      title: claim
        ? `${claim.title}: unresolved fact`
        : "Unresolved fact",
      description: fact,
      suggestedAction:
        "Provide the missing information to resolve this open question.",
      ruleId: result.ruleId,
    });
  }

  // SALT cap warnings from flags
  if (result.flags.includes("salt-cap-exceeded") && claim) {
    issues.push({
      id: `salt-cap-${claim.id}`,
      workspaceId,
      claimId: claim.id,
      severity: "warning",
      category: "salt-cap",
      title: `SALT cap exceeded`,
      description:
        "Cumulative state/local tax and real estate tax payments exceed the SALT deduction cap. Excess amounts are not deductible on Schedule A.",
      suggestedAction:
        "Review total SALT deductions and consider which payments to prioritize within the cap.",
      ruleId: result.ruleId,
    });
  }

  if (result.flags.includes("salt-cap-approaching") && claim) {
    issues.push({
      id: `salt-cap-approaching-${claim.id}`,
      workspaceId,
      claimId: claim.id,
      severity: "info",
      category: "salt-cap",
      title: `SALT cap approaching`,
      description:
        "Cumulative state/local tax and real estate tax payments are approaching the SALT deduction cap.",
      suggestedAction:
        "Be aware that additional SALT payments may exceed the cap.",
      ruleId: result.ruleId,
    });
  }

  return issues;
}

/**
 * Categorize an issue based on the flags present on the rule result.
 */
function categorizeFlags(flags: readonly string[]): string {
  if (flags.includes("missing purpose")) return "missing-purpose";
  if (flags.includes("travel review")) return "travel-review";
  if (flags.includes("tax home unclear")) return "travel-review";
  if (flags.includes("living-cost ambiguity")) return "travel-review";
  if (flags.includes("mixed trip")) return "travel-review";
  if (flags.includes("business-use needed")) return "business-use-needed";
  if (flags.includes("allocation needed")) return "allocation-needed";
  if (flags.includes("capitalization review")) return "capitalization-review";
  if (flags.includes("no-rule-match")) return "no-rule-match";
  if (flags.includes("salt-cap-exceeded")) return "salt-cap";
  if (flags.includes("ubt-likely")) return "ubt-screening";
  if (flags.includes("mctmt-likely")) return "mctmt-screening";
  if (flags.includes("casualty-needs-disaster-declaration"))
    return "casualty-review";
  return "general-review";
}

/**
 * Suggest a concrete next action based on rule flags.
 */
function suggestedActionForFlags(
  flags: readonly string[],
  ruleId: string,
): string {
  if (flags.includes("missing purpose"))
    return "Add a business purpose note to this meal claim.";
  if (flags.includes("travel review"))
    return "Link this claim to a trip so the rules engine can classify it.";
  if (flags.includes("tax home unclear"))
    return "Complete the trip details: set the primary purpose and tax home status.";
  if (flags.includes("living-cost ambiguity"))
    return "Answer the duplicate living costs question on the trip.";
  if (flags.includes("mixed trip"))
    return "Review the mixed-purpose trip allocation and confirm business days.";
  if (flags.includes("business-use needed"))
    return "Set a business-use percentage for this item.";
  if (flags.includes("allocation needed"))
    return "Set a business-use allocation percentage.";
  if (flags.includes("capitalization review"))
    return "Decide whether to expense or capitalize this equipment purchase.";
  if (flags.includes("casualty-needs-disaster-declaration"))
    return "Provide the FEMA disaster declaration number.";
  if (ruleId.includes("itemized"))
    return "Accept or reject this claim after confirming it qualifies.";
  return "Review this claim and resolve any open questions.";
}

/**
 * Simple hash for deduplication of fact-based issues.
 */
function hashFact(fact: string): string {
  let hash = 0;
  for (let i = 0; i < fact.length; i++) {
    const char = fact.charCodeAt(i);
    hash = ((hash << 5) - hash + char) | 0;
  }
  return Math.abs(hash).toString(36);
}

// ---------------------------------------------------------------------------
// Travel screening issues
// ---------------------------------------------------------------------------

function travelScreeningIssues(workspaceId: string): UnresolvedIssue[] {
  const workspace = WorkspaceService.getById(workspaceId);
  if (!workspace) return [];

  const trips = TripService.list(workspaceId);
  const screening = TravelScreeningService.screen(workspace, trips);
  const issues: UnresolvedIssue[] = [];

  // FEIE screening
  if (screening.feieScreening.triggered) {
    issues.push({
      id: `feie-screening-${workspaceId}`,
      workspaceId,
      severity:
        screening.feieScreening.status === "likely" ? "warning" : "info",
      category: "feie-screening",
      title: "Foreign Earned Income Exclusion may apply",
      description: screening.feieScreening.explanation,
      suggestedAction:
        "Consult a tax professional about FEIE eligibility. This could significantly affect the return.",
    });
  }

  // Itinerant risk
  if (screening.itinerantRisk.triggered) {
    issues.push({
      id: `itinerant-risk-${workspaceId}`,
      workspaceId,
      severity:
        screening.itinerantRisk.status === "warning" ? "warning" : "info",
      category: "itinerant-risk",
      title: "Itinerant worker risk detected",
      description: screening.itinerantRisk.explanation,
      suggestedAction:
        "Confirm the taxpayer maintains a fixed tax home. Without one, travel deductions may be denied.",
    });
  }

  return issues;
}

// ---------------------------------------------------------------------------
// Local rule issues (UBT, MCTMT, etc.)
// ---------------------------------------------------------------------------

function localRuleIssues(workspaceId: string): UnresolvedIssue[] {
  const workspace = WorkspaceService.getById(workspaceId);
  if (!workspace) return [];

  const flaggedResults = evaluateLocalFlags(workspace, DEFAULT_RULESET_2025);
  const issues: UnresolvedIssue[] = [];

  for (const result of flaggedResults) {
    const category =
      result.ruleId === "nyc-ubt-screening"
        ? "ubt-screening"
        : result.ruleId === "nyc-mctmt-screening"
          ? "mctmt-screening"
          : result.ruleId === "ny-salt-treatment"
            ? "ny-salt"
            : "local-review";

    issues.push({
      id: `local-${result.ruleId}-${workspaceId}`,
      workspaceId,
      severity: severityFromStatus(result.ruleStatus),
      category,
      title: result.ruleName,
      description: result.explanation,
      suggestedAction:
        category === "ubt-screening"
          ? "Confirm NYC business presence and review UBT liability. Each deductible business expense reduces UBT."
          : category === "mctmt-screening"
            ? "Confirm MCTD business allocation and review MCTMT liability."
            : category === "ny-salt"
              ? "Note that this SALT deduction does not apply on the NY return."
              : "Review the local tax implication flagged by this rule.",
      ruleId: result.ruleId,
    });

    // Unresolved facts from local rules
    for (const fact of result.unresolvedFacts) {
      issues.push({
        id: `local-fact-${result.ruleId}-${hashFact(fact)}`,
        workspaceId,
        severity: "warning",
        category: "unresolved-fact",
        title: `${result.ruleName}: unresolved question`,
        description: fact,
        suggestedAction:
          "Provide the missing information in the Tax Profile.",
        ruleId: result.ruleId,
      });
    }
  }

  return issues;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export const IssueGeneratorService = {
  /**
   * Generate issues from a specific rule result (optionally with the claim).
   */
  fromRuleResult(
    workspaceId: string,
    result: RuleResult,
    claim?: Claim,
  ): UnresolvedIssue[] {
    return fromRuleResult(workspaceId, result, claim);
  },

  /**
   * Generate all issues from rule evaluations, travel screening, and
   * local tax rules for a workspace.
   */
  generateAll(workspaceId: string): UnresolvedIssue[] {
    // 1. Evaluate all claims with the authoritative rules engine
    const evaluatedClaims = RulesEngine.evaluateAll(
      workspaceId,
      DEFAULT_RULESET_2025,
    );

    // 2. Generate per-claim issues from rule results
    const claimIssues = evaluatedClaims.flatMap(({ claim, result }) =>
      fromRuleResult(workspaceId, result, claim),
    );

    // 3. Travel screening (workspace-level)
    const travelIssues = travelScreeningIssues(workspaceId);

    // 4. Local rule screening (UBT, MCTMT, NY SALT)
    const localIssues = localRuleIssues(workspaceId);

    // Deduplicate by id (first occurrence wins)
    const seen = new Set<string>();
    const all = [...claimIssues, ...travelIssues, ...localIssues];
    const deduped: UnresolvedIssue[] = [];

    for (const issue of all) {
      if (!seen.has(issue.id)) {
        seen.add(issue.id);
        deduped.push(issue);
      }
    }

    return deduped;
  },
} as const;
