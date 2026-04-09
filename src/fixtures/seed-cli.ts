// ---------------------------------------------------------------------------
// CLI: Seed a demo workspace with fixture data.
//
// Usage:
//   npx tsx src/fixtures/seed-cli.ts           # seed fixtures only
//   npx tsx src/fixtures/seed-cli.ts --demo    # seed full demo workspace
//   npx tsx src/fixtures/seed-cli.ts --gmail   # include stub Gmail accounts
// ---------------------------------------------------------------------------

import { WorkspaceService } from "~/services/workspace";
import { seedFixtures } from "./seed-runner";
import { seedDemoWorkspace } from "~/demo/seed-workspace";

const args = process.argv.slice(2);
const useDemo = args.includes("--demo");
const includeGmail = args.includes("--gmail");

const workspace = WorkspaceService.getOrCreateDefault();

if (useDemo) {
  seedDemoWorkspace(workspace.id);
  console.log(`Demo workspace seeded successfully (workspace: ${workspace.id})`);
} else {
  const result = await seedFixtures(workspace.id, {
    claims: true,
    trips: true,
    gmailAccounts: includeGmail,
  });
  console.log(`Fixtures seeded successfully (workspace: ${workspace.id})`);
  console.log(`  Trips created:    ${result.tripsCreated}`);
  console.log(`  Claims created:   ${result.claimsCreated}`);
  console.log(`  Evidence created: ${result.evidenceCreated}`);
  if (includeGmail) {
    console.log("  Gmail accounts:   connected (stubs)");
  }
}
