import { createFileRoute, Link } from "@tanstack/react-router";
import { getExportData } from "~/server/exports";
import { getExportGating } from "~/server/export-gating";
import { getAuditPacket, getCpaMemo } from "~/server/audit-packet";
import { exportSnapshot } from "~/server/snapshot";
import {
  buildScheduleCCsv,
  buildClaimsCsv,
  buildEvidenceIndexCsv,
  buildReviewSummaryMd,
} from "~/services/export-builders";
import { Card, Grid, Stack, Button, EmptyState, Badge, Note } from "~/ui";

export const Route = createFileRoute("/exports")({
  loader: async () => {
    const [data, gating] = await Promise.all([
      getExportData(),
      getExportGating(),
    ]);
    return { ...data, gating };
  },
  component: ExportPacketPage,
});

// ---------------------------------------------------------------------------
// Download helper
// ---------------------------------------------------------------------------

function downloadText(filename: string, text: string, mimeType: string): void {
  const blob = new Blob([text], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// Export row descriptions
// ---------------------------------------------------------------------------

const EXPORT_ROWS = [
  {
    filename: "schedule_c_totals.csv",
    description: "Accepted + pending totals by business category",
    kind: "schedulec" as const,
  },
  {
    filename: "claims_with_evidence.csv",
    description: "Every visible claim plus rule result",
    kind: "claims" as const,
  },
  {
    filename: "evidence_index.csv",
    description: "Claim-to-evidence mapping",
    kind: "evidence" as const,
  },
  {
    filename: "review_summary.md",
    description: "Human-readable memo with unresolved issues",
    kind: "summary" as const,
  },
  {
    filename: "project.json",
    description: "Full state snapshot",
    kind: "project" as const,
  },
  {
    filename: "cpa_memo.md",
    description: "Comprehensive CPA memo with Schedule C lines, SE adjustments, and disclaimer",
    kind: "cpamemo" as const,
  },
] as const;

type ExportKind = (typeof EXPORT_ROWS)[number]["kind"];

// ---------------------------------------------------------------------------
// Page component
// ---------------------------------------------------------------------------

function ExportPacketPage() {
  const data = Route.useLoaderData();

  const evidenceByClaim = new Map(
    Object.entries(data.evidenceByClaim),
  );
  const tripById = new Map(data.trips.map((t) => [t.id, t]));

  const unresolved = data.evaluatedClaims.filter(
    ({ claim, evaluation }) =>
      claim.status !== "accepted" || evaluation.ruleStatus === "review",
  );

  async function handleDownload(kind: ExportKind) {
    switch (kind) {
      case "schedulec": {
        const csv = buildScheduleCCsv(data.evaluatedClaims);
        downloadText("schedule_c_totals.csv", csv, "text/csv;charset=utf-8");
        break;
      }
      case "claims": {
        const csv = buildClaimsCsv(data.evaluatedClaims, evidenceByClaim, tripById);
        downloadText("claims_with_evidence.csv", csv, "text/csv;charset=utf-8");
        break;
      }
      case "evidence": {
        const claims = data.evaluatedClaims.map((ec) => ec.claim);
        const csv = buildEvidenceIndexCsv(claims, evidenceByClaim);
        downloadText("evidence_index.csv", csv, "text/csv;charset=utf-8");
        break;
      }
      case "summary": {
        const md = buildReviewSummaryMd(data.evaluatedClaims, data.workspace, data.summary);
        downloadText("review_summary.md", md, "text/markdown;charset=utf-8");
        break;
      }
      case "project": {
        const snapshot = await exportSnapshot();
        downloadText("project.json", JSON.stringify(snapshot, null, 2), "application/json");
        break;
      }
      case "cpamemo": {
        const memo = await getCpaMemo();
        downloadText("cpa_memo.md", memo, "text/markdown;charset=utf-8");
        break;
      }
    }
  }

  async function handleDownloadAuditPacket() {
    const artifacts = await getAuditPacket();
    for (const artifact of artifacts) {
      downloadText(artifact.filename, artifact.content, artifact.mimeType);
    }
  }

  return (
    <Stack gap={18}>
      {/* Header card */}
      <Card style={{ padding: 20 }}>
        <div className="eyebrow">Export packet</div>
        <h2 style={{ fontSize: 34, lineHeight: 1.05, marginBottom: 10 }}>
          Export your deduction review.
        </h2>
        <p style={{ maxWidth: 900, marginBottom: 0 }}>
          Download individual files or the full audit packet. All data is
          generated from the current workspace state.
        </p>
      </Card>

      {/* Export gating banner */}
      {(data.gating.blockerCount > 0 || data.gating.warningCount > 0) && (
        <Note variant={data.gating.blockerCount > 0 ? "warn" : "default"}>
          <strong>Export readiness:</strong> {data.gating.summary}
        </Note>
      )}

      {/* Two-column grid */}
      <Grid cols={2} gap={18}>
        {/* Left: Downloads */}
        <Card>
          <div className="eyebrow">Downloads</div>
          <Stack gap={0}>
            {EXPORT_ROWS.map((row) => (
              <div
                key={row.kind}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  padding: "12px 0",
                  borderTop: "1px solid var(--soft)",
                }}
              >
                <div style={{ flex: 1 }}>
                  <strong style={{ display: "block" }}>{row.filename}</strong>
                  <div className="muted">{row.description}</div>
                </div>
                <Button
                  variant="primary"
                  size="small"
                  onClick={() => handleDownload(row.kind)}
                >
                  Download
                </Button>
              </div>
            ))}

            {/* Full audit packet */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                padding: "12px 0",
                borderTop: "2px solid var(--soft)",
              }}
            >
              <div style={{ flex: 1 }}>
                <strong style={{ display: "block" }}>Full audit packet</strong>
                <div className="muted">
                  All files: CPA memo, Schedule C, claims, evidence,
                  issues, trips, SE adjustments, and snapshot
                </div>
              </div>
              <Button
                variant="primary"
                size="small"
                onClick={() => void handleDownloadAuditPacket()}
              >
                Download all
              </Button>
            </div>
          </Stack>
        </Card>

        {/* Right: Unresolved before filing */}
        <Card>
          <div className="eyebrow">
            Unresolved before filing
            {data.gating.issues.length > 0 && (
              <Badge
                variant="warn"
                style={{ marginLeft: 8 }}
              >
                {data.gating.issues.length}
              </Badge>
            )}
          </div>
          {unresolved.length > 0 ? (
            <Stack gap={0}>
              {unresolved.slice(0, 10).map(({ claim, evaluation }) => (
                <div
                  key={claim.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 12,
                    padding: "12px 0",
                    borderTop: "1px solid var(--soft)",
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <strong style={{ display: "block" }}>{claim.title}</strong>
                    <div className="muted">{evaluation.explanation}</div>
                    {evaluation.flags.length > 0 && (
                      <div style={{ display: "flex", gap: 4, marginTop: 4, flexWrap: "wrap" }}>
                        {evaluation.flags.map((flag) => (
                          <Badge key={flag} variant="warn">
                            {flag}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  <Link to="/review">
                    <Button size="small">Open</Button>
                  </Link>
                </div>
              ))}
              {unresolved.length > 10 && (
                <div className="muted" style={{ padding: "12px 0", borderTop: "1px solid var(--soft)" }}>
                  + {unresolved.length - 10} more unresolved items
                </div>
              )}
            </Stack>
          ) : (
            <EmptyState
              message="No unresolved items remain."
              hint="All claims have been reviewed and accepted. You are ready to export."
            />
          )}
        </Card>
      </Grid>
    </Stack>
  );
}
