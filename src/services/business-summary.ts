/**
 * Business-expenses summary service.
 *
 * Consumes EvaluationService to compute per-category totals
 * for the business lane. Used by the Business Expenses page.
 */

import { CATEGORY_META } from "~/lib/categories";
import { EvaluationService } from "~/services/evaluation";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type CategoryRow = {
  readonly category: string;
  readonly scheduleCLine: string;
  readonly acceptedMinor: number;
  readonly pendingMinor: number;
  readonly acceptedCount: number;
  readonly pendingCount: number;
};

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export function getBusinessCategorySummary(
  workspaceId: string,
): readonly CategoryRow[] {
  const evaluated = EvaluationService.evaluateAll(workspaceId);

  // Only business-group claims
  const businessClaims = evaluated.filter(
    (x) => x.evaluation.group === "business",
  );

  // Accumulate per-category
  const map = new Map<
    string,
    {
      acceptedMinor: number;
      pendingMinor: number;
      acceptedCount: number;
      pendingCount: number;
    }
  >();

  for (const { evaluation } of businessClaims) {
    const cat = evaluation.category;
    const existing = map.get(cat) ?? {
      acceptedMinor: 0,
      pendingMinor: 0,
      acceptedCount: 0,
      pendingCount: 0,
    };

    const isAccepted =
      evaluation.effectiveStatus === "accepted" ||
      evaluation.effectiveStatus === "accepted-with-review";

    if (isAccepted) {
      existing.acceptedMinor += evaluation.deductibleMinor;
      existing.acceptedCount += 1;
    } else if (
      evaluation.effectiveStatus === "pending" ||
      evaluation.effectiveStatus === "blocked"
    ) {
      existing.pendingMinor += evaluation.deductibleMinor;
      existing.pendingCount += 1;
    }
    // rejected claims are excluded from both columns

    map.set(cat, existing);
  }

  // Convert to sorted array
  const rows: CategoryRow[] = [];
  for (const [category, totals] of map) {
    const meta = CATEGORY_META[category];
    rows.push({
      category,
      scheduleCLine: meta?.scheduleC ?? "",
      acceptedMinor: totals.acceptedMinor,
      pendingMinor: totals.pendingMinor,
      acceptedCount: totals.acceptedCount,
      pendingCount: totals.pendingCount,
    });
  }

  // Sort by accepted amount descending, then by category name
  rows.sort((a, b) => b.acceptedMinor - a.acceptedMinor || a.category.localeCompare(b.category));

  return rows;
}
