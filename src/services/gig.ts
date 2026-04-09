import { eq, sql } from "drizzle-orm";
import { getDb } from "~/db";
import { gigs } from "~/db/schema";

export type Gig = typeof gigs.$inferSelect;

export type CreateGigInput = {
  readonly name: string;
  readonly clientName?: string;
  readonly ein?: string;
  readonly industry?: string;
  readonly notes?: string;
};

export type UpdateGigInput = {
  readonly name?: string;
  readonly clientName?: string;
  readonly ein?: string | null;
  readonly industry?: string | null;
  readonly isActive?: boolean;
  readonly notes?: string;
};

export const GigService = {
  list(workspaceId: string): Gig[] {
    const db = getDb();
    return db
      .select()
      .from(gigs)
      .where(eq(gigs.workspaceId, workspaceId))
      .all();
  },

  getById(id: string): Gig | undefined {
    const db = getDb();
    return db.select().from(gigs).where(eq(gigs.id, id)).get();
  },

  create(workspaceId: string, data: CreateGigInput): Gig {
    const db = getDb();
    const id = crypto.randomUUID();
    db.insert(gigs)
      .values({
        id,
        workspaceId,
        name: data.name,
        clientName: data.clientName ?? "",
        ein: data.ein ?? null,
        industry: data.industry ?? null,
        notes: data.notes ?? "",
      })
      .run();

    const created = this.getById(id);
    if (!created) {
      throw new Error("Failed to create gig");
    }
    return created;
  },

  update(id: string, data: UpdateGigInput): Gig {
    const db = getDb();
    const existing = this.getById(id);
    if (!existing) {
      throw new Error(`Gig not found: ${id}`);
    }

    const updates: Record<string, unknown> = {
      updatedAt: sql`(datetime('now'))`,
    };
    if (data.name !== undefined) updates.name = data.name;
    if (data.clientName !== undefined) updates.clientName = data.clientName;
    if (data.ein !== undefined) updates.ein = data.ein;
    if (data.industry !== undefined) updates.industry = data.industry;
    if (data.isActive !== undefined) updates.isActive = data.isActive;
    if (data.notes !== undefined) updates.notes = data.notes;

    db.update(gigs).set(updates).where(eq(gigs.id, id)).run();

    const updated = this.getById(id);
    if (!updated) {
      throw new Error(`Gig not found after update: ${id}`);
    }
    return updated;
  },

  delete(id: string): void {
    const db = getDb();
    db.delete(gigs).where(eq(gigs.id, id)).run();
  },

  deleteByWorkspace(workspaceId: string): void {
    const db = getDb();
    db.delete(gigs).where(eq(gigs.workspaceId, workspaceId)).run();
  },
} as const;
