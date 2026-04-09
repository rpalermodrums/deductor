/**
 * Server function for audit packet generation — OUT-01
 *
 * Fetches all workspace data and builds the complete audit packet
 * in a single server round-trip.
 */

import { createServerFn } from "@tanstack/react-start";
import { WorkspaceService } from "~/services/workspace";
import { EvaluationService } from "~/services/evaluation";
import { ClaimService } from "~/services/claim";
import { EvidenceService } from "~/services/evidence";
import { TripService } from "~/services/trip";
import { ExportGatingService } from "~/services/export-gating";
import { SEAdjustmentsService } from "~/services/se-adjustments";
import { SnapshotService } from "~/services/snapshot";
import { buildAuditPacket, type AuditPacketArtifact } from "~/services/audit-packet";
import { buildCpaMemo, type CpaMemoData } from "~/services/cpa-memo";

/**
 * Shared data-fetching helper used by both getAuditPacket and getCpaMemo.
 */
function fetchExportContext() {
  const workspace = WorkspaceService.getOrCreateDefault();
  const evaluatedClaims = EvaluationService.evaluateAll(workspace.id);
  const summary = EvaluationService.getSummary(workspace.id);
  const trips = TripService.list(workspace.id);
  const gateResult = ExportGatingService.check(workspace.id);
  const seAdjustments = SEAdjustmentsService.compute(
    workspace,
    summary.acceptedBusinessMinor,
  );

  // Build evidence-by-claim map
  const allClaims = ClaimService.list(workspace.id);
  const visibleClaims = allClaims.filter((c) => !c.archived);
  const evidenceEntries: Array<[string, ReturnType<typeof EvidenceService.listByClaim>]> = [];
  for (const claim of visibleClaims) {
    evidenceEntries.push([claim.id, EvidenceService.listByClaim(claim.id)]);
  }
  const evidenceByClaim = new Map(evidenceEntries);

  return {
    workspace,
    evaluatedClaims,
    summary,
    trips,
    gateResult,
    seAdjustments,
    evidenceByClaim,
  };
}

/**
 * Returns all audit packet artifacts (filename + content + mimeType).
 * The client can download them individually or bundle into a ZIP.
 */
export const getAuditPacket = createServerFn({ method: "GET" }).handler(
  async (): Promise<readonly AuditPacketArtifact[]> => {
    const ctx = fetchExportContext();
    const snapshot = SnapshotService.exportWorkspace(ctx.workspace.id);

    return buildAuditPacket({
      workspace: ctx.workspace,
      evaluatedClaims: ctx.evaluatedClaims,
      trips: ctx.trips,
      summary: ctx.summary,
      issues: ctx.gateResult.issues,
      gateResult: ctx.gateResult,
      seAdjustments: ctx.seAdjustments,
      evidenceByClaim: ctx.evidenceByClaim,
      snapshot,
    });
  },
);

/**
 * Returns just the CPA memo markdown string for a standalone download.
 */
export const getCpaMemo = createServerFn({ method: "GET" }).handler(
  async (): Promise<string> => {
    const ctx = fetchExportContext();

    const data: CpaMemoData = {
      workspace: ctx.workspace,
      evaluatedClaims: ctx.evaluatedClaims,
      trips: ctx.trips,
      summary: ctx.summary,
      issues: ctx.gateResult.issues,
      gateResult: ctx.gateResult,
      seAdjustments: ctx.seAdjustments,
      evidenceByClaim: ctx.evidenceByClaim,
    };

    return buildCpaMemo(data);
  },
);
