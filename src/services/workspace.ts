import { eq, sql } from "drizzle-orm";
import { getDb } from "~/db";
import { workspaces } from "~/db/schema";

export type Workspace = typeof workspaces.$inferSelect;

/** Fields that can be updated via the Tax Profile form. */
export type ProfileFields = Pick<
  Workspace,
  | "taxYear"
  | "filingStatus"
  | "nyResidency"
  | "nycResidency"
  | "selfEmployed"
  | "homeBase"
  | "maintainedHomeBase"
  | "outsideUS"
  | "homeOffice"
  | "businessInNYC"
  | "businessInMCTD"
  | "grossBusinessIncome"
  | "mctdIncome"
  | "notes"
>;

export const WorkspaceService = {
  getOrCreateDefault(): Workspace {
    const existing = this.getDefault();
    if (existing) {
      return existing;
    }

    const id = crypto.randomUUID();
    const db = getDb();
    db.insert(workspaces)
      .values({ id, isDefault: true })
      .run();

    const created = this.getById(id);
    if (!created) {
      throw new Error("Failed to create default workspace");
    }
    return created;
  },

  getById(id: string): Workspace | undefined {
    const db = getDb();
    return db.select().from(workspaces).where(eq(workspaces.id, id)).get();
  },

  getDefault(): Workspace | undefined {
    const db = getDb();
    return db
      .select()
      .from(workspaces)
      .where(eq(workspaces.isDefault, true))
      .get();
  },

  updateProfile(
    workspaceId: string,
    updates: Partial<ProfileFields>,
  ): Workspace {
    const db = getDb();
    db.update(workspaces)
      .set({ ...updates, updatedAt: sql`(datetime('now'))` })
      .where(eq(workspaces.id, workspaceId))
      .run();

    const updated = this.getById(workspaceId);
    if (!updated) {
      throw new Error(`Workspace not found after update: ${workspaceId}`);
    }
    return updated;
  },
} as const;
