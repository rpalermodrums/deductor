import { createFileRoute, Link } from "@tanstack/react-router";
import { getBusinessSummary } from "~/server/business-summary";
import { formatMoney } from "~/lib/format";
import type { CategoryRow } from "~/services/business-summary";
import {
  Card,
  Grid,
  Stack,
  MetricBlock,
  DataTable,
  Button,
  EmptyState,
} from "~/ui";

export const Route = createFileRoute("/business")({
  loader: () => getBusinessSummary(),
  component: BusinessExpensesPage,
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatScheduleC(raw: string): string {
  // Turn snake_case into title-cased label
  // e.g. "rent_lease_other_business_property" → "Rent / lease / other business property"
  if (!raw) return "";
  return raw
    .split("_")
    .map((w, i) => (i === 0 ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ")
    .replace(/ or /g, " / ")
    .replace(/ and /g, " & ");
}

// ---------------------------------------------------------------------------
// Table columns
// ---------------------------------------------------------------------------

const columns = [
  {
    key: "category",
    header: "Category",
    render: (row: CategoryRow) => (
      <div>
        <strong>{row.category}</strong>
        {row.scheduleCLine && (
          <div
            style={{
              fontSize: 11,
              color: "var(--muted)",
              marginTop: 2,
            }}
          >
            Sch C: {formatScheduleC(row.scheduleCLine)}
          </div>
        )}
      </div>
    ),
  },
  {
    key: "acceptedMinor",
    header: "Accepted",
    align: "right" as const,
    render: (row: CategoryRow) => formatMoney(row.acceptedMinor),
  },
  {
    key: "pendingMinor",
    header: "Pending",
    align: "right" as const,
    render: (row: CategoryRow) => formatMoney(row.pendingMinor),
  },
  {
    key: "acceptedCount",
    header: "Accepted #",
    align: "right" as const,
    render: (row: CategoryRow) => row.acceptedCount,
  },
  {
    key: "pendingCount",
    header: "Pending #",
    align: "right" as const,
    render: (row: CategoryRow) => row.pendingCount,
  },
  {
    key: "action",
    header: "",
    align: "right" as const,
    render: (row: CategoryRow) => (
      <Link to="/review" search={{ q: row.category }}>
        <Button size="small">Open in review</Button>
      </Link>
    ),
  },
] as const;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

function BusinessExpensesPage() {
  const rows = Route.useLoaderData();

  const acceptedTotal = rows.reduce(
    (sum: number, r: CategoryRow) => sum + r.acceptedMinor,
    0,
  );
  const pendingTotal = rows.reduce(
    (sum: number, r: CategoryRow) => sum + r.pendingMinor,
    0,
  );
  const categoryCount = rows.length;

  if (rows.length === 0) {
    return (
      <Stack gap={18}>
        <Card style={{ padding: 20 }}>
          <div className="eyebrow">Business expenses</div>
          <h2 style={{ fontSize: 34, lineHeight: 1.05, marginBottom: 10 }}>
            Accepted vs pending by category
          </h2>
          <p style={{ maxWidth: 900, marginBottom: 0 }}>
            Once business claims are imported and evaluated, this page shows
            accepted and pending totals broken down by Schedule C category.
          </p>
        </Card>
        <EmptyState
          message="No business expense claims found."
          hint="Import data from the Sources page or load the seeded demo to see business expenses grouped by Schedule C category."
        />
      </Stack>
    );
  }

  return (
    <Stack gap={18}>
      {/* Header card */}
      <Card style={{ padding: 20 }}>
        <div className="eyebrow">Business expenses</div>
        <h2 style={{ fontSize: 34, lineHeight: 1.05, marginBottom: 10 }}>
          Accepted vs pending by category
        </h2>
        <p style={{ maxWidth: 900, marginBottom: 0 }}>
          Business deductions grouped by Schedule C line. Review pending items
          to increase your accepted total.
        </p>
      </Card>

      {/* 3-column metrics */}
      <Grid cols={3} gap={18}>
        <MetricBlock
          value={formatMoney(acceptedTotal)}
          label="Accepted deductible total"
        />
        <MetricBlock
          value={formatMoney(pendingTotal)}
          label="Pending / unresolved total"
        />
        <MetricBlock value={categoryCount} label="Categories represented" />
      </Grid>

      {/* Category table */}
      <DataTable<CategoryRow>
        columns={columns}
        rows={rows}
        rowKey={(row) => row.category}
      />
    </Stack>
  );
}
