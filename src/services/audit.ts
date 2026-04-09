import { desc, eq } from "drizzle-orm";
import { getDb } from "~/db";
import { auditEvents } from "~/db/schema";

export type AuditEvent = typeof auditEvents.$inferSelect;

type LogInput = {
  readonly workspaceId: string;
  readonly action: string;
  readonly entityType?: string;
  readonly entityId?: string;
  readonly detail?: Record<string, unknown>;
};

export const AuditService = {
  log(event: LogInput): void {
    const db = getDb();
    const id = crypto.randomUUID();
    db.insert(auditEvents)
      .values({
        id,
        workspaceId: event.workspaceId,
        action: event.action,
        entityType: event.entityType ?? null,
        entityId: event.entityId ?? null,
        detail: event.detail ? JSON.stringify(event.detail) : null,
      })
      .run();
  },

  getRecent(workspaceId: string, limit = 50): AuditEvent[] {
    const db = getDb();
    return db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.workspaceId, workspaceId))
      .orderBy(desc(auditEvents.createdAt))
      .limit(limit)
      .all();
  },
} as const;
