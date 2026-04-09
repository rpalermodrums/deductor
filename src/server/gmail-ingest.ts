import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { GmailIngestService } from "~/services/gmail-ingest";
import { AuditService } from "~/services/audit";

const ingestAccountSchema = z.object({
  accountId: z.string(),
  workspaceId: z.string(),
});

/**
 * Manually trigger a full Gmail account ingestion.
 * Downloads all matching attachments and message bodies,
 * stores them as source documents, and deduplicates by checksum.
 */
export const ingestGmailAccount = createServerFn({ method: "POST" })
  .inputValidator(ingestAccountSchema)
  .handler(async ({ data }) => {
    const result = await GmailIngestService.ingestAccount(
      data.accountId,
      data.workspaceId,
    );

    AuditService.log({
      workspaceId: data.workspaceId,
      action: "gmail_ingest.manual_trigger",
      entityType: "gmail_account",
      entityId: data.accountId,
      detail: {
        messagesProcessed: result.messagesProcessed,
        documentsCreated: result.documentsCreated,
        duplicatesSkipped: result.duplicatesSkipped,
      },
    });

    return result;
  });
