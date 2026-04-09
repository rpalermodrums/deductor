import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import {
  Card,
  Grid,
  Stack,
  MetricBlock,
  Button,
  DataTable,
  EmptyState,
  Field,
  Drawer,
} from "~/ui";
import { useToast } from "~/components/ToastProvider";
import { getItemizedSummary, addManualItemizedClaim } from "~/server/itemized";
import { formatMoney } from "~/lib/format";
import { ITEMIZED_CATEGORIES } from "~/lib/categories";
import {
  TAX_CONSTANTS,
  type FilingStatus,
  type NYFilingStatus,
} from "~/lib/tax-constants";
import type { ItemizedCategoryRow } from "~/services/itemized-summary";

export const Route = createFileRoute("/itemized")({
  loader: () => getItemizedSummary(),
  component: PersonalItemizedPage,
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getFederalStandardMinor(filingStatus: string): number {
  const key = filingStatus as FilingStatus;
  const dollars =
    TAX_CONSTANTS.federal.standardDeduction[key] ??
    TAX_CONSTANTS.federal.standardDeduction.single;
  return dollars * 100;
}

function getNYStandardMinor(filingStatus: string): number {
  const key = filingStatus as NYFilingStatus;
  const dollars =
    TAX_CONSTANTS.ny.standardDeduction[key] ??
    TAX_CONSTANTS.ny.standardDeduction.single;
  return dollars * 100;
}

// ---------------------------------------------------------------------------
// Manual add form state
// ---------------------------------------------------------------------------

type ManualClaimForm = {
  readonly title: string;
  readonly amount: string;
  readonly category: string;
  readonly date: string;
};

const EMPTY_FORM: ManualClaimForm = {
  title: "",
  amount: "",
  category: ITEMIZED_CATEGORIES[0],
  date: new Date().toISOString().slice(0, 10),
};

// ---------------------------------------------------------------------------
// Table columns
// ---------------------------------------------------------------------------

const TABLE_COLUMNS = [
  {
    key: "category",
    header: "Category",
    render: (row: ItemizedCategoryRow) => row.category,
  },
  {
    key: "acceptedMinor",
    header: "Accepted",
    align: "right" as const,
    render: (row: ItemizedCategoryRow) => formatMoney(row.acceptedMinor),
  },
  {
    key: "pendingMinor",
    header: "Pending",
    align: "right" as const,
    render: (row: ItemizedCategoryRow) => formatMoney(row.pendingMinor),
  },
  {
    key: "count",
    header: "Count",
    align: "right" as const,
    render: (row: ItemizedCategoryRow) => row.count,
  },
] as const;

// ---------------------------------------------------------------------------
// Page component
// ---------------------------------------------------------------------------

function PersonalItemizedPage() {
  const loaderData = Route.useLoaderData();
  const [summary, setSummary] = useState(loaderData.summary);
  const { filingStatus } = loaderData;
  const { addToast } = useToast();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState<ManualClaimForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const federalBaselineMinor = getFederalStandardMinor(filingStatus);
  const nyBaselineMinor = getNYStandardMinor(filingStatus);

  const handleOpenDrawer = useCallback(() => {
    setForm(EMPTY_FORM);
    setDrawerOpen(true);
  }, []);

  const handleCloseDrawer = useCallback(() => {
    setDrawerOpen(false);
  }, []);

  const handleFieldChange = useCallback(
    (field: keyof ManualClaimForm, value: string) => {
      setForm((prev) => ({ ...prev, [field]: value }));
    },
    [],
  );

  const handleSubmit = useCallback(async () => {
    const trimmedTitle = form.title.trim();
    if (!trimmedTitle) {
      addToast("Title is required", "bad");
      return;
    }

    const dollars = parseFloat(form.amount);
    if (Number.isNaN(dollars) || dollars <= 0) {
      addToast("Enter a valid amount greater than zero", "bad");
      return;
    }

    if (!form.date) {
      addToast("Date is required", "bad");
      return;
    }

    const amountMinor = Math.round(dollars * 100);

    setSaving(true);
    try {
      await addManualItemizedClaim({
        data: {
          title: trimmedTitle,
          amountMinor,
          category: form.category,
          date: form.date,
        },
      });
      addToast("Itemized claim added", "good");
      setDrawerOpen(false);
      setForm(EMPTY_FORM);

      // Refresh summary data
      const refreshed = await getItemizedSummary();
      setSummary(refreshed.summary);
    } catch {
      addToast("Failed to add claim", "bad");
    } finally {
      setSaving(false);
    }
  }, [form, addToast]);

  const hasData = summary.totalCount > 0;

  return (
    <Stack gap={18}>
      {/* Header card */}
      <Card style={{ padding: 20 }}>
        <div className="eyebrow">Personal itemized</div>
        <h2 style={{ fontSize: 34, lineHeight: 1.05, marginBottom: 10 }}>
          Separate screen, separate decision.
        </h2>
        <p className="muted" style={{ maxWidth: 900, marginBottom: 0 }}>
          Itemized deductions (Schedule A) are tracked here, apart from business
          expenses. The standard deduction baselines below help you judge whether
          itemizing is worth pursuing for federal or New York purposes.
        </p>
      </Card>

      {/* 4-column metrics */}
      <Grid cols={4} gap={18}>
        <MetricBlock
          value={formatMoney(summary.acceptedTotalMinor)}
          label="Accepted itemized total"
        />
        <MetricBlock
          value={formatMoney(federalBaselineMinor)}
          label="Federal standard baseline"
        />
        <MetricBlock
          value={formatMoney(nyBaselineMinor)}
          label="NY standard baseline"
        />
        <div
          style={{
            background: "var(--panel)",
            border: "4px solid var(--line)",
            borderRadius: "var(--radius)",
            padding: 16,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
          }}
        >
          <div style={{ fontSize: 34, fontWeight: 700, lineHeight: 1.1 }}>+</div>
          <Button variant="primary" size="small" onClick={handleOpenDrawer}>
            Add itemized claim
          </Button>
        </div>
      </Grid>

      {/* Table or empty state */}
      {hasData ? (
        <Card style={{ padding: 0, overflow: "hidden" }}>
          <DataTable
            columns={TABLE_COLUMNS}
            rows={summary.rows}
            rowKey={(row) => row.category}
          />
        </Card>
      ) : (
        <EmptyState
          message="No itemized claims yet."
          hint="Use the + button above to manually add an itemized deduction such as charitable donations or medical expenses."
        />
      )}

      {/* Manual add drawer */}
      <Drawer
        open={drawerOpen}
        onClose={handleCloseDrawer}
        title="Add itemized claim"
      >
        <Stack gap={16}>
          <Field label="Title" htmlFor="manual-title">
            <input
              id="manual-title"
              type="text"
              placeholder="e.g., Habitat for Humanity donation"
              value={form.title}
              onChange={(e) => handleFieldChange("title", e.target.value)}
            />
          </Field>

          <Field label="Amount (dollars)" htmlFor="manual-amount">
            <input
              id="manual-amount"
              type="number"
              min="0.01"
              step="0.01"
              placeholder="0.00"
              value={form.amount}
              onChange={(e) => handleFieldChange("amount", e.target.value)}
            />
          </Field>

          <Field label="Category" htmlFor="manual-category">
            <select
              id="manual-category"
              value={form.category}
              onChange={(e) => handleFieldChange("category", e.target.value)}
            >
              {ITEMIZED_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Date" htmlFor="manual-date">
            <input
              id="manual-date"
              type="date"
              value={form.date}
              onChange={(e) => handleFieldChange("date", e.target.value)}
            />
          </Field>

          <div
            style={{
              display: "flex",
              gap: 8,
              justifyContent: "flex-end",
              marginTop: 8,
            }}
          >
            <Button variant="ghost" onClick={handleCloseDrawer}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleSubmit}
              disabled={saving}
            >
              {saving ? "Saving..." : "Add claim"}
            </Button>
          </div>
        </Stack>
      </Drawer>
    </Stack>
  );
}
