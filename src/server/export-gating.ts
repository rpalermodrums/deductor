/**
 * Server functions for export gating (TAX-07).
 */

import { createServerFn } from "@tanstack/react-start";
import { ExportGatingService } from "~/services/export-gating";
import { WorkspaceService } from "~/services/workspace";

export const getExportGating = createServerFn({ method: "GET" }).handler(
  async () => {
    const workspace = WorkspaceService.getOrCreateDefault();
    return ExportGatingService.check(workspace.id);
  },
);
