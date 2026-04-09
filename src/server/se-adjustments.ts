import { createServerFn } from "@tanstack/react-start";
import { EvaluationService } from "~/services/evaluation";
import { SEAdjustmentsService } from "~/services/se-adjustments";
import { WorkspaceService } from "~/services/workspace";

export const getSEAdjustments = createServerFn({ method: "GET" }).handler(
  async () => {
    const workspace = WorkspaceService.getOrCreateDefault();
    const evalSummary = EvaluationService.getSummary(workspace.id);
    return SEAdjustmentsService.compute(
      workspace,
      evalSummary.acceptedBusinessMinor,
    );
  },
);
