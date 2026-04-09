import type { HTMLAttributes } from "react";

interface KbdProps extends HTMLAttributes<HTMLElement> {
  readonly children: React.ReactNode;
}

export function Kbd({ children, style, ...rest }: KbdProps) {
  return (
    <kbd
      style={{
        display: "inline-block",
        background: "var(--accent)",
        border: "2px solid var(--line)",
        borderRadius: "var(--radius)",
        padding: "2px 6px",
        fontSize: 11,
        fontFamily: "var(--mono)",
        fontWeight: 600,
        lineHeight: 1.4,
        ...style,
      }}
      {...rest}
    >
      {children}
    </kbd>
  );
}
