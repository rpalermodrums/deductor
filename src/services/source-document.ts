import { eq, and } from "drizzle-orm";
import { getDb } from "~/db";
import { sourceDocuments } from "~/db/schema";

export type SourceDocument = typeof sourceDocuments.$inferSelect;

export type CreateSourceDocInput = {
  readonly workspaceId: string;
  readonly kind: string;
  readonly filename: string;
  readonly label: string;
  readonly mimeType?: string;
  readonly sizeBytes?: number;
  readonly sha256?: string;
  readonly storagePath?: string;
  readonly gmailAccountId?: string;
};

export const SourceDocumentService = {
  create(input: CreateSourceDocInput): SourceDocument {
    const db = getDb();
    const id = crypto.randomUUID();
    db.insert(sourceDocuments)
      .values({
        id,
        workspaceId: input.workspaceId,
        kind: input.kind,
        filename: input.filename,
        label: input.label,
        mimeType: input.mimeType ?? null,
        sizeBytes: input.sizeBytes ?? null,
        sha256: input.sha256 ?? null,
        storagePath: input.storagePath ?? null,
        gmailAccountId: input.gmailAccountId ?? null,
      })
      .run();

    const created = this.getById(id);
    if (!created) {
      throw new Error("Failed to create source document");
    }
    return created;
  },

  list(workspaceId: string): SourceDocument[] {
    const db = getDb();
    return db
      .select()
      .from(sourceDocuments)
      .where(eq(sourceDocuments.workspaceId, workspaceId))
      .all();
  },

  getById(id: string): SourceDocument | undefined {
    const db = getDb();
    return db
      .select()
      .from(sourceDocuments)
      .where(eq(sourceDocuments.id, id))
      .get();
  },

  findByChecksum(
    workspaceId: string,
    sha256: string,
  ): SourceDocument | undefined {
    const db = getDb();
    return db
      .select()
      .from(sourceDocuments)
      .where(
        and(
          eq(sourceDocuments.workspaceId, workspaceId),
          eq(sourceDocuments.sha256, sha256),
        ),
      )
      .get();
  },

  markImported(id: string): void {
    const db = getDb();
    db.update(sourceDocuments)
      .set({ imported: true })
      .where(eq(sourceDocuments.id, id))
      .run();
  },

  delete(id: string): void {
    const db = getDb();
    db.delete(sourceDocuments)
      .where(eq(sourceDocuments.id, id))
      .run();
  },

  deleteByWorkspace(workspaceId: string): void {
    const db = getDb();
    db.delete(sourceDocuments)
      .where(eq(sourceDocuments.workspaceId, workspaceId))
      .run();
  },
} as const;
