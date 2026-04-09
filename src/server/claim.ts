import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ClaimService } from "~/services/claim";
import { AuditService } from "~/services/audit";
import { EvaluationService } from "~/services/evaluation";
import { EvidenceService } from "~/services/evidence";
import { TripService } from "~/services/trip";
import { WorkspaceService } from "~/services/workspace";

const listClaimsSchema = z.object({
  workspaceId: z.string(),
});

const claimIdSchema = z.object({
  id: z.string(),
});

const updateClaimSchema = z.object({
  id: z.string(),
  finalCategory: z.string().optional(),
  status: z.string().optional(),
  client: z.string().optional(),
  businessPurpose: z.string().optional(),
  businessUsePercent: z.number().min(0).max(100).optional(),
  notes: z.string().optional(),
});

export const listClaims = createServerFn({ method: "GET" })
  .inputValidator(listClaimsSchema)
  .handler(async ({ data }) => {
    return ClaimService.list(data.workspaceId);
  });

export const acceptClaim = createServerFn({ method: "POST" })
  .inputValidator(claimIdSchema)
  .handler(async ({ data }) => {
    const claim = ClaimService.accept(data.id);
    AuditService.log({
      workspaceId: claim.workspaceId,
      action: "claim.accepted",
      entityType: "claim",
      entityId: claim.id,
      detail: { title: claim.title, amount: claim.amountMinor },
    });
    return claim;
  });

export const rejectClaim = createServerFn({ method: "POST" })
  .inputValidator(claimIdSchema)
  .handler(async ({ data }) => {
    const claim = ClaimService.reject(data.id);
    AuditService.log({
      workspaceId: claim.workspaceId,
      action: "claim.rejected",
      entityType: "claim",
      entityId: claim.id,
      detail: { title: claim.title, amount: claim.amountMinor },
    });
    return claim;
  });

export const getClaimDetail = createServerFn({ method: "GET" })
  .inputValidator(claimIdSchema)
  .handler(async ({ data }) => {
    const claim = ClaimService.getById(data.id);
    if (!claim) {
      throw new Error(`Claim not found: ${data.id}`);
    }

    const workspace = WorkspaceService.getOrCreateDefault();
    const allClaims = ClaimService.list(workspace.id);
    const trip = claim.tripId ? (TripService.getById(claim.tripId) ?? null) : null;
    const evaluation = EvaluationService.evaluateClaim(claim, trip, allClaims);
    const evidenceItems = EvidenceService.listByClaim(data.id);

    return { claim, evaluation, evidence: evidenceItems, trip };
  });

const splitClaimSchema = z.object({
  claimId: z.string(),
  splits: z.array(
    z.object({
      title: z.string().min(1),
      amountMinor: z.number().int().positive(),
      category: z.string().min(1),
    }),
  ).min(2),
});

export const splitClaim = createServerFn({ method: "POST" })
  .inputValidator(splitClaimSchema)
  .handler(async ({ data }) => {
    return ClaimService.split(data.claimId, data.splits);
  });

export const updateClaimFields = createServerFn({ method: "POST" })
  .inputValidator(updateClaimSchema)
  .handler(async ({ data }) => {
    const { id, ...fields } = data;
    return ClaimService.update(id, fields);
  });

// ---------------------------------------------------------------------------
// Bulk accept high-confidence claims
// ---------------------------------------------------------------------------

export const bulkAcceptHighConfidence = createServerFn({ method: "POST" })
  .handler(async () => {
    const workspace = WorkspaceService.getOrCreateDefault();
    const evaluated = EvaluationService.evaluateAll(workspace.id);

    const eligible = evaluated.filter(
      ({ claim, evaluation }) =>
        claim.status === "unreviewed" &&
        claim.confidence === "high" &&
        evaluation.ruleStatus !== "blocked" &&
        evaluation.ruleStatus !== "review",
    );

    for (const { claim } of eligible) {
      ClaimService.accept(claim.id);
      AuditService.log({
        workspaceId: claim.workspaceId,
        action: "claim.bulk-accepted",
        entityType: "claim",
        entityId: claim.id,
        detail: { title: claim.title, amount: claim.amountMinor },
      });
    }

    return { accepted: eligible.length };
  });

// ---------------------------------------------------------------------------
// Merge selected claims
// ---------------------------------------------------------------------------

const mergeClaimsSchema = z.object({
  claimIds: z.array(z.string()).min(2),
});

export const mergeSelectedClaims = createServerFn({ method: "POST" })
  .inputValidator(mergeClaimsSchema)
  .handler(async ({ data }) => {
    const claims = data.claimIds.map((id) => {
      const claim = ClaimService.getById(id);
      if (!claim) {
        throw new Error(`Claim not found: ${id}`);
      }
      return claim;
    });

    const [winner, ...others] = claims;

    // Copy all evidence from other claims onto the winner
    for (const other of others) {
      const otherEvidence = EvidenceService.listByClaim(other.id);
      for (const ev of otherEvidence) {
        EvidenceService.create({
          claimId: winner.id,
          type: ev.type,
          label: ev.label,
          kind: ev.kind,
          sourceDocumentId: ev.sourceDocumentId,
        });
      }
    }

    // Add notes referencing merged claim titles
    const mergedTitles = others.map((c) => c.title).join(", ");
    const existingNotes = winner.notes || "";
    const mergeNote = `Merged from: ${mergedTitles}`;
    const updatedNotes = existingNotes
      ? `${existingNotes}\n${mergeNote}`
      : mergeNote;
    ClaimService.update(winner.id, { notes: updatedNotes });

    // Archive all other claims
    for (const other of others) {
      ClaimService.update(other.id, { archived: true });
    }

    // Audit log the merge
    AuditService.log({
      workspaceId: winner.workspaceId,
      action: "claim.merged",
      entityType: "claim",
      entityId: winner.id,
      detail: {
        winnerTitle: winner.title,
        mergedClaimIds: others.map((c) => c.id),
        mergedClaimTitles: others.map((c) => c.title),
      },
    });

    return { mergedInto: winner.id, mergedCount: others.length };
  });
