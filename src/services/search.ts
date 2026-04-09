import { eq, and, like } from "drizzle-orm";
import { getDb } from "~/db";
import { searchIndex } from "~/db/schema";

export type SearchResult = {
  readonly entityType: string;
  readonly entityId: string;
  readonly content: string;
};

export type IndexEntry = {
  readonly workspaceId: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly content: string;
};

export const SearchService = {
  index(entry: IndexEntry): void {
    const db = getDb();
    const id = crypto.randomUUID();
    db.insert(searchIndex)
      .values({
        id,
        workspaceId: entry.workspaceId,
        entityType: entry.entityType,
        entityId: entry.entityId,
        content: entry.content,
      })
      .run();
  },

  search(workspaceId: string, query: string): SearchResult[] {
    const db = getDb();
    const normalizedQuery = `%${query.trim().toLowerCase()}%`;
    const rows = db
      .select({
        entityType: searchIndex.entityType,
        entityId: searchIndex.entityId,
        content: searchIndex.content,
      })
      .from(searchIndex)
      .where(
        and(
          eq(searchIndex.workspaceId, workspaceId),
          like(searchIndex.content, normalizedQuery),
        ),
      )
      .all();
    return rows;
  },

  deleteByEntity(entityType: string, entityId: string): void {
    const db = getDb();
    db.delete(searchIndex)
      .where(
        and(
          eq(searchIndex.entityType, entityType),
          eq(searchIndex.entityId, entityId),
        ),
      )
      .run();
  },

  deleteByWorkspace(workspaceId: string): void {
    const db = getDb();
    db.delete(searchIndex)
      .where(eq(searchIndex.workspaceId, workspaceId))
      .run();
  },
} as const;
