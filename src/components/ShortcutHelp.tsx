import { useEffect, useRef } from "react";
import { Kbd } from "~/ui/Kbd";

interface ShortcutHelpProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

type ShortcutGroup = {
  readonly title: string;
  readonly shortcuts: ReadonlyArray<{
    readonly keys: ReadonlyArray<string>;
    readonly description: string;
  }>;
};

const SHORTCUT_GROUPS: ReadonlyArray<ShortcutGroup> = [
  {
    title: "Navigation",
    shortcuts: [
      { keys: ["g", "o"], description: "Go to Overview" },
      { keys: ["g", "p"], description: "Go to Profile" },
      { keys: ["g", "s"], description: "Go to Sources" },
      { keys: ["g", "i"], description: "Go to Imports" },
      { keys: ["g", "r"], description: "Go to Review" },
      { keys: ["g", "t"], description: "Go to Travel" },
      { keys: ["g", "b"], description: "Go to Business" },
      { keys: ["g", "d"], description: "Go to Personal Itemized" },
      { keys: ["g", "c"], description: "Go to City" },
      { keys: ["g", "e"], description: "Go to Exports" },
      { keys: ["g", "x"], description: "Go to Settings" },
    ],
  },
  {
    title: "Review inbox",
    shortcuts: [
      { keys: ["j"], description: "Next claim" },
      { keys: ["k"], description: "Previous claim" },
      { keys: ["a"], description: "Accept selected claim" },
      { keys: ["x"], description: "Reject selected claim" },
    ],
  },
  {
    title: "General",
    shortcuts: [
      { keys: ["?"], description: "Show this help" },
      { keys: ["Esc"], description: "Close drawer / modal" },
    ],
  },
];

export function ShortcutHelp({ open, onClose }: ShortcutHelpProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  // Trap Escape to close
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [open, onClose]);

  // Focus the panel when opened for accessibility
  useEffect(() => {
    if (open && panelRef.current) {
      panelRef.current.focus();
    }
  }, [open]);

  if (!open) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          background: "rgba(0, 0, 0, 0.3)",
          zIndex: 999,
        }}
      />
      {/* Dialog */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
        tabIndex={-1}
        style={{
          position: "fixed",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          background: "var(--panel)",
          border: "4px solid var(--line)",
          borderRadius: "var(--radius)",
          padding: "24px 28px",
          zIndex: 1000,
          width: "100%",
          maxWidth: 520,
          maxHeight: "80vh",
          overflow: "auto",
          boxShadow: "8px 8px 0 rgba(0,0,0,.08)",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 20,
          }}
        >
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
            Keyboard shortcuts
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts help"
            style={{
              background: "none",
              border: "none",
              fontSize: 20,
              cursor: "pointer",
              padding: "4px 8px",
              fontFamily: "var(--font)",
              color: "var(--ink)",
            }}
          >
            ✕
          </button>
        </div>

        {/* Groups */}
        {SHORTCUT_GROUPS.map((group) => (
          <div key={group.title} style={{ marginBottom: 20 }}>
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
              {group.title}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {group.shortcuts.map((shortcut) => (
                <div
                  key={shortcut.description}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "6px 0",
                  }}
                >
                  <span style={{ fontSize: 13 }}>{shortcut.description}</span>
                  <span style={{ display: "flex", gap: 4 }}>
                    {shortcut.keys.map((key) => (
                      <Kbd key={key}>{key}</Kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}

        {/* Footer hint */}
        <div
          style={{
            borderTop: "2px solid var(--line)",
            paddingTop: 12,
            fontSize: 12,
            color: "var(--muted)",
          }}
        >
          Press <Kbd>?</Kbd> to toggle this overlay. Two-key shortcuts use a
          500ms chord window.
        </div>
      </div>
    </>
  );
}
