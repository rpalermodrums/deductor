import { useEffect, useRef, useCallback } from "react";
import { useRouter } from "@tanstack/react-router";

/**
 * Route shortcuts using a two-key chord system.
 * Press `g` then a route key within CHORD_TIMEOUT_MS.
 */
const CHORD_TIMEOUT_MS = 500;

const ROUTE_CHORDS: Record<string, string> = {
  o: "/overview",
  p: "/profile",
  s: "/sources",
  i: "/imports",
  r: "/review",
  t: "/travel",
  b: "/business",
  d: "/itemized",
  c: "/city",
  e: "/exports",
  x: "/settings",
};

interface KeyboardShortcutsProps {
  readonly onToggleHelp: () => void;
  /** Claim list navigation for the review inbox */
  readonly reviewHandlers?: {
    readonly onNext: () => void;
    readonly onPrev: () => void;
    readonly onAccept: () => void;
    readonly onReject: () => void;
  };
}

export function KeyboardShortcuts({
  onToggleHelp,
  reviewHandlers,
}: KeyboardShortcutsProps) {
  const router = useRouter();
  const chordPendingRef = useRef(false);
  const chordTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearChord = useCallback(() => {
    chordPendingRef.current = false;
    if (chordTimerRef.current) {
      clearTimeout(chordTimerRef.current);
      chordTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore when user is typing in an input, textarea, select, or contenteditable
      const target = e.target as HTMLElement;
      const tagName = target.tagName.toLowerCase();
      if (
        tagName === "input" ||
        tagName === "textarea" ||
        tagName === "select" ||
        target.isContentEditable
      ) {
        return;
      }

      // If a chord is pending, check for a route key
      if (chordPendingRef.current) {
        clearChord();
        const route = ROUTE_CHORDS[e.key];
        if (route) {
          e.preventDefault();
          router.navigate({ to: route });
        }
        return;
      }

      // Start a chord on `g`
      if (e.key === "g" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        chordPendingRef.current = true;
        chordTimerRef.current = setTimeout(() => {
          chordPendingRef.current = false;
        }, CHORD_TIMEOUT_MS);
        return;
      }

      // `?` — show shortcut help
      if (e.key === "?" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        onToggleHelp();
        return;
      }

      // Review inbox keys (j/k/a/x) — only when handlers are provided
      if (reviewHandlers) {
        switch (e.key) {
          case "j":
            e.preventDefault();
            reviewHandlers.onNext();
            return;
          case "k":
            e.preventDefault();
            reviewHandlers.onPrev();
            return;
          case "a":
            e.preventDefault();
            reviewHandlers.onAccept();
            return;
          case "x":
            e.preventDefault();
            reviewHandlers.onReject();
            return;
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      clearChord();
    };
  }, [router, onToggleHelp, reviewHandlers, clearChord]);

  // Cleanup chord timer on unmount
  useEffect(() => {
    return () => {
      if (chordTimerRef.current) {
        clearTimeout(chordTimerRef.current);
      }
    };
  }, []);

  return null;
}
