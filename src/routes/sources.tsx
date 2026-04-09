import { createFileRoute, getRouteApi, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Card, Grid, Stack, Button, Divider, Dropzone, EmptyState, StatusDot } from "~/ui";
import { useToast } from "~/components/ToastProvider";
import { ConfirmDialog } from "~/components/ConfirmDialog";
import {
  listGmailAccounts,
  connectGmailAccount,
  disconnectGmailAccount,
} from "~/server/gmail-account";
import {
  uploadFile,
  listSourceDocuments,
  deleteSourceDocument,
} from "~/server/source-document";
import {
  getGoogleOAuthStatus,
  startGoogleOAuth,
} from "~/server/google-oauth";
import { startGmailSync } from "~/server/gmail-sync";
import { runDemoGmailImport } from "~/server/demo-import";
import type { GmailAccount } from "~/services/gmail-account";
import type { SourceDocument } from "~/services/source-document";

const rootApi = getRouteApi("__root__");

export const Route = createFileRoute("/sources")({
  validateSearch: (search: Record<string, unknown>) => ({
    oauthError: (search.oauthError as string) ?? "",
    oauthSuccess: (search.oauthSuccess as string) ?? "",
  }),
  loader: async () => {
    const workspace = await (await import("~/server/workspace")).getDefaultWorkspace();
    const [accounts, sourceDocuments, oauthStatus] = await Promise.all([
      listGmailAccounts({ data: { workspaceId: workspace.id } }),
      listSourceDocuments({ data: { workspaceId: workspace.id } }),
      getGoogleOAuthStatus(),
    ]);
    return { accounts, sourceDocuments, oauthAvailable: oauthStatus.available };
  },
  component: DataSourcesPage,
});

function DataSourcesPage() {
  const { workspace } = rootApi.useLoaderData();
  const {
    accounts: initialAccounts,
    sourceDocuments: initialDocs,
    oauthAvailable,
  } = Route.useLoaderData();
  const { oauthError, oauthSuccess } = Route.useSearch();
  const { addToast } = useToast();
  const navigate = useNavigate();

  // Show toast for OAuth result, then clear the search params
  useEffect(() => {
    if (oauthSuccess) {
      addToast(`Connected ${oauthSuccess} via Google OAuth`, "good");
      navigate({ to: "/sources", search: { oauthError: "", oauthSuccess: "" }, replace: true });
    } else if (oauthError) {
      addToast(`Google OAuth failed: ${oauthError}`, "bad");
      navigate({ to: "/sources", search: { oauthError: "", oauthSuccess: "" }, replace: true });
    }
  }, [oauthSuccess, oauthError, addToast, navigate]);

  return (
    <Stack gap={18}>
      {/* Header card */}
      <Card style={{ padding: 20 }}>
        <div className="eyebrow">Data sources</div>
        <h2 style={{ fontSize: 34, lineHeight: 1.05, marginBottom: 10 }}>
          Connect accounts and upload documents.
        </h2>
        <p style={{ maxWidth: 900, marginBottom: 0 }} className="muted">
          Link a Gmail account to scan for receipts and invoices, or upload
          documents directly. All data stays local on your machine.
        </p>
      </Card>

      {/* Two-column grid */}
      <Grid
        cols={2}
        gap={18}
        style={{ gridTemplateColumns: "1.2fr 0.8fr" }}
      >
        {/* Left: Gmail accounts */}
        <GmailAccountsSection
          workspaceId={workspace.id}
          initialAccounts={initialAccounts}
          oauthAvailable={oauthAvailable}
        />

        {/* Right: Uploads */}
        <UploadsSection
          workspaceId={workspace.id}
          initialDocuments={initialDocs}
        />
      </Grid>
    </Stack>
  );
}

// ---------------------------------------------------------------------------
// Uploads Section
// ---------------------------------------------------------------------------

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // Strip the data URL prefix (e.g. "data:application/pdf;base64,")
      const base64 = result.split(",")[1] ?? "";
      resolve(base64);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function UploadsSection({
  workspaceId,
  initialDocuments,
}: Readonly<{
  workspaceId: string;
  initialDocuments: SourceDocument[];
}>) {
  const { addToast } = useToast();
  const [documents, setDocuments] = useState<SourceDocument[]>(initialDocuments);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<SourceDocument | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadDocs = documents.filter((d) => d.kind === "upload");

  const handleFiles = useCallback(
    async (files: FileList | File[]) => {
      const fileArray = Array.from(files);
      if (fileArray.length === 0) return;

      setUploading(true);
      try {
        for (const file of fileArray) {
          const dataBase64 = await fileToBase64(file);
          const result = await uploadFile({
            data: {
              workspaceId,
              filename: file.name,
              label: file.name,
              mimeType: file.type || undefined,
              dataBase64,
            },
          });

          if (result.duplicate) {
            addToast(`"${file.name}" already uploaded (duplicate)`, "warn");
          } else {
            addToast(`Uploaded "${file.name}"`, "good");
          }

          // Add or skip based on duplication
          setDocuments((prev) => {
            const exists = prev.some((d) => d.id === result.document.id);
            return exists ? prev : [...prev, result.document];
          });
        }
      } catch {
        addToast("Upload failed", "bad");
      } finally {
        setUploading(false);
      }
    },
    [workspaceId, addToast],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setDragOver(false);
      if (e.dataTransfer.files.length > 0) {
        handleFiles(e.dataTransfer.files);
      }
    },
    [handleFiles],
  );

  const handleDragOver = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
  }, []);

  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) {
        handleFiles(e.target.files);
      }
      // Reset so the same file can be selected again
      e.target.value = "";
    },
    [handleFiles],
  );

  const handleDelete = useCallback(async () => {
    if (!confirmDelete) return;
    const doc = confirmDelete;
    setConfirmDelete(null);

    try {
      await deleteSourceDocument({ data: { id: doc.id, workspaceId } });
      setDocuments((prev) => prev.filter((d) => d.id !== doc.id));
      addToast(`Deleted "${doc.filename}"`, "good");
    } catch {
      addToast("Failed to delete document", "bad");
    }
  }, [confirmDelete, workspaceId, addToast]);

  return (
    <Card>
      <div className="eyebrow">Uploads</div>
      <h3 style={{ textTransform: "uppercase", margin: "4px 0 12px" }}>
        Statements, booking exports, screenshots
      </h3>

      {/* Dropzone */}
      <Dropzone
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onClick={() => fileInputRef.current?.click()}
        style={
          dragOver
            ? {
                borderColor: "var(--ink)",
                background: "var(--panel-3, var(--panel-2))",
              }
            : undefined
        }
      >
        <div>
          <div
            style={{
              fontSize: 13,
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              marginBottom: 4,
            }}
          >
            {uploading
              ? "Uploading..."
              : "Drop PDFs, CSVs, screenshots, receipts, or statements here"}
          </div>
          <div style={{ fontSize: 12, color: "var(--muted)", marginBottom: 12 }}>
            Filename matching drives the demo parser. Try names like
            amex_statement.pdf, airbnb_bookings.pdf, or apple_receipt.pdf.
          </div>
          <Button
            variant="primary"
            size="small"
            disabled={uploading}
            onClick={(e) => {
              e.stopPropagation();
              fileInputRef.current?.click();
            }}
          >
            Choose files
          </Button>
        </div>
      </Dropzone>

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        aria-label="Upload documents"
        style={{ display: "none" }}
        onChange={handleFileInputChange}
      />

      <Divider />

      {/* Source document list */}
      {uploadDocs.length > 0 ? (
        <Stack gap={0}>
          {uploadDocs.map((doc) => (
            <SourceDocRow
              key={doc.id}
              document={doc}
              onDelete={() => setConfirmDelete(doc)}
            />
          ))}
        </Stack>
      ) : (
        <EmptyState
          message="No documents uploaded yet"
          hint="Drag files into the area above, or click to browse. PDFs, CSVs, and images are supported."
        />
      )}

      {/* Confirm delete dialog */}
      <ConfirmDialog
        open={confirmDelete !== null}
        title="Delete document?"
        message={
          confirmDelete
            ? `This will permanently delete "${confirmDelete.filename}".`
            : ""
        }
        confirmLabel="Delete"
        variant="danger"
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Source Document Row
// ---------------------------------------------------------------------------

function SourceDocRow({
  document,
  onDelete,
}: Readonly<{
  document: SourceDocument;
  onDelete: () => void;
}>) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 12,
        padding: "12px 0",
        borderTop: "1px solid var(--soft)",
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ display: "block" }}>{document.filename}</strong>
        <div
          className="muted"
          style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 6 }}
        >
          <StatusDot
            variant={document.imported ? "good" : "default"}
            size={8}
          />
          <span>
            {document.kind} &middot; {document.filename}
            {document.imported ? " \u00b7 imported" : " \u00b7 not imported yet"}
          </span>
        </div>
      </div>
      <Button size="small" variant="bad" onClick={onDelete}>
        Delete
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Gmail Accounts Section
// ---------------------------------------------------------------------------

function GmailAccountsSection({
  workspaceId,
  initialAccounts,
  oauthAvailable,
}: Readonly<{
  workspaceId: string;
  initialAccounts: GmailAccount[];
  oauthAvailable: boolean;
}>) {
  const { addToast } = useToast();
  const [accounts, setAccounts] = useState<GmailAccount[]>(initialAccounts);
  const [emailInput, setEmailInput] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [syncingAccountId, setSyncingAccountId] = useState<string | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState<GmailAccount | null>(null);

  /** Initiate the real Google OAuth flow — redirects to Google's consent screen. */
  const handleOAuthConnect = useCallback(async () => {
    setConnecting(true);
    try {
      const { authUrl } = await startGoogleOAuth();
      window.location.href = authUrl;
    } catch {
      addToast("Failed to start Google OAuth", "bad");
      setConnecting(false);
    }
  }, [addToast]);

  /** Demo / manual connect flow — creates a local DB record directly. */
  const handleDemoConnect = useCallback(async () => {
    const trimmed = emailInput.trim();
    if (!trimmed) {
      addToast("Please enter an email address", "bad");
      return;
    }

    // Basic email validation
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      addToast("Please enter a valid email address", "bad");
      return;
    }

    // Check if already connected
    const existing = accounts.find(
      (a) => a.email === trimmed && a.status === "connected",
    );
    if (existing) {
      addToast("This account is already connected", "warn");
      return;
    }

    setConnecting(true);
    try {
      const account = await connectGmailAccount({
        data: { workspaceId, email: trimmed },
      });
      setAccounts((prev) => {
        // Replace if reconnecting a disconnected account, otherwise append
        const idx = prev.findIndex((a) => a.id === account.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = account;
          return next;
        }
        return [...prev, account];
      });
      setEmailInput("");
      addToast(`Connected ${trimmed}`, "good");
    } catch {
      addToast("Failed to connect account", "bad");
    } finally {
      setConnecting(false);
    }
  }, [emailInput, workspaceId, accounts, addToast]);

  const handleDisconnect = useCallback(async () => {
    if (!confirmDisconnect) return;
    const account = confirmDisconnect;
    setConfirmDisconnect(null);

    try {
      await disconnectGmailAccount({
        data: { id: account.id, workspaceId },
      });
      setAccounts((prev) =>
        prev.map((a) =>
          a.id === account.id
            ? {
                ...a,
                status: "disconnected",
                encryptedAccessToken: null,
                encryptedRefreshToken: null,
                tokenExpiry: null,
              }
            : a,
        ),
      );
      addToast(`Disconnected ${account.email}`, "good");
    } catch {
      addToast("Failed to disconnect account", "bad");
    }
  }, [confirmDisconnect, workspaceId, addToast]);

  const handleImport = useCallback(
    async (account: GmailAccount) => {
      setSyncingAccountId(account.id);
      try {
        if (oauthAvailable) {
          // Real Gmail mode — start a sync job via the Gmail API
          const { jobId } = await startGmailSync({
            data: { accountId: account.id, workspaceId },
          });
          addToast("Gmail sync started — check the Imports page for progress", "good");
          // Mark syncing state; the job runs asynchronously on the server
          setAccounts((prev) =>
            prev.map((a) =>
              a.id === account.id
                ? { ...a, imported: true, lastSync: new Date().toISOString() }
                : a,
            ),
          );
          void jobId; // jobId available for future polling (GML-06)
        } else {
          // Demo mode — seed claims from the demo adapter
          const result = await runDemoGmailImport({
            data: { accountId: account.id, workspaceId, email: account.email },
          });
          const { claimsCreated, tripsCreated } = result;
          if (claimsCreated === 0 && tripsCreated === 0) {
            addToast(
              `No demo data found for ${account.email}. Try demo@gmail.com or user@example.com.`,
              "warn",
            );
          } else {
            addToast(
              `Imported ${claimsCreated} claim${claimsCreated !== 1 ? "s" : ""} and ${tripsCreated} trip${tripsCreated !== 1 ? "s" : ""} from ${account.email}`,
              "good",
            );
          }
          setAccounts((prev) =>
            prev.map((a) =>
              a.id === account.id
                ? { ...a, imported: true, lastSync: new Date().toISOString() }
                : a,
            ),
          );
        }
      } catch {
        addToast("Import failed", "bad");
      } finally {
        setSyncingAccountId(null);
      }
    },
    [oauthAvailable, workspaceId, addToast],
  );

  const connectedAccounts = accounts.filter((a) => a.status === "connected");
  const disconnectedAccounts = accounts.filter((a) => a.status === "disconnected");

  return (
    <Card>
      <div className="eyebrow">Gmail accounts</div>
      <h3 style={{ textTransform: "uppercase", margin: "4px 0 12px" }}>
        One account at a time
      </h3>

      {/* Account list */}
      {accounts.length > 0 ? (
        <Stack gap={0}>
          {connectedAccounts.map((account) => (
            <AccountRow
              key={account.id}
              account={account}
              syncing={syncingAccountId === account.id}
              onImport={() => handleImport(account)}
              onDisconnect={() => setConfirmDisconnect(account)}
            />
          ))}
          {disconnectedAccounts.map((account) => (
            <AccountRow
              key={account.id}
              account={account}
              syncing={false}
              onImport={() => handleImport(account)}
              onDisconnect={() => setConfirmDisconnect(account)}
            />
          ))}
        </Stack>
      ) : (
        <EmptyState
          message="No Gmail accounts connected yet"
          hint="Enter an email address below to connect a Gmail account and import receipts."
        />
      )}

      <Divider />

      {/* Connect toolbar */}
      {oauthAvailable ? (
        <div
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
          }}
        >
          <Button
            variant="primary"
            onClick={handleOAuthConnect}
            disabled={connecting}
          >
            {connecting ? "Redirecting..." : "Connect with Google"}
          </Button>
          <span className="muted" style={{ fontSize: 12 }}>
            Opens Google sign-in to grant read-only Gmail access
          </span>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div
            style={{
              display: "flex",
              gap: 8,
              alignItems: "center",
              fontSize: 12,
              color: "var(--muted)",
            }}
          >
            <span
              style={{
                display: "inline-block",
                background: "var(--warn)",
                color: "var(--warn-ink)",
                border: "2px solid var(--line)",
                padding: "2px 6px",
                fontSize: 11,
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.08em",
              }}
            >
              Demo mode
            </span>
            <span>
              Google OAuth not configured. Enter any email to simulate a connected account.
            </span>
          </div>
          <div
            style={{
              display: "flex",
              gap: 10,
              alignItems: "center",
            }}
          >
            <input
              type="text"
              placeholder="name@gmail.com"
              aria-label="Gmail address"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleDemoConnect();
              }}
              style={{ flex: 1 }}
            />
            <Button
              variant="default"
              onClick={handleDemoConnect}
              disabled={connecting}
            >
              {connecting ? "Connecting..." : "+ Connect Gmail account"}
            </Button>
          </div>
        </div>
      )}

      {/* Confirm disconnect dialog */}
      <ConfirmDialog
        open={confirmDisconnect !== null}
        title="Disconnect Gmail account?"
        message={
          confirmDisconnect
            ? `This will disconnect ${confirmDisconnect.email} and remove any stored authentication tokens. You can reconnect it later.`
            : ""
        }
        confirmLabel="Disconnect"
        variant="danger"
        onConfirm={handleDisconnect}
        onCancel={() => setConfirmDisconnect(null)}
      />
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Account Row
// ---------------------------------------------------------------------------

function formatLastSync(lastSync: string | null): string {
  if (!lastSync) return "never";
  try {
    const date = new Date(lastSync);
    return date.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return lastSync;
  }
}

function AccountRow({
  account,
  syncing,
  onImport,
  onDisconnect,
}: Readonly<{
  account: GmailAccount;
  syncing: boolean;
  onImport: () => void;
  onDisconnect: () => void;
}>) {
  const isConnected = account.status === "connected";
  const hasTokens = !!(account.encryptedAccessToken);
  const importLabel = account.imported ? "Re-sync" : "Import";

  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 12,
        padding: "12px 0",
        borderTop: "1px solid var(--soft)",
        opacity: isConnected ? 1 : 0.6,
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <strong style={{ display: "block" }}>{account.email}</strong>
        <div className="muted" style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <StatusDot
            variant={isConnected ? "good" : "default"}
            size={8}
          />
          <span>
            {isConnected ? "Connected" : "Disconnected"}
            {hasTokens ? " (OAuth)" : ""}
            {" \u00b7 "}
            Last sync: {formatLastSync(account.lastSync)}
            {account.imported ? " \u00b7 Imported" : ""}
          </span>
        </div>
      </div>
      {isConnected && (
        <div style={{ display: "flex", gap: 6 }}>
          <Button
            size="small"
            variant="primary"
            onClick={onImport}
            disabled={syncing}
          >
            {syncing ? "Syncing..." : importLabel}
          </Button>
          <Button
            size="small"
            variant="default"
            onClick={onDisconnect}
            disabled={syncing}
          >
            Disconnect
          </Button>
        </div>
      )}
    </div>
  );
}
