import { EvaluationService } from "~/services/evaluation";
import { ClaimService } from "~/services/claim";
import { IssueGeneratorService } from "~/services/issue-generator";

export type OverviewSummary = {
  readonly acceptedBusinessTotal: number; // cents
  readonly acceptedBusinessCount: number;
  readonly itemizedTotal: number; // cents
  readonly itemizedCount: number;
  readonly duplicateClusterCount: number;
  readonly totalClaims: number;
  readonly acceptedClaims: number;
  readonly reviewCompletionPct: number;
  readonly unresolvedCount: number;
  readonly nextActions: ReadonlyArray<{
    readonly id: string;
    readonly title: string;
    readonly explanation: string;
    readonly tripId?: string;
    readonly claimId?: string;
    readonly severity?: "blocker" | "warning" | "info";
    readonly category?: string;
    readonly suggestedAction?: string;
  }>;
};

export const OverviewService = {
  getSummary(workspaceId: string): OverviewSummary {
    const evalSummary = EvaluationService.getSummary(workspaceId);

    // Next actions: driven by the IssueGeneratorService for richer detail
    const allIssues = IssueGeneratorService.generateAll(workspaceId);

    // Sort: blockers first, then warnings, then info
    const severityOrder: Record<string, number> = {
      blocker: 0,
      warning: 1,
      info: 2,
    };
    const sortedIssues = [...allIssues].sort(
      (a, b) =>
        (severityOrder[a.severity] ?? 3) - (severityOrder[b.severity] ?? 3),
    );

    const nextActions = sortedIssues.slice(0, 10).map((issue) => {
      // Look up tripId for backward compatibility with existing overview UI
      const claim = issue.claimId
        ? ClaimService.getById(issue.claimId)
        : undefined;

      return {
        id: issue.id,
        title: issue.title,
        explanation: issue.description,
        ...(claim?.tripId ? { tripId: claim.tripId } : {}),
        ...(issue.claimId ? { claimId: issue.claimId } : {}),
        severity: issue.severity,
        category: issue.category,
        suggestedAction: issue.suggestedAction,
      };
    });

    return {
      acceptedBusinessTotal: evalSummary.acceptedBusinessMinor,
      acceptedBusinessCount: evalSummary.acceptedBusinessCount,
      itemizedTotal: evalSummary.itemizedMinor,
      itemizedCount: evalSummary.itemizedCount,
      duplicateClusterCount: evalSummary.duplicateClusterCount,
      totalClaims: evalSummary.totalClaims,
      acceptedClaims: evalSummary.acceptedBusinessCount,
      reviewCompletionPct: evalSummary.reviewCompletionPct,
      unresolvedCount: evalSummary.unresolvedCount,
      nextActions,
    };
  },
} as const;
