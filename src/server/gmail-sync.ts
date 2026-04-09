import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { GmailSyncService } from "~/services/gmail-sync";
import { AuditService } from "~/services/audit";

const startSyncSchema = z.object({
  accountId: z.string(),
  workspaceId: z.string(),
});

/**
 * Start a Gmail initial sync job for the given account.
 * Returns the import job ID so the client can poll for progress.
 */
export const startGmailSync = createServerFn({ method: "POST" })
  .inputValidator(startSyncSchema)
  .handler(async ({ data }) => {
    const { jobId } = await GmailSyncService.runSyncJob(
      data.accountId,
      data.workspaceId,
    );

    AuditService.log({
      workspaceId: data.workspaceId,
      action: "gmail_sync.requested",
      entityType: "gmail_account",
      entityId: data.accountId,
      detail: { jobId },
    });

    return { jobId };
  });

const smartSyncSchema = z.object({
  accountId: z.string(),
  workspaceId: z.string(),
});

/**
 * Smart Gmail sync: automatically decides between initial and incremental
 * based on whether the account has a `lastSync` watermark.
 *
 * - First sync (no lastSync): full initial sync
 * - Subsequent syncs: incremental, only fetching messages since lastSync
 *
 * Returns the sync result with message/attachment counts.
 */
export const smartGmailSync = createServerFn({ method: "POST" })
  .inputValidator(smartSyncSchema)
  .handler(async ({ data }) => {
    const result = await GmailSyncService.smartSync(
      data.accountId,
      data.workspaceId,
    );

    AuditService.log({
      workspaceId: data.workspaceId,
      action: "gmail_sync.smart_sync_complete",
      entityType: "gmail_account",
      entityId: data.accountId,
      detail: {
        messagesFound: result.messagesFound,
        attachmentsFound: result.attachmentsFound,
      },
    });

    return result;
  });
