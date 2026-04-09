import type { HTMLAttributes, ReactNode } from "react";

interface EmptyStateProps extends HTMLAttributes<HTMLDivElement> {
  readonly children?: ReactNode;
  readonly message?: string;
  /** Optional guidance text shown below the main message */
  readonly hint?: string;
}

export function EmptyState({ children, message, hint, style, ...rest }: EmptyStateProps) {
  return (
    <div
      role="status"
      style={{
        border: "4px dashed var(--soft)",
        borderRadius: "var(--radius)",
        padding: 40,
        textAlign: "center",
        color: "var(--muted)",
        ...style,
      }}
      {...rest}
    >
      {children ?? (
        <div>
          <div
            style={{
              fontSize: 13,
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
            }}
          >
            {message ?? "Nothing here yet"}
          </div>
          {hint && (
            <div
              style={{
                fontSize: 12,
                fontWeight: 400,
                marginTop: 8,
                lineHeight: 1.5,
                textTransform: "none",
                letterSpacing: "normal",
              }}
            >
              {hint}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
