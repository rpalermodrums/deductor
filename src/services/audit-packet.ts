/**
 * Audit packet builder — OUT-01
 *
 * Assembles all exportable artifacts into a structured array.
 * Each artifact has a filename, content string, and MIME type.
 * The caller (server function or UI) can then bundle them into
 * individual downloads or a single ZIP.
 */

import type { Claim } from "~/services/claim";
import type { EvaluationSummary } from "~/services/evaluation";
import type { Evidence } from "~/services/evidence";
import type { Trip } from "~/services/trip";
import type { Workspace } from "~/services/workspace";
import type { UnresolvedIssue } from "~/services/issue-generator";
import type { ExportGateResult } from "~/services/export-gating";
import type { SEAdjustment } from "~/services/se-adjustments";
import {
  buildScheduleCCsv,
  buildClaimsCsv,
  buildEvidenceIndexCsv,
  type EvaluatedClaim,
} from "~/services/export-builders";
import { buildCpaMemo, type CpaMemoData } from "~/services/cpa-memo";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type AuditPacketArtifact = {
  readonly filename: string;
  readonly content: string;
  readonly mimeType: string;
};

export type AuditPacketData = {
  readonly workspace: Workspace;
  readonly evaluatedClaims: readonly EvaluatedClaim[];
  readonly trips: readonly Trip[];
  readonly summary: EvaluationSummary;
  readonly issues: readonly UnresolvedIssue[];
  readonly gateResult: ExportGateResult;
  readonly seAdjustments: readonly SEAdjustment[];
  readonly evidenceByClaim: ReadonlyMap<string, readonly Evidence[]>;
  readonly snapshot: unknown;
};

// ---------------------------------------------------------------------------
// CSV helpers (shared with export-builders)
// ---------------------------------------------------------------------------

function csvEscape(value: string | number | null | undefined): string {
  const text = String(value ?? "");
  if (/[",\n]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
  return text;
}

function toCsvString(rows: readonly (readonly string[])[]): string {
  return rows.map((cols) => cols.map(csvEscape).join(",")).join("\n");
}

function minorToDollars(minor: number): string {
  return (minor / 100).toFixed(2);
}

// ---------------------------------------------------------------------------
// New CSV builders
// ---------------------------------------------------------------------------

export function buildUnresolvedIssuesCsv(issues: readonly UnresolvedIssue[]): string {
  const header: readonly string[] = [
    "id",
    "severity",
    "category",
    "title",
    "description",
    "suggested_action",
    "claim_id",
    "rule_id",
  ];

  const dataRows = issues.map((issue): readonly string[] => [
    issue.id,
    issue.severity,
    issue.category,
    issue.title,
    issue.description,
    issue.suggestedAction,
    issue.claimId ?? "",
    issue.ruleId ?? "",
  ]);

  return toCsvString([header, ...dataRows]);
}

export function buildTripSummaryCsv(
  trips: readonly Trip[],
  claims: readonly Claim[],
): string {
  const header: readonly string[] = [
    "trip_id",
    "title",
    "origin",
    "destination",
    "start_date",
    "end_date",
    "primary_purpose",
    "business_days",
    "personal_days",
    "business_ratio",
    "tax_home_maintained",
    "duplicate_living_costs",
    "linked_claims",
    "linked_amount",
    "status",
    "notes",
  ];

  const dataRows = trips.map((trip): readonly string[] => {
    const totalDays = Math.max(1, (trip.businessDays ?? 0) + (trip.personalDays ?? 0));
    const businessRatio = Math.round(((trip.businessDays ?? 0) / totalDays) * 100);
    const linkedClaims = claims.filter((c) => c.tripId === trip.id);
    const linkedAmount = linkedClaims.reduce((sum, c) => sum + c.amountMinor, 0);

    return [
      trip.id,
      trip.title,
      trip.origin,
      trip.destination,
      trip.startDate,
      trip.endDate,
      trip.primaryPurpose ?? "",
      String(trip.businessDays ?? 0),
      String(trip.personalDays ?? 0),
      `${businessRatio}%`,
      trip.taxHomeMaintained ?? "",
      trip.duplicateLivingCosts ?? "",
      String(linkedClaims.length),
      minorToDollars(linkedAmount),
      trip.status ?? "",
      trip.notes ?? "",
    ];
  });

  return toCsvString([header, ...dataRows]);
}

export function buildSEAdjustmentsCsv(
  seAdjustments: readonly SEAdjustment[],
): string {
  const header: readonly string[] = [
    "id",
    "name",
    "status",
    "estimated_amount",
    "applicable_when",
    "explanation",
  ];

  const dataRows = seAdjustments.map((adj): readonly string[] => [
    adj.id,
    adj.name,
    adj.status,
    adj.estimatedAmount != null ? minorToDollars(adj.estimatedAmount) : "",
    adj.applicableWhen,
    adj.explanation,
  ]);

  return toCsvString([header, ...dataRows]);
}

// ---------------------------------------------------------------------------
// Audit packet assembly
// ---------------------------------------------------------------------------

export function buildAuditPacket(data: AuditPacketData): readonly AuditPacketArtifact[] {
  const claims = data.evaluatedClaims.map((ec) => ec.claim);
  const tripById = new Map(data.trips.map((t) => [t.id, t]));

  const cpaMemoData: CpaMemoData = {
    workspace: data.workspace,
    evaluatedClaims: data.evaluatedClaims,
    trips: data.trips,
    summary: data.summary,
    issues: data.issues,
    gateResult: data.gateResult,
    seAdjustments: data.seAdjustments,
    evidenceByClaim: data.evidenceByClaim,
  };

  return [
    {
      filename: "cpa_memo.md",
      content: buildCpaMemo(cpaMemoData),
      mimeType: "text/markdown;charset=utf-8",
    },
    {
      filename: "schedule_c_totals.csv",
      content: buildScheduleCCsv(data.evaluatedClaims),
      mimeType: "text/csv;charset=utf-8",
    },
    {
      filename: "claims_with_evidence.csv",
      content: buildClaimsCsv(data.evaluatedClaims, data.evidenceByClaim, tripById),
      mimeType: "text/csv;charset=utf-8",
    },
    {
      filename: "evidence_index.csv",
      content: buildEvidenceIndexCsv(claims, data.evidenceByClaim),
      mimeType: "text/csv;charset=utf-8",
    },
    {
      filename: "unresolved_issues.csv",
      content: buildUnresolvedIssuesCsv(data.issues),
      mimeType: "text/csv;charset=utf-8",
    },
    {
      filename: "trip_summary.csv",
      content: buildTripSummaryCsv(data.trips, claims),
      mimeType: "text/csv;charset=utf-8",
    },
    {
      filename: "se_adjustments.csv",
      content: buildSEAdjustmentsCsv(data.seAdjustments),
      mimeType: "text/csv;charset=utf-8",
    },
    {
      filename: "workspace_snapshot.json",
      content: JSON.stringify(data.snapshot, null, 2),
      mimeType: "application/json",
    },
  ];
}
