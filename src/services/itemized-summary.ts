/**
 * Itemized summary service.
 *
 * Computes per-category itemized totals from evaluated claims.
 * Consumes the EvaluationService for claim evaluations.
 */

import { ITEMIZED_CATEGORIES } from "~/lib/categories";
import { EvaluationService } from "~/services/evaluation";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ItemizedCategoryRow = {
  readonly category: string;
  readonly acceptedMinor: number;
  readonly pendingMinor: number;
  readonly count: number;
};

export type ItemizedSummary = {
  readonly rows: readonly ItemizedCategoryRow[];
  readonly acceptedTotalMinor: number;
  readonly pendingTotalMinor: number;
  readonly totalCount: number;
};

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export const ItemizedSummaryService = {
  /**
   * Compute per-category itemized totals for a workspace.
   */
  getSummary(workspaceId: string): ItemizedSummary {
    const evaluated = EvaluationService.evaluateAll(workspaceId);

    // Filter to itemized claims only
    const itemized = evaluated.filter(
      (x) => x.evaluation.group === "itemized",
    );

    // Build per-category accumulators
    const categoryMap = new Map<
      string,
      { acceptedMinor: number; pendingMinor: number; count: number }
    >();

    // Seed with all known itemized categories so rows appear even when empty
    for (const cat of ITEMIZED_CATEGORIES) {
      categoryMap.set(cat, { acceptedMinor: 0, pendingMinor: 0, count: 0 });
    }

    for (const { claim, evaluation } of itemized) {
      const cat = claim.finalCategory || claim.suggestedCategory;
      const existing = categoryMap.get(cat) ?? {
        acceptedMinor: 0,
        pendingMinor: 0,
        count: 0,
      };

      const isAccepted = claim.status === "accepted";
      const isPending =
        evaluation.effectiveStatus === "pending" ||
        evaluation.effectiveStatus === "accepted-with-review";

      categoryMap.set(cat, {
        acceptedMinor:
          existing.acceptedMinor +
          (isAccepted ? evaluation.deductibleMinor : 0),
        pendingMinor:
          existing.pendingMinor +
          (isPending ? evaluation.deductibleMinor : 0),
        count: existing.count + 1,
      });
    }

    const rows: ItemizedCategoryRow[] = [];
    for (const [category, data] of categoryMap) {
      rows.push({
        category,
        acceptedMinor: data.acceptedMinor,
        pendingMinor: data.pendingMinor,
        count: data.count,
      });
    }

    const acceptedTotalMinor = rows.reduce(
      (sum, r) => sum + r.acceptedMinor,
      0,
    );
    const pendingTotalMinor = rows.reduce(
      (sum, r) => sum + r.pendingMinor,
      0,
    );
    const totalCount = rows.reduce((sum, r) => sum + r.count, 0);

    return { rows, acceptedTotalMinor, pendingTotalMinor, totalCount };
  },
} as const;
