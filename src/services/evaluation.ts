/**
 * Evaluation service — authoritative rules engine (TAX-07).
 *
 * Delegates to the rules engine via the adapter layer so the rest of
 * the app continues to receive the same ClaimEvaluation shape. The
 * parity evaluator logic is preserved below the fold for reference but
 * is no longer the active code path.
 */

import { getCategoryGroup } from "~/lib/categories";
import { ClaimService, type Claim } from "~/services/claim";
import { TripService, type Trip } from "~/services/trip";
import { WorkspaceService } from "~/services/workspace";
import { DuplicateClusterService } from "~/services/duplicate-cluster";
import { evaluateWithRules } from "~/rules/adapter";
import { DEFAULT_RULESET_2025 } from "~/rules/rulesets/default-2025";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ClaimEvaluation = {
  readonly group: "business" | "itemized" | "excluded";
  readonly category: string;
  readonly percent: number; // 0-100
  readonly deductibleMinor: number; // cents
  readonly ruleStatus: "allow" | "partial" | "review" | "blocked";
  readonly effectiveStatus:
    | "accepted"
    | "accepted-with-review"
    | "rejected"
    | "blocked"
    | "pending";
  readonly flags: readonly string[];
  readonly explanation: string;
};

export type EvaluationSummary = {
  readonly totalClaims: number;
  readonly acceptedBusinessCount: number;
  readonly acceptedBusinessMinor: number; // cents
  readonly itemizedCount: number;
  readonly itemizedMinor: number; // cents
  readonly unresolvedCount: number;
  readonly travelReviewCount: number;
  readonly duplicateClusterCount: number;
  readonly reviewCompletionPct: number;
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Build a map of duplicateHintKey → claim IDs for visible (non-archived) claims.
 * Mirrors the prototype's getDuplicateGroups().
 */
function buildDuplicateMap(
  allClaims: readonly Claim[],
): Record<string, string[]> {
  const map: Record<string, string[]> = {};
  for (const claim of allClaims) {
    if (claim.archived) continue;
    if (!claim.duplicateHintKey) continue;
    const existing = map[claim.duplicateHintKey];
    if (existing) {
      existing.push(claim.id);
    } else {
      map[claim.duplicateHintKey] = [claim.id];
    }
  }
  return map;
}

function finalizeEvaluation(
  group: "business" | "itemized" | "excluded",
  category: string,
  percent: number,
  ruleStatus: "allow" | "partial" | "review" | "blocked",
  flags: ReadonlySet<string>,
  explanation: string,
  claim: Claim,
): ClaimEvaluation {
  const userStatus = claim.status || "unreviewed";
  const deductibleMinor = Math.round(
    (claim.amountMinor || 0) * (percent / 100),
  );
  const effectiveStatus: ClaimEvaluation["effectiveStatus"] =
    userStatus === "accepted"
      ? ruleStatus === "review"
        ? "accepted-with-review"
        : "accepted"
      : userStatus === "rejected"
        ? "rejected"
        : ruleStatus === "blocked"
          ? "blocked"
          : "pending";

  return {
    group,
    category,
    percent,
    deductibleMinor,
    ruleStatus,
    effectiveStatus,
    flags: Array.from(flags),
    explanation,
  };
}

// ---------------------------------------------------------------------------
// Core evaluation — mirrors prototype evaluateClaim() exactly
// ---------------------------------------------------------------------------

function evaluateClaimImpl(
  claim: Claim,
  trip: Trip | null | undefined,
  duplicateMap: Record<string, string[]>,
): ClaimEvaluation {
  const category = claim.finalCategory || claim.suggestedCategory;
  const group = getCategoryGroup(category);
  const flags = new Set<string>();

  // Duplicate detection
  if (claim.duplicateHintKey) {
    const peers = duplicateMap[claim.duplicateHintKey] ?? [];
    if (peers.length > 1) {
      flags.add("possible duplicate");
    }
  }

  let percent = 100;
  let ruleStatus: ClaimEvaluation["ruleStatus"] = "allow";
  let explanation = "No special rule triggered.";
  const userStatus = claim.status || "unreviewed";

  // Excluded / personal / rejected
  if (
    group === "excluded" ||
    category === "Personal / nondeductible" ||
    userStatus === "rejected"
  ) {
    return finalizeEvaluation(
      group,
      category,
      0,
      "blocked",
      flags,
      "Marked personal or nondeductible.",
      claim,
    );
  }

  // Itemized
  if (group === "itemized") {
    if (userStatus === "unreviewed") {
      return finalizeEvaluation(
        group,
        category,
        100,
        "review",
        flags,
        "Itemized candidate found. Accept or reject after confirming it belongs in the itemized lane.",
        claim,
      );
    }
    return finalizeEvaluation(
      group,
      category,
      100,
      "allow",
      flags,
      "Accepted as an itemized deduction candidate.",
      claim,
    );
  }

  // Business categories
  switch (category) {
    case "Business meals": {
      if (!claim.businessPurpose) {
        percent = 0;
        ruleStatus = "review";
        flags.add("missing purpose");
        explanation =
          "Meals need a business purpose note before they should be treated as deductible.";
      } else {
        percent = 50;
        ruleStatus = "partial";
        explanation = "Meals default to a partial deduction in this demo.";
      }
      break;
    }

    case "Flights / long-distance travel":
    case "Lodging":
    case "Local transit": {
      if (!trip) {
        percent = 0;
        ruleStatus = "review";
        flags.add("travel review");
        explanation =
          "Travel-like claims need a trip before the rule engine can classify them.";
        break;
      }

      const totalDays = Math.max(
        1,
        (trip.businessDays || 0) + (trip.personalDays || 0),
      );
      const businessRatio = Math.round(
        ((trip.businessDays || 0) / totalDays) * 100,
      );

      if (trip.primaryPurpose === "personal") {
        percent = 0;
        ruleStatus = "blocked";
        explanation = "Trip marked personal.";
      } else if (
        trip.primaryPurpose === "business" &&
        trip.taxHomeMaintained === "yes"
      ) {
        if (category === "Lodging") {
          if (trip.duplicateLivingCosts === "yes") {
            percent = 100;
            ruleStatus = "allow";
            explanation =
              "Lodging looks supportable in this demo because a home base was maintained and duplicate living costs were indicated.";
          } else if (trip.duplicateLivingCosts === "no") {
            percent = 0;
            ruleStatus = "review";
            flags.add("living-cost ambiguity");
            explanation =
              "Lodging needs clearer facts because duplicate living costs were not indicated.";
          } else {
            percent = 0;
            ruleStatus = "review";
            flags.add("living-cost ambiguity");
            explanation =
              "Lodging needs the duplicate-living-cost question resolved.";
          }
        } else {
          percent = 100;
          ruleStatus = "allow";
          explanation =
            "Trip is currently set up as primarily business with a maintained tax home.";
        }
      } else if (trip.primaryPurpose === "mixed") {
        percent = businessRatio;
        ruleStatus =
          category === "Lodging" && trip.duplicateLivingCosts !== "yes"
            ? "review"
            : "partial";
        flags.add("mixed trip");
        explanation =
          "Mixed-purpose trip. Demo allocates using business days and still asks for human review.";
      } else {
        percent = 0;
        ruleStatus = "review";
        flags.add("tax home unclear");
        explanation =
          "Travel facts are incomplete. Resolve tax home and trip purpose first.";
      }
      break;
    }

    case "Devices / equipment": {
      if (claim.businessUsePercent == null) {
        percent = 0;
        ruleStatus = "review";
        flags.add("business-use needed");
        explanation =
          "Set a business-use percentage before the demo treats this as deductible.";
      } else {
        percent = claim.businessUsePercent;
        // Prototype checks claim.expenseElection which is not in the DB schema.
        // Since the field is never set, >$2500 items always trigger capitalization review.
        if (claim.amountMinor > 250000) {
          ruleStatus = "review";
          flags.add("capitalization review");
          explanation =
            "Higher-cost equipment may need an expense-vs-capitalization decision.";
        } else {
          ruleStatus = percent === 100 ? "allow" : "partial";
          explanation =
            "Device deductibility follows the chosen business-use percentage in this demo.";
        }
      }
      break;
    }

    case "Phone / internet": {
      if (claim.businessUsePercent == null) {
        percent = 0;
        ruleStatus = "review";
        flags.add("allocation needed");
        explanation = "Phone and internet need a business allocation.";
      } else {
        percent = claim.businessUsePercent;
        ruleStatus = percent === 100 ? "allow" : "partial";
        explanation =
          "Utility-type costs are allocated by business-use percentage in this demo.";
      }
      break;
    }

    case "Coworking / office space":
    case "Software / SaaS":
    case "Supplies / office":
    case "Payment processing / platform fees":
    case "Professional services":
    case "Home office":
    case "Other business expense": {
      percent =
        claim.businessUsePercent == null ? 100 : claim.businessUsePercent;
      ruleStatus = percent === 100 ? "allow" : "partial";
      explanation = "Straightforward business-expense category in the demo rules.";
      break;
    }

    default: {
      percent =
        claim.businessUsePercent == null ? 100 : claim.businessUsePercent;
      ruleStatus = percent === 100 ? "allow" : "partial";
      explanation = "General business treatment.";
      break;
    }
  }

  // Unreviewed flag (prototype: if userStatus === 'unreviewed' && ruleStatus !== 'blocked')
  if (userStatus === "unreviewed" && ruleStatus !== "blocked") {
    flags.add("unreviewed");
  }

  return finalizeEvaluation(
    group,
    category,
    percent,
    ruleStatus,
    flags,
    explanation,
    claim,
  );
}

// ---------------------------------------------------------------------------
// Public service
// ---------------------------------------------------------------------------

export const EvaluationService = {
  /**
   * Evaluate a single claim using the authoritative rules engine.
   * Falls back to the parity evaluator only if the workspace cannot
   * be resolved (should not happen in normal operation).
   */
  evaluateClaim(
    claim: Claim,
    trip?: Trip | null,
    allClaims?: readonly Claim[],
  ): ClaimEvaluation {
    // Attempt authoritative path via the rules adapter
    const workspace = WorkspaceService.getById(claim.workspaceId);
    if (workspace) {
      const claimsList = allClaims ?? ClaimService.list(claim.workspaceId);
      return evaluateWithRules(claim, DEFAULT_RULESET_2025, {
        trip: trip ?? null,
        workspace,
        allClaims: claimsList,
      });
    }

    // Fallback: parity evaluator (safety net)
    const duplicateMap = allClaims ? buildDuplicateMap(allClaims) : {};
    return evaluateClaimImpl(claim, trip ?? null, duplicateMap);
  },

  /**
   * Evaluate all visible (non-archived) claims for a workspace.
   * Delegates to the authoritative rules engine via the adapter.
   */
  evaluateAll(
    workspaceId: string,
  ): Array<{ readonly claim: Claim; readonly evaluation: ClaimEvaluation }> {
    const allClaims = ClaimService.list(workspaceId);
    const visibleClaims = allClaims.filter((c) => !c.archived);
    const trips = TripService.list(workspaceId);
    const tripById = new Map(trips.map((t) => [t.id, t]));
    const workspace = WorkspaceService.getById(workspaceId);

    if (workspace) {
      // Authoritative path: rules engine via adapter
      return visibleClaims.map((claim) => {
        const trip = claim.tripId
          ? (tripById.get(claim.tripId) ?? null)
          : null;
        return {
          claim,
          evaluation: evaluateWithRules(claim, DEFAULT_RULESET_2025, {
            trip,
            workspace,
            allClaims,
          }),
        };
      });
    }

    // Fallback: parity evaluator (safety net — workspace should always exist)
    const duplicateMap = buildDuplicateMap(allClaims);
    return visibleClaims.map((claim) => {
      const trip = claim.tripId ? (tripById.get(claim.tripId) ?? null) : null;
      return {
        claim,
        evaluation: evaluateClaimImpl(claim, trip, duplicateMap),
      };
    });
  },

  /**
   * Aggregate summary for the workspace.
   */
  getSummary(workspaceId: string): EvaluationSummary {
    const evaluated = this.evaluateAll(workspaceId);

    const acceptedBusiness = evaluated.filter(
      (x) =>
        x.evaluation.group === "business" &&
        x.claim.status === "accepted" &&
        x.evaluation.ruleStatus !== "blocked",
    );

    const itemizedAccepted = evaluated.filter(
      (x) =>
        x.evaluation.group === "itemized" && x.claim.status === "accepted",
    );

    const openClusters = DuplicateClusterService.listOpen(workspaceId);

    const travelReview = evaluated.filter(
      (x) =>
        x.claim.tripId &&
        (x.evaluation.ruleStatus === "review" ||
          x.evaluation.flags.includes("mixed trip")),
    );

    const unresolved = evaluated.filter(
      (x) =>
        x.claim.status !== "accepted" ||
        x.evaluation.ruleStatus === "review" ||
        x.evaluation.flags.includes("missing purpose") ||
        x.evaluation.flags.includes("allocation needed") ||
        x.evaluation.flags.includes("business-use needed") ||
        x.evaluation.flags.includes("possible duplicate"),
    );

    const acceptedBusinessMinor = acceptedBusiness.reduce(
      (sum, x) => sum + x.evaluation.deductibleMinor,
      0,
    );

    const itemizedMinor = itemizedAccepted.reduce(
      (sum, x) => sum + x.evaluation.deductibleMinor,
      0,
    );

    const totalClaims = evaluated.length;
    const reviewCompletionPct = totalClaims
      ? Math.round((acceptedBusiness.length / totalClaims) * 100)
      : 0;

    return {
      totalClaims,
      acceptedBusinessCount: acceptedBusiness.length,
      acceptedBusinessMinor,
      itemizedCount: itemizedAccepted.length,
      itemizedMinor,
      unresolvedCount: unresolved.length,
      travelReviewCount: travelReview.length,
      duplicateClusterCount: openClusters.length,
      reviewCompletionPct,
    };
  },
} as const;
