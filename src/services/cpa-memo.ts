/**
 * CPA memo builder — OUT-01
 *
 * Generates a comprehensive, human-readable markdown memo grounded in
 * workspace data, evaluated claims, trips, issues, and SE adjustments.
 *
 * This is NOT tax advice. The memo is a structured summary of the data
 * the rules engine has processed. It must be reviewed by a qualified
 * tax professional before filing.
 */

import type { Claim } from "~/services/claim";
import type { ClaimEvaluation, EvaluationSummary } from "~/services/evaluation";
import type { Trip } from "~/services/trip";
import type { Workspace } from "~/services/workspace";
import type { UnresolvedIssue } from "~/services/issue-generator";
import type { ExportGateResult } from "~/services/export-gating";
import type { SEAdjustment } from "~/services/se-adjustments";
import type { Evidence } from "~/services/evidence";
import { BUSINESS_CATEGORIES, ITEMIZED_CATEGORIES, CATEGORY_META } from "~/lib/categories";
import { TAX_CONSTANTS } from "~/lib/tax-constants";
import { formatMoney } from "~/lib/format";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type CpaMemoData = {
  readonly workspace: Workspace;
  readonly evaluatedClaims: ReadonlyArray<{
    readonly claim: Claim;
    readonly evaluation: ClaimEvaluation;
  }>;
  readonly trips: readonly Trip[];
  readonly summary: EvaluationSummary;
  readonly issues: readonly UnresolvedIssue[];
  readonly gateResult: ExportGateResult;
  readonly seAdjustments: readonly SEAdjustment[];
  readonly evidenceByClaim: ReadonlyMap<string, readonly Evidence[]>;
};

// ---------------------------------------------------------------------------
// Schedule C line label mapping
// ---------------------------------------------------------------------------

const SCHEDULE_C_LINE_LABELS: Record<string, string> = {
  travel: "Line 24a (Travel)",
  rent_lease_other_business_property: "Line 20b (Rent — other business property)",
  deductible_meals: "Line 24b (Deductible meals)",
  depreciation_or_section179: "Line 13 (Depreciation / Section 179)",
  other_expenses: "Line 27 (Other expenses)",
  utilities: "Line 25 (Utilities)",
  office_expense: "Line 18 (Office expense)",
  commissions_and_fees: "Line 10 (Commissions and fees)",
  legal_professional_services: "Line 17 (Legal and professional services)",
  home_office: "Line 30 (Business use of home)",
};

function scheduleLineLabel(scheduleCKey: string | undefined): string {
  if (!scheduleCKey) return "N/A";
  return SCHEDULE_C_LINE_LABELS[scheduleCKey] ?? scheduleCKey;
}

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------

function filingStatusLabel(status: string): string {
  switch (status) {
    case "single": return "Single";
    case "mfj": return "Married Filing Jointly";
    case "mfs": return "Married Filing Separately";
    case "hoh": return "Head of Household";
    case "qss": return "Qualifying Surviving Spouse";
    default: return status || "Not specified";
  }
}

function formatDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

// ---------------------------------------------------------------------------
// Section builders
// ---------------------------------------------------------------------------

function buildHeader(workspace: Workspace): string {
  const lines: string[] = [
    "# CPA Memo — Deduction Review Summary",
    "",
    "| Field | Value |",
    "|-------|-------|",
    `| Workspace | ${workspace.name} |`,
    `| Tax Year | ${workspace.taxYear} |`,
    `| Filing Status | ${filingStatusLabel(workspace.filingStatus)} |`,
    `| Self-Employed | ${workspace.selfEmployed === "yes" ? "Yes" : workspace.selfEmployed === "no" ? "No" : "Not specified"} |`,
    `| NYC Residency | ${workspace.nycResidency === "yes" ? "Yes" : workspace.nycResidency === "no" ? "No" : "Not specified"} |`,
    `| NY Residency | ${workspace.nyResidency === "yes" ? "Yes" : workspace.nyResidency === "no" ? "No" : "Not specified"} |`,
    `| Generated | ${formatDate(new Date())} |`,
    "",
  ];
  return lines.join("\n");
}

function buildExecutiveSummary(
  summary: EvaluationSummary,
  gateResult: ExportGateResult,
): string {
  const lines: string[] = [
    "## Executive Summary",
    "",
    `- **Total claims reviewed:** ${summary.totalClaims}`,
    `- **Accepted business deductions:** ${formatMoney(summary.acceptedBusinessMinor)} (${summary.acceptedBusinessCount} claims)`,
    `- **Itemized deductions:** ${formatMoney(summary.itemizedMinor)} (${summary.itemizedCount} claims)`,
    `- **Claims needing attention:** ${summary.unresolvedCount}`,
    `- **Review completion:** ${summary.reviewCompletionPct}%`,
    `- **Duplicate clusters flagged:** ${summary.duplicateClusterCount}`,
    "",
    `**Export readiness:** ${gateResult.summary}`,
    "",
  ];
  return lines.join("\n");
}

function buildScheduleCSummary(
  evaluatedClaims: CpaMemoData["evaluatedClaims"],
): string {
  // Accumulate by category
  const buckets = new Map<string, {
    acceptedMinor: number;
    pendingMinor: number;
    acceptedCount: number;
    pendingCount: number;
  }>();

  for (const cat of BUSINESS_CATEGORIES) {
    buckets.set(cat, { acceptedMinor: 0, pendingMinor: 0, acceptedCount: 0, pendingCount: 0 });
  }

  for (const { claim, evaluation } of evaluatedClaims) {
    if (evaluation.group !== "business") continue;
    const cat = evaluation.category;
    const bucket = buckets.get(cat) ?? { acceptedMinor: 0, pendingMinor: 0, acceptedCount: 0, pendingCount: 0 };

    if (
      claim.status === "accepted" &&
      evaluation.ruleStatus !== "review" &&
      evaluation.ruleStatus !== "blocked"
    ) {
      bucket.acceptedMinor += evaluation.deductibleMinor;
      bucket.acceptedCount += 1;
    } else {
      bucket.pendingMinor += evaluation.deductibleMinor || claim.amountMinor;
      bucket.pendingCount += 1;
    }

    buckets.set(cat, bucket);
  }

  const activeRows = [...buckets.entries()].filter(
    ([, b]) => b.acceptedCount > 0 || b.pendingCount > 0,
  );

  if (activeRows.length === 0) {
    return [
      "## Schedule C Summary",
      "",
      "No business deductions found in this workspace.",
      "",
    ].join("\n");
  }

  const totalAccepted = activeRows.reduce((sum, [, b]) => sum + b.acceptedMinor, 0);
  const totalPending = activeRows.reduce((sum, [, b]) => sum + b.pendingMinor, 0);

  const lines: string[] = [
    "## Schedule C Summary",
    "",
    "| Category | Schedule C Line | Accepted | Pending | Claims |",
    "|----------|----------------|----------|---------|--------|",
  ];

  for (const [cat, b] of activeRows) {
    const meta = CATEGORY_META[cat];
    const lineLabel = scheduleLineLabel(meta?.scheduleC);
    lines.push(
      `| ${cat} | ${lineLabel} | ${formatMoney(b.acceptedMinor)} | ${formatMoney(b.pendingMinor)} | ${b.acceptedCount + b.pendingCount} |`,
    );
  }

  lines.push(
    `| **Total** | | **${formatMoney(totalAccepted)}** | **${formatMoney(totalPending)}** | |`,
    "",
  );

  return lines.join("\n");
}

function buildSEAdjustmentsSection(
  seAdjustments: readonly SEAdjustment[],
): string {
  const applicable = seAdjustments.filter((a) => a.status !== "not-applicable");

  if (applicable.length === 0) {
    return [
      "## Self-Employment Adjustments",
      "",
      "No self-employment adjustments are applicable for this workspace.",
      "",
    ].join("\n");
  }

  const lines: string[] = [
    "## Self-Employment Adjustments",
    "",
    "The following above-the-line adjustments may reduce AGI:",
    "",
  ];

  for (const adj of applicable) {
    const amount = adj.estimatedAmount != null
      ? ` — estimated ${formatMoney(adj.estimatedAmount)}`
      : "";
    const statusTag = adj.status === "needs-review" ? " *(needs review)*" : "";
    lines.push(`- **${adj.name}**${amount}${statusTag}`);
    lines.push(`  ${adj.explanation}`);
    lines.push("");
  }

  return lines.join("\n");
}

function buildItemizedSection(
  evaluatedClaims: CpaMemoData["evaluatedClaims"],
  workspace: Workspace,
): string {
  const itemized = evaluatedClaims.filter(
    ({ evaluation }) => evaluation.group === "itemized",
  );

  if (itemized.length === 0) {
    return [
      "## Itemized Deductions",
      "",
      "No itemized deduction candidates found in this workspace.",
      "",
    ].join("\n");
  }

  // Accumulate by category
  const catTotals = new Map<string, { acceptedMinor: number; pendingMinor: number; count: number }>();
  for (const cat of ITEMIZED_CATEGORIES) {
    catTotals.set(cat, { acceptedMinor: 0, pendingMinor: 0, count: 0 });
  }

  for (const { claim, evaluation } of itemized) {
    const cat = evaluation.category;
    const existing = catTotals.get(cat) ?? { acceptedMinor: 0, pendingMinor: 0, count: 0 };
    const isAccepted = claim.status === "accepted";
    catTotals.set(cat, {
      acceptedMinor: existing.acceptedMinor + (isAccepted ? evaluation.deductibleMinor : 0),
      pendingMinor: existing.pendingMinor + (!isAccepted ? evaluation.deductibleMinor : 0),
      count: existing.count + 1,
    });
  }

  const activeRows = [...catTotals.entries()].filter(([, t]) => t.count > 0);
  const totalAccepted = activeRows.reduce((sum, [, t]) => sum + t.acceptedMinor, 0);

  // Standard deduction comparison
  const fsKey = workspace.filingStatus as keyof typeof TAX_CONSTANTS.federal.standardDeduction;
  const federalStd = (TAX_CONSTANTS.federal.standardDeduction[fsKey] ?? TAX_CONSTANTS.federal.standardDeduction.single) * 100; // convert to cents

  const lines: string[] = [
    "## Itemized Deductions",
    "",
    "| Category | Accepted | Pending | Claims |",
    "|----------|----------|---------|--------|",
  ];

  for (const [cat, t] of activeRows) {
    lines.push(
      `| ${cat} | ${formatMoney(t.acceptedMinor)} | ${formatMoney(t.pendingMinor)} | ${t.count} |`,
    );
  }

  lines.push(
    `| **Total accepted** | **${formatMoney(totalAccepted)}** | | |`,
    "",
    `**Standard deduction comparison (${filingStatusLabel(workspace.filingStatus)}):** ${formatMoney(federalStd)}`,
    "",
  );

  if (totalAccepted > federalStd) {
    lines.push(
      `Accepted itemized deductions exceed the standard deduction by ${formatMoney(totalAccepted - federalStd)}. Itemizing appears favorable.`,
    );
  } else if (totalAccepted > 0) {
    lines.push(
      `Accepted itemized deductions are ${formatMoney(federalStd - totalAccepted)} below the standard deduction. Itemizing may not be beneficial unless pending claims are resolved.`,
    );
  }
  lines.push("");

  return lines.join("\n");
}

function buildLocalConsiderations(
  issues: readonly UnresolvedIssue[],
  workspace: Workspace,
): string {
  const localCategories = new Set(["ubt-screening", "mctmt-screening", "ny-salt"]);
  const localIssues = issues.filter((i) => localCategories.has(i.category));

  const lines: string[] = [
    "## NY/NYC Local Considerations",
    "",
  ];

  if (workspace.nycResidency !== "yes" && workspace.nyResidency !== "yes") {
    lines.push("Workspace is not flagged as NY or NYC resident. Local tax rules were not screened.");
    lines.push("");
    return lines.join("\n");
  }

  if (localIssues.length === 0) {
    lines.push("No local tax issues flagged by the screening rules.");
    lines.push("");
    return lines.join("\n");
  }

  for (const issue of localIssues) {
    const severityLabel = issue.severity === "blocker" ? "BLOCKER" : issue.severity === "warning" ? "WARNING" : "INFO";
    lines.push(`- **[${severityLabel}] ${issue.title}**`);
    lines.push(`  ${issue.description}`);
    lines.push(`  *Action:* ${issue.suggestedAction}`);
    lines.push("");
  }

  return lines.join("\n");
}

function buildTravelReview(
  trips: readonly Trip[],
  evaluatedClaims: CpaMemoData["evaluatedClaims"],
): string {
  if (trips.length === 0) {
    return [
      "## Travel Review",
      "",
      "No trips recorded in this workspace.",
      "",
    ].join("\n");
  }

  const lines: string[] = [
    "## Travel Review",
    "",
    `${trips.length} trip(s) recorded.`,
    "",
  ];

  for (const trip of trips) {
    const totalDays = Math.max(1, (trip.businessDays ?? 0) + (trip.personalDays ?? 0));
    const businessRatio = Math.round(((trip.businessDays ?? 0) / totalDays) * 100);
    const linkedClaims = evaluatedClaims.filter(({ claim }) => claim.tripId === trip.id);
    const linkedTotal = linkedClaims.reduce((sum, { claim }) => sum + claim.amountMinor, 0);

    lines.push(`### ${trip.title}`);
    lines.push("");
    lines.push(`- **Route:** ${trip.origin} to ${trip.destination}`);
    lines.push(`- **Dates:** ${trip.startDate} to ${trip.endDate}`);
    lines.push(`- **Purpose:** ${trip.primaryPurpose ?? "not set"}`);
    lines.push(`- **Days:** ${trip.businessDays ?? 0} business / ${trip.personalDays ?? 0} personal (${businessRatio}% business)`);
    lines.push(`- **Tax home maintained:** ${trip.taxHomeMaintained ?? "unsure"}`);
    lines.push(`- **Duplicate living costs:** ${trip.duplicateLivingCosts ?? "unsure"}`);
    lines.push(`- **Linked claims:** ${linkedClaims.length} totaling ${formatMoney(linkedTotal)}`);
    if (trip.notes) {
      lines.push(`- **Notes:** ${trip.notes}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

function buildUnresolvedIssuesSection(issues: readonly UnresolvedIssue[]): string {
  const lines: string[] = [
    "## Unresolved Issues",
    "",
  ];

  if (issues.length === 0) {
    lines.push("No unresolved issues. Workspace is fully reviewed.");
    lines.push("");
    return lines.join("\n");
  }

  const blockers = issues.filter((i) => i.severity === "blocker");
  const warnings = issues.filter((i) => i.severity === "warning");
  const infos = issues.filter((i) => i.severity === "info");

  lines.push(
    `${blockers.length} blocker(s), ${warnings.length} warning(s), ${infos.length} info item(s).`,
    "",
  );

  if (blockers.length > 0) {
    lines.push("### Blockers");
    lines.push("");
    for (const issue of blockers) {
      lines.push(`- **${issue.title}**: ${issue.description}`);
      lines.push(`  *Action:* ${issue.suggestedAction}`);
    }
    lines.push("");
  }

  if (warnings.length > 0) {
    lines.push("### Warnings");
    lines.push("");
    for (const issue of warnings) {
      lines.push(`- **${issue.title}**: ${issue.description}`);
      lines.push(`  *Action:* ${issue.suggestedAction}`);
    }
    lines.push("");
  }

  if (infos.length > 0) {
    lines.push("### Info");
    lines.push("");
    for (const issue of infos) {
      lines.push(`- **${issue.title}**: ${issue.description}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

function buildEvidenceSummarySection(
  evaluatedClaims: CpaMemoData["evaluatedClaims"],
  evidenceByClaim: ReadonlyMap<string, readonly Evidence[]>,
): string {
  // Count evidence by type
  const typeCounts = new Map<string, number>();
  let totalEvidence = 0;
  let claimsWithEvidence = 0;

  for (const { claim } of evaluatedClaims) {
    const items = evidenceByClaim.get(claim.id) ?? [];
    if (items.length > 0) {
      claimsWithEvidence += 1;
    }
    for (const ev of items) {
      totalEvidence += 1;
      const existing = typeCounts.get(ev.type) ?? 0;
      typeCounts.set(ev.type, existing + 1);
    }
  }

  const lines: string[] = [
    "## Evidence Summary",
    "",
    `- **Total evidence items:** ${totalEvidence}`,
    `- **Claims with evidence:** ${claimsWithEvidence} of ${evaluatedClaims.length}`,
    "",
  ];

  if (typeCounts.size > 0) {
    lines.push("| Evidence Type | Count |");
    lines.push("|--------------|-------|");
    for (const [type, count] of [...typeCounts.entries()].sort((a, b) => b[1] - a[1])) {
      lines.push(`| ${type} | ${count} |`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

function buildDisclaimer(): string {
  return [
    "## Disclaimer",
    "",
    "This memo is a machine-generated summary of deduction claims processed by",
    "the Deductor rules engine. It is **not tax advice** and does not constitute",
    "a professional opinion. All figures are screening estimates based on the",
    "data entered into the workspace.",
    "",
    "A qualified tax professional should independently verify all amounts,",
    "categorizations, and rule determinations before any amounts are reported",
    "on a tax return. The rules engine does not have access to the full scope",
    "of the taxpayer's financial situation and may not account for all",
    "applicable tax provisions.",
    "",
    "---",
    "",
    "*Generated by Deductor*",
    "",
  ].join("\n");
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function buildCpaMemo(data: CpaMemoData): string {
  const sections = [
    buildHeader(data.workspace),
    buildExecutiveSummary(data.summary, data.gateResult),
    buildScheduleCSummary(data.evaluatedClaims),
    buildSEAdjustmentsSection(data.seAdjustments),
    buildItemizedSection(data.evaluatedClaims, data.workspace),
    buildLocalConsiderations(data.issues, data.workspace),
    buildTravelReview(data.trips, data.evaluatedClaims),
    buildUnresolvedIssuesSection(data.issues),
    buildEvidenceSummarySection(data.evaluatedClaims, data.evidenceByClaim),
    buildDisclaimer(),
  ];

  return sections.join("\n");
}
