// ---------------------------------------------------------------------------
// CLI: Reset the default workspace to a blank state.
//
// Usage:
//   npx tsx src/fixtures/reset-cli.ts
// ---------------------------------------------------------------------------

import { WorkspaceService } from "~/services/workspace";
import { resetToBlank } from "~/demo/blank-workspace";

const workspace = WorkspaceService.getOrCreateDefault();
resetToBlank(workspace.id);
console.log(`Workspace reset to blank (workspace: ${workspace.id})`);
