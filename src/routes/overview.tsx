import { createFileRoute, Link } from '@tanstack/react-router'
import { getOverviewSummary } from '~/server/overview'
import { formatMoney } from '~/lib/format'
import {
  Card,
  Grid,
  Stack,
  Note,
  Button,
  EmptyState,
  Divider,
} from '~/ui'

export const Route = createFileRoute("/overview")({
  loader: () => getOverviewSummary(),
  component: OverviewPage,
});

function OverviewPage() {
  const summary = Route.useLoaderData();

  return (
    <Stack gap={18}>
      {/* Hero */}
      <Card style={{ padding: 20 }}>
        <div className="eyebrow">Overview</div>
        <h2
          style={{
            fontSize: 34,
            lineHeight: 1.05,
            marginBottom: 10,
            fontFamily: 'var(--font-display)',
          }}
        >
          Rebuild deductions from evidence, not memory.
        </h2>
        <p style={{ maxWidth: 900, marginBottom: 12 }}>
          This local-first app helps you reconstruct deductions from Gmail
          receipts, uploaded documents, and structured data. Everything persists
          locally — no cloud, no backend dependency.
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link to="/review">
            <Button variant="primary">Open review inbox</Button>
          </Link>
          <Link to="/travel">
            <Button>Review trips</Button>
          </Link>
          <Link to="/exports">
            <Button>Download exports</Button>
          </Link>
        </div>
      </Card>

      {/* Asymmetric metric layout */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1.5fr 1fr',
          gridTemplateRows: 'auto auto',
          gap: 18,
        }}
      >
        {/* Primary metric — spans 2 rows */}
        <div
          style={{
            gridRow: '1 / 3',
            background: 'var(--accent-bg)',
            border: '4px solid var(--line)',
            borderRadius: 'var(--radius)',
            padding: 24,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            boxShadow: 'var(--shadow-lg)',
          }}
        >
          <div
            style={{
              fontSize: 52,
              fontWeight: 800,
              lineHeight: 1.05,
              fontFamily: 'var(--font-display)',
            }}
          >
            {formatMoney(summary.acceptedBusinessTotal)}
          </div>
          <div
            style={{
              fontSize: 12,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              color: 'var(--muted)',
              marginTop: 8,
            }}
          >
            Accepted business deductible total
          </div>
        </div>

        {/* Secondary metric — itemized total */}
        <div
          style={{
            background: 'var(--panel)',
            border: '4px solid var(--line)',
            borderRadius: 'var(--radius)',
            padding: 16,
            boxShadow: 'var(--shadow-md)',
          }}
        >
          <div
            style={{
              fontSize: 28,
              fontWeight: 700,
              lineHeight: 1.1,
              fontFamily: 'var(--mono)',
            }}
          >
            {formatMoney(summary.itemizedTotal)}
          </div>
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              color: 'var(--muted)',
              marginTop: 4,
            }}
          >
            Federal itemized candidates accepted
          </div>
        </div>

        {/* Secondary metrics — clusters + review % side by side */}
        <div style={{ display: 'flex', gap: 18 }}>
          <div
            style={{
              flex: 1,
              background: 'var(--panel)',
              border: '4px solid var(--line)',
              borderRadius: 'var(--radius)',
              padding: 16,
              boxShadow: 'var(--shadow-md)',
            }}
          >
            <div
              style={{
                fontSize: 28,
                fontWeight: 700,
                lineHeight: 1.1,
                fontFamily: 'var(--mono)',
              }}
            >
              {summary.duplicateClusterCount}
            </div>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: 'var(--muted)',
                marginTop: 4,
              }}
            >
              Duplicate clusters
            </div>
          </div>
          <div
            style={{
              flex: 1,
              background: 'var(--panel)',
              border: '4px solid var(--line)',
              borderRadius: 'var(--radius)',
              padding: 16,
              boxShadow: 'var(--shadow-md)',
            }}
          >
            <div
              style={{
                fontSize: 28,
                fontWeight: 700,
                lineHeight: 1.1,
                fontFamily: 'var(--mono)',
              }}
            >
              {summary.reviewCompletionPct}%
            </div>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                color: 'var(--muted)',
                marginTop: 4,
              }}
            >
              Review completion
            </div>
          </div>
        </div>
      </div>

      {/* 2-column grid: Next actions + Four lanes */}
      <Grid
        cols={2}
        gap={18}
        style={{ gridTemplateColumns: "1.2fr 0.8fr" }}
      >
        {/* Next actions */}
        <Card>
          <div className="eyebrow">Next actions</div>
          <h3 style={{ textTransform: "uppercase" }}>
            What still needs attention
          </h3>
          {/* TODO: Wire summary.nextActions to render action items with title, explanation, and action buttons.
              Each item should display claim title, muted explanation, and optional "Open trip" / "Open claim" buttons. */}
          {summary.nextActions.length > 0 ? (
            <Stack gap={0}>
              {summary.nextActions.map((action) => (
                <div
                  key={action.id}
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
                    <strong style={{ display: "block" }}>
                      {action.title}
                    </strong>
                    <div className="muted">{action.explanation}</div>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    {action.tripId && (
                      <Link to="/travel">
                        <Button variant="warn" size="small">
                          Open trip
                        </Button>
                      </Link>
                    )}
                    <Link to="/review">
                      <Button size="small">Open claim</Button>
                    </Link>
                  </div>
                </div>
              ))}
            </Stack>
          ) : (
            <EmptyState
              message="No unresolved tasks yet."
              hint="Import data from the Sources page or load the seeded demo to get started."
            />
          )}
        </Card>

        {/* Four lanes */}
        <Card>
          <div className="eyebrow">Key product framing</div>
          <h3 style={{ textTransform: "uppercase" }}>Four lanes, not one</h3>
          <Stack gap={8}>
            <Note>1. Schedule C business expenses</Note>
            <Note>2. Self-employed / travel fact gathering</Note>
            <Note>3. Federal itemized deduction screening</Note>
            <Note>4. NY / NYC local overlays</Note>
          </Stack>
          <Divider />
          <p className="muted" style={{ marginBottom: 0 }}>
            This app keeps those lanes separate so the review queue does not
            collapse everything into one vague "deductions" bucket.
          </p>
        </Card>
      </Grid>
    </Stack>
  );
}
