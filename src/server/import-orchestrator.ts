import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ImportOrchestrator } from "~/services/import-orchestrator";
import { SearchService } from "~/services/search";
import { AuditService } from "~/services/audit";

const processDocumentSchema = z.object({
  workspaceId: z.string(),
  sourceDocumentId: z.string(),
});

const searchSchema = z.object({
  workspaceId: z.string(),
  query: z.string().min(1),
});

/**
 * Process an uploaded source document through the full import pipeline.
 * Creates an import job, runs parsing + normalization + search indexing.
 */
export const processUploadedFile = createServerFn({ method: "POST" })
  .inputValidator(processDocumentSchema)
  .handler(async ({ data }) => {
    const { jobId, result } = await ImportOrchestrator.runJob(
      data.workspaceId,
      data.sourceDocumentId,
    );

    AuditService.log({
      workspaceId: data.workspaceId,
      action: "import.processUploadedFile",
      entityType: "import_job",
      entityId: jobId,
      detail: {
        sourceDocumentId: data.sourceDocumentId,
        claimsCreated: result?.claimsCreated ?? 0,
      },
    });

    return { jobId, result };
  });

/**
 * Full-text search across claims, evidence, and source documents.
 */
export const searchWorkspace = createServerFn({ method: "GET" })
  .inputValidator(searchSchema)
  .handler(async ({ data }) => {
    return SearchService.search(data.workspaceId, data.query);
  });
