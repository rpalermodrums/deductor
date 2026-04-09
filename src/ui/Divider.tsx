import type { HTMLAttributes } from "react";

interface DividerProps extends HTMLAttributes<HTMLHRElement> {
  readonly spacing?: number;
}

export function Divider({ spacing = 16, style, ...rest }: DividerProps) {
  return (
    <hr
      style={{
        border: "none",
        borderTop: "2px solid var(--line)",
        margin: `${spacing}px 0`,
        ...style,
      }}
      {...rest}
    />
  );
}
