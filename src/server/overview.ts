import { createServerFn } from "@tanstack/react-start";
import { OverviewService } from "~/services/overview";
import { WorkspaceService } from "~/services/workspace";

export const getOverviewSummary = createServerFn({ method: "GET" }).handler(
  async () => {
    const workspace = WorkspaceService.getOrCreateDefault();
    return OverviewService.getSummary(workspace.id);
  },
);
