import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { DuplicateScoringService } from "~/services/duplicate-scoring";
import { DuplicateClusterService } from "~/services/duplicate-cluster";
import { WorkspaceService } from "~/services/workspace";
import { AuditService } from "~/services/audit";

// ---------------------------------------------------------------------------
// Input schemas
// ---------------------------------------------------------------------------

const resolveSchema = z.object({
  clusterId: z.string(),
  resolution: z.enum(["merged", "not-duplicates"]),
});

const dismissSchema = z.object({
  clusterId: z.string(),
});

// ---------------------------------------------------------------------------
// Server functions
// ---------------------------------------------------------------------------

/**
 * Score all duplicate pairs, build clusters via union-find, and persist to DB.
 * Idempotent — replaces open clusters on each run.
 */
export const buildAndPersistClusters = createServerFn({ method: "POST" }).handler(
  async () => {
    const workspace = WorkspaceService.getOrCreateDefault();
    const scores = DuplicateScoringService.scoreAll(workspace.id);
    const clusters = DuplicateClusterService.buildClusters(
      workspace.id,
      scores,
    );
    DuplicateClusterService.persistClusters(workspace.id, clusters);
    return { clusterCount: clusters.length };
  },
);

/**
 * List all open duplicate clusters with their members.
 */
export const listDuplicateClusters = createServerFn({ method: "GET" }).handler(
  async () => {
    const workspace = WorkspaceService.getOrCreateDefault();
    return DuplicateClusterService.listOpen(workspace.id);
  },
);

/**
 * Mark a cluster as resolved with a resolution strategy.
 */
export const resolveCluster = createServerFn({ method: "POST" })
  .inputValidator(resolveSchema)
  .handler(async ({ data }) => {
    const cluster = DuplicateClusterService.getById(data.clusterId);
    DuplicateClusterService.resolve(data.clusterId, data.resolution);
    if (cluster) {
      AuditService.log({
        workspaceId: cluster.cluster.workspaceId,
        action: `cluster.${data.resolution}`,
        entityType: "duplicate_cluster",
        entityId: data.clusterId,
        detail: {
          resolution: data.resolution,
          memberClaimIds: cluster.members.map((m) => m.claimId),
        },
      });
    }
    return { success: true };
  });

/**
 * Dismiss a cluster (user decided they are not duplicates).
 */
export const dismissCluster = createServerFn({ method: "POST" })
  .inputValidator(dismissSchema)
  .handler(async ({ data }) => {
    const cluster = DuplicateClusterService.getById(data.clusterId);
    DuplicateClusterService.dismiss(data.clusterId);
    if (cluster) {
      AuditService.log({
        workspaceId: cluster.cluster.workspaceId,
        action: "cluster.not-duplicates",
        entityType: "duplicate_cluster",
        entityId: data.clusterId,
        detail: {
          resolution: "not-duplicates",
          memberClaimIds: cluster.members.map((m) => m.claimId),
        },
      });
    }
    return { success: true };
  });

// ---------------------------------------------------------------------------
// Auto-cluster trigger
// ---------------------------------------------------------------------------

/**
 * Score all duplicate pairs, build and persist clusters.
 * Designed to be called after import to refresh clusters.
 */
export const refreshDuplicateClusters = createServerFn({ method: "POST" }).handler(
  async () => {
    const workspace = WorkspaceService.getOrCreateDefault();
    const scores = DuplicateScoringService.scoreAll(workspace.id);
    const clusters = DuplicateClusterService.buildClusters(
      workspace.id,
      scores,
    );
    DuplicateClusterService.persistClusters(workspace.id, clusters);
    return { clusterCount: clusters.length };
  },
);

// ---------------------------------------------------------------------------
// Cluster lookup by claim
// ---------------------------------------------------------------------------

const claimIdSchema = z.object({
  claimId: z.string(),
});

/**
 * Find the open cluster (if any) that contains a given claim.
 * Returns the cluster with all members, or null.
 */
export const getClusterForClaim = createServerFn({ method: "GET" })
  .inputValidator(claimIdSchema)
  .handler(async ({ data }) => {
    const workspace = WorkspaceService.getOrCreateDefault();
    const clusters = DuplicateClusterService.listOpen(workspace.id);
    const match = clusters.find((c) =>
      c.members.some((m) => m.claimId === data.claimId),
    );
    return match ?? null;
  });
