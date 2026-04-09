import type { HTMLAttributes, ReactNode } from "react";

interface FieldProps extends HTMLAttributes<HTMLDivElement> {
  readonly label: string;
  readonly children: ReactNode;
  readonly htmlFor?: string;
}

export function Field({ label, children, htmlFor, style, ...rest }: FieldProps) {
  return (
    <div style={{ marginBottom: 12, ...style }} {...rest}>
      <label htmlFor={htmlFor}>{label}</label>
      {children}
    </div>
  );
}
