import { createServerFn } from "@tanstack/react-start";
import { DuplicateScoringService } from "~/services/duplicate-scoring";
import { WorkspaceService } from "~/services/workspace";

export const scoreDuplicates = createServerFn({ method: "GET" }).handler(
  async () => {
    const workspace = WorkspaceService.getOrCreateDefault();
    return DuplicateScoringService.scoreAll(workspace.id);
  },
);
