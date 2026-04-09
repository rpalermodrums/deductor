import type { HTMLAttributes, ReactNode } from "react";

interface GridProps extends HTMLAttributes<HTMLDivElement> {
  readonly children: ReactNode;
  readonly cols?: 2 | 3 | 4;
  readonly gap?: number;
}

export function Grid({ children, cols = 2, gap = 16, style, ...rest }: GridProps) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${cols}, 1fr)`,
        gap,
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  );
}
