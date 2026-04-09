import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useRouter } from "@tanstack/react-router";
import { Drawer } from "~/ui/Drawer";
import { Chip, Button, Field, FormGrid, Stack } from "~/ui";
import { useToast } from "~/components/ToastProvider";
import { ConfirmDialog } from "~/components/ConfirmDialog";
import { formatMoney, formatDate } from "~/lib/format";
import { ALL_CATEGORIES } from "~/lib/categories";
import { getClaimDetail, updateClaimFields, acceptClaim, rejectClaim, splitClaim, mergeSelectedClaims } from "~/server/claim";
import { resolveCluster, dismissCluster } from "~/server/duplicate-cluster";
import type { Claim } from "~/services/claim";
import type { ClaimEvaluation } from "~/services/evaluation";
import type { Evidence } from "~/services/evidence";
import type { Trip } from "~/services/trip";
import type { ClusterWithMembers } from "~/services/duplicate-cluster";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

type ClaimDrawerProps = {
  readonly claimId: string | null;
  readonly onClose: () => void;
  readonly onClaimUpdated: () => void;
  readonly clusters?: readonly ClusterWithMembers[];
};

// ---------------------------------------------------------------------------
// Detail data shape (returned by getClaimDetail)
// ---------------------------------------------------------------------------

type ClaimDetail = {
  readonly claim: Claim;
  readonly evaluation: ClaimEvaluation;
  readonly evidence: readonly Evidence[];
  readonly trip: Trip | null;
};

// ---------------------------------------------------------------------------
// Editable field state
// ---------------------------------------------------------------------------

type EditableFields = {
  readonly finalCategory: string;
  readonly status: string;
  readonly client: string;
  readonly businessPurpose: string;
  readonly businessUsePercent: number;
  readonly notes: string;
};

function fieldsFromClaim(claim: Claim): EditableFields {
  return {
    finalCategory: claim.finalCategory || claim.suggestedCategory || "",
    status: claim.status || "unreviewed",
    client: claim.client || "",
    businessPurpose: claim.businessPurpose || "",
    businessUsePercent: claim.businessUsePercent ?? 100,
    notes: claim.notes || "",
  };
}

// ---------------------------------------------------------------------------
// Split entry type
// ---------------------------------------------------------------------------

type SplitEntry = {
  readonly title: string;
  readonly amountDollars: string;
  readonly category: string;
};

function createEmptySplitEntry(category: string): SplitEntry {
  return { title: "", amountDollars: "", category };
}

// ---------------------------------------------------------------------------
// Chip helpers
// ---------------------------------------------------------------------------

function statusChipVariant(status: string): "good" | "bad" | "warn" {
  if (status === "accepted") return "good";
  if (status === "rejected") return "bad";
  return "warn";
}

function ruleChipVariant(ruleStatus: string): "good" | "bad" | "warn" {
  if (ruleStatus === "allow") return "good";
  if (ruleStatus === "blocked") return "bad";
  return "warn";
}

function confidenceChipVariant(confidence: string): "good" | "warn" | "bad" {
  if (confidence === "high") return "good";
  if (confidence === "low") return "bad";
  return "warn";
}

// ---------------------------------------------------------------------------
// Debounce hook
// ---------------------------------------------------------------------------

const DEBOUNCE_MS = 600;

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function ClaimDrawer({ claimId, onClose, onClaimUpdated, clusters }: ClaimDrawerProps) {
  const { addToast } = useToast();
  const router = useRouter();

  const [detail, setDetail] = useState<ClaimDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [fields, setFields] = useState<EditableFields | null>(null);
  const [showSplitForm, setShowSplitForm] = useState(false);
  const [splitEntries, setSplitEntries] = useState<readonly SplitEntry[]>([]);
  const [splitting, setSplitting] = useState(false);
  const [confirmClusterMerge, setConfirmClusterMerge] = useState<string | null>(null);
  const [confirmClusterDismiss, setConfirmClusterDismiss] = useState<string | null>(null);

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSavedRef = useRef<string>("");

  // Find the cluster this claim belongs to (if any)
  const clusterInfo = useMemo(() => {
    if (!claimId || !clusters) return null;
    return clusters.find((c) =>
      c.members.some((m) => m.claimId === claimId),
    ) ?? null;
  }, [claimId, clusters]);

  // ---- Fetch claim detail when claimId changes ----
  useEffect(() => {
    if (!claimId) {
      setDetail(null);
      setFields(null);
      setShowSplitForm(false);
      setSplitEntries([]);
      return;
    }

    // Reset split form when switching claims
    setShowSplitForm(false);
    setSplitEntries([]);

    setLoading(true);
    getClaimDetail({ data: { id: claimId } })
      .then((result) => {
        setDetail(result);
        const initialFields = fieldsFromClaim(result.claim);
        setFields(initialFields);
        lastSavedRef.current = JSON.stringify(initialFields);
      })
      .catch(() => {
        addToast("Failed to load claim detail", "bad");
        onClose();
      })
      .finally(() => setLoading(false));
  }, [claimId, addToast, onClose]);

  // ---- Auto-save with debounce ----
  const saveFields = useCallback(
    async (current: EditableFields) => {
      if (!claimId) return;
      const serialized = JSON.stringify(current);
      if (serialized === lastSavedRef.current) return;

      try {
        await updateClaimFields({
          data: {
            id: claimId,
            finalCategory: current.finalCategory,
            status: current.status,
            client: current.client,
            businessPurpose: current.businessPurpose,
            businessUsePercent: current.businessUsePercent,
            notes: current.notes,
          },
        });
        lastSavedRef.current = serialized;
        addToast("Claim saved", "good");
        onClaimUpdated();
      } catch {
        addToast("Failed to save claim", "bad");
      }
    },
    [claimId, addToast, onClaimUpdated],
  );

  const scheduleAutosave = useCallback(
    (next: EditableFields) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        void saveFields(next);
      }, DEBOUNCE_MS);
    },
    [saveFields],
  );

  // Cleanup debounce on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  // ---- Field change handler ----
  const updateField = useCallback(
    <K extends keyof EditableFields>(key: K, value: EditableFields[K]) => {
      setFields((prev) => {
        if (!prev) return prev;
        const next = { ...prev, [key]: value };
        scheduleAutosave(next);
        return next;
      });
    },
    [scheduleAutosave],
  );

  // ---- Action handlers ----
  const handleAccept = useCallback(async () => {
    if (!claimId) return;
    await acceptClaim({ data: { id: claimId } });
    addToast("Claim accepted", "good");
    onClaimUpdated();
    router.invalidate();
    // Refresh detail to reflect new status
    const refreshed = await getClaimDetail({ data: { id: claimId } });
    setDetail(refreshed);
    const refreshedFields = fieldsFromClaim(refreshed.claim);
    setFields(refreshedFields);
    lastSavedRef.current = JSON.stringify(refreshedFields);
  }, [claimId, addToast, onClaimUpdated, router]);

  const handleReject = useCallback(async () => {
    if (!claimId) return;
    await rejectClaim({ data: { id: claimId } });
    addToast("Claim marked personal", "default");
    onClaimUpdated();
    router.invalidate();
    const refreshed = await getClaimDetail({ data: { id: claimId } });
    setDetail(refreshed);
    const refreshedFields = fieldsFromClaim(refreshed.claim);
    setFields(refreshedFields);
    lastSavedRef.current = JSON.stringify(refreshedFields);
  }, [claimId, addToast, onClaimUpdated, router]);

  const handleOpenSplitForm = useCallback(() => {
    if (!detail) return;
    const defaultCategory = detail.claim.finalCategory || detail.claim.suggestedCategory || "";
    setSplitEntries([
      createEmptySplitEntry(defaultCategory),
      createEmptySplitEntry(defaultCategory),
    ]);
    setShowSplitForm(true);
  }, [detail]);

  const handleCloseSplitForm = useCallback(() => {
    setShowSplitForm(false);
    setSplitEntries([]);
  }, []);

  const handleUpdateSplitEntry = useCallback(
    (index: number, field: keyof SplitEntry, value: string) => {
      setSplitEntries((prev) =>
        prev.map((entry, i) =>
          i === index ? { ...entry, [field]: value } : entry,
        ),
      );
    },
    [],
  );

  const handleAddSplitEntry = useCallback(() => {
    const defaultCategory = detail?.claim.finalCategory || detail?.claim.suggestedCategory || "";
    setSplitEntries((prev) => [...prev, createEmptySplitEntry(defaultCategory)]);
  }, [detail]);

  const handleRemoveSplitEntry = useCallback((index: number) => {
    setSplitEntries((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleExecuteSplit = useCallback(async () => {
    if (!claimId) return;

    // Validate entries
    const parsed = splitEntries.map((entry) => {
      const dollars = parseFloat(entry.amountDollars);
      return {
        title: entry.title.trim(),
        amountMinor: Math.round(dollars * 100),
        category: entry.category,
        valid: entry.title.trim().length > 0 && !isNaN(dollars) && dollars > 0 && entry.category.length > 0,
      };
    });

    const invalid = parsed.some((p) => !p.valid);
    if (invalid) {
      addToast("Each split needs a title, positive dollar amount, and category", "bad");
      return;
    }

    setSplitting(true);
    try {
      await splitClaim({
        data: {
          claimId,
          splits: parsed.map(({ title, amountMinor, category }) => ({
            title,
            amountMinor,
            category,
          })),
        },
      });
      addToast("Claim split successfully", "good");
      setShowSplitForm(false);
      setSplitEntries([]);
      onClaimUpdated();
      router.invalidate();
      onClose();
    } catch {
      addToast("Failed to split claim", "bad");
    } finally {
      setSplitting(false);
    }
  }, [claimId, splitEntries, addToast, onClaimUpdated, router, onClose]);

  // ---- Cluster merge handler ----
  const handleClusterMerge = useCallback(
    (targetClaimId: string) => {
      setConfirmClusterMerge(targetClaimId);
    },
    [],
  );

  const executeClusterMerge = useCallback(async () => {
    if (!claimId || !confirmClusterMerge || !clusterInfo) return;
    setConfirmClusterMerge(null);
    try {
      await mergeSelectedClaims({
        data: { claimIds: [claimId, confirmClusterMerge] },
      });
      await resolveCluster({
        data: { clusterId: clusterInfo.cluster.id, resolution: "merged" },
      });
      addToast("Claims merged and cluster resolved", "good");
      onClaimUpdated();
      router.invalidate();
      onClose();
    } catch {
      addToast("Failed to merge claims", "bad");
    }
  }, [claimId, confirmClusterMerge, clusterInfo, addToast, onClaimUpdated, router, onClose]);

  const handleClusterDismiss = useCallback(() => {
    if (!clusterInfo) return;
    setConfirmClusterDismiss(clusterInfo.cluster.id);
  }, [clusterInfo]);

  const executeClusterDismiss = useCallback(async () => {
    if (!confirmClusterDismiss) return;
    setConfirmClusterDismiss(null);
    try {
      await dismissCluster({ data: { clusterId: confirmClusterDismiss } });
      addToast("Cluster dismissed as not duplicates", "default");
      onClaimUpdated();
      router.invalidate();
    } catch {
      addToast("Failed to dismiss cluster", "bad");
    }
  }, [confirmClusterDismiss, addToast, onClaimUpdated, router]);

  // ---- Render ----
  const open = claimId !== null;

  return (
    <Drawer open={open} onClose={onClose}>
      {loading && (
        <div style={{ padding: 20 }}>
          <p className="muted">Loading claim...</p>
        </div>
      )}

      {!loading && detail && fields && (
        <Stack gap={20}>
          {/* ---- Header ---- */}
          <div>
            <div className="eyebrow">Claim detail</div>
            <h3 style={{ margin: "4px 0 2px" }}>{detail.claim.title}</h3>
            <div className="muted">
              {detail.claim.vendor}
              {" \u00B7 "}
              {formatDate(detail.claim.date)}
              {" \u00B7 "}
              {formatMoney(detail.claim.amountMinor)}
            </div>
          </div>

          {/* ---- Status pills ---- */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <Chip variant={statusChipVariant(detail.claim.status)}>
              {detail.claim.status}
            </Chip>
            <Chip variant={ruleChipVariant(detail.evaluation.ruleStatus)}>
              {detail.evaluation.ruleStatus}
            </Chip>
            <Chip>{detail.evaluation.category}</Chip>
            <Chip variant={confidenceChipVariant(detail.claim.confidence || "medium")}>
              {detail.claim.confidence || "medium"}
            </Chip>
            {detail.evaluation.flags.map((flag) => (
              <Chip key={flag} variant="warn">{flag}</Chip>
            ))}
          </div>

          {/* ---- Rule explanation ---- */}
          <div className="detail-block">
            <div className="eyebrow">Rule explanation</div>
            <p style={{ margin: "8px 0" }}>{detail.evaluation.explanation}</p>
            <p style={{ margin: 0 }}>
              <strong>Current deductible amount:</strong>{" "}
              {formatMoney(detail.evaluation.deductibleMinor)}{" "}
              ({detail.evaluation.percent}%)
            </p>
          </div>

          {/* ---- Trip info (if linked) ---- */}
          {detail.trip && (
            <div className="detail-block">
              <div className="eyebrow">Linked trip</div>
              <p style={{ margin: "8px 0 0" }}>
                <strong>{detail.trip.title}</strong>
                {" \u2014 "}
                {detail.trip.origin} to {detail.trip.destination}
                {" \u00B7 "}
                {formatDate(detail.trip.startDate)} - {formatDate(detail.trip.endDate)}
              </p>
            </div>
          )}

          {/* ---- Duplicate cluster section ---- */}
          {clusterInfo && (
            <div className="detail-block">
              <div className="eyebrow">Duplicate cluster</div>
              <p className="muted" style={{ margin: "8px 0 12px", fontSize: 13 }}>
                This claim is part of a duplicate cluster with{" "}
                {clusterInfo.members.length - 1} other claim
                {clusterInfo.members.length - 1 === 1 ? "" : "s"}.
              </p>
              <Stack gap={8}>
                {clusterInfo.members
                  .filter((m) => m.claimId !== claimId)
                  .map((member) => {
                    const rationale: string[] = (() => {
                      try {
                        return JSON.parse(member.rationale) as string[];
                      } catch {
                        return [];
                      }
                    })();
                    return (
                      <div
                        key={member.id}
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 6,
                          padding: "10px 12px",
                          border: "2px solid var(--line)",
                          borderRadius: "var(--radius)",
                          background: "#fff",
                        }}
                      >
                        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                          <Chip variant="warn">Score: {member.score}</Chip>
                          <span style={{ flex: 1, fontSize: 13, fontWeight: 600 }}>
                            {member.claimId.slice(0, 8)}...
                          </span>
                          <Button
                            size="small"
                            variant="warn"
                            onClick={() => handleClusterMerge(member.claimId)}
                          >
                            Merge with...
                          </Button>
                        </div>
                        {rationale.length > 0 && (
                          <div style={{ fontSize: 12, color: "var(--muted)" }}>
                            {rationale.join(" ")}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </Stack>
              <div style={{ marginTop: 12 }}>
                <Button size="small" onClick={handleClusterDismiss}>
                  Not duplicates
                </Button>
              </div>
            </div>
          )}

          {/* ---- Editable fields ---- */}
          <div className="detail-block">
            <div className="eyebrow">Editable fields</div>
            <FormGrid style={{ marginTop: 12 }}>
              <Field label="Category">
                <select
                  value={fields.finalCategory}
                  onChange={(e) => updateField("finalCategory", e.target.value)}
                  style={{ width: "100%" }}
                >
                  {ALL_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </Field>

              <Field label="Status">
                <select
                  value={fields.status}
                  onChange={(e) => updateField("status", e.target.value)}
                  style={{ width: "100%" }}
                >
                  <option value="unreviewed">Unreviewed</option>
                  <option value="accepted">Accepted</option>
                  <option value="rejected">Rejected</option>
                </select>
              </Field>

              <Field label="Client / project tag">
                <input
                  type="text"
                  value={fields.client}
                  onChange={(e) => updateField("client", e.target.value)}
                  placeholder="e.g. Acme Corp"
                  style={{ width: "100%" }}
                />
              </Field>

              <Field label="Business purpose note">
                <input
                  type="text"
                  value={fields.businessPurpose}
                  onChange={(e) => updateField("businessPurpose", e.target.value)}
                  placeholder="e.g. Client lunch meeting"
                  style={{ width: "100%" }}
                />
              </Field>

              <Field label={`Business use % (${fields.businessUsePercent}%)`}>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={fields.businessUsePercent}
                  onChange={(e) => updateField("businessUsePercent", Number(e.target.value))}
                  style={{ width: "100%" }}
                />
              </Field>

              <div /> {/* Empty cell to keep grid alignment */}

              <Field label="Notes" style={{ gridColumn: "1 / -1" }}>
                <textarea
                  value={fields.notes}
                  onChange={(e) => updateField("notes", e.target.value)}
                  placeholder="Internal notes..."
                  rows={3}
                  style={{ width: "100%", resize: "vertical" }}
                />
              </Field>
            </FormGrid>
          </div>

          {/* ---- Evidence trail ---- */}
          <div className="detail-block">
            <div className="eyebrow">Evidence trail</div>
            {detail.evidence.length > 0 ? (
              <Stack gap={8} style={{ marginTop: 8 }}>
                {detail.evidence.map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      display: "flex",
                      gap: 8,
                      alignItems: "center",
                      padding: "8px 10px",
                      border: "2px solid var(--line)",
                      borderRadius: "var(--radius)",
                      background: "#fff",
                      fontSize: 13,
                    }}
                  >
                    <Chip>{ev.type}</Chip>
                    <span style={{ flex: 1 }}>{ev.label}</span>
                    <span className="muted" style={{ fontSize: 12 }}>{ev.kind}</span>
                  </div>
                ))}
              </Stack>
            ) : (
              <p className="muted" style={{ margin: "8px 0 0" }}>
                No evidence items linked to this claim.
              </p>
            )}
          </div>

          {/* ---- Split form ---- */}
          {showSplitForm && (
            <div className="detail-block">
              <div className="eyebrow">Split claim</div>
              <p className="muted" style={{ margin: "8px 0 12px", fontSize: 13 }}>
                Original: {detail.claim.title} &mdash; {formatMoney(detail.claim.amountMinor)}
              </p>
              <Stack gap={12}>
                {splitEntries.map((entry, index) => (
                  <div
                    key={index}
                    style={{
                      border: "2px solid var(--line)",
                      borderRadius: "var(--radius)",
                      padding: 12,
                      background: "#fff",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 8,
                      }}
                    >
                      <strong style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                        Split {index + 1}
                      </strong>
                      {splitEntries.length > 2 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSplitEntry(index)}
                          style={{
                            border: "none",
                            background: "none",
                            cursor: "pointer",
                            fontSize: 14,
                            fontWeight: 700,
                            color: "var(--bad, #ea4335)",
                            fontFamily: "var(--font)",
                          }}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <FormGrid style={{ gap: 8 }}>
                      <Field label="Title">
                        <input
                          type="text"
                          value={entry.title}
                          onChange={(e) => handleUpdateSplitEntry(index, "title", e.target.value)}
                          placeholder="e.g. Business portion"
                          style={{ width: "100%" }}
                        />
                      </Field>
                      <Field label="Amount ($)">
                        <input
                          type="number"
                          value={entry.amountDollars}
                          onChange={(e) => handleUpdateSplitEntry(index, "amountDollars", e.target.value)}
                          placeholder="0.00"
                          min="0.01"
                          step="0.01"
                          style={{ width: "100%" }}
                        />
                      </Field>
                      <Field label="Category">
                        <select
                          value={entry.category}
                          onChange={(e) => handleUpdateSplitEntry(index, "category", e.target.value)}
                          style={{ width: "100%" }}
                        >
                          {ALL_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </select>
                      </Field>
                    </FormGrid>
                  </div>
                ))}
                <div style={{ display: "flex", gap: 10 }}>
                  <Button size="small" onClick={handleAddSplitEntry}>
                    Add split
                  </Button>
                  <Button size="small" variant="good" onClick={handleExecuteSplit} disabled={splitting}>
                    {splitting ? "Splitting..." : "Execute split"}
                  </Button>
                  <Button size="small" onClick={handleCloseSplitForm}>
                    Cancel
                  </Button>
                </div>
              </Stack>
            </div>
          )}

          {/* ---- Footer actions ---- */}
          <div
            style={{
              display: "flex",
              gap: 10,
              paddingTop: 12,
              borderTop: "3px solid var(--line)",
            }}
          >
            <Button variant="good" onClick={handleAccept}>Accept</Button>
            <Button variant="bad" onClick={handleReject}>Reject / Personal</Button>
            <Button variant="warn" onClick={handleOpenSplitForm} disabled={showSplitForm}>
              Split claim
            </Button>
          </div>
        </Stack>
      )}

      {/* Cluster confirm dialogs */}
      <ConfirmDialog
        open={confirmClusterMerge !== null}
        title="Merge with cluster member"
        message="This will merge the two claims into one and resolve the duplicate cluster. Evidence will be combined and the other claim archived. Continue?"
        confirmLabel="Merge"
        variant="danger"
        onConfirm={executeClusterMerge}
        onCancel={() => setConfirmClusterMerge(null)}
      />
      <ConfirmDialog
        open={confirmClusterDismiss !== null}
        title="Dismiss duplicate cluster"
        message="Mark this cluster as not duplicates? The claims will remain separate."
        confirmLabel="Dismiss"
        onConfirm={executeClusterDismiss}
        onCancel={() => setConfirmClusterDismiss(null)}
      />
    </Drawer>
  );
}
