import { z } from "zod";
import { eq, inArray } from "drizzle-orm";
import { getDb } from "~/db";
import {
  workspaces,
  auditEvents,
  settings,
  gigs,
  sourceDocuments,
  claims,
  trips,
  evidence,
} from "~/db/schema";
import { WorkspaceService } from "~/services/workspace";
import { AuditService } from "~/services/audit";
import { SettingsService } from "~/services/settings";
import { GigService } from "~/services/gig";
import { SourceDocumentService } from "~/services/source-document";
import { ClaimService } from "~/services/claim";
import { TripService } from "~/services/trip";
import { EvidenceService } from "~/services/evidence";

// ---------------------------------------------------------------------------
// Snapshot schema (Zod v4)
// ---------------------------------------------------------------------------

const auditEventSnapshotSchema = z.object({
  action: z.string(),
  entityType: z.string().nullable().optional(),
  entityId: z.string().nullable().optional(),
  detail: z.string().nullable().optional(),
  createdAt: z.string(),
});

const workspaceSnapshotSchema = z.object({
  name: z.string(),
  taxYear: z.number(),
  filingStatus: z.string(),
  selfEmployed: z.string(),
  nyResidency: z.string(),
  nycResidency: z.string(),
  homeBase: z.string().optional(),
  maintainedHomeBase: z.string().optional(),
  outsideUS: z.string().optional(),
  homeOffice: z.string().optional(),
  businessInNYC: z.string().optional(),
  businessInMCTD: z.string().optional(),
  grossBusinessIncome: z.number().optional(),
  mctdIncome: z.number().optional(),
  notes: z.string().optional(),
});

const settingsSnapshotSchema = z.object({
  retainEmailBodies: z.boolean().optional(),
  retainEvidenceSnippets: z.boolean().optional(),
  localOnlyBanner: z.boolean().optional(),
});

const gigSnapshotSchema = z.object({
  name: z.string(),
  clientName: z.string().optional(),
  ein: z.string().nullable().optional(),
  industry: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  notes: z.string().optional(),
  createdAt: z.string(),
});

const claimSnapshotSchema = z.object({
  fingerprint: z.string(),
  title: z.string(),
  vendor: z.string(),
  date: z.string(),
  amountMinor: z.number(),
  suggestedCategory: z.string(),
  finalCategory: z.string().nullable().optional(),
  confidence: z.string(),
  status: z.string(),
  client: z.string(),
  tripKey: z.string().nullable().optional(), // resolved to tripId on import
  businessPurpose: z.string(),
  businessUsePercent: z.number(),
  notes: z.string(),
  duplicateHintKey: z.string().nullable().optional(),
  claimType: z.string(),
  archived: z.boolean(),
  createdAt: z.string(),
});

const tripSnapshotSchema = z.object({
  key: z.string(),
  title: z.string(),
  origin: z.string(),
  destination: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  primaryPurpose: z.string(),
  businessDays: z.number(),
  personalDays: z.number(),
  taxHomeMaintained: z.string(),
  duplicateLivingCosts: z.string(),
  notes: z.string(),
  status: z.string(),
  createdAt: z.string(),
});

const evidenceSnapshotSchema = z.object({
  claimFingerprint: z.string(), // resolved to claimId on import
  type: z.string(),
  label: z.string(),
  kind: z.string(),
  createdAt: z.string(),
});

const sourceDocumentSnapshotSchema = z.object({
  kind: z.string(),
  filename: z.string(),
  label: z.string(),
  mimeType: z.string().nullable().optional(),
  sizeBytes: z.number().nullable().optional(),
  sha256: z.string().nullable().optional(),
  storagePath: z.string().nullable().optional(),
  gmailAccountId: z.string().nullable().optional(),
  imported: z.boolean(),
  createdAt: z.string(),
});

const workspaceSnapshotRootSchema = z.object({
  version: z.literal(1),
  exportedAt: z.string(),
  workspace: workspaceSnapshotSchema,
  settings: settingsSnapshotSchema.optional(),
  auditEvents: z.array(auditEventSnapshotSchema).optional(),
  gigs: z.array(gigSnapshotSchema).optional(),
  sourceDocuments: z.array(sourceDocumentSnapshotSchema).optional(),
  claims: z.array(claimSnapshotSchema).optional(),
  trips: z.array(tripSnapshotSchema).optional(),
  evidence: z.array(evidenceSnapshotSchema).optional(),
});

export type WorkspaceSnapshot = z.infer<typeof workspaceSnapshotRootSchema>;

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export const SnapshotService = {
  exportWorkspace(workspaceId: string): WorkspaceSnapshot {
    const workspace = WorkspaceService.getById(workspaceId);
    if (!workspace) {
      throw new Error(`Workspace not found: ${workspaceId}`);
    }

    const events = AuditService.getRecent(workspaceId, 10_000);
    const workspaceSettings = SettingsService.getOrCreate(workspaceId);

    const snapshot: WorkspaceSnapshot = {
      version: 1,
      exportedAt: new Date().toISOString(),
      workspace: {
        name: workspace.name,
        taxYear: workspace.taxYear,
        filingStatus: workspace.filingStatus,
        selfEmployed: workspace.selfEmployed,
        nyResidency: workspace.nyResidency,
        nycResidency: workspace.nycResidency,
        homeBase: workspace.homeBase,
        maintainedHomeBase: workspace.maintainedHomeBase,
        outsideUS: workspace.outsideUS,
        homeOffice: workspace.homeOffice,
        businessInNYC: workspace.businessInNYC,
        businessInMCTD: workspace.businessInMCTD,
        grossBusinessIncome: workspace.grossBusinessIncome,
        mctdIncome: workspace.mctdIncome,
        notes: workspace.notes,
      },
      settings: {
        retainEmailBodies: workspaceSettings.retainEmailBodies,
        retainEvidenceSnippets: workspaceSettings.retainEvidenceSnippets,
        localOnlyBanner: workspaceSettings.localOnlyBanner,
      },
      auditEvents: events.map((e) => ({
        action: e.action,
        entityType: e.entityType,
        entityId: e.entityId,
        detail: e.detail,
        createdAt: e.createdAt,
      })),
      gigs: GigService.list(workspaceId).map((g) => ({
        name: g.name,
        clientName: g.clientName,
        ein: g.ein,
        industry: g.industry,
        isActive: g.isActive,
        notes: g.notes,
        createdAt: g.createdAt,
      })),
      sourceDocuments: SourceDocumentService.list(workspaceId).map((d) => ({
        kind: d.kind,
        filename: d.filename,
        label: d.label,
        mimeType: d.mimeType,
        sizeBytes: d.sizeBytes,
        sha256: d.sha256,
        storagePath: d.storagePath,
        gmailAccountId: d.gmailAccountId,
        imported: d.imported,
        createdAt: d.createdAt,
      })),
      claims: (() => {
        const allClaims = ClaimService.list(workspaceId);
        const allTrips = TripService.list(workspaceId);
        const tripIdToKey = new Map(allTrips.map((t) => [t.id, t.key]));
        return allClaims.map((c) => ({
          fingerprint: c.fingerprint,
          title: c.title,
          vendor: c.vendor,
          date: c.date,
          amountMinor: c.amountMinor,
          suggestedCategory: c.suggestedCategory,
          finalCategory: c.finalCategory,
          confidence: c.confidence,
          status: c.status,
          client: c.client,
          tripKey: c.tripId ? (tripIdToKey.get(c.tripId) ?? null) : null,
          businessPurpose: c.businessPurpose,
          businessUsePercent: c.businessUsePercent,
          notes: c.notes,
          duplicateHintKey: c.duplicateHintKey,
          claimType: c.claimType,
          archived: c.archived,
          createdAt: c.createdAt,
        }));
      })(),
      trips: TripService.list(workspaceId).map((t) => ({
        key: t.key,
        title: t.title,
        origin: t.origin,
        destination: t.destination,
        startDate: t.startDate,
        endDate: t.endDate,
        primaryPurpose: t.primaryPurpose,
        businessDays: t.businessDays,
        personalDays: t.personalDays,
        taxHomeMaintained: t.taxHomeMaintained,
        duplicateLivingCosts: t.duplicateLivingCosts,
        notes: t.notes,
        status: t.status,
        createdAt: t.createdAt,
      })),
      evidence: (() => {
        const allClaims = ClaimService.list(workspaceId);
        const result: Array<{
          claimFingerprint: string;
          type: string;
          label: string;
          kind: string;
          createdAt: string;
        }> = [];
        for (const claim of allClaims) {
          const items = EvidenceService.listByClaim(claim.id);
          for (const ev of items) {
            result.push({
              claimFingerprint: claim.fingerprint,
              type: ev.type,
              label: ev.label,
              kind: ev.kind,
              createdAt: ev.createdAt,
            });
          }
        }
        return result;
      })(),
    };

    return snapshot;
  },

  importWorkspace(snapshot: WorkspaceSnapshot): { workspaceId: string } {
    const validation = this.validateSnapshot(snapshot);
    if (!validation.valid) {
      throw new Error(
        `Invalid snapshot: ${(validation.errors ?? []).join(", ")}`,
      );
    }

    const db = getDb();

    // Find the default workspace to replace, or create one
    const existing = WorkspaceService.getDefault();
    const workspaceId = existing?.id ?? crypto.randomUUID();

    db.transaction((tx) => {
      // Delete existing data for this workspace
      if (existing) {
        // Delete evidence via claim IDs first
        const existingClaims = tx
          .select({ id: claims.id })
          .from(claims)
          .where(eq(claims.workspaceId, workspaceId))
          .all();
        const existingClaimIds = existingClaims.map((c) => c.id);
        if (existingClaimIds.length > 0) {
          tx.delete(evidence)
            .where(inArray(evidence.claimId, existingClaimIds))
            .run();
        }
        tx.delete(claims)
          .where(eq(claims.workspaceId, workspaceId))
          .run();
        tx.delete(trips)
          .where(eq(trips.workspaceId, workspaceId))
          .run();
        tx.delete(sourceDocuments)
          .where(eq(sourceDocuments.workspaceId, workspaceId))
          .run();
        tx.delete(gigs)
          .where(eq(gigs.workspaceId, workspaceId))
          .run();
        tx.delete(auditEvents)
          .where(eq(auditEvents.workspaceId, workspaceId))
          .run();
        tx.delete(settings).where(eq(settings.id, workspaceId)).run();
        tx.delete(workspaces).where(eq(workspaces.id, workspaceId)).run();
      }

      // Insert workspace
      const now = new Date().toISOString();
      tx.insert(workspaces)
        .values({
          id: workspaceId,
          name: snapshot.workspace.name,
          taxYear: snapshot.workspace.taxYear,
          filingStatus: snapshot.workspace.filingStatus,
          selfEmployed: snapshot.workspace.selfEmployed,
          nyResidency: snapshot.workspace.nyResidency,
          nycResidency: snapshot.workspace.nycResidency,
          homeBase: snapshot.workspace.homeBase,
          maintainedHomeBase: snapshot.workspace.maintainedHomeBase,
          outsideUS: snapshot.workspace.outsideUS,
          homeOffice: snapshot.workspace.homeOffice,
          businessInNYC: snapshot.workspace.businessInNYC,
          businessInMCTD: snapshot.workspace.businessInMCTD,
          grossBusinessIncome: snapshot.workspace.grossBusinessIncome,
          mctdIncome: snapshot.workspace.mctdIncome,
          notes: snapshot.workspace.notes,
          isDefault: true,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      // Insert settings if present
      if (snapshot.settings) {
        tx.insert(settings)
          .values({
            id: workspaceId,
            retainEmailBodies: snapshot.settings.retainEmailBodies ?? true,
            retainEvidenceSnippets:
              snapshot.settings.retainEvidenceSnippets ?? true,
            localOnlyBanner: snapshot.settings.localOnlyBanner ?? true,
            createdAt: now,
            updatedAt: now,
          })
          .run();
      }

      // Insert audit events
      const snapshotEvents = snapshot.auditEvents ?? [];
      for (const event of snapshotEvents) {
        tx.insert(auditEvents)
          .values({
            id: crypto.randomUUID(),
            workspaceId,
            action: event.action,
            entityType: event.entityType ?? null,
            entityId: event.entityId ?? null,
            detail: event.detail ?? null,
            createdAt: event.createdAt,
          })
          .run();
      }

      // Insert gigs
      const snapshotGigs = snapshot.gigs ?? [];
      for (const gig of snapshotGigs) {
        tx.insert(gigs)
          .values({
            id: crypto.randomUUID(),
            workspaceId,
            name: gig.name,
            clientName: gig.clientName ?? "",
            ein: gig.ein ?? null,
            industry: gig.industry ?? null,
            isActive: gig.isActive ?? true,
            notes: gig.notes ?? "",
            createdAt: gig.createdAt,
            updatedAt: now,
          })
          .run();
      }

      // Insert source documents
      const snapshotDocs = snapshot.sourceDocuments ?? [];
      for (const doc of snapshotDocs) {
        tx.insert(sourceDocuments)
          .values({
            id: crypto.randomUUID(),
            workspaceId,
            kind: doc.kind,
            filename: doc.filename,
            label: doc.label,
            mimeType: doc.mimeType ?? null,
            sizeBytes: doc.sizeBytes ?? null,
            sha256: doc.sha256 ?? null,
            storagePath: doc.storagePath ?? null,
            gmailAccountId: doc.gmailAccountId ?? null,
            imported: doc.imported,
            createdAt: doc.createdAt,
          })
          .run();
      }

      // Insert trips — build a key-to-id map for claim linkage
      const snapshotTrips = snapshot.trips ?? [];
      const tripKeyToId = new Map<string, string>();
      for (const trip of snapshotTrips) {
        const tripId = crypto.randomUUID();
        tripKeyToId.set(trip.key, tripId);
        tx.insert(trips)
          .values({
            id: tripId,
            workspaceId,
            key: trip.key,
            title: trip.title,
            origin: trip.origin,
            destination: trip.destination,
            startDate: trip.startDate,
            endDate: trip.endDate,
            primaryPurpose: trip.primaryPurpose,
            businessDays: trip.businessDays,
            personalDays: trip.personalDays,
            taxHomeMaintained: trip.taxHomeMaintained,
            duplicateLivingCosts: trip.duplicateLivingCosts,
            notes: trip.notes,
            status: trip.status,
            createdAt: trip.createdAt,
            updatedAt: now,
          })
          .run();
      }

      // Insert claims — build a fingerprint-to-id map for evidence linkage
      const snapshotClaims = snapshot.claims ?? [];
      const claimFingerprintToId = new Map<string, string>();
      for (const claim of snapshotClaims) {
        const claimId = crypto.randomUUID();
        claimFingerprintToId.set(claim.fingerprint, claimId);
        tx.insert(claims)
          .values({
            id: claimId,
            workspaceId,
            fingerprint: claim.fingerprint,
            title: claim.title,
            vendor: claim.vendor,
            date: claim.date,
            amountMinor: claim.amountMinor,
            suggestedCategory: claim.suggestedCategory,
            finalCategory: claim.finalCategory ?? null,
            confidence: claim.confidence,
            status: claim.status,
            client: claim.client,
            tripId: claim.tripKey ? (tripKeyToId.get(claim.tripKey) ?? null) : null,
            businessPurpose: claim.businessPurpose,
            businessUsePercent: claim.businessUsePercent,
            notes: claim.notes,
            duplicateHintKey: claim.duplicateHintKey ?? null,
            claimType: claim.claimType,
            archived: claim.archived,
            createdAt: claim.createdAt,
            updatedAt: now,
          })
          .run();
      }

      // Insert evidence
      const snapshotEvidence = snapshot.evidence ?? [];
      for (const ev of snapshotEvidence) {
        const claimId = claimFingerprintToId.get(ev.claimFingerprint);
        if (!claimId) continue; // skip orphaned evidence
        tx.insert(evidence)
          .values({
            id: crypto.randomUUID(),
            claimId,
            type: ev.type,
            label: ev.label,
            kind: ev.kind,
            createdAt: ev.createdAt,
          })
          .run();
      }

      // Log the import as an audit event
      tx.insert(auditEvents)
        .values({
          id: crypto.randomUUID(),
          workspaceId,
          action: "snapshot.imported",
          entityType: "workspace",
          entityId: workspaceId,
          detail: JSON.stringify({
            exportedAt: snapshot.exportedAt,
            eventCount: snapshotEvents.length,
            gigCount: snapshotGigs.length,
            sourceDocumentCount: snapshotDocs.length,
            claimCount: snapshotClaims.length,
            tripCount: snapshotTrips.length,
            evidenceCount: snapshotEvidence.length,
          }),
          createdAt: new Date().toISOString(),
        })
        .run();
    });

    return { workspaceId };
  },

  resetWorkspace(): { workspaceId: string } {
    const db = getDb();
    const existing = WorkspaceService.getDefault();
    const workspaceId = crypto.randomUUID();

    db.transaction((tx) => {
      // Delete all data for the old default workspace
      if (existing) {
        // Delete evidence via claim IDs first
        const existingClaims = tx
          .select({ id: claims.id })
          .from(claims)
          .where(eq(claims.workspaceId, existing.id))
          .all();
        const existingClaimIds = existingClaims.map((c) => c.id);
        if (existingClaimIds.length > 0) {
          tx.delete(evidence)
            .where(inArray(evidence.claimId, existingClaimIds))
            .run();
        }
        tx.delete(claims)
          .where(eq(claims.workspaceId, existing.id))
          .run();
        tx.delete(trips)
          .where(eq(trips.workspaceId, existing.id))
          .run();
        tx.delete(sourceDocuments)
          .where(eq(sourceDocuments.workspaceId, existing.id))
          .run();
        tx.delete(gigs)
          .where(eq(gigs.workspaceId, existing.id))
          .run();
        tx.delete(auditEvents)
          .where(eq(auditEvents.workspaceId, existing.id))
          .run();
        tx.delete(settings).where(eq(settings.id, existing.id)).run();
        tx.delete(workspaces).where(eq(workspaces.id, existing.id)).run();
      }

      // Create a fresh default workspace
      tx.insert(workspaces)
        .values({
          id: workspaceId,
          isDefault: true,
        })
        .run();

      // Log the reset
      tx.insert(auditEvents)
        .values({
          id: crypto.randomUUID(),
          workspaceId,
          action: "workspace.reset",
          entityType: "workspace",
          entityId: workspaceId,
          detail: null,
          createdAt: new Date().toISOString(),
        })
        .run();
    });

    return { workspaceId };
  },

  validateSnapshot(data: unknown): { valid: boolean; errors?: string[] } {
    const result = workspaceSnapshotRootSchema.safeParse(data);
    if (result.success) {
      return { valid: true };
    }

    const errors = result.error.issues.map(
      (issue) => `${issue.path.join(".")}: ${issue.message}`,
    );
    return { valid: false, errors };
  },
} as const;
