import { createServerFn } from "@tanstack/react-start";
import { WorkspaceService } from "~/services/workspace";
import { resetToBlank } from "~/demo/blank-workspace";
import { seedDemoWorkspace } from "~/demo/seed-workspace";

export const seedDemo = createServerFn({ method: "POST" }).handler(
  async () => {
    const workspace = WorkspaceService.getOrCreateDefault();
    resetToBlank(workspace.id);
    seedDemoWorkspace(workspace.id);
    return { success: true };
  },
);

export const resetBlank = createServerFn({ method: "POST" }).handler(
  async () => {
    const workspace = WorkspaceService.getOrCreateDefault();
    resetToBlank(workspace.id);
    return { success: true };
  },
);
