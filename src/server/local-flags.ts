import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { WorkspaceService } from "~/services/workspace";
import { computeLocalFlags } from "~/services/local-flags";

const workspaceIdSchema = z.object({
  workspaceId: z.string(),
});

export const getLocalFlags = createServerFn({ method: "GET" })
  .inputValidator(workspaceIdSchema)
  .handler(async ({ data }) => {
    const workspace = WorkspaceService.getById(data.workspaceId);
    if (!workspace) {
      throw new Error(`Workspace not found: ${data.workspaceId}`);
    }
    return computeLocalFlags(workspace);
  });
