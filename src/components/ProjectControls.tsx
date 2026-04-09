import { useCallback, useRef, useState } from "react";
import { Section, Stack, Button } from "~/ui";
import { ConfirmDialog } from "~/components/ConfirmDialog";
import { useToast } from "~/components/ToastProvider";
import { exportSnapshot, importSnapshot } from "~/server/snapshot";
import { seedDemo, resetBlank } from "~/server/demo";

type ConfirmTarget = "import" | "reset" | "reload" | null;

export function ProjectControls() {
  const { addToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  // -----------------------------------------------------------------------
  // Export
  // -----------------------------------------------------------------------
  const handleExport = useCallback(async () => {
    try {
      setBusy(true);
      const snapshot = await exportSnapshot();
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `deductor-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
      addToast("Snapshot exported successfully.", "good");
    } catch {
      addToast("Failed to export snapshot.", "bad");
    } finally {
      setBusy(false);
    }
  }, [addToast]);

  // -----------------------------------------------------------------------
  // Import — file selection then confirmation
  // -----------------------------------------------------------------------
  const handleFileSelected = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      setPendingFile(file);
      setConfirmTarget("import");
      // Reset the input so the same file can be re-selected
      e.target.value = "";
    },
    [],
  );

  const executeImport = useCallback(async () => {
    if (!pendingFile) return;
    try {
      setBusy(true);
      const text = await pendingFile.text();
      const parsed: unknown = JSON.parse(text);
      await importSnapshot({ data: parsed });
      addToast("Snapshot imported successfully.", "good");
      // Reload so the app picks up the new workspace state
      window.location.reload();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to import snapshot.";
      addToast(message, "bad");
    } finally {
      setBusy(false);
      setPendingFile(null);
      setConfirmTarget(null);
    }
  }, [pendingFile, addToast]);

  // -----------------------------------------------------------------------
  // Reset blank
  // -----------------------------------------------------------------------
  const executeReset = useCallback(async () => {
    try {
      setBusy(true);
      await resetBlank();
      addToast("Workspace reset to blank.", "good");
      window.location.reload();
    } catch {
      addToast("Failed to reset workspace.", "bad");
    } finally {
      setBusy(false);
      setConfirmTarget(null);
    }
  }, [addToast]);

  // -----------------------------------------------------------------------
  // Reload demo
  // -----------------------------------------------------------------------
  const executeReloadDemo = useCallback(async () => {
    try {
      setBusy(true);
      await seedDemo();
      addToast("Demo workspace loaded.", "good");
      window.location.reload();
    } catch {
      addToast("Failed to load demo workspace.", "bad");
    } finally {
      setBusy(false);
      setConfirmTarget(null);
    }
  }, [addToast]);

  // -----------------------------------------------------------------------
  // Confirm dialog orchestration
  // -----------------------------------------------------------------------
  const handleConfirm = useCallback(() => {
    if (confirmTarget === "import") {
      void executeImport();
    } else if (confirmTarget === "reset") {
      void executeReset();
    } else if (confirmTarget === "reload") {
      void executeReloadDemo();
    }
  }, [confirmTarget, executeImport, executeReset, executeReloadDemo]);

  const handleCancel = useCallback(() => {
    setConfirmTarget(null);
    setPendingFile(null);
  }, []);

  const confirmConfig: Record<
    Exclude<ConfirmTarget, null>,
    { title: string; message: string; confirmLabel: string; variant: "default" | "danger" }
  > = {
    import: {
      title: "Import project snapshot?",
      message:
        "This will replace your current workspace data with the contents of the imported file. This action cannot be undone.",
      confirmLabel: "Import",
      variant: "danger",
    },
    reset: {
      title: "Reset to blank workspace?",
      message:
        "This will permanently delete all current workspace data and start fresh. This action cannot be undone.",
      confirmLabel: "Reset",
      variant: "danger",
    },
    reload: {
      title: "Reload seeded demo?",
      message:
        "This will replace your current workspace data with the demo dataset. This action cannot be undone.",
      confirmLabel: "Reload demo",
      variant: "danger",
    },
  };

  const activeConfirm = confirmTarget ? confirmConfig[confirmTarget] : null;

  // -----------------------------------------------------------------------
  // Render
  // -----------------------------------------------------------------------
  return (
    <>
      <Section title="Project controls">
        <Stack gap={0}>
          <ControlRow
            label="Export current state JSON"
            description="Save exact workspace locally."
          >
            <Button size="small" disabled={busy} onClick={handleExport}>
              Export
            </Button>
          </ControlRow>

          <ControlRow
            label="Import project JSON"
            description="Replace current state with saved snapshot."
          >
            <Button
              size="small"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              Import
            </Button>
          </ControlRow>

          <ControlRow
            label="Reset to blank workspace"
            description="Deletes current state."
            danger
          >
            <Button
              size="small"
              variant="bad"
              disabled={busy}
              onClick={() => setConfirmTarget("reset")}
            >
              Reset blank
            </Button>
          </ControlRow>

          <ControlRow
            label="Reload seeded demo"
            description="Restores example workspace."
          >
            <Button
              size="small"
              disabled={busy}
              onClick={() => setConfirmTarget("reload")}
            >
              Reload demo
            </Button>
          </ControlRow>
        </Stack>
      </Section>

      {/* Hidden file input for import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        style={{ display: "none" }}
        onChange={handleFileSelected}
      />

      {/* Confirmation dialog */}
      <ConfirmDialog
        open={confirmTarget !== null}
        title={activeConfirm?.title ?? ""}
        message={activeConfirm?.message ?? ""}
        confirmLabel={activeConfirm?.confirmLabel}
        variant={activeConfirm?.variant}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// ControlRow — a single action row within the card
// ---------------------------------------------------------------------------

function ControlRow({
  label,
  description,
  danger = false,
  children,
}: Readonly<{
  label: string;
  description: string;
  danger?: boolean;
  children: React.ReactNode;
}>) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 16,
        padding: "12px 0",
        borderBottom: "1px solid var(--line)",
        ...(danger
          ? {
              borderLeft: "3px solid var(--bad)",
              paddingLeft: 12,
              marginLeft: -12,
            }
          : {}),
      }}
    >
      <div>
        <strong style={{ fontSize: 13 }}>{label}</strong>
        <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
          {description}
        </div>
      </div>
      {children}
    </div>
  );
}
