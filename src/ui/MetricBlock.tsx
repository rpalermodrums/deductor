import type { HTMLAttributes } from "react";

interface MetricBlockProps extends HTMLAttributes<HTMLDivElement> {
  readonly value: string | number;
  readonly label: string;
}

export function MetricBlock({ value, label, style, ...rest }: MetricBlockProps) {
  return (
    <div
      style={{
        background: "var(--panel)",
        border: '4px solid var(--line)',
        borderRadius: 'var(--radius)',
        padding: 16,
        textAlign: 'center',
        boxShadow: 'var(--shadow-md)',
        ...style,
      }}
      {...rest}
    >
      <div
        style={{
          fontSize: 34,
          fontWeight: 700,
          lineHeight: 1.1,
          fontFamily: "var(--mono)",
        }}
      >
        {value}
      </div>
      <div
        style={{
          fontSize: 11,
          fontWeight: 700,
          textTransform: "uppercase",
          letterSpacing: "0.08em",
          color: "var(--muted)",
          marginTop: 4,
        }}
      >
        {label}
      </div>
    </div>
  );
}
