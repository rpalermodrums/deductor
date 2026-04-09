import { createServerFn } from "@tanstack/react-start";
import { getBusinessCategorySummary } from "~/services/business-summary";
import { WorkspaceService } from "~/services/workspace";

export const getBusinessSummary = createServerFn({ method: "GET" }).handler(
  async () => {
    const workspace = WorkspaceService.getOrCreateDefault();
    return getBusinessCategorySummary(workspace.id);
  },
);
