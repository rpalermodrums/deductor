import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ImportJobService } from "~/services/import-job";
import { AuditService } from "~/services/audit";

const listImportJobsSchema = z.object({
  workspaceId: z.string(),
});

const getJobStatusSchema = z.object({
  id: z.string(),
});

const createJobSchema = z.object({
  workspaceId: z.string(),
  label: z.string().min(1),
  sourceType: z.string().min(1),
  sourceId: z.string().optional(),
});

export const listImportJobs = createServerFn({ method: "GET" })
  .inputValidator(listImportJobsSchema)
  .handler(async ({ data }) => {
    return ImportJobService.list(data.workspaceId);
  });

export const getJobStatus = createServerFn({ method: "GET" })
  .inputValidator(getJobStatusSchema)
  .handler(async ({ data }) => {
    const job = ImportJobService.getById(data.id);
    if (!job) {
      throw new Error(`Import job not found: ${data.id}`);
    }
    return job;
  });

export const createImportJob = createServerFn({ method: "POST" })
  .inputValidator(createJobSchema)
  .handler(async ({ data }) => {
    const job = ImportJobService.create({
      workspaceId: data.workspaceId,
      label: data.label,
      sourceType: data.sourceType,
      sourceId: data.sourceId,
    });

    AuditService.log({
      workspaceId: data.workspaceId,
      action: "import_job.created",
      entityType: "import_job",
      entityId: job.id,
      detail: { label: job.label, sourceType: job.sourceType },
    });

    return job;
  });
