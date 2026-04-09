import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { SettingsService } from "~/services/settings";
import { AuditService } from "~/services/audit";

const workspaceIdSchema = z.object({
  workspaceId: z.string(),
});

const updateSettingsSchema = z.object({
  workspaceId: z.string(),
  updates: z.object({
    retainEmailBodies: z.boolean().optional(),
    retainEvidenceSnippets: z.boolean().optional(),
    localOnlyBanner: z.boolean().optional(),
  }),
});

const auditEventsSchema = z.object({
  workspaceId: z.string(),
  limit: z.number().int().positive().optional(),
});

export const getSettings = createServerFn({ method: "GET" })
  .inputValidator(workspaceIdSchema)
  .handler(async ({ data }) => {
    return SettingsService.getOrCreate(data.workspaceId);
  });

export const updateSettings = createServerFn({ method: "POST" })
  .inputValidator(updateSettingsSchema)
  .handler(async ({ data }) => {
    const updated = SettingsService.update(data.workspaceId, data.updates);

    const changedKeys = Object.keys(data.updates) as Array<
      keyof typeof data.updates
    >;
    for (const key of changedKeys) {
      if (data.updates[key] !== undefined) {
        AuditService.log({
          workspaceId: data.workspaceId,
          action: "settings.toggle",
          entityType: "settings",
          entityId: data.workspaceId,
          detail: { key, value: data.updates[key] },
        });
      }
    }

    return updated;
  });

export const getRecentAuditEvents = createServerFn({ method: "GET" })
  .inputValidator(auditEventsSchema)
  .handler(async ({ data }) => {
    return AuditService.getRecent(data.workspaceId, data.limit ?? 50);
  });
