import { eq } from "drizzle-orm";
import { getDb } from "~/db";
import { settings } from "~/db/schema";

export type Settings = typeof settings.$inferSelect;
export type SettingsUpdate = Pick<
  Settings,
  "retainEmailBodies" | "retainEvidenceSnippets" | "localOnlyBanner"
>;

export const SettingsService = {
  getOrCreate(workspaceId: string): Settings {
    const db = getDb();
    const existing = db
      .select()
      .from(settings)
      .where(eq(settings.id, workspaceId))
      .get();

    if (existing) {
      return existing;
    }

    db.insert(settings).values({ id: workspaceId }).run();

    const created = db
      .select()
      .from(settings)
      .where(eq(settings.id, workspaceId))
      .get();

    if (!created) {
      throw new Error("Failed to create settings for workspace");
    }
    return created;
  },

  update(
    workspaceId: string,
    updates: Partial<SettingsUpdate>,
  ): Settings {
    // Ensure the row exists first
    this.getOrCreate(workspaceId);

    const db = getDb();
    db.update(settings)
      .set({
        ...updates,
        updatedAt: new Date().toISOString().replace("T", " ").slice(0, 19),
      })
      .where(eq(settings.id, workspaceId))
      .run();

    const updated = db
      .select()
      .from(settings)
      .where(eq(settings.id, workspaceId))
      .get();

    if (!updated) {
      throw new Error("Failed to update settings");
    }
    return updated;
  },
} as const;
