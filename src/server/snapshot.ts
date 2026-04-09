import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { SnapshotService } from "~/services/snapshot";
import { WorkspaceService } from "~/services/workspace";

const snapshotInputSchema = z.object({
  version: z.literal(1),
  exportedAt: z.string(),
  workspace: z.object({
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
  }),
  settings: z
    .object({
      retainEmailBodies: z.boolean().optional(),
      retainEvidenceSnippets: z.boolean().optional(),
      localOnlyBanner: z.boolean().optional(),
    })
    .optional(),
  auditEvents: z
    .array(
      z.object({
        action: z.string(),
        entityType: z.string().nullable().optional(),
        entityId: z.string().nullable().optional(),
        detail: z.string().nullable().optional(),
        createdAt: z.string(),
      }),
    )
    .optional(),
  gigs: z
    .array(
      z.object({
        name: z.string(),
        clientName: z.string().optional(),
        ein: z.string().nullable().optional(),
        industry: z.string().nullable().optional(),
        isActive: z.boolean().optional(),
        notes: z.string().optional(),
        createdAt: z.string(),
      }),
    )
    .optional(),
  sourceDocuments: z
    .array(
      z.object({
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
      }),
    )
    .optional(),
  claims: z
    .array(
      z.object({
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
        tripKey: z.string().nullable().optional(),
        businessPurpose: z.string(),
        businessUsePercent: z.number(),
        notes: z.string(),
        duplicateHintKey: z.string().nullable().optional(),
        claimType: z.string(),
        archived: z.boolean(),
        createdAt: z.string(),
      }),
    )
    .optional(),
  trips: z
    .array(
      z.object({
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
      }),
    )
    .optional(),
  evidence: z
    .array(
      z.object({
        claimFingerprint: z.string(),
        type: z.string(),
        label: z.string(),
        kind: z.string(),
        createdAt: z.string(),
      }),
    )
    .optional(),
});

export const exportSnapshot = createServerFn({ method: "GET" }).handler(
  async () => {
    const workspace = WorkspaceService.getOrCreateDefault();
    return SnapshotService.exportWorkspace(workspace.id);
  },
);

export const importSnapshot = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => snapshotInputSchema.parse(input))
  .handler(async ({ data }) => {
    const validation = SnapshotService.validateSnapshot(data);
    if (!validation.valid) {
      throw new Error(
        `Invalid snapshot: ${(validation.errors ?? []).join(", ")}`,
      );
    }
    return SnapshotService.importWorkspace(data);
  });

export const resetWorkspace = createServerFn({ method: "POST" }).handler(
  async () => {
    return SnapshotService.resetWorkspace();
  },
);
