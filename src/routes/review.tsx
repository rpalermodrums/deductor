import { useState, useMemo, useCallback } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { z } from "zod";
import { evaluateAllClaims } from "~/server/evaluation";
import {
  acceptClaim,
  rejectClaim,
  bulkAcceptHighConfidence,
  mergeSelectedClaims,
} from "~/server/claim";
import {
  listDuplicateClusters,
  resolveCluster,
  dismissCluster,
} from "~/server/duplicate-cluster";
import { formatMoney, formatDate } from "~/lib/format";
import { Card, Stack, Chip, Button, EmptyState } from "~/ui";
import { useToast } from "~/components/ToastProvider";
import { ConfirmDialog } from "~/components/ConfirmDialog";
import { ClaimDrawer } from "~/components/ClaimDrawer";
import type { Claim } from "~/services/claim";
import type { ClaimEvaluation } from "~/services/evaluation";
import type { ClusterWithMembers } from "~/services/duplicate-cluster";

// ---------------------------------------------------------------------------
// Route definition
// ---------------------------------------------------------------------------

const reviewSearchSchema = z.object({
  q: z.string().optional(),
});

export const Route = createFileRoute("/review")({
  validateSearch: (search) => reviewSearchSchema.parse(search),
  loader: async () => {
    const [rows, clusters] = await Promise.all([
      evaluateAllClaims(),
      listDuplicateClusters(),
    ]);
    return { rows, clusters };
  },
  component: ReviewInboxPage,
});

// ---------------------------------------------------------------------------
// Filter types
// ---------------------------------------------------------------------------

type ReviewFilter =
  | "all"
  | "unreviewed"
  | "duplicates"
  | "travel"
  | "meals"
  | "devices"
  | "itemized"
  | "unresolved"
  | "ready";

const FILTER_OPTIONS: readonly { readonly id: ReviewFilter; readonly label: string }[] = [
  { id: "all", label: "All" },
  { id: "unreviewed", label: "Unreviewed" },
  { id: "duplicates", label: "Duplicates" },
  { id: "travel", label: "Travel" },
  { id: "meals", label: "Meals" },
  { id: "devices", label: "Devices" },
  { id: "itemized", label: "Itemized" },
  { id: "unresolved", label: "Unresolved" },
  { id: "ready", label: "Ready" },
];

// ---------------------------------------------------------------------------
// Filter logic — matching prototype getReviewQueue()
// ---------------------------------------------------------------------------

type EvaluatedRow = {
  readonly claim: Claim;
  readonly evaluation: ClaimEvaluation;
};

/** Build a lookup: claimId -> cluster (if the claim belongs to an open cluster). */
function buildClaimClusterMap(
  clusters: readonly ClusterWithMembers[],
): ReadonlyMap<string, ClusterWithMembers> {
  const map = new Map<string, ClusterWithMembers>();
  for (const c of clusters) {
    for (const m of c.members) {
      map.set(m.claimId, c);
    }
  }
  return map;
}

function matchesFilter(
  row: EvaluatedRow,
  filter: ReviewFilter,
  claimClusterMap: ReadonlyMap<string, ClusterWithMembers>,
): boolean {
  const { claim, evaluation: ev } = row;
  switch (filter) {
    case "all":
      return true;
    case "unreviewed":
      return claim.status === "unreviewed";
    case "duplicates":
      return (
        claimClusterMap.has(claim.id) ||
        ev.flags.includes("possible duplicate")
      );
    case "travel":
      return !!claim.tripId;
    case "meals":
      return ev.category === "Business meals";
    case "devices":
      return ev.category === "Devices / equipment";
    case "itemized":
      return ev.group === "itemized";
    case "unresolved":
      return claim.status !== "accepted" || ev.ruleStatus === "review";
    case "ready":
      return claim.status === "accepted" && ev.ruleStatus !== "review";
  }
}

function matchesSearch(row: EvaluatedRow, search: string): boolean {
  if (!search) return true;
  const haystack = [
    row.claim.title,
    row.claim.vendor,
    row.claim.finalCategory,
    row.claim.suggestedCategory,
    row.claim.client,
    row.claim.notes,
    row.evaluation.flags.join(" "),
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(search);
}

// ---------------------------------------------------------------------------
// Chip variant helpers
// ---------------------------------------------------------------------------

function statusChipVariant(status: string): "good" | "bad" | "warn" {
  if (status === "accepted") return "good";
  if (status === "rejected") return "bad";
  return "warn";
}

function ruleChipVariant(
  ruleStatus: string,
): "good" | "bad" | "warn" {
  if (ruleStatus === "allow") return "good";
  if (ruleStatus === "blocked") return "bad";
  return "warn";
}

// ---------------------------------------------------------------------------
// Page component
// ---------------------------------------------------------------------------

function ReviewInboxPage() {
  const { rows: loaderData, clusters } = Route.useLoaderData();
  const { q: searchParam } = Route.useSearch();
  const router = useRouter();
  const { addToast } = useToast();

  const [filter, setFilter] = useState<ReviewFilter>("all");
  const [search, setSearch] = useState(searchParam ?? "");
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const [openClaimId, setOpenClaimId] = useState<string | null>(null);
  const [confirmBulkAccept, setConfirmBulkAccept] = useState(false);
  const [confirmMerge, setConfirmMerge] = useState(false);
  const [confirmResolveCluster, setConfirmResolveCluster] = useState<string | null>(null);

  // Build claim-to-cluster lookup
  const claimClusterMap = useMemo(
    () => buildClaimClusterMap(clusters),
    [clusters],
  );

  // Apply filter + search + sort by date descending
  const filteredRows = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return loaderData
      .filter(
        (row) =>
          matchesFilter(row, filter, claimClusterMap) &&
          matchesSearch(row, normalizedSearch),
      )
      .sort((a, b) => {
        const aDate = a.claim.date || "";
        const bDate = b.claim.date || "";
        return aDate < bDate ? 1 : -1;
      });
  }, [loaderData, filter, search, claimClusterMap]);

  // Selection helpers
  const toggleSelection = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  // Mutation helpers
  const handleAccept = useCallback(
    async (id: string) => {
      await acceptClaim({ data: { id } });
      addToast("Claim accepted", "good");
      router.invalidate();
    },
    [addToast, router],
  );

  const handleReject = useCallback(
    async (id: string) => {
      await rejectClaim({ data: { id } });
      addToast("Claim marked personal", "default");
      router.invalidate();
    },
    [addToast, router],
  );

  const handleOpen = useCallback((id: string) => {
    setOpenClaimId(id);
  }, []);

  const handleBulkAccept = useCallback(() => {
    setConfirmBulkAccept(true);
  }, []);

  const executeBulkAccept = useCallback(async () => {
    setConfirmBulkAccept(false);
    const result = await bulkAcceptHighConfidence();
    addToast(
      result.accepted > 0
        ? `Accepted ${result.accepted} high-confidence claim${result.accepted === 1 ? "" : "s"}`
        : "No eligible claims to auto-accept",
      result.accepted > 0 ? "good" : "default",
    );
    router.invalidate();
  }, [addToast, router]);

  const handleMergeSelected = useCallback(() => {
    if (selectedIds.size < 2) {
      addToast("Select at least 2 claims to merge", "warn");
      return;
    }
    setConfirmMerge(true);
  }, [addToast, selectedIds.size]);

  const executeMerge = useCallback(async () => {
    setConfirmMerge(false);
    const claimIds = Array.from(selectedIds);
    const result = await mergeSelectedClaims({ data: { claimIds } });

    // If the merged claims all belong to the same cluster, resolve it
    const clusterIds = new Set<string>();
    for (const id of claimIds) {
      const cluster = claimClusterMap.get(id);
      if (cluster) {
        clusterIds.add(cluster.cluster.id);
      }
    }
    for (const clusterId of clusterIds) {
      await resolveCluster({
        data: { clusterId, resolution: "merged" },
      });
    }

    addToast(
      `Merged ${result.mergedCount} claim${result.mergedCount === 1 ? "" : "s"} into one`,
      "good",
    );
    setSelectedIds(new Set());
    router.invalidate();
  }, [addToast, router, selectedIds, claimClusterMap]);

  const handleDismissCluster = useCallback(
    (clusterId: string) => {
      setConfirmResolveCluster(clusterId);
    },
    [],
  );

  const executeDismissCluster = useCallback(async () => {
    if (!confirmResolveCluster) return;
    await dismissCluster({ data: { clusterId: confirmResolveCluster } });
    setConfirmResolveCluster(null);
    addToast("Cluster dismissed as not duplicates", "default");
    router.invalidate();
  }, [addToast, router, confirmResolveCluster]);

  return (
    <Stack gap={18}>
      {/* Header card */}
      <Card style={{ padding: 20 }}>
        <div className="eyebrow">Review inbox</div>
        <h2
          style={{
            fontSize: 34,
            lineHeight: 1.05,
            marginBottom: 10,
            fontFamily: 'var(--font-display)',
          }}
        >
          Main work queue
        </h2>
        <p style={{ maxWidth: 900, marginBottom: 0 }}>
          Each row is a claim candidate, not a raw source line. Use selection +
          merge for duplicates, or open a claim for category overrides, notes,
          and allocations.
        </p>
      </Card>

      {/* Filter toolbar */}
      <Card>
        <div
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                style={{
                  border: "2px solid var(--line)",
                  background:
                    filter === opt.id ? 'var(--accent-bg)' : '#fff',
                  padding: "8px 10px",
                  cursor: "pointer",
                  fontWeight: 800,
                  fontSize: 12,
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  fontFamily: "var(--font)",
                  borderRadius: "var(--radius)",
                  boxShadow: filter === opt.id ? 'var(--shadow-sm)' : '1px 1px 0 var(--line)',
                  transition: "transform 0.1s, box-shadow 0.1s",
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <input
            type="text"
            placeholder="Search vendor, category, notes, client..."
            aria-label="Search claims"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              minWidth: 220,
              flex: 1,
            }}
          />
        </div>

        {/* Action toolbar */}
        <div
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
            flexWrap: "wrap",
            marginTop: 12,
          }}
        >
          <Button size="small" variant="primary" onClick={handleBulkAccept}>
            Accept visible high-confidence
          </Button>
          <Button size="small" variant="default" onClick={handleMergeSelected}>
            Merge selected
          </Button>
          <Button size="small" variant="ghost" onClick={clearSelection}>
            Clear selection
          </Button>
          <Chip variant="info">{selectedIds.size} selected</Chip>
        </div>
      </Card>

      {/* Claims table */}
      <Card style={{ padding: 0 }}>
        {filteredRows.length > 0 ? (
          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: 13,
              }}
            >
              <thead>
                <tr>
                  <th style={thStyle}></th>
                  <th style={thStyle}>Vendor / item</th>
                  <th style={thStyle}>Date</th>
                  <th style={{ ...thStyle, textAlign: "right" }}>Gross</th>
                  <th style={thStyle}>Suggested category</th>
                  <th style={{ ...thStyle, textAlign: "right" }}>Deductible</th>
                  <th style={thStyle}>Flags</th>
                  <th style={thStyle}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map(({ claim, evaluation: ev }) => {
                  const isSelected = selectedIds.has(claim.id)
                  const clusterInfo = claimClusterMap.get(claim.id)
                  const rowBg = isSelected
                    ? 'var(--info)'
                    : claim.status === 'unreviewed'
                      ? 'var(--warn)'
                      : 'var(--panel)'
                  return (
                    <tr key={claim.id}>
                      <td style={{ ...tdStyle, background: rowBg }}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelection(claim.id)}
                          aria-label={`Select ${claim.title}`}
                        />
                      </td>
                      <td style={{ ...tdStyle, background: rowBg }}>
                        <strong>{claim.title}</strong>
                        <br />
                        <span className="muted">
                          {claim.vendor}
                          {' \u00B7 '}
                          {claim.client || 'No client tag'}
                        </span>
                      </td>
                      <td
                        style={{
                          ...tdStyle,
                          whiteSpace: 'nowrap',
                          background: rowBg,
                        }}
                      >
                        {formatDate(claim.date)}
                      </td>
                      <td
                        style={{
                          ...tdStyle,
                          textAlign: 'right',
                          whiteSpace: 'nowrap',
                          background: rowBg,
                        }}
                      >
                        {formatMoney(claim.amountMinor)}
                      </td>
                      <td style={{ ...tdStyle, background: rowBg }}>
                        {ev.category}
                      </td>
                      <td
                        style={{
                          ...tdStyle,
                          textAlign: 'right',
                          whiteSpace: 'nowrap',
                          background: rowBg,
                        }}
                      >
                        {formatMoney(ev.deductibleMinor)}
                      </td>
                      <td style={{ ...tdStyle, background: rowBg }}>
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: 6,
                          }}
                        >
                          <Chip variant={statusChipVariant(claim.status)}>
                            {claim.status}
                          </Chip>
                          <Chip variant={ruleChipVariant(ev.ruleStatus)}>
                            {ev.ruleStatus}
                          </Chip>
                          {ev.flags.slice(0, 3).map((flag) => (
                            <Chip key={flag}>{flag}</Chip>
                          ))}
                          {clusterInfo && (
                            <Chip variant="warn">
                              Cluster ({clusterInfo.members.length})
                            </Chip>
                          )}
                        </div>
                      </td>
                      <td style={{ ...tdStyle, background: rowBg }}>
                        <div
                          style={{
                            display: 'flex',
                            gap: 8,
                            flexWrap: 'wrap',
                          }}
                        >
                          <Button
                            size="small"
                            onClick={() => handleOpen(claim.id)}
                          >
                            Open
                          </Button>
                          {claim.tripId && (
                            <Button
                              size="small"
                              variant="warn"
                              onClick={() => handleOpen(claim.id)}
                            >
                              Trip
                            </Button>
                          )}
                          <Button
                            size="small"
                            variant="good"
                            onClick={() => handleAccept(claim.id)}
                          >
                            Accept
                          </Button>
                          <Button
                            size="small"
                            variant="bad"
                            onClick={() => handleReject(claim.id)}
                          >
                            Personal
                          </Button>
                          {clusterInfo && (
                            <Button
                              size="small"
                              variant="warn"
                              onClick={() =>
                                handleDismissCluster(
                                  clusterInfo.cluster.id,
                                )
                              }
                            >
                              Not dupes
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ padding: 16 }}>
            <EmptyState
              message="No claims match the current filter/search."
              hint="Try a different filter or clear the search field."
            />
          </div>
        )}
      </Card>

      {/* Claim detail drawer */}
      <ClaimDrawer
        claimId={openClaimId}
        onClose={() => setOpenClaimId(null)}
        onClaimUpdated={() => router.invalidate()}
        clusters={clusters}
      />

      {/* Confirm dialogs */}
      <ConfirmDialog
        open={confirmBulkAccept}
        title="Bulk accept high-confidence claims"
        message="This will accept all visible unreviewed claims with high confidence that are not blocked or flagged for review. Continue?"
        confirmLabel="Accept all"
        onConfirm={executeBulkAccept}
        onCancel={() => setConfirmBulkAccept(false)}
      />
      <ConfirmDialog
        open={confirmMerge}
        title="Merge selected claims"
        message={`This will merge ${selectedIds.size} claims into one. Evidence from all claims will be combined, and the other claims will be archived. Continue?`}
        confirmLabel="Merge"
        variant="danger"
        onConfirm={executeMerge}
        onCancel={() => setConfirmMerge(false)}
      />
      <ConfirmDialog
        open={confirmResolveCluster !== null}
        title="Dismiss duplicate cluster"
        message="Mark this cluster as not duplicates? The claims will remain separate."
        confirmLabel="Dismiss"
        onConfirm={executeDismissCluster}
        onCancel={() => setConfirmResolveCluster(null)}
      />
    </Stack>
  );
}

// ---------------------------------------------------------------------------
// Shared table cell styles
// ---------------------------------------------------------------------------

const thStyle: React.CSSProperties = {
  background: 'var(--accent-bg)',
  border: '2px solid var(--line)',
  padding: "10px",
  fontSize: 12,
  fontWeight: 700,
  textTransform: "uppercase",
  letterSpacing: "0.08em",
  textAlign: "left",
  whiteSpace: "nowrap",
};

const tdStyle: React.CSSProperties = {
  border: "2px solid var(--line)",
  padding: "10px",
  verticalAlign: "top",
  textAlign: "left",
  background: 'var(--panel)',
}
