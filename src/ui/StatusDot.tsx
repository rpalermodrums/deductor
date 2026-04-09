import type { HTMLAttributes } from "react";

type StatusDotVariant = "default" | "good" | "warn" | "bad" | "info";

interface StatusDotProps extends HTMLAttributes<HTMLSpanElement> {
  readonly variant?: StatusDotVariant;
  readonly size?: number;
}

const variantColor: Record<StatusDotVariant, string> = {
  default: "var(--muted)",
  good: "#4caf50",
  warn: "#f5a623",
  bad: "#e74c3c",
  info: "#2196f3",
};

export function StatusDot({ variant = "default", size = 10, style, ...rest }: StatusDotProps) {
  return (
    <span
      style={{
        display: "inline-block",
        width: size,
        height: size,
        borderRadius: "50%",
        background: variantColor[variant],
        flexShrink: 0,
        ...style,
      }}
      {...rest}
    />
  );
}
