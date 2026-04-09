import { eq, and, sql } from "drizzle-orm";
import { getDb } from "~/db";
import { trips } from "~/db/schema";

export type Trip = typeof trips.$inferSelect;

export type CreateTripInput = {
  readonly workspaceId: string;
  readonly key: string;
  readonly title: string;
  readonly origin: string;
  readonly destination: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly primaryPurpose?: string;
  readonly businessDays?: number;
  readonly personalDays?: number;
  readonly taxHomeMaintained?: string;
  readonly duplicateLivingCosts?: string;
  readonly notes?: string;
  readonly status?: string;
};

export type TripUpdate = {
  readonly title: string;
  readonly origin: string;
  readonly destination: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly primaryPurpose: string;
  readonly businessDays: number;
  readonly personalDays: number;
  readonly taxHomeMaintained: string;
  readonly duplicateLivingCosts: string;
  readonly notes: string;
  readonly status: string;
};

export const TripService = {
  create(input: CreateTripInput): Trip {
    const db = getDb();
    const id = crypto.randomUUID();
    db.insert(trips)
      .values({
        id,
        workspaceId: input.workspaceId,
        key: input.key,
        title: input.title,
        origin: input.origin,
        destination: input.destination,
        startDate: input.startDate,
        endDate: input.endDate,
        primaryPurpose: input.primaryPurpose ?? "mixed",
        businessDays: input.businessDays ?? 0,
        personalDays: input.personalDays ?? 0,
        taxHomeMaintained: input.taxHomeMaintained ?? "unsure",
        duplicateLivingCosts: input.duplicateLivingCosts ?? "unsure",
        notes: input.notes ?? "",
        status: input.status ?? "needs-review",
      })
      .run();

    const created = this.getById(id);
    if (!created) {
      throw new Error("Failed to create trip");
    }
    return created;
  },

  list(workspaceId: string): Trip[] {
    const db = getDb();
    return db
      .select()
      .from(trips)
      .where(eq(trips.workspaceId, workspaceId))
      .all();
  },

  getById(id: string): Trip | undefined {
    const db = getDb();
    return db.select().from(trips).where(eq(trips.id, id)).get();
  },

  getByKey(workspaceId: string, key: string): Trip | undefined {
    const db = getDb();
    return db
      .select()
      .from(trips)
      .where(and(eq(trips.workspaceId, workspaceId), eq(trips.key, key)))
      .get();
  },

  update(id: string, updates: Partial<TripUpdate>): Trip {
    const db = getDb();
    const existing = this.getById(id);
    if (!existing) {
      throw new Error(`Trip not found: ${id}`);
    }

    db.update(trips)
      .set({ ...updates, updatedAt: sql`(datetime('now'))` })
      .where(eq(trips.id, id))
      .run();

    const updated = this.getById(id);
    if (!updated) {
      throw new Error(`Trip not found after update: ${id}`);
    }
    return updated;
  },

  deleteByWorkspace(workspaceId: string): void {
    const db = getDb();
    db.delete(trips).where(eq(trips.workspaceId, workspaceId)).run();
  },
} as const;
