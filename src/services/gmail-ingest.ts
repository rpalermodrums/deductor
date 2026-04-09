import crypto from "node:crypto";
import { GmailAccountService } from "~/services/gmail-account";
import { GmailQueryService } from "~/services/gmail-query";
import type { GmailMessage, GmailAttachment } from "~/services/gmail-query";
import { FileStoreService } from "~/services/file-store";
import { SourceDocumentService } from "~/services/source-document";
import { AuditService } from "~/services/audit";

type AttachmentIngestResult = {
  readonly documentsCreated: number;
  readonly duplicatesSkipped: number;
};

type BodyIngestResult = {
  readonly documentId: string | null;
};

type AccountIngestResult = {
  readonly messagesProcessed: number;
  readonly documentsCreated: number;
  readonly duplicatesSkipped: number;
};

/**
 * Compute a SHA-256 checksum for a buffer without writing to disk.
 */
function checksumOf(data: Buffer): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

/**
 * Build a human-readable label for a Gmail attachment source document.
 */
function attachmentLabel(message: GmailMessage, attachment: GmailAttachment): string {
  const subject = message.subject || "No subject";
  return `${attachment.filename} (from "${subject}")`;
}

/**
 * Build a human-readable label for a Gmail message body source document.
 */
function messageBodyLabel(message: GmailMessage): string {
  const subject = message.subject || "No subject";
  return `Email body: ${subject}`;
}

/**
 * Derive a stable filename for a message body document.
 */
function messageBodyFilename(message: GmailMessage): string {
  return `gmail-body-${message.id}.txt`;
}

export const GmailIngestService = {
  /**
   * Ingest a single Gmail message's attachments into source documents.
   *
   * For each attachment:
   *   1. Download attachment data via GmailQueryService.getAttachment
   *   2. Compute checksum and check if a source document with that checksum already exists
   *   3. If new: write to file store, create source document record with kind 'gmail-attachment'
   */
  async ingestMessage(
    accountId: string,
    workspaceId: string,
    message: GmailMessage,
    accessToken: string,
  ): Promise<AttachmentIngestResult> {
    let documentsCreated = 0;
    let duplicatesSkipped = 0;

    for (const attachment of message.attachments) {
      try {
        const result = await this.ingestAttachment(
          accountId,
          workspaceId,
          message,
          attachment,
          accessToken,
        );

        if (result === "created") {
          documentsCreated += 1;
        } else {
          duplicatesSkipped += 1;
        }
      } catch (error) {
        // Log the failure but continue processing remaining attachments
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        AuditService.log({
          workspaceId,
          action: "gmail_ingest.attachment_failed",
          entityType: "gmail_account",
          entityId: accountId,
          detail: {
            messageId: message.id,
            filename: attachment.filename,
            error: errorMessage,
          },
        });
      }
    }

    return { documentsCreated, duplicatesSkipped };
  },

  /**
   * Ingest a single attachment. Returns 'created' or 'duplicate'.
   */
  async ingestAttachment(
    accountId: string,
    workspaceId: string,
    message: GmailMessage,
    attachment: GmailAttachment,
    accessToken: string,
  ): Promise<"created" | "duplicate"> {
    // Download the attachment data
    const data = await GmailQueryService.getAttachment(
      accessToken,
      message.id,
      attachment.attachmentId,
    );

    // Compute checksum before writing to disk
    const sha256 = checksumOf(data);

    // Check if a source document with this checksum already exists
    const existing = SourceDocumentService.findByChecksum(workspaceId, sha256);
    if (existing) {
      return "duplicate";
    }

    // Write to file store
    const { storagePath, sizeBytes } = FileStoreService.write(
      attachment.filename,
      data,
    );

    // Create source document record
    SourceDocumentService.create({
      workspaceId,
      kind: "gmail-attachment",
      filename: attachment.filename,
      label: attachmentLabel(message, attachment),
      mimeType: attachment.mimeType,
      sizeBytes,
      sha256,
      storagePath,
      gmailAccountId: accountId,
    });

    return "created";
  },

  /**
   * Ingest the message body itself as a source document (for receipt emails).
   *
   * If the message has meaningful body text:
   *   1. Write body text as a .txt file to the store
   *   2. Create source document with kind 'gmail-message'
   *
   * Returns null documentId if the message body is empty or trivial.
   */
  async ingestMessageBody(
    accountId: string,
    workspaceId: string,
    message: GmailMessage,
  ): Promise<BodyIngestResult> {
    const bodyText = message.bodyText?.trim();

    // Skip messages with no meaningful body content
    if (!bodyText || bodyText.length < 20) {
      return { documentId: null };
    }

    const data = Buffer.from(bodyText, "utf-8");
    const sha256 = checksumOf(data);

    // Check for duplicate by checksum
    const existing = SourceDocumentService.findByChecksum(workspaceId, sha256);
    if (existing) {
      return { documentId: null };
    }

    // Write body text as a .txt file
    const filename = messageBodyFilename(message);
    const { storagePath, sizeBytes } = FileStoreService.write(filename, data);

    // Create source document record
    const doc = SourceDocumentService.create({
      workspaceId,
      kind: "gmail-message",
      filename,
      label: messageBodyLabel(message),
      mimeType: "text/plain",
      sizeBytes,
      sha256,
      storagePath,
      gmailAccountId: accountId,
    });

    return { documentId: doc.id };
  },

  /**
   * Full ingestion of an account's messages.
   *
   * 1. Refresh the access token
   * 2. Fetch all financial/receipt messages from Gmail
   * 3. For each message, ingest attachments and body
   * 4. Return aggregate counts
   */
  async ingestAccount(
    accountId: string,
    workspaceId: string,
  ): Promise<AccountIngestResult> {
    // Ensure we have a valid access token
    const { accessToken } = await GmailAccountService.refreshTokenIfNeeded(accountId);

    // Fetch financial/receipt messages
    const query = GmailQueryService.getFinancialQuery();
    const messages = await GmailQueryService.listMessages(accessToken, query, 500);

    let totalDocumentsCreated = 0;
    let totalDuplicatesSkipped = 0;

    for (const message of messages) {
      try {
        // Ingest attachments
        const attachmentResult = await this.ingestMessage(
          accountId,
          workspaceId,
          message,
          accessToken,
        );
        totalDocumentsCreated += attachmentResult.documentsCreated;
        totalDuplicatesSkipped += attachmentResult.duplicatesSkipped;

        // Ingest message body
        const bodyResult = await this.ingestMessageBody(
          accountId,
          workspaceId,
          message,
        );
        if (bodyResult.documentId) {
          totalDocumentsCreated += 1;
        }
      } catch (error) {
        // Log per-message errors but continue processing the rest
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        AuditService.log({
          workspaceId,
          action: "gmail_ingest.message_failed",
          entityType: "gmail_account",
          entityId: accountId,
          detail: {
            messageId: message.id,
            subject: message.subject,
            error: errorMessage,
          },
        });
      }
    }

    // Log the final result
    AuditService.log({
      workspaceId,
      action: "gmail_ingest.account_complete",
      entityType: "gmail_account",
      entityId: accountId,
      detail: {
        messagesProcessed: messages.length,
        documentsCreated: totalDocumentsCreated,
        duplicatesSkipped: totalDuplicatesSkipped,
      },
    });

    return {
      messagesProcessed: messages.length,
      documentsCreated: totalDocumentsCreated,
      duplicatesSkipped: totalDuplicatesSkipped,
    };
  },

  /**
   * Ingest a batch of already-fetched messages. Used by the sync job handler
   * to avoid re-fetching messages that were already retrieved during earlier stages.
   */
  async ingestMessages(
    accountId: string,
    workspaceId: string,
    messages: readonly GmailMessage[],
    accessToken: string,
  ): Promise<AccountIngestResult> {
    let totalDocumentsCreated = 0;
    let totalDuplicatesSkipped = 0;

    for (const message of messages) {
      try {
        const attachmentResult = await this.ingestMessage(
          accountId,
          workspaceId,
          message,
          accessToken,
        );
        totalDocumentsCreated += attachmentResult.documentsCreated;
        totalDuplicatesSkipped += attachmentResult.duplicatesSkipped;

        const bodyResult = await this.ingestMessageBody(
          accountId,
          workspaceId,
          message,
        );
        if (bodyResult.documentId) {
          totalDocumentsCreated += 1;
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        AuditService.log({
          workspaceId,
          action: "gmail_ingest.message_failed",
          entityType: "gmail_account",
          entityId: accountId,
          detail: {
            messageId: message.id,
            subject: message.subject,
            error: errorMessage,
          },
        });
      }
    }

    AuditService.log({
      workspaceId,
      action: "gmail_ingest.batch_complete",
      entityType: "gmail_account",
      entityId: accountId,
      detail: {
        messagesProcessed: messages.length,
        documentsCreated: totalDocumentsCreated,
        duplicatesSkipped: totalDuplicatesSkipped,
      },
    });

    return {
      messagesProcessed: messages.length,
      documentsCreated: totalDocumentsCreated,
      duplicatesSkipped: totalDuplicatesSkipped,
    };
  },
} as const;
