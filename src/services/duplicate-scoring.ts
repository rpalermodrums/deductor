/**
 * Duplicate-scoring heuristics (DUP-01).
 *
 * Scores pairs of claims for duplicate likelihood using four match types,
 * each producing a deterministic numeric score and human-readable rationale.
 *
 * This module intentionally does NOT cluster or merge — that is DUP-02 / DUP-03.
 */

import { type Claim, ClaimService } from "~/services/claim";
import { levenshtein } from "~/lib/string-distance";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type MatchType = "exact-hint" | "amount-date" | "vendor-amount" | "fuzzy";

export type DuplicateScore = {
  readonly claimAId: string;
  readonly claimBId: string;
  readonly score: number; // 0-100 confidence that these are duplicates
  readonly rationale: string[];
  readonly matchType: MatchType;
};

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Maximum days apart for vendor+amount matching. */
const VENDOR_AMOUNT_DAY_WINDOW = 30;

/** Maximum Levenshtein distance for fuzzy title match. */
const FUZZY_TITLE_MAX_DISTANCE = 3;

/** Maximum relative difference for fuzzy amount comparison (10%). */
const FUZZY_AMOUNT_TOLERANCE = 0.1;

// ---------------------------------------------------------------------------
// Date helpers
// ---------------------------------------------------------------------------

function parseDate(iso: string): Date {
  return new Date(iso);
}

function daysBetween(dateA: string, dateB: string): number {
  const msPerDay = 86_400_000;
  const a = parseDate(dateA);
  const b = parseDate(dateB);
  return Math.abs(Math.round((a.getTime() - b.getTime()) / msPerDay));
}

// ---------------------------------------------------------------------------
// Individual heuristic scorers
// ---------------------------------------------------------------------------

function scoreExactHint(a: Claim, b: Claim): DuplicateScore | null {
  if (!a.duplicateHintKey || !b.duplicateHintKey) return null;
  if (a.duplicateHintKey !== b.duplicateHintKey) return null;

  return {
    claimAId: a.id,
    claimBId: b.id,
    score: 90,
    rationale: [
      `Both claims share the same duplicate hint key "${a.duplicateHintKey}".`,
    ],
    matchType: "exact-hint",
  };
}

function scoreAmountDate(a: Claim, b: Claim): DuplicateScore | null {
  if (a.amountMinor !== b.amountMinor) return null;
  if (a.date !== b.date) return null;

  // "Different sources" — at least one of sourceDocumentId or importJobId must differ
  const sameSources =
    a.sourceDocumentId === b.sourceDocumentId &&
    a.importJobId === b.importJobId;
  if (sameSources) return null;

  return {
    claimAId: a.id,
    claimBId: b.id,
    score: 75,
    rationale: [
      `Same amount ($${(a.amountMinor / 100).toFixed(2)}) on the same date (${a.date}).`,
      "Claims originate from different sources.",
    ],
    matchType: "amount-date",
  };
}

function scoreVendorAmount(a: Claim, b: Claim): DuplicateScore | null {
  if (!a.vendor || !b.vendor) return null;
  if (a.vendor.toLowerCase() !== b.vendor.toLowerCase()) return null;
  if (a.amountMinor !== b.amountMinor) return null;

  const gap = daysBetween(a.date, b.date);
  if (gap > VENDOR_AMOUNT_DAY_WINDOW) return null;

  const rationale = [
    `Same vendor "${a.vendor}" and same amount ($${(a.amountMinor / 100).toFixed(2)}).`,
  ];
  if (gap === 0) {
    rationale.push("Both claims are on the same date.");
  } else {
    rationale.push(`Claims are ${gap} day${gap === 1 ? "" : "s"} apart (within ${VENDOR_AMOUNT_DAY_WINDOW}-day window).`);
  }

  return {
    claimAId: a.id,
    claimBId: b.id,
    score: 60,
    rationale,
    matchType: "vendor-amount",
  };
}

function scoreFuzzy(a: Claim, b: Claim): DuplicateScore | null {
  if (!a.title || !b.title) return null;

  const distance = levenshtein(a.title, b.title);
  if (distance >= FUZZY_TITLE_MAX_DISTANCE) return null;

  // Amount within 10%
  const maxAmount = Math.max(a.amountMinor, b.amountMinor);
  if (maxAmount === 0) return null;
  const amountDiff = Math.abs(a.amountMinor - b.amountMinor);
  if (amountDiff / maxAmount > FUZZY_AMOUNT_TOLERANCE) return null;

  const rationale = [
    `Titles are similar (edit distance ${distance}): "${a.title}" vs "${b.title}".`,
  ];
  if (a.amountMinor === b.amountMinor) {
    rationale.push(`Amounts are identical ($${(a.amountMinor / 100).toFixed(2)}).`);
  } else {
    rationale.push(
      `Amounts are within 10%: $${(a.amountMinor / 100).toFixed(2)} vs $${(b.amountMinor / 100).toFixed(2)}.`,
    );
  }

  return {
    claimAId: a.id,
    claimBId: b.id,
    score: 40,
    rationale,
    matchType: "fuzzy",
  };
}

// ---------------------------------------------------------------------------
// Pair scorer — returns the highest-confidence match between two claims
// ---------------------------------------------------------------------------

function scorePairImpl(a: Claim, b: Claim): DuplicateScore | null {
  // Try heuristics in descending score order; return the first (strongest) hit.
  const exactHint = scoreExactHint(a, b);
  if (exactHint) return exactHint;

  const amountDate = scoreAmountDate(a, b);
  if (amountDate) return amountDate;

  const vendorAmount = scoreVendorAmount(a, b);
  if (vendorAmount) return vendorAmount;

  const fuzzy = scoreFuzzy(a, b);
  if (fuzzy) return fuzzy;

  return null;
}

// ---------------------------------------------------------------------------
// Early-exit helpers for scoreAll
// ---------------------------------------------------------------------------

/**
 * Returns true when two claims are far enough apart in time that the
 * only possible match type would be exact-hint (which does not care about dates).
 * This lets us skip the O(1) date-parse + comparison for most pairs.
 */
function canSkipByDate(a: Claim, b: Claim): boolean {
  // If either has a hint key, we must check (exact-hint ignores dates)
  if (a.duplicateHintKey && b.duplicateHintKey) return false;

  // If dates differ by year prefix alone, skip (cheap string comparison)
  const yearA = a.date.slice(0, 4);
  const yearB = b.date.slice(0, 4);
  if (yearA !== yearB) return true;

  // More-precise check: if month gap > 2, the 30-day window cannot match
  const monthA = Number(a.date.slice(5, 7));
  const monthB = Number(b.date.slice(5, 7));
  if (Math.abs(monthA - monthB) > 2) return true;

  return false;
}

// ---------------------------------------------------------------------------
// Public service
// ---------------------------------------------------------------------------

export const DuplicateScoringService = {
  /**
   * Score all potential duplicate pairs among non-archived claims
   * in the given workspace.
   *
   * Runtime is O(n^2) in the worst case, but early exits on date and
   * category proximity keep the constant factor small for typical data.
   */
  scoreAll(workspaceId: string): DuplicateScore[] {
    const allClaims = ClaimService.list(workspaceId);
    const visible = allClaims.filter((c) => !c.archived);
    const results: DuplicateScore[] = [];

    for (let i = 0; i < visible.length; i++) {
      const a = visible[i];
      if (!a) continue;
      for (let j = i + 1; j < visible.length; j++) {
        const b = visible[j];
        if (!b) continue;

        // Early exit: dates too far apart and no shared hint key
        if (canSkipByDate(a, b)) continue;

        const match = scorePairImpl(a, b);
        if (match) {
          results.push(match);
        }
      }
    }

    // Deterministic ordering: highest score first, then by claimAId, then claimBId
    results.sort((x, y) => {
      if (y.score !== x.score) return y.score - x.score;
      if (x.claimAId !== y.claimAId) return x.claimAId < y.claimAId ? -1 : 1;
      return x.claimBId < y.claimBId ? -1 : 1;
    });

    return results;
  },

  /**
   * Score a single pair of claims.
   * Returns the strongest match, or a zero-score "no match" result.
   */
  scorePair(claimA: Claim, claimB: Claim): DuplicateScore {
    const match = scorePairImpl(claimA, claimB);
    if (match) return match;

    return {
      claimAId: claimA.id,
      claimBId: claimB.id,
      score: 0,
      rationale: ["No duplicate signals detected."],
      matchType: "fuzzy", // default when nothing matched
    };
  },
} as const;
