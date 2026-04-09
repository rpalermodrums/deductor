import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  Badge,
  Button,
  Card,
  Chip,
  DataTable,
  Divider,
  Drawer,
  Dropzone,
  EmptyState,
  Field,
  FormGrid,
  Grid,
  Kbd,
  MetricBlock,
  Note,
  ProgressBar,
  Section,
  SegmentedControl,
  Stack,
  StatusDot,
  Toast,
} from "~/ui";

export const Route = createFileRoute("/preview")({
  component: Preview,
});

function Preview() {
  const [segment, setSegment] = useState<"all" | "open" | "closed">("all");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);

  const tableColumns = [
    { key: "id", header: "ID" },
    { key: "vendor", header: "Vendor" },
    { key: "amount", header: "Amount", align: "right" as const },
    {
      key: "status",
      header: "Status",
      render: (row: { status: string }) => (
        <Chip variant={row.status === "Valid" ? "good" : "bad"}>
          {row.status}
        </Chip>
      ),
    },
  ] as const;

  const tableRows = [
    { id: "001", vendor: "Acme Corp", amount: "$1,250.00", status: "Valid" },
    { id: "002", vendor: "Globex Inc", amount: "$890.50", status: "Invalid" },
    { id: "003", vendor: "Initech", amount: "$2,100.00", status: "Valid" },
  ];

  return (
    <div style={{ maxWidth: 960, margin: "0 auto", padding: "32px 20px" }}>
      <h1>UI Primitives Preview</h1>
      <p className="muted">
        Visual testing page for the brutalist design system.
      </p>

      <Divider spacing={24} />

      {/* ── Buttons ── */}
      <SectionTitle>Buttons</SectionTitle>
      <Stack gap={12}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <Button>Default</Button>
          <Button variant="primary">Primary</Button>
          <Button variant="good">Good</Button>
          <Button variant="warn">Warn</Button>
          <Button variant="bad">Bad</Button>
          <Button variant="ghost">Ghost</Button>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <Button size="small">Small</Button>
          <Button size="small" variant="primary">
            Small Primary
          </Button>
        </div>
        <Button full>Full Width Button</Button>
      </Stack>

      <Divider spacing={24} />

      {/* ── Chips & Badges ── */}
      <SectionTitle>Chips &amp; Badges</SectionTitle>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <Chip>Default</Chip>
        <Chip variant="good">Good</Chip>
        <Chip variant="warn">Warn</Chip>
        <Chip variant="bad">Bad</Chip>
        <Chip variant="info">Info</Chip>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
        <Badge>Default</Badge>
        <Badge variant="good">Approved</Badge>
        <Badge variant="warn">Pending</Badge>
        <Badge variant="bad">Rejected</Badge>
        <Badge variant="info">New</Badge>
      </div>

      <Divider spacing={24} />

      {/* ── Status Dots ── */}
      <SectionTitle>Status Dots</SectionTitle>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <StatusDot /> <span className="muted tiny">Default</span>
        <StatusDot variant="good" /> <span className="muted tiny">Good</span>
        <StatusDot variant="warn" /> <span className="muted tiny">Warn</span>
        <StatusDot variant="bad" /> <span className="muted tiny">Bad</span>
        <StatusDot variant="info" /> <span className="muted tiny">Info</span>
      </div>

      <Divider spacing={24} />

      {/* ── Segmented Control ── */}
      <SectionTitle>Segmented Control</SectionTitle>
      <SegmentedControl
        options={["all", "open", "closed"] as const}
        value={segment}
        onChange={setSegment}
        labels={{ all: "All", open: "Open", closed: "Closed" }}
      />
      <p className="muted tiny" style={{ marginTop: 8 }}>
        Selected: {segment}
      </p>

      <Divider spacing={24} />

      {/* ── Cards & Sections ── */}
      <SectionTitle>Card &amp; Section</SectionTitle>
      <Grid cols={2} gap={16}>
        <Card>
          <h4>Card Title</h4>
          <p>This is a basic card with 4px border and 16px padding.</p>
        </Card>
        <Section title="Section Title">
          <p>Sections are like cards but for content grouping with a title.</p>
        </Section>
      </Grid>

      <Divider spacing={24} />

      {/* ── Metric Blocks ── */}
      <SectionTitle>Metric Blocks</SectionTitle>
      <Grid cols={4} gap={16}>
        <MetricBlock value="$47.2K" label="Total Deductions" />
        <MetricBlock value="128" label="Open Items" />
        <MetricBlock value="94%" label="Match Rate" />
        <MetricBlock value="12" label="Vendors" />
      </Grid>

      <Divider spacing={24} />

      {/* ── Progress Bars ── */}
      <SectionTitle>Progress Bars</SectionTitle>
      <Stack gap={12}>
        <ProgressBar value={75} label="Processing" />
        <ProgressBar value={42} label="Validation" />
        <ProgressBar value={100} label="Complete" />
      </Stack>

      <Divider spacing={24} />

      {/* ── Notes ── */}
      <SectionTitle>Notes / Callouts</SectionTitle>
      <Stack gap={12}>
        <Note>This is a default note for general information.</Note>
        <Note variant="good">Success! All deductions have been matched.</Note>
        <Note variant="warn">Warning: 3 items require manual review.</Note>
        <Note variant="bad">Error: Import failed for 2 files.</Note>
        <Note variant="info">Tip: Use keyboard shortcuts to speed up review.</Note>
      </Stack>

      <Divider spacing={24} />

      {/* ── Data Table ── */}
      <SectionTitle>Data Table</SectionTitle>
      <DataTable
        columns={tableColumns}
        rows={tableRows}
        rowKey={(row) => row.id}
      />

      <Divider spacing={24} />

      {/* ── Form Elements ── */}
      <SectionTitle>Form Elements</SectionTitle>
      <Card>
        <FormGrid>
          <Field label="Vendor Name" htmlFor="vendor">
            <input id="vendor" type="text" placeholder="Enter vendor name" />
          </Field>
          <Field label="Amount" htmlFor="amount">
            <input id="amount" type="text" placeholder="$0.00" />
          </Field>
          <Field label="Category" htmlFor="category">
            <select id="category">
              <option value="">Select category</option>
              <option value="trade">Trade Spend</option>
              <option value="promo">Promo</option>
              <option value="freight">Freight</option>
            </select>
          </Field>
          <Field label="Notes" htmlFor="notes">
            <textarea id="notes" placeholder="Optional notes..." />
          </Field>
        </FormGrid>
      </Card>

      <Divider spacing={24} />

      {/* ── Dropzone ── */}
      <SectionTitle>Dropzone</SectionTitle>
      <Dropzone />

      <Divider spacing={24} />

      {/* ── Empty State ── */}
      <SectionTitle>Empty State</SectionTitle>
      <EmptyState message="No deductions found" />

      <Divider spacing={24} />

      {/* ── Keyboard Shortcuts ── */}
      <SectionTitle>Keyboard Shortcuts</SectionTitle>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <Kbd>Ctrl</Kbd> + <Kbd>K</Kbd>{" "}
        <span className="muted tiny" style={{ marginLeft: 8 }}>
          Command palette
        </span>
      </div>
      <div
        style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}
      >
        <Kbd>Esc</Kbd>{" "}
        <span className="muted tiny" style={{ marginLeft: 8 }}>
          Close drawer
        </span>
      </div>

      <Divider spacing={24} />

      {/* ── Drawer & Toast triggers ── */}
      <SectionTitle>Overlay Components</SectionTitle>
      <div style={{ display: "flex", gap: 8 }}>
        <Button onClick={() => setDrawerOpen(true)}>Open Drawer</Button>
        <Button
          variant="good"
          onClick={() => {
            setToastVisible(true);
            setTimeout(() => setToastVisible(false), 3000);
          }}
        >
          Show Toast
        </Button>
      </div>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Drawer Title"
      >
        <Stack gap={12}>
          <p>This is a right-sliding drawer panel.</p>
          <p>
            Max width 560px with a 4px left border. Press <Kbd>Esc</Kbd> or
            click the backdrop to close.
          </p>
          <Note variant="info">Drawers are used for detail views and forms.</Note>
          <Field label="Example Field" htmlFor="drawer-field">
            <input id="drawer-field" type="text" placeholder="Type here..." />
          </Field>
          <Button variant="primary" full>
            Save
          </Button>
        </Stack>
      </Drawer>

      <Toast variant="good" visible={toastVisible}>
        Deduction matched successfully!
      </Toast>

      <div style={{ height: 60 }} />
    </div>
  );
}

function SectionTitle({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <h2 style={{ fontSize: 17, marginBottom: 12, marginTop: 8 }}>
      {children}
    </h2>
  );
}
