import { createFileRoute } from "@tanstack/react-router";
import {
  Card,
  Grid,
  Stack,
  MetricBlock,
  ProgressBar,
  EmptyState,
  StatusDot,
} from "~/ui";
import { listImportJobs } from "~/server/import-job";
import { listSourceDocuments } from "~/server/source-document";
import { listGmailAccounts } from "~/server/gmail-account";
import { listClaims } from "~/server/claim";
import type { ImportJob } from "~/services/import-job";
import type { SourceDocument } from "~/services/source-document";
import type { GmailAccount } from "~/services/gmail-account";
import type { Claim } from "~/services/claim";

export const Route = createFileRoute("/imports")({
  loader: async () => {
    const workspace = await (
      await import("~/server/workspace")
    ).getDefaultWorkspace();
    const [jobs, sources, accounts, claimsList] = await Promise.all([
      listImportJobs({ data: { workspaceId: workspace.id } }),
      listSourceDocuments({ data: { workspaceId: workspace.id } }),
      listGmailAccounts({ data: { workspaceId: workspace.id } }),
      listClaims({ data: { workspaceId: workspace.id } }),
    ]);
    return { jobs, sources, accounts, claims: claimsList };
  },
  component: ImportsPage,
});

// ---------------------------------------------------------------------------
// Page Component
// ---------------------------------------------------------------------------

function ImportsPage() {
  const { jobs, sources, accounts, claims } = Route.useLoaderData();

  return (
    <Stack gap={18}>
      <HeaderCard />
      <MetricsGrid
        accounts={accounts}
        sources={sources}
        jobs={jobs}
        claims={claims}
      />
      <JobQueueCard jobs={jobs} />
      <ImportedSourcesCard sources={sources} />
    </Stack>
  );
}

// ---------------------------------------------------------------------------
// Header Card
// ---------------------------------------------------------------------------

function HeaderCard() {
  return (
    <Card style={{ padding: 20 }}>
      <div className="eyebrow">Imports</div>
      <h2 style={{ fontSize: 34, lineHeight: 1.05, marginBottom: 10 }}>
        Visible system status at every step.
      </h2>
      <p style={{ maxWidth: 900, marginBottom: 0 }} className="muted">
        Jobs run locally. You can keep importing accounts and files while the
        rest of the app stays interactive.
      </p>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Metrics Grid
// ---------------------------------------------------------------------------

function MetricsGrid({
  accounts,
  sources,
  jobs,
  claims,
}: Readonly<{
  accounts: readonly GmailAccount[];
  sources: readonly SourceDocument[];
  jobs: readonly ImportJob[];
  claims: readonly Claim[];
}>) {
  const connectedCount = accounts.filter(
    (a) => a.status === "connected",
  ).length;
  const importedAccountCount = accounts.filter((a) => a.imported).length;
  const uploadCount = sources.filter((s) => s.kind === "upload").length;

  return (
    <Grid cols={4} gap={18}>
      <MetricBlock
        value={connectedCount}
        label={`${importedAccountCount} synced at least once`}
      />
      <MetricBlock
        value={uploadCount}
        label="Filename-driven parser matching"
      />
      <MetricBlock
        value={jobs.length}
        label="Complete + in progress"
      />
      <MetricBlock
        value={claims.length}
        label="Across all sources"
      />
    </Grid>
  );
}

// ---------------------------------------------------------------------------
// Job Queue Card
// ---------------------------------------------------------------------------

function JobQueueCard({
  jobs,
}: Readonly<{ jobs: readonly ImportJob[] }>) {
  return (
    <Card>
      <div className="eyebrow">Job queue</div>
      <h3 style={{ textTransform: "uppercase", margin: "4px 0 12px" }}>
        Import jobs
      </h3>
      {jobs.length > 0 ? (
        <Stack gap={0}>
          {jobs.map((job) => (
            <JobRow key={job.id} job={job} />
          ))}
        </Stack>
      ) : (
        <EmptyState
          message="No import jobs yet"
          hint="Connect a Gmail account or upload a file on the Sources page to create import jobs."
        />
      )}
    </Card>
  );
}

function JobRow({ job }: Readonly<{ job: ImportJob }>) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 16,
        padding: "12px 0",
        borderTop: "1px solid var(--soft)",
      }}
    >
      <div style={{ flex: "0 0 200px", minWidth: 0 }}>
        <strong style={{ display: "block" }}>{job.label}</strong>
        <span className="muted" style={{ fontSize: 12 }}>
          {job.stageName}
        </span>
      </div>
      <div style={{ flex: 1 }}>
        <ProgressBar value={job.progress} />
      </div>
      <div
        style={{
          flex: "0 0 48px",
          textAlign: "right",
          fontFamily: "var(--mono)",
          fontSize: 13,
          fontWeight: 700,
        }}
      >
        {job.progress}%
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Imported Sources Card
// ---------------------------------------------------------------------------

function ImportedSourcesCard({
  sources,
}: Readonly<{ sources: readonly SourceDocument[] }>) {
  return (
    <Card>
      <div className="eyebrow">Imported sources</div>
      <h3 style={{ textTransform: "uppercase", margin: "4px 0 12px" }}>
        All connected sources
      </h3>
      {sources.length > 0 ? (
        <Stack gap={0}>
          {sources.map((source) => (
            <SourceRow key={source.id} source={source} />
          ))}
        </Stack>
      ) : (
        <EmptyState
          message="No sources imported yet"
          hint="Go to Sources to connect a Gmail account or upload documents."
        />
      )}
    </Card>
  );
}

function SourceRow({ source }: Readonly<{ source: SourceDocument }>) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "12px 0",
        borderTop: "1px solid var(--soft)",
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ display: "block" }}>{source.label}</strong>
        <div
          className="muted"
          style={{
            fontSize: 12,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <StatusDot
            variant={source.imported ? "good" : "default"}
            size={8}
          />
          <span>
            {source.kind} &middot; {source.filename}
            {source.imported ? " \u00b7 imported" : " \u00b7 not imported yet"}
          </span>
        </div>
      </div>
    </div>
  );
}
