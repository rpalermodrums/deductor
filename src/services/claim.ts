import { eq, and, sql } from "drizzle-orm";
import { getDb } from "~/db";
import { claims } from "~/db/schema";
import { EvidenceService } from "~/services/evidence";
import { AuditService } from "~/services/audit";

export type Claim = typeof claims.$inferSelect;

export type CreateClaimInput = {
  readonly workspaceId: string;
  readonly fingerprint: string;
  readonly title: string;
  readonly vendor?: string;
  readonly date: string;
  readonly amountMinor: number;
  readonly suggestedCategory: string;
  readonly finalCategory?: string | null;
  readonly confidence?: string;
  readonly status?: string;
  readonly client?: string;
  readonly tripId?: string | null;
  readonly businessPurpose?: string;
  readonly businessUsePercent?: number;
  readonly notes?: string;
  readonly sourceDocumentId?: string | null;
  readonly importJobId?: string | null;
  readonly duplicateHintKey?: string | null;
  readonly claimType?: string;
  readonly archived?: boolean;
};

export type ClaimUpdate = {
  readonly title: string;
  readonly vendor: string;
  readonly date: string;
  readonly amountMinor: number;
  readonly suggestedCategory: string;
  readonly finalCategory: string | null;
  readonly confidence: string;
  readonly status: string;
  readonly client: string;
  readonly tripId: string | null;
  readonly businessPurpose: string;
  readonly businessUsePercent: number;
  readonly notes: string;
  readonly sourceDocumentId: string | null;
  readonly importJobId: string | null;
  readonly duplicateHintKey: string | null;
  readonly claimType: string;
  readonly archived: boolean;
};

export const ClaimService = {
  create(input: CreateClaimInput): Claim {
    const db = getDb();
    const id = crypto.randomUUID();
    db.insert(claims)
      .values({
        id,
        workspaceId: input.workspaceId,
        fingerprint: input.fingerprint,
        title: input.title,
        vendor: input.vendor ?? "",
        date: input.date,
        amountMinor: input.amountMinor,
        suggestedCategory: input.suggestedCategory,
        finalCategory: input.finalCategory ?? null,
        confidence: input.confidence ?? "medium",
        status: input.status ?? "unreviewed",
        client: input.client ?? "",
        tripId: input.tripId ?? null,
        businessPurpose: input.businessPurpose ?? "",
        businessUsePercent: input.businessUsePercent ?? 100,
        notes: input.notes ?? "",
        sourceDocumentId: input.sourceDocumentId ?? null,
        importJobId: input.importJobId ?? null,
        duplicateHintKey: input.duplicateHintKey ?? null,
        claimType: input.claimType ?? "business",
        archived: input.archived ?? false,
      })
      .run();

    const created = this.getById(id);
    if (!created) {
      throw new Error("Failed to create claim");
    }
    return created;
  },

  list(workspaceId: string): Claim[] {
    const db = getDb();
    return db
      .select()
      .from(claims)
      .where(
        and(eq(claims.workspaceId, workspaceId), eq(claims.archived, false)),
      )
      .all();
  },

  getById(id: string): Claim | undefined {
    const db = getDb();
    return db.select().from(claims).where(eq(claims.id, id)).get();
  },

  update(id: string, updates: Partial<ClaimUpdate>): Claim {
    const db = getDb();
    const existing = this.getById(id);
    if (!existing) {
      throw new Error(`Claim not found: ${id}`);
    }

    db.update(claims)
      .set({ ...updates, updatedAt: sql`(datetime('now'))` })
      .where(eq(claims.id, id))
      .run();

    const updated = this.getById(id);
    if (!updated) {
      throw new Error(`Claim not found after update: ${id}`);
    }
    return updated;
  },

  findByFingerprint(
    workspaceId: string,
    fingerprint: string,
  ): Claim | undefined {
    const db = getDb();
    return db
      .select()
      .from(claims)
      .where(
        and(
          eq(claims.workspaceId, workspaceId),
          eq(claims.fingerprint, fingerprint),
        ),
      )
      .get();
  },

  accept(id: string): Claim {
    return this.update(id, { status: "accepted" });
  },

  reject(id: string): Claim {
    return this.update(id, { status: "rejected" });
  },

  split(
    claimId: string,
    splits: ReadonlyArray<{
      readonly title: string;
      readonly amountMinor: number;
      readonly category: string;
    }>,
  ): Claim[] {
    const original = this.getById(claimId);
    if (!original) {
      throw new Error(`Claim not found: ${claimId}`);
    }

    // Archive the original claim
    this.update(claimId, { archived: true });

    // Get evidence from original to copy to each child
    const originalEvidence = EvidenceService.listByClaim(claimId);

    // Create new claims for each split entry
    const newClaims: Claim[] = splits.map((entry, index) => {
      const created = this.create({
        workspaceId: original.workspaceId,
        fingerprint: `${original.fingerprint}_split_${index}`,
        title: entry.title,
        vendor: original.vendor,
        date: original.date,
        amountMinor: entry.amountMinor,
        suggestedCategory: entry.category,
        confidence: original.confidence,
        status: "unreviewed",
        client: original.client,
        tripId: original.tripId,
        sourceDocumentId: original.sourceDocumentId,
        importJobId: original.importJobId,
        notes: original.notes,
      });

      // Copy all evidence records to the new claim
      for (const ev of originalEvidence) {
        EvidenceService.create({
          claimId: created.id,
          type: ev.type,
          label: ev.label,
          kind: ev.kind,
          sourceDocumentId: ev.sourceDocumentId,
        });
      }

      return created;
    });

    // Audit-log the split
    AuditService.log({
      workspaceId: original.workspaceId,
      action: "claim.split",
      entityType: "claim",
      entityId: original.id,
      detail: {
        originalTitle: original.title,
        originalAmount: original.amountMinor,
        newClaimIds: newClaims.map((c) => c.id),
        splits: splits.map((s) => ({
          title: s.title,
          amountMinor: s.amountMinor,
          category: s.category,
        })),
      },
    });

    return newClaims;
  },

  deleteByWorkspace(workspaceId: string): void {
    const db = getDb();
    db.delete(claims).where(eq(claims.workspaceId, workspaceId)).run();
  },
} as const;
