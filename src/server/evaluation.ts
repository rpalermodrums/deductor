import { createServerFn } from "@tanstack/react-start";
import { EvaluationService } from "~/services/evaluation";
import { WorkspaceService } from "~/services/workspace";

export const evaluateAllClaims = createServerFn({ method: "GET" }).handler(
  async () => {
    const workspace = WorkspaceService.getOrCreateDefault();
    return EvaluationService.evaluateAll(workspace.id);
  },
);

export const getEvaluationSummary = createServerFn({ method: "GET" }).handler(
  async () => {
    const workspace = WorkspaceService.getOrCreateDefault();
    return EvaluationService.getSummary(workspace.id);
  },
);
