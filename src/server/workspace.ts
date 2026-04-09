import { createServerFn } from "@tanstack/react-start";
import { WorkspaceService } from "~/services/workspace";
import { EvaluationService } from "~/services/evaluation";

export const getDefaultWorkspace = createServerFn({ method: "GET" }).handler(
  async () => {
    return WorkspaceService.getOrCreateDefault();
  },
);

export const getDefaultWorkspaceWithSummary = createServerFn({
  method: "GET",
}).handler(async () => {
  const workspace = WorkspaceService.getOrCreateDefault();
  const summary = EvaluationService.getSummary(workspace.id);
  return { workspace, summary };
});
