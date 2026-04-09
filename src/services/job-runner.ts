import { ImportJobService } from "~/services/import-job";
import type { ImportJob } from "~/services/import-job";
import { JOB_STAGES } from "~/lib/job-stages";

/**
 * A stage handler receives the current job snapshot and the stage index.
 * It returns the number of claims created during that stage.
 */
export type JobStepHandler = (
  job: ImportJob,
  stageIndex: number,
) => Promise<number>;

export const JobRunner = {
  async run(jobId: string, handler: JobStepHandler): Promise<void> {
    const job = ImportJobService.getById(jobId);
    if (!job) {
      throw new Error(`Import job not found: ${jobId}`);
    }

    ImportJobService.markRunning(jobId);

    let totalClaimsCreated = 0;

    try {
      for (let stageIndex = 0; stageIndex < JOB_STAGES.length; stageIndex++) {
        const progressAtStageStart = Math.round(
          (stageIndex / JOB_STAGES.length) * 100,
        );
        const currentJob = ImportJobService.updateProgress(
          jobId,
          stageIndex,
          progressAtStageStart,
        );

        const claimsFromStage = await handler(currentJob, stageIndex);
        totalClaimsCreated += claimsFromStage;

        const progressAtStageEnd = Math.round(
          ((stageIndex + 1) / JOB_STAGES.length) * 100,
        );
        ImportJobService.updateProgress(jobId, stageIndex, progressAtStageEnd);
      }

      ImportJobService.markCompleted(jobId, totalClaimsCreated);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unknown error occurred";
      ImportJobService.markFailed(jobId, message);
    }
  },
} as const;
