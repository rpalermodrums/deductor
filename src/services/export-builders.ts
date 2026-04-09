/**
 * Client-side artifact builders for the export packet.
 *
 * Each function takes already-fetched data and returns a string (CSV or Markdown)
 * that can be downloaded directly in the browser without any server-side file generation.
 */

import type { Claim } from "~/services/claim";
import type { ClaimEvaluation, EvaluationSummary } from "~/services/evaluation";
import type { Evidence } from "~/services/evidence";
import type { Workspace } from "~/services/workspace";
import type { Trip } from "~/services/trip";
import { BUSINESS_CATEGORIES, CATEGORY_META } from "~/lib/categories";
import { formatMoney } from "~/lib/format";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type EvaluatedClaim = {
  readonly claim: Claim;
  readonly evaluation: ClaimEvaluation;
};

// ---------------------------------------------------------------------------
// CSV helpers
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
// Schedule C totals CSV
// ---------------------------------------------------------------------------

type CategoryBucket = {
  readonly category: string;
  acceptedMinor: number;
  pendingMinor: number;
  acceptedCount: number;
  pendingCount: number;
};

export function buildScheduleCCsv(evaluatedClaims: readonly EvaluatedClaim[]): string {
  const buckets: Record<string, CategoryBucket> = {};

  for (const cat of BUSINESS_CATEGORIES) {
    buckets[cat] = { category: cat, acceptedMinor: 0, pendingMinor: 0, acceptedCount: 0, pendingCount: 0 };
  }

  for (const { claim, evaluation } of evaluatedClaims) {
    if (evaluation.group !== "business") continue;
    const cat = evaluation.category;
    if (!buckets[cat]) {
      buckets[cat] = { category: cat, acceptedMinor: 0, pendingMinor: 0, acceptedCount: 0, pendingCount: 0 };
    }
    const bucket = buckets[cat];
    if (claim.status === "accepted" && evaluation.ruleStatus !== "review" && evaluation.ruleStatus !== "blocked") {
      bucket.acceptedMinor += evaluation.deductibleMinor;
      bucket.acceptedCount += 1;
    } else {
      bucket.pendingMinor += evaluation.deductibleMinor || claim.amountMinor;
      bucket.pendingCount += 1;
    }
  }

  const header: readonly string[] = [
    "category",
    "schedule_c_line_hint",
    "accepted_deductible_amount",
    "pending_amount",
    "accepted_count",
    "pending_count",
  ];

  const dataRows = Object.values(buckets)
    .filter((b) => b.acceptedCount > 0 || b.pendingCount > 0)
    .map((b): readonly string[] => [
      b.category,
      CATEGORY_META[b.category]?.scheduleC ?? "",
      minorToDollars(b.acceptedMinor),
      minorToDollars(b.pendingMinor),
      String(b.acceptedCount),
      String(b.pendingCount),
    ]);

  return toCsvString([header, ...dataRows]);
}

// ---------------------------------------------------------------------------
// Claims with evidence CSV
// ---------------------------------------------------------------------------

export function buildClaimsCsv(
  evaluatedClaims: readonly EvaluatedClaim[],
  evidenceByClaim: ReadonlyMap<string, readonly Evidence[]>,
  tripById: ReadonlyMap<string, Trip>,
): string {
  const header: readonly string[] = [
    "claim_id",
    "title",
    "vendor",
    "date",
    "gross_amount",
    "deductible_amount",
    "category",
    "group",
    "status",
    "rule_status",
    "confidence",
    "flags",
    "evidence_count",
    "trip",
    "notes",
  ];

  const dataRows = evaluatedClaims.map(({ claim, evaluation }): readonly string[] => [
    claim.id,
    claim.title,
    claim.vendor,
    claim.date,
    minorToDollars(claim.amountMinor),
    minorToDollars(evaluation.deductibleMinor),
    evaluation.category,
    evaluation.group,
    claim.status,
    evaluation.ruleStatus,
    claim.confidence,
    evaluation.flags.join("; "),
    String(evidenceByClaim.get(claim.id)?.length ?? 0),
    claim.tripId ? (tripById.get(claim.tripId)?.title ?? "") : "",
    claim.notes || "",
  ]);

  return toCsvString([header, ...dataRows]);
}

// ---------------------------------------------------------------------------
// Evidence index CSV
// ---------------------------------------------------------------------------

export function buildEvidenceIndexCsv(
  claims: readonly Claim[],
  evidenceByClaim: ReadonlyMap<string, readonly Evidence[]>,
): string {
  const header: readonly string[] = ["claim_id", "claim_title", "evidence_label", "type", "kind"];

  const dataRows: (readonly string[])[] = [];
  for (const claim of claims) {
    const items = evidenceByClaim.get(claim.id) ?? [];
    for (const ev of items) {
      dataRows.push([claim.id, claim.title, ev.label, ev.type, ev.kind || ""]);
    }
  }

  return toCsvString([header, ...dataRows]);
}

// ---------------------------------------------------------------------------
// Review summary markdown
// ---------------------------------------------------------------------------

export function buildReviewSummaryMd(
  evaluatedClaims: readonly EvaluatedClaim[],
  workspace: Workspace,
  summary: EvaluationSummary,
): string {
  const unresolved = evaluatedClaims.filter(
    ({ claim, evaluation }) =>
      claim.status !== "accepted" || evaluation.ruleStatus === "review",
  );

  const lines: string[] = [
    "# Deduction Rebuilder Review Summary",
    "",
    "## Workspace",
    "",
    `- Project: ${workspace.name}`,
    `- Tax year: ${workspace.taxYear}`,
    `- Filing status: ${workspace.filingStatus}`,
    `- NYC residency: ${workspace.nycResidency}`,
    "",
    "## High-level totals",
    "",
    `- Total claims: ${summary.totalClaims}`,
    `- Accepted business deductible total: ${formatMoney(summary.acceptedBusinessMinor)}`,
    `- Accepted business count: ${summary.acceptedBusinessCount}`,
    `- Accepted itemized total: ${formatMoney(summary.itemizedMinor)}`,
    `- Itemized count: ${summary.itemizedCount}`,
    `- Duplicate clusters: ${summary.duplicateClusterCount}`,
    `- Claims needing attention: ${summary.unresolvedCount}`,
    `- Review completion: ${summary.reviewCompletionPct}%`,
    "",
    "## Unresolved issues",
    "",
  ];

  if (unresolved.length === 0) {
    lines.push("- None. Workspace is fully reviewed.");
  } else {
    for (const { claim, evaluation } of unresolved) {
      const flagSuffix = evaluation.flags.length > 0 ? ` Flags: ${evaluation.flags.join(", ")}.` : "";
      lines.push(`- ${claim.title}: ${evaluation.explanation}${flagSuffix}`);
    }
  }

  return lines.join("\n");
}
