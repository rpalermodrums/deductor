import { createServerFn } from "@tanstack/react-start";
import { WorkspaceService } from "~/services/workspace";
import { EvaluationService } from "~/services/evaluation";
import { ClaimService } from "~/services/claim";
import { EvidenceService } from "~/services/evidence";
import { TripService } from "~/services/trip";

/**
 * Fetches all data needed to generate export artifacts client-side.
 * A single round-trip gives the UI everything it needs to build
 * schedule_c_totals.csv, claims_with_evidence.csv, evidence_index.csv,
 * and review_summary.md without further server calls.
 */
export const getExportData = createServerFn({ method: "GET" }).handler(
  async () => {
    const workspace = WorkspaceService.getOrCreateDefault();
    const evaluatedClaims = EvaluationService.evaluateAll(workspace.id);
    const summary = EvaluationService.getSummary(workspace.id);

    // Build evidence-by-claim map on the server to avoid N+1 from the client
    const allClaims = ClaimService.list(workspace.id);
    const visibleClaims = allClaims.filter((c) => !c.archived);
    const evidenceByClaim: Record<string, ReturnType<typeof EvidenceService.listByClaim>> = {};
    for (const claim of visibleClaims) {
      evidenceByClaim[claim.id] = EvidenceService.listByClaim(claim.id);
    }

    const trips = TripService.list(workspace.id);

    return {
      workspace,
      evaluatedClaims,
      summary,
      evidenceByClaim,
      trips,
    };
  },
);
