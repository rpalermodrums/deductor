/**
 * Server functions for unresolved issue generation (TAX-07).
 */

import { createServerFn } from "@tanstack/react-start";
import { IssueGeneratorService } from "~/services/issue-generator";
import { WorkspaceService } from "~/services/workspace";

export const getUnresolvedIssues = createServerFn({ method: "GET" }).handler(
  async () => {
    const workspace = WorkspaceService.getOrCreateDefault();
    return IssueGeneratorService.generateAll(workspace.id);
  },
);
