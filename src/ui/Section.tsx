import type { HTMLAttributes, ReactNode } from "react";

interface SectionProps extends HTMLAttributes<HTMLElement> {
  readonly children: ReactNode;
  readonly title?: string;
}

export function Section({ children, title, style, ...rest }: SectionProps) {
  return (
    <section
      style={{
        background: 'var(--panel)',
        border: '4px solid var(--line)',
        borderRadius: 'var(--radius)',
        padding: 16,
        boxShadow: 'var(--shadow-md)',
        ...style,
      }}
      {...rest}
    >
      {title && (
        <h3
          style={{
            fontSize: 14,
            fontWeight: 700,
            fontFamily: 'var(--font-display)',
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            marginBottom: 12,
          }}
        >
          {title}
        </h3>
      )}
      {children}
    </section>
  );
}
