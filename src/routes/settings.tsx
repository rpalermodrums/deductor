import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { useState, useCallback } from "react";
import { Card, Grid, Stack, Button, EmptyState } from "~/ui";
import { getDefaultWorkspace } from "~/server/workspace";
import {
  getSettings,
  updateSettings,
  getRecentAuditEvents,
} from "~/server/settings";
import { ProjectControls } from "~/components/ProjectControls";
import type { Settings } from "~/services/settings";
import type { AuditEvent } from "~/services/audit";

const rootApi = getRouteApi("__root__");

export const Route = createFileRoute("/settings")({
  loader: async () => {
    const workspace = await getDefaultWorkspace();
    const [currentSettings, auditEvents] = await Promise.all([
      getSettings({ data: { workspaceId: workspace.id } }),
      getRecentAuditEvents({ data: { workspaceId: workspace.id } }),
    ]);
    return { settings: currentSettings, auditEvents };
  },
  component: SettingsPage,
});

// ---------------------------------------------------------------------------
// Toggle Row
// ---------------------------------------------------------------------------

interface ToggleRowProps {
  readonly label: string;
  readonly description: string;
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly isFirst?: boolean;
  readonly onToggle: () => void;
}

function ToggleRow({
  label,
  description,
  checked,
  disabled,
  isFirst,
  onToggle,
}: ToggleRowProps) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-start",
        gap: 12,
        padding: "12px 0",
        paddingTop: isFirst ? 0 : 12,
        borderTop: isFirst ? "none" : "1px solid var(--soft)",
      }}
    >
      <div style={{ flex: 1 }}>
        <strong style={{ display: "block" }}>{label}</strong>
        <div style={{ color: "var(--muted)", fontSize: 13 }}>{description}</div>
      </div>
      <Button
        variant={checked ? "good" : "default"}
        size="small"
        disabled={disabled}
        onClick={onToggle}
      >
        {checked ? "On" : "Off"}
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Audit Log
// ---------------------------------------------------------------------------

function AuditLog({
  events,
}: {
  readonly events: ReadonlyArray<AuditEvent>;
}) {
  if (events.length === 0) {
    return (
      <EmptyState
        message="No audit events yet."
        hint="Settings changes and key actions are logged here automatically."
      />
    );
  }

  return (
    <Stack gap={0}>
      {events.slice(0, 40).map((event, index) => (
        <div
          key={event.id}
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 12,
            padding: "12px 0",
            paddingTop: index === 0 ? 0 : 12,
            borderTop: index === 0 ? "none" : "1px solid var(--soft)",
          }}
        >
          <div style={{ flex: 1 }}>
            <strong style={{ display: "block", fontSize: 13 }}>
              {new Date(event.createdAt).toLocaleString()}
            </strong>
            <div style={{ color: "var(--muted)", fontSize: 13 }}>
              {event.action}
              {event.detail ? ` — ${formatDetail(event.detail)}` : ""}
            </div>
          </div>
        </div>
      ))}
    </Stack>
  );
}

function formatDetail(detail: string | null): string {
  if (!detail) return "";
  try {
    const parsed = JSON.parse(detail) as Record<string, unknown>;
    if (parsed.key && parsed.value !== undefined) {
      return `${String(parsed.key)} = ${String(parsed.value)}`;
    }
    return detail;
  } catch {
    return detail;
  }
}

// ---------------------------------------------------------------------------
// Settings Page
// ---------------------------------------------------------------------------

type SettingsKey =
  | "retainEmailBodies"
  | "retainEvidenceSnippets"
  | "localOnlyBanner";

function SettingsPage() {
  const { workspace } = rootApi.useLoaderData();
  const { settings: initialSettings, auditEvents: initialAuditEvents } =
    Route.useLoaderData();

  const [currentSettings, setCurrentSettings] =
    useState<Settings>(initialSettings);
  const [auditEvents, setAuditEvents] =
    useState<ReadonlyArray<AuditEvent>>(initialAuditEvents);
  const [pendingKey, setPendingKey] = useState<SettingsKey | null>(null);

  const handleToggle = useCallback(
    async (key: SettingsKey) => {
      setPendingKey(key);
      try {
        const newValue = !currentSettings[key];
        const updated = await updateSettings({
          data: {
            workspaceId: workspace.id,
            updates: { [key]: newValue },
          },
        });
        setCurrentSettings(updated);

        // Refresh audit events to show the new toggle event
        const freshEvents = await getRecentAuditEvents({
          data: { workspaceId: workspace.id },
        });
        setAuditEvents(freshEvents);
      } finally {
        setPendingKey(null);
      }
    },
    [currentSettings, workspace.id],
  );

  return (
    <div style={{ display: "grid", gap: 18 }}>
      {/* Header card */}
      <Card>
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.12em",
            color: "var(--muted)",
            marginBottom: 8,
          }}
        >
          Settings
        </div>
        <h2 style={{ fontSize: 34, margin: "0 0 10px 0", lineHeight: 1.05 }}>
          Local privacy + project controls
        </h2>
        <p style={{ lineHeight: 1.55, margin: 0, maxWidth: 700 }}>
          Everything runs locally on your machine. No data leaves your device
          unless you explicitly export it.
        </p>
      </Card>

      {/* Two-column grid */}
      <Grid cols={2} gap={18} style={{ gridTemplateColumns: "1.2fr 0.8fr" }}>
        {/* Privacy card */}
        <Card>
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.12em",
              color: "var(--muted)",
              marginBottom: 8,
            }}
          >
            Privacy
          </div>
          <Stack gap={0}>
            <ToggleRow
              label="Retain raw email bodies"
              description="Stored in local SQLite database only."
              checked={currentSettings.retainEmailBodies}
              disabled={pendingKey === "retainEmailBodies"}
              isFirst
              onToggle={() => handleToggle("retainEmailBodies")}
            />
            <ToggleRow
              label="Retain evidence snippets"
              description="Stored in local SQLite database only."
              checked={currentSettings.retainEvidenceSnippets}
              disabled={pendingKey === "retainEvidenceSnippets"}
              onToggle={() => handleToggle("retainEvidenceSnippets")}
            />
            <ToggleRow
              label="Local-only mode banner"
              description="Stored in local SQLite database only."
              checked={currentSettings.localOnlyBanner}
              disabled={pendingKey === "localOnlyBanner"}
              onToggle={() => handleToggle("localOnlyBanner")}
            />
          </Stack>
        </Card>

        {/* Project controls */}
        <ProjectControls />
      </Grid>

      {/* Audit log card */}
      <Card>
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.12em",
            color: "var(--muted)",
            marginBottom: 8,
          }}
        >
          Audit log
        </div>
        <AuditLog events={auditEvents} />
      </Card>
    </div>
  );
}
