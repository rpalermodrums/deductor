import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { GigService } from "~/services/gig";
import { AuditService } from "~/services/audit";

const listGigsSchema = z.object({
  workspaceId: z.string(),
});

const createGigSchema = z.object({
  workspaceId: z.string(),
  name: z.string().min(1),
  clientName: z.string().optional(),
  ein: z.string().optional(),
  industry: z.string().optional(),
  notes: z.string().optional(),
});

const updateGigSchema = z.object({
  id: z.string(),
  name: z.string().min(1).optional(),
  clientName: z.string().optional(),
  ein: z.string().nullable().optional(),
  industry: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  notes: z.string().optional(),
});

const deleteGigSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
});

export const listGigs = createServerFn({ method: "GET" })
  .inputValidator(listGigsSchema)
  .handler(async ({ data }) => {
    return GigService.list(data.workspaceId);
  });

export const createGig = createServerFn({ method: "POST" })
  .inputValidator(createGigSchema)
  .handler(async ({ data }) => {
    const { workspaceId, ...input } = data;
    const gig = GigService.create(workspaceId, input);
    AuditService.log({
      workspaceId,
      action: "gig.created",
      entityType: "gig",
      entityId: gig.id,
      detail: { name: gig.name },
    });
    return gig;
  });

export const updateGig = createServerFn({ method: "POST" })
  .inputValidator(updateGigSchema)
  .handler(async ({ data }) => {
    const { id, ...updates } = data;
    const gig = GigService.update(id, updates);
    AuditService.log({
      workspaceId: gig.workspaceId,
      action: "gig.updated",
      entityType: "gig",
      entityId: gig.id,
      detail: { updates: Object.keys(updates) },
    });
    return gig;
  });

export const deleteGig = createServerFn({ method: "POST" })
  .inputValidator(deleteGigSchema)
  .handler(async ({ data }) => {
    GigService.delete(data.id);
    AuditService.log({
      workspaceId: data.workspaceId,
      action: "gig.deleted",
      entityType: "gig",
      entityId: data.id,
    });
    return { success: true };
  });
