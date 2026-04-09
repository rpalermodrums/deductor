import type { HTMLAttributes, ReactNode } from "react";

interface FormGridProps extends HTMLAttributes<HTMLDivElement> {
  readonly children: ReactNode;
}

export function FormGrid({ children, style, ...rest }: FormGridProps) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: 16,
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  );
}
