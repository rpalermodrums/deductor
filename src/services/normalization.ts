import type { ParseEnvelope, ParsedLineItem, TravelEntity } from "~/parsers/types";
import { generateFingerprint } from "~/parsers/fingerprint";
import { ClaimService } from "~/services/claim";
import { EvidenceService } from "~/services/evidence";
import { TripService } from "~/services/trip";
import { SourceDocumentService } from "~/services/source-document";
import { SearchService } from "~/services/search";

export type MaterializeResult = {
  readonly claimsCreated: number;
  readonly tripsCreated: number;
  readonly evidenceCreated: number;
  readonly duplicatesSkipped: number;
  readonly warnings: string[];
};

/**
 * Build a unique trip key from destination + dates for dedup.
 */
function buildTripKey(entity: TravelEntity): string {
  const dest = entity.destination.trim().toLowerCase().replace(/\s+/g, "_");
  const start = entity.startDate.slice(0, 7).replace("-", ""); // YYYYMM
  return `${dest}_${start}`;
}

/**
 * Build a human-readable trip title from a travel entity.
 */
function buildTripTitle(entity: TravelEntity): string {
  const dest = entity.destination.trim();
  const start = entity.startDate.slice(0, 10);
  const end = entity.endDate.slice(0, 10);
  return `${dest} (${start} to ${end})`;
}

/**
 * Build searchable content string for a claim.
 */
function buildClaimSearchContent(item: ParsedLineItem): string {
  const parts = [
    item.vendor,
    item.title,
    item.suggestedCategory,
    item.date,
    item.notes ?? "",
    item.client ?? "",
    item.evidence.label,
    item.evidence.kind,
  ];
  return parts.filter(Boolean).join(" ").toLowerCase();
}

export const NormalizationService = {
  /**
   * Process a parse envelope and create claims, evidence, trips,
   * and search index entries. Returns a summary of what was materialized.
   */
  materialize(
    workspaceId: string,
    envelope: ParseEnvelope,
    importJobId?: string,
  ): MaterializeResult {
    const warnings: string[] = [];
    let claimsCreated = 0;
    let tripsCreated = 0;
    let evidenceCreated = 0;
    let duplicatesSkipped = 0;

    // --- Phase 1: Materialize trips from travel entities ---
    const tripIdByKey = new Map<string, string>();

    for (const entity of envelope.travelEntities ?? []) {
      const key = buildTripKey(entity);
      const existing = TripService.getByKey(workspaceId, key);

      if (existing) {
        tripIdByKey.set(key, existing.id);
        continue;
      }

      try {
        const trip = TripService.create({
          workspaceId,
          key,
          title: buildTripTitle(entity),
          origin: entity.origin,
          destination: entity.destination,
          startDate: entity.startDate,
          endDate: entity.endDate,
          primaryPurpose: entity.primaryPurpose ?? "mixed",
        });
        tripIdByKey.set(key, trip.id);
        tripsCreated++;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        warnings.push(`Failed to create trip for ${entity.destination}: ${msg}`);
      }
    }

    // --- Phase 2: Materialize claims + evidence from line items ---
    for (const item of envelope.lineItems) {
      const fingerprint =
        item.duplicateHintKey ??
        generateFingerprint(item.vendor, item.date, item.amountMinor);

      // Skip duplicates
      const existingClaim = ClaimService.findByFingerprint(
        workspaceId,
        fingerprint,
      );
      if (existingClaim) {
        duplicatesSkipped++;
        continue;
      }

      // Resolve trip link via tripHint
      let tripId: string | null = null;
      if (item.tripHint) {
        const hintKey = item.tripHint
          .trim()
          .toLowerCase()
          .replace(/\s+/g, "_");
        // Try exact key match first, then partial destination match
        for (const [key, id] of tripIdByKey) {
          if (key.startsWith(hintKey) || hintKey.includes(key.split("_")[0])) {
            tripId = id;
            break;
          }
        }
      }

      try {
        const claim = ClaimService.create({
          workspaceId,
          fingerprint,
          title: item.title,
          vendor: item.vendor,
          date: item.date,
          amountMinor: item.amountMinor,
          suggestedCategory: item.suggestedCategory,
          confidence: item.confidence,
          client: item.client,
          tripId,
          businessUsePercent: item.businessUsePercent,
          notes: item.notes,
          sourceDocumentId: envelope.sourceDocumentId,
          importJobId: importJobId ?? null,
          duplicateHintKey: item.duplicateHintKey ?? null,
          claimType: item.claimType ?? "business",
        });
        claimsCreated++;

        // Create evidence record
        const ev = EvidenceService.create({
          claimId: claim.id,
          type: item.evidence.type,
          label: item.evidence.label,
          kind: item.evidence.kind,
          sourceDocumentId: envelope.sourceDocumentId,
        });
        evidenceCreated++;

        // Index for search
        SearchService.index({
          workspaceId,
          entityType: "claim",
          entityId: claim.id,
          content: buildClaimSearchContent(item),
        });

        SearchService.index({
          workspaceId,
          entityType: "evidence",
          entityId: ev.id,
          content: `${item.evidence.label} ${item.evidence.kind} ${item.vendor}`.toLowerCase(),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        warnings.push(`Failed to create claim "${item.title}": ${msg}`);
      }
    }

    // --- Phase 3: Index the source document itself for FTS ---
    if (envelope.rawText) {
      SearchService.index({
        workspaceId,
        entityType: "source_document",
        entityId: envelope.sourceDocumentId,
        content: envelope.rawText.toLowerCase(),
      });
    }

    // --- Phase 4: Mark source document as imported ---
    SourceDocumentService.markImported(envelope.sourceDocumentId);

    // Collect envelope-level warnings
    if (envelope.warnings) {
      warnings.push(...envelope.warnings);
    }

    return {
      claimsCreated,
      tripsCreated,
      evidenceCreated,
      duplicatesSkipped,
      warnings,
    };
  },
} as const;
