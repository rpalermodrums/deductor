import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { WorkspaceService } from "~/services/workspace";
import { ClaimService } from "~/services/claim";
import { ItemizedSummaryService } from "~/services/itemized-summary";

export const getItemizedSummary = createServerFn({ method: "GET" }).handler(
  async () => {
    const workspace = WorkspaceService.getOrCreateDefault();
    return {
      summary: ItemizedSummaryService.getSummary(workspace.id),
      filingStatus: workspace.filingStatus,
    };
  },
);

const addManualItemizedClaimSchema = z.object({
  title: z.string().min(1),
  amountMinor: z.number().int().positive(),
  category: z.string().min(1),
  date: z.string().min(1),
});

export const addManualItemizedClaim = createServerFn({ method: "POST" })
  .inputValidator(addManualItemizedClaimSchema)
  .handler(async ({ data }) => {
    const workspace = WorkspaceService.getOrCreateDefault();
    const fingerprint = `manual-itemized-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    return ClaimService.create({
      workspaceId: workspace.id,
      fingerprint,
      title: data.title,
      date: data.date,
      amountMinor: data.amountMinor,
      suggestedCategory: data.category,
      claimType: "itemized",
      status: "unreviewed",
    });
  });
