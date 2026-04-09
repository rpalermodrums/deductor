import { eq, inArray } from "drizzle-orm";
import { getDb } from "~/db";
import { evidence, claims } from "~/db/schema";

export type Evidence = typeof evidence.$inferSelect;

export type CreateEvidenceInput = {
  readonly claimId: string;
  readonly type: string;
  readonly label: string;
  readonly kind: string;
  readonly sourceDocumentId?: string | null;
};

export const EvidenceService = {
  create(input: CreateEvidenceInput): Evidence {
    const db = getDb();
    const id = crypto.randomUUID();
    db.insert(evidence)
      .values({
        id,
        claimId: input.claimId,
        type: input.type,
        label: input.label,
        kind: input.kind,
        sourceDocumentId: input.sourceDocumentId ?? null,
      })
      .run();

    const created = db
      .select()
      .from(evidence)
      .where(eq(evidence.id, id))
      .get();
    if (!created) {
      throw new Error("Failed to create evidence");
    }
    return created;
  },

  listByClaim(claimId: string): Evidence[] {
    const db = getDb();
    return db
      .select()
      .from(evidence)
      .where(eq(evidence.claimId, claimId))
      .all();
  },

  deleteByWorkspace(workspaceId: string): void {
    const db = getDb();
    // Evidence doesn't have workspaceId directly; delete via claim IDs
    const workspaceClaims = db
      .select({ id: claims.id })
      .from(claims)
      .where(eq(claims.workspaceId, workspaceId))
      .all();

    const claimIds = workspaceClaims.map((c) => c.id);
    if (claimIds.length > 0) {
      db.delete(evidence).where(inArray(evidence.claimId, claimIds)).run();
    }
  },
} as const;
