import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { DemoAdapter } from "~/demo/adapter";
import { GmailAccountService } from "~/services/gmail-account";
import { AuditService } from "~/services/audit";

const demoGmailImportSchema = z.object({
  accountId: z.string(),
  workspaceId: z.string(),
  email: z.string().email(),
});

/**
 * Run the demo Gmail import for a connected account.
 * Seeds claims and trips from the demo import library, then marks
 * the account as imported and updates lastSync.
 */
export const runDemoGmailImport = createServerFn({ method: "POST" })
  .inputValidator(demoGmailImportSchema)
  .handler(async ({ data }) => {
    const result = DemoAdapter.seedGmailImport(data.workspaceId, data.email);

    GmailAccountService.markImported(data.accountId);
    GmailAccountService.updateLastSync(data.accountId);

    AuditService.log({
      workspaceId: data.workspaceId,
      action: "demo_import.gmail",
      entityType: "gmail_account",
      entityId: data.accountId,
      detail: {
        email: data.email,
        claimsCreated: result.claimsCreated,
        tripsCreated: result.tripsCreated,
      },
    });

    return result;
  });
