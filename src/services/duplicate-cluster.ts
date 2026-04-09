/**
 * Duplicate-cluster service (DUP-02).
 *
 * Builds clusters from scored pairs using union-find, persists them to the DB,
 * and provides CRUD operations for cluster lifecycle (open / resolved / dismissed).
 */

import { eq, and, sql } from "drizzle-orm";
import { getDb } from "~/db";
import {
  duplicateClusters,
  duplicateClusterMembers,
} from "~/db/schema";
import type { DuplicateScore } from "~/services/duplicate-scoring";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type DuplicateCluster = typeof duplicateClusters.$inferSelect;
export type ClusterMember = typeof duplicateClusterMembers.$inferSelect;

export type ClusterWithMembers = {
  readonly cluster: DuplicateCluster;
  readonly members: readonly ClusterMember[];
};

/** Intermediate representation before persistence. */
type PendingCluster = {
  readonly claimIds: readonly string[];
  /** Best (highest) pairwise score per claim ID. */
  readonly bestScores: ReadonlyMap<string, { score: number; rationale: string[] }>;
};

// ---------------------------------------------------------------------------
// Union-Find (mutable by necessity — see CLAUDE.md note on `let`)
// ---------------------------------------------------------------------------

class UnionFind {
  private readonly parent: Map<string, string> = new Map();
  private readonly rank: Map<string, number> = new Map();

  find(x: string): string {
    if (!this.parent.has(x)) {
      this.parent.set(x, x);
      this.rank.set(x, 0);
    }
    // Path compression
    let root = x;
    let nextRoot = this.parent.get(root) ?? root;
    while (nextRoot !== root) {
      root = nextRoot;
      nextRoot = this.parent.get(root) ?? root;
    }
    // Compress path
    let current = x;
    while (current !== root) {
      const next = this.parent.get(current) ?? current;
      this.parent.set(current, root);
      current = next;
    }
    return root;
  }

  union(a: string, b: string): void {
    const rootA = this.find(a);
    const rootB = this.find(b);
    if (rootA === rootB) return;

    const rankA = this.rank.get(rootA) ?? 0;
    const rankB = this.rank.get(rootB) ?? 0;
    if (rankA < rankB) {
      this.parent.set(rootA, rootB);
    } else if (rankA > rankB) {
      this.parent.set(rootB, rootA);
    } else {
      this.parent.set(rootB, rootA);
      this.rank.set(rootA, rankA + 1);
    }
  }

  /** Returns all connected components as arrays of member IDs. */
  components(): Map<string, string[]> {
    const groups = new Map<string, string[]>();
    for (const key of this.parent.keys()) {
      const root = this.find(key);
      const group = groups.get(root);
      if (group) {
        group.push(key);
      } else {
        groups.set(root, [key]);
      }
    }
    return groups;
  }
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

const DEFAULT_MIN_SCORE = 50;

export const DuplicateClusterService = {
  /**
   * Build clusters from scored pairs using union-find.
   *
   * For each scored pair above `minScore` (default 50), union the two claims.
   * Each connected component becomes a cluster. Only components with 2+ members
   * are returned (singletons are not duplicates).
   */
  buildClusters(
    _workspaceId: string,
    scores: readonly DuplicateScore[],
    minScore: number = DEFAULT_MIN_SCORE,
  ): readonly PendingCluster[] {
    const uf = new UnionFind();
    // Track best score per claim across all pairs
    const bestScoreMap = new Map<string, { score: number; rationale: string[] }>();

    for (const s of scores) {
      if (s.score < minScore) continue;

      uf.union(s.claimAId, s.claimBId);

      // Update best score for claim A
      const existingA = bestScoreMap.get(s.claimAId);
      if (!existingA || s.score > existingA.score) {
        bestScoreMap.set(s.claimAId, { score: s.score, rationale: s.rationale });
      }

      // Update best score for claim B
      const existingB = bestScoreMap.get(s.claimBId);
      if (!existingB || s.score > existingB.score) {
        bestScoreMap.set(s.claimBId, { score: s.score, rationale: s.rationale });
      }
    }

    const components = uf.components();
    const clusters: PendingCluster[] = [];

    for (const [, members] of components) {
      // Only clusters with 2+ members are meaningful
      if (members.length < 2) continue;

      const memberBestScores = new Map<string, { score: number; rationale: string[] }>();
      for (const claimId of members) {
        const best = bestScoreMap.get(claimId);
        if (best) {
          memberBestScores.set(claimId, best);
        }
      }

      clusters.push({
        claimIds: [...members].sort(), // deterministic ordering
        bestScores: memberBestScores,
      });
    }

    // Sort clusters deterministically by first claim ID
    return clusters.sort((a, b) => {
      const firstA = a.claimIds[0] ?? "";
      const firstB = b.claimIds[0] ?? "";
      return firstA < firstB ? -1 : firstA > firstB ? 1 : 0;
    });
  },

  /**
   * Persist clusters to DB.
   *
   * Idempotent: clears all existing "open" clusters for the workspace first,
   * preserving any resolved/dismissed clusters from previous runs.
   */
  persistClusters(
    workspaceId: string,
    clusters: readonly PendingCluster[],
  ): void {
    const db = getDb();

    // Find existing open cluster IDs for this workspace
    const openClusters = db
      .select({ id: duplicateClusters.id })
      .from(duplicateClusters)
      .where(
        and(
          eq(duplicateClusters.workspaceId, workspaceId),
          eq(duplicateClusters.status, "open"),
        ),
      )
      .all();

    // Delete members of open clusters, then the clusters themselves
    for (const oc of openClusters) {
      db.delete(duplicateClusterMembers)
        .where(eq(duplicateClusterMembers.clusterId, oc.id))
        .run();
    }

    if (openClusters.length > 0) {
      db.delete(duplicateClusters)
        .where(
          and(
            eq(duplicateClusters.workspaceId, workspaceId),
            eq(duplicateClusters.status, "open"),
          ),
        )
        .run();
    }

    // Insert new clusters and their members
    for (const pending of clusters) {
      const clusterId = crypto.randomUUID();

      db.insert(duplicateClusters)
        .values({
          id: clusterId,
          workspaceId,
          status: "open",
        })
        .run();

      for (const claimId of pending.claimIds) {
        const best = pending.bestScores.get(claimId);
        db.insert(duplicateClusterMembers)
          .values({
            id: crypto.randomUUID(),
            clusterId,
            claimId,
            score: best?.score ?? 0,
            rationale: JSON.stringify(best?.rationale ?? []),
          })
          .run();
      }
    }
  },

  /**
   * List all open clusters for a workspace, with their members.
   */
  listOpen(workspaceId: string): readonly ClusterWithMembers[] {
    const db = getDb();

    const openClusters = db
      .select()
      .from(duplicateClusters)
      .where(
        and(
          eq(duplicateClusters.workspaceId, workspaceId),
          eq(duplicateClusters.status, "open"),
        ),
      )
      .all();

    return openClusters.map((cluster) => {
      const members = db
        .select()
        .from(duplicateClusterMembers)
        .where(eq(duplicateClusterMembers.clusterId, cluster.id))
        .all();

      return { cluster, members } as ClusterWithMembers;
    });
  },

  /**
   * Resolve a cluster — mark it as resolved with a resolution strategy.
   */
  resolve(clusterId: string, resolution: "merged" | "not-duplicates"): void {
    const db = getDb();

    const existing = db
      .select()
      .from(duplicateClusters)
      .where(eq(duplicateClusters.id, clusterId))
      .get();

    if (!existing) {
      throw new Error(`Duplicate cluster not found: ${clusterId}`);
    }

    db.update(duplicateClusters)
      .set({
        status: "resolved",
        resolution,
        resolvedAt: sql`(datetime('now'))`,
      })
      .where(eq(duplicateClusters.id, clusterId))
      .run();
  },

  /**
   * Dismiss a cluster — mark it as dismissed (user decided they are not duplicates).
   */
  dismiss(clusterId: string): void {
    const db = getDb();

    const existing = db
      .select()
      .from(duplicateClusters)
      .where(eq(duplicateClusters.id, clusterId))
      .get();

    if (!existing) {
      throw new Error(`Duplicate cluster not found: ${clusterId}`);
    }

    db.update(duplicateClusters)
      .set({
        status: "dismissed",
        resolvedAt: sql`(datetime('now'))`,
      })
      .where(eq(duplicateClusters.id, clusterId))
      .run();
  },

  /**
   * Get a single cluster by ID with its members.
   */
  getById(clusterId: string): ClusterWithMembers | undefined {
    const db = getDb();

    const cluster = db
      .select()
      .from(duplicateClusters)
      .where(eq(duplicateClusters.id, clusterId))
      .get();

    if (!cluster) return undefined;

    const members = db
      .select()
      .from(duplicateClusterMembers)
      .where(eq(duplicateClusterMembers.clusterId, cluster.id))
      .all();

    return { cluster, members };
  },
} as const;
