/**
 * Export gating service — TAX-07
 *
 * Determines export readiness by aggregating unresolved issues from the
 * IssueGeneratorService. Exports are never blocked (canExport is always
 * true), but the gate communicates outstanding blockers and warnings so
 * the user can make an informed decision.
 */

import {
  IssueGeneratorService,
  type UnresolvedIssue,
} from "~/services/issue-generator";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ExportGateResult = {
  readonly canExport: boolean; // always true — we don't block exports
  readonly blockerCount: number;
  readonly warningCount: number;
  readonly issues: readonly UnresolvedIssue[];
  readonly summary: string; // e.g., "3 blockers and 5 warnings remain before filing"
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildSummary(blockers: number, warnings: number): string {
  if (blockers === 0 && warnings === 0) {
    return "No outstanding issues. Workspace is ready for export.";
  }

  const parts: string[] = [];

  if (blockers > 0) {
    parts.push(`${blockers} ${blockers === 1 ? "blocker" : "blockers"}`);
  }
  if (warnings > 0) {
    parts.push(`${warnings} ${warnings === 1 ? "warning" : "warnings"}`);
  }

  return `${parts.join(" and ")} ${blockers + warnings === 1 ? "remains" : "remain"} before filing`;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export const ExportGatingService = {
  /**
   * Check export readiness for a workspace.
   *
   * Returns all unresolved issues grouped by severity with a human-readable
   * summary. `canExport` is always true — we surface warnings but never
   * prevent the user from exporting.
   */
  check(workspaceId: string): ExportGateResult {
    const issues = IssueGeneratorService.generateAll(workspaceId);

    const blockerCount = issues.filter(
      (i) => i.severity === "blocker",
    ).length;
    const warningCount = issues.filter(
      (i) => i.severity === "warning",
    ).length;

    return {
      canExport: true,
      blockerCount,
      warningCount,
      issues,
      summary: buildSummary(blockerCount, warningCount),
    };
  },
} as const;
