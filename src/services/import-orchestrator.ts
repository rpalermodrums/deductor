import type { JobStepHandler } from "~/services/job-runner";
import type { ParseEnvelope } from "~/parsers/types";
import type { SourceDocument } from "~/services/source-document";
import type { MaterializeResult } from "~/services/normalization";
import { SourceDocumentService } from "~/services/source-document";
import { parseDocument } from "~/parsers/orchestrator";
import { NormalizationService } from "~/services/normalization";
import { ImportJobService } from "~/services/import-job";
import { JobRunner } from "~/services/job-runner";
import { AuditService } from "~/services/audit";

// Ensure all parsers self-register before any parsing happens
import "~/parsers/pdf-text";
import "~/parsers/image-ocr";
import "~/parsers/statement";
import "~/parsers/receipt";
import "~/parsers/booking";

export const ImportOrchestrator = {
  /**
   * Process a single source document through the full import pipeline:
   *   load -> parse -> normalize -> search-index -> mark imported
   *
   * This is the convenience method for direct (non-job) invocation.
   */
  async processDocument(
    workspaceId: string,
    sourceDocId: string,
  ): Promise<MaterializeResult> {
    const doc = SourceDocumentService.getById(sourceDocId);
    if (!doc) {
      throw new Error(`Source document not found: ${sourceDocId}`);
    }

    const envelope = await parseDocument(doc);
    if (!envelope) {
      return {
        claimsCreated: 0,
        tripsCreated: 0,
        evidenceCreated: 0,
        duplicatesSkipped: 0,
        warnings: [`No parser matched document "${doc.filename}" (${doc.mimeType})`],
      };
    }

    return NormalizationService.materialize(workspaceId, envelope);
  },

  /**
   * Create an import job and run it through the full pipeline via JobRunner.
   * Returns the job ID so the caller can poll for status.
   */
  async runJob(
    workspaceId: string,
    sourceDocId: string,
  ): Promise<{ jobId: string; result: MaterializeResult | null }> {
    const doc = SourceDocumentService.getById(sourceDocId);
    if (!doc) {
      throw new Error(`Source document not found: ${sourceDocId}`);
    }

    const job = ImportJobService.create({
      workspaceId,
      label: `Import: ${doc.filename}`,
      sourceType: "upload",
      sourceId: sourceDocId,
    });

    const handler = this.createJobHandler(workspaceId, doc);
    await JobRunner.run(job.id, handler);

    const finalJob = ImportJobService.getById(job.id);

    AuditService.log({
      workspaceId,
      action: "import.completed",
      entityType: "import_job",
      entityId: job.id,
      detail: {
        sourceDocId,
        filename: doc.filename,
        status: finalJob?.status,
        claimsCreated: finalJob?.claimsCreated,
      },
    });

    // The result is embedded inside the handler closure; return summary from the job
    return {
      jobId: job.id,
      result: finalJob?.status === "completed"
        ? {
            claimsCreated: finalJob.claimsCreated,
            tripsCreated: 0, // not tracked on the job row; callers should check trips table
            evidenceCreated: finalJob.claimsCreated, // 1:1 with claims in this pipeline
            duplicatesSkipped: 0,
            warnings: [],
          }
        : null,
    };
  },

  /**
   * Create a JobStepHandler compatible with JobRunner.run().
   *
   * Each stage index maps to a pipeline phase:
   *   0 — Scanning source: load the source document
   *   1 — Classifying document: route to parser
   *   2 — Extracting fields: run the parser
   *   3 — Clustering claims: materialize claims from envelope
   *   4 — Applying rules: index for search (done inside materialize)
   *   5 — Ready for review: mark source as imported, finalize
   *
   * State is shared across stages via closure variables.
   */
  createJobHandler(
    workspaceId: string,
    doc: SourceDocument,
  ): JobStepHandler {
    // Mutable state shared across stage callbacks.
    // These need to be let because they are assigned across sequential async stages.
    let loadedDoc: SourceDocument | undefined;
    let envelope: ParseEnvelope | null = null;

    return async (_job, stageIndex) => {
      switch (stageIndex) {
        // Stage 0: Scanning source
        case 0: {
          loadedDoc = SourceDocumentService.getById(doc.id);
          if (!loadedDoc) {
            throw new Error(`Source document not found: ${doc.id}`);
          }
          return 0;
        }

        // Stage 1: Classifying document
        case 1: {
          if (!loadedDoc) {
            throw new Error("Source document not loaded (stage 0 skipped?)");
          }
          // routeDocument is called inside parseDocument, so this stage
          // is mostly a checkpoint. If we wanted to fail fast on unsupported
          // types we could call routeDocument here, but parseDocument handles it.
          return 0;
        }

        // Stage 2: Extracting fields
        case 2: {
          if (!loadedDoc) {
            throw new Error("Source document not loaded");
          }
          envelope = await parseDocument(loadedDoc);
          if (!envelope) {
            throw new Error(
              `No parser matched document "${loadedDoc.filename}" (${loadedDoc.mimeType})`,
            );
          }
          return 0;
        }

        // Stage 3: Clustering claims
        case 3: {
          if (!envelope) {
            throw new Error("No parse envelope available (stage 2 failed?)");
          }
          const result = NormalizationService.materialize(
            workspaceId,
            envelope,
            _job.id,
          );
          return result.claimsCreated;
        }

        // Stage 4: Applying rules (search indexing is done inside materialize)
        case 4: {
          // Search indexing already happened in materialize.
          // This stage is a placeholder for future rule application.
          return 0;
        }

        // Stage 5: Ready for review
        case 5: {
          // Source doc was already marked imported inside materialize,
          // but ensure it is marked even if materialize created 0 claims.
          if (loadedDoc) {
            SourceDocumentService.markImported(loadedDoc.id);
          }
          return 0;
        }

        default:
          return 0;
      }
    };
  },
} as const;
