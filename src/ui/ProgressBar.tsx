import type { HTMLAttributes } from "react";

interface ProgressBarProps extends HTMLAttributes<HTMLDivElement> {
  readonly value: number; // 0-100
  readonly label?: string;
}

export function ProgressBar({ value, label, style, ...rest }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, value));

  return (
    <div style={style} {...rest}>
      {label && (
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            color: "var(--muted)",
            marginBottom: 4,
          }}
        >
          {label} {clamped}%
        </div>
      )}
      <div
        style={{
          height: 18,
          border: "2px solid var(--line)",
          borderRadius: "var(--radius)",
          background: "var(--panel)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${clamped}%`,
            background: "var(--accent)",
            transition: "width 0.3s ease",
          }}
        />
      </div>
    </div>
  );
}
