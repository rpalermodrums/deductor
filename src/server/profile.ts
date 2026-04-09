import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { WorkspaceService } from "~/services/workspace";

const workspaceIdSchema = z.object({
  workspaceId: z.string(),
});

const updateProfileSchema = z.object({
  workspaceId: z.string(),
  updates: z.object({
    taxYear: z.number().int().optional(),
    filingStatus: z.string().optional(),
    nyResidency: z.string().optional(),
    nycResidency: z.string().optional(),
    selfEmployed: z.string().optional(),
    homeBase: z.string().optional(),
    maintainedHomeBase: z.string().optional(),
    outsideUS: z.string().optional(),
    homeOffice: z.string().optional(),
    businessInNYC: z.string().optional(),
    businessInMCTD: z.string().optional(),
    grossBusinessIncome: z.number().int().optional(),
    mctdIncome: z.number().int().optional(),
    notes: z.string().optional(),
  }),
});

export const getProfile = createServerFn({ method: "GET" })
  .inputValidator(workspaceIdSchema)
  .handler(async ({ data }) => {
    const workspace = WorkspaceService.getById(data.workspaceId);
    if (!workspace) {
      throw new Error(`Workspace not found: ${data.workspaceId}`);
    }
    return workspace;
  });

export const updateProfile = createServerFn({ method: "POST" })
  .inputValidator(updateProfileSchema)
  .handler(async ({ data }) => {
    return WorkspaceService.updateProfile(data.workspaceId, data.updates);
  });
