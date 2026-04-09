import { GmailAccountService } from "~/services/gmail-account";
import { GmailQueryService } from "~/services/gmail-query";
import { GmailIngestService } from "~/services/gmail-ingest";
import { ImportJobService } from "~/services/import-job";
import { JobRunner } from "~/services/job-runner";
import { AuditService } from "~/services/audit";
import type { GmailMessage } from "~/services/gmail-query";
import type { JobStepHandler } from "~/services/job-runner";

export type SyncResult = {
  readonly messagesFound: number;
  readonly attachmentsFound: number;
};

export const GmailSyncService = {
  /**
   * Run the initial metadata sync for a connected Gmail account.
   *
   * This queries Gmail for financial/receipt messages, extracts metadata,
   * and returns counts. Actual attachment ingestion is handled by GML-04.
   */
  async initialSync(
    accountId: string,
    workspaceId: string,
  ): Promise<SyncResult> {
    // 1. Ensure we have a valid access token
    const { accessToken } = await GmailAccountService.refreshTokenIfNeeded(
      accountId,
    );

    // 2. Build the financial query (no date filter for initial sync — grab everything)
    const query = GmailQueryService.getFinancialQuery();

    // 3. Fetch matching messages from Gmail
    const messages = await GmailQueryService.listMessages(
      accessToken,
      query,
      500,
    );

    // 4. Count totals
    const attachmentsFound = messages.reduce(
      (sum, msg) => sum + msg.attachments.length,
      0,
    );

    // 5. Update account last-sync timestamp
    GmailAccountService.updateLastSync(accountId);

    // 6. Log the sync result
    AuditService.log({
      workspaceId,
      action: "gmail_sync.initial_complete",
      entityType: "gmail_account",
      entityId: accountId,
      detail: {
        messagesFound: messages.length,
        attachmentsFound,
      },
    });

    return {
      messagesFound: messages.length,
      attachmentsFound,
    };
  },

  /**
   * Run an incremental sync for a Gmail account that has been synced before.
   *
   * Uses the account's `lastSync` timestamp as a watermark to only query
   * messages received after the previous sync.
   */
  async incrementalSync(
    accountId: string,
    workspaceId: string,
  ): Promise<SyncResult> {
    const account = GmailAccountService.getById(accountId);
    if (!account?.lastSync) {
      throw new Error(
        `Cannot run incremental sync: account ${accountId} has no lastSync timestamp`,
      );
    }

    // 1. Ensure we have a valid access token
    const { accessToken } = await GmailAccountService.refreshTokenIfNeeded(
      accountId,
    );

    // 2. Build query with sinceDate watermark
    const query = GmailQueryService.getFinancialQuery(account.lastSync);

    // 3. Fetch only messages since last sync
    const messages = await GmailQueryService.listMessages(
      accessToken,
      query,
      500,
    );

    // 4. Count totals
    const attachmentsFound = messages.reduce(
      (sum, msg) => sum + msg.attachments.length,
      0,
    );

    // 5. Update account last-sync timestamp
    GmailAccountService.updateLastSync(accountId);

    // 6. Log the sync result
    AuditService.log({
      workspaceId,
      action: "gmail_sync.incremental_complete",
      entityType: "gmail_account",
      entityId: accountId,
      detail: {
        messagesFound: messages.length,
        attachmentsFound,
        sinceDate: account.lastSync,
      },
    });

    return {
      messagesFound: messages.length,
      attachmentsFound,
    };
  },

  /**
   * Automatically choose initial or incremental sync based on whether
   * the account has been synced before (i.e., has a `lastSync` timestamp).
   */
  async smartSync(
    accountId: string,
    workspaceId: string,
  ): Promise<SyncResult> {
    const account = GmailAccountService.list(workspaceId).find(
      (a) => a.id === accountId,
    );
    if (!account) {
      throw new Error(`Gmail account not found: ${accountId}`);
    }
    if (account.lastSync) {
      return this.incrementalSync(accountId, workspaceId);
    }
    return this.initialSync(accountId, workspaceId);
  },

  /**
   * Create a JobStepHandler that runs a Gmail sync through the standard
   * JobRunner pipeline. Automatically uses incremental mode (with sinceDate
   * watermark) when the account has a previous `lastSync` timestamp.
   *
   * Stage mapping:
   *   0 — Scanning source: validate account & refresh token
   *   1 — Classifying document: build Gmail search query (incremental if lastSync exists)
   *   2 — Extracting fields: fetch messages from Gmail API
   *   3 — Clustering claims: tally attachment metadata
   *   4 — Applying rules: ingest attachments & message bodies (GML-04)
   *   5 — Ready for review: update account sync timestamp
   */
  createSyncJobHandler(
    accountId: string,
    workspaceId: string,
  ): JobStepHandler {
    // Mutable closure state shared across sequential stages.
    // These must be `let` because they are assigned in different async stage callbacks.
    let accessToken: string | undefined;
    let query: string | undefined;
    let messages: GmailMessage[] = [];
    let sinceDate: string | undefined;

    return async (_job, stageIndex) => {
      switch (stageIndex) {
        // Stage 0: Scanning source — validate and refresh tokens
        case 0: {
          const account = GmailAccountService.getById(accountId);
          if (!account) {
            throw new Error(`Gmail account not found: ${accountId}`);
          }
          if (account.status !== "connected") {
            throw new Error(
              `Gmail account ${accountId} is not connected (status: ${account.status})`,
            );
          }
          // Capture lastSync for incremental query in stage 1
          sinceDate = account.lastSync ?? undefined;
          const refreshed = await GmailAccountService.refreshTokenIfNeeded(
            accountId,
          );
          accessToken = refreshed.accessToken;
          return 0;
        }

        // Stage 1: Classifying document — build search query (incremental when lastSync exists)
        case 1: {
          query = GmailQueryService.getFinancialQuery(sinceDate);
          return 0;
        }

        // Stage 2: Extracting fields — fetch messages from Gmail
        case 2: {
          if (!accessToken || !query) {
            throw new Error(
              "Missing access token or query (earlier stage skipped?)",
            );
          }
          messages = await GmailQueryService.listMessages(
            accessToken,
            query,
            500,
          );
          return 0;
        }

        // Stage 3: Clustering claims — tally attachment metadata
        case 3: {
          const attachmentCount = messages.reduce(
            (sum, msg) => sum + msg.attachments.length,
            0,
          );
          // Log the discovery counts for audit trail
          AuditService.log({
            workspaceId,
            action: "gmail_sync.messages_discovered",
            entityType: "gmail_account",
            entityId: accountId,
            detail: {
              messagesFound: messages.length,
              attachmentsFound: attachmentCount,
            },
          });
          return 0; // No claims created during metadata sync
        }

        // Stage 4: Applying rules — ingest attachments and message bodies
        case 4: {
          if (!accessToken) {
            throw new Error("Missing access token (earlier stage skipped?)");
          }
          const ingestResult = await GmailIngestService.ingestMessages(
            accountId,
            workspaceId,
            messages,
            accessToken,
          );
          AuditService.log({
            workspaceId,
            action: "gmail_sync.ingestion_complete",
            entityType: "gmail_account",
            entityId: accountId,
            detail: {
              documentsCreated: ingestResult.documentsCreated,
              duplicatesSkipped: ingestResult.duplicatesSkipped,
            },
          });
          return ingestResult.documentsCreated;
        }

        // Stage 5: Ready for review — update last-sync timestamp
        case 5: {
          GmailAccountService.updateLastSync(accountId);
          return 0;
        }

        default:
          return 0;
      }
    };
  },

  /**
   * Create an import job and run the Gmail sync through the standard
   * job pipeline. Returns the job ID for status polling.
   *
   * The handler automatically uses incremental mode when the account
   * has a previous `lastSync` timestamp (watermark-based sync).
   */
  async runSyncJob(
    accountId: string,
    workspaceId: string,
  ): Promise<{ jobId: string }> {
    const account = GmailAccountService.getById(accountId);
    if (!account) {
      throw new Error(`Gmail account not found: ${accountId}`);
    }

    const syncMode = account.lastSync ? "incremental" : "initial";
    const job = ImportJobService.create({
      workspaceId,
      label: `Gmail ${syncMode} sync: ${account.email}`,
      sourceType: "gmail",
      sourceId: accountId,
    });

    const handler = this.createSyncJobHandler(accountId, workspaceId);

    // Run asynchronously so the caller gets the job ID immediately
    // and can poll for progress
    JobRunner.run(job.id, handler).catch(() => {
      // JobRunner.run already marks the job as failed internally,
      // so we just prevent unhandled promise rejections here.
    });

    AuditService.log({
      workspaceId,
      action: "gmail_sync.started",
      entityType: "import_job",
      entityId: job.id,
      detail: { accountId, email: account.email, syncMode },
    });

    return { jobId: job.id };
  },
} as const;
