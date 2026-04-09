import type { HTMLAttributes, ReactNode } from "react";

interface StackProps extends HTMLAttributes<HTMLDivElement> {
  readonly children: ReactNode;
  readonly gap?: number;
}

export function Stack({ children, gap = 12, style, ...rest }: StackProps) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap,
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  );
}
