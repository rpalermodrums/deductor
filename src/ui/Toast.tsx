import type { HTMLAttributes, ReactNode } from "react";

type ToastVariant = "default" | "good" | "warn" | "bad" | "info";

interface ToastProps extends HTMLAttributes<HTMLDivElement> {
  readonly children: ReactNode;
  readonly variant?: ToastVariant;
  readonly visible?: boolean;
}

const variantBg: Record<ToastVariant, string> = {
  default: "var(--panel)",
  good: "var(--good)",
  warn: "var(--warn)",
  bad: "var(--bad)",
  info: "var(--info)",
};

export function Toast({ children, variant = "default", visible = true, style, ...rest }: ToastProps) {
  if (!visible) return null;

  return (
    <div
      role="alert"
      style={{
        position: "fixed",
        bottom: 20,
        right: 20,
        background: variantBg[variant],
        border: "4px solid var(--line)",
        borderRadius: "var(--radius)",
        padding: "12px 20px",
        fontSize: 13,
        fontWeight: 600,
        boxShadow: "4px 4px 0 var(--line)",
        zIndex: 2000,
        maxWidth: 400,
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  );
}
