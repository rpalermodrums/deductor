import { eq, and, desc } from "drizzle-orm";
import { getDb } from "~/db";
import { importJobs } from "~/db/schema";
import { JOB_STAGES } from "~/lib/job-stages";

export type ImportJob = typeof importJobs.$inferSelect;

export type CreateJobInput = {
  readonly workspaceId: string;
  readonly label: string;
  readonly sourceType: string;
  readonly sourceId?: string;
};

export const ImportJobService = {
  create(input: CreateJobInput): ImportJob {
    const db = getDb();
    const id = crypto.randomUUID();
    db.insert(importJobs)
      .values({
        id,
        workspaceId: input.workspaceId,
        label: input.label,
        sourceType: input.sourceType,
        sourceId: input.sourceId ?? null,
      })
      .run();

    const created = this.getById(id);
    if (!created) {
      throw new Error("Failed to create import job");
    }
    return created;
  },

  list(workspaceId: string): ImportJob[] {
    const db = getDb();
    return db
      .select()
      .from(importJobs)
      .where(eq(importJobs.workspaceId, workspaceId))
      .orderBy(desc(importJobs.createdAt))
      .all();
  },

  getById(id: string): ImportJob | undefined {
    const db = getDb();
    return db.select().from(importJobs).where(eq(importJobs.id, id)).get();
  },

  updateProgress(id: string, stageIndex: number, progress: number): ImportJob {
    const db = getDb();
    const stageName = JOB_STAGES[stageIndex] ?? JOB_STAGES[0];
    db.update(importJobs)
      .set({
        stageIndex,
        stageName,
        progress,
      })
      .where(eq(importJobs.id, id))
      .run();

    const updated = this.getById(id);
    if (!updated) {
      throw new Error(`Import job not found after update: ${id}`);
    }
    return updated;
  },

  markRunning(id: string): ImportJob {
    const db = getDb();
    db.update(importJobs)
      .set({
        status: "running",
        startedAt: new Date().toISOString(),
      })
      .where(eq(importJobs.id, id))
      .run();

    const updated = this.getById(id);
    if (!updated) {
      throw new Error(`Import job not found after update: ${id}`);
    }
    return updated;
  },

  markCompleted(id: string, claimsCreated: number): ImportJob {
    const db = getDb();
    const lastStageIndex = JOB_STAGES.length - 1;
    db.update(importJobs)
      .set({
        status: "completed",
        stageIndex: lastStageIndex,
        stageName: JOB_STAGES[lastStageIndex],
        progress: 100,
        claimsCreated,
        completedAt: new Date().toISOString(),
      })
      .where(eq(importJobs.id, id))
      .run();

    const updated = this.getById(id);
    if (!updated) {
      throw new Error(`Import job not found after update: ${id}`);
    }
    return updated;
  },

  markFailed(id: string, errorMessage: string): ImportJob {
    const db = getDb();
    db.update(importJobs)
      .set({
        status: "failed",
        errorMessage,
        completedAt: new Date().toISOString(),
      })
      .where(eq(importJobs.id, id))
      .run();

    const updated = this.getById(id);
    if (!updated) {
      throw new Error(`Import job not found after update: ${id}`);
    }
    return updated;
  },

  getPending(workspaceId: string): ImportJob[] {
    const db = getDb();
    return db
      .select()
      .from(importJobs)
      .where(
        and(
          eq(importJobs.workspaceId, workspaceId),
          eq(importJobs.status, "pending"),
        ),
      )
      .orderBy(desc(importJobs.createdAt))
      .all();
  },

  getRunning(workspaceId: string): ImportJob[] {
    const db = getDb();
    return db
      .select()
      .from(importJobs)
      .where(
        and(
          eq(importJobs.workspaceId, workspaceId),
          eq(importJobs.status, "running"),
        ),
      )
      .orderBy(desc(importJobs.createdAt))
      .all();
  },
} as const;
