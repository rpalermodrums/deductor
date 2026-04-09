/**
 * String distance utilities for fuzzy duplicate detection.
 */

/**
 * Compute the Levenshtein edit distance between two strings.
 * Uses the classic Wagner-Fischer dynamic programming approach
 * with a single-row optimisation for O(min(m,n)) space.
 */
export function levenshtein(a: string, b: string): number {
  // Normalise inputs so comparisons are case-insensitive
  const s = a.toLowerCase();
  const t = b.toLowerCase();

  if (s === t) return 0;
  if (s.length === 0) return t.length;
  if (t.length === 0) return s.length;

  // Ensure s is the shorter string (optimises space)
  const [short, long] =
    s.length <= t.length ? [s, t] : [t, s];

  const shortLen = short.length;
  const longLen = long.length;

  // Previous row of distances
  const prev = Array.from({ length: shortLen + 1 }, (_, i) => i);

  for (let j = 1; j <= longLen; j++) {
    let prevDiag = prev[0] ?? 0;
    prev[0] = j;

    for (let i = 1; i <= shortLen; i++) {
      const cost = short[i - 1] === long[j - 1] ? 0 : 1;
      const temp = prev[i] ?? 0;
      prev[i] = Math.min(
        (prev[i] ?? 0) + 1, // deletion
        (prev[i - 1] ?? 0) + 1, // insertion
        prevDiag + cost, // substitution
      );
      prevDiag = temp;
    }
  }

  return prev[shortLen] ?? 0;
}

/**
 * Return a similarity ratio between 0 and 1.
 * 1 means identical strings; 0 means completely different.
 */
export function similarity(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1; // two empty strings are identical
  return 1 - levenshtein(a, b) / maxLen;
}
