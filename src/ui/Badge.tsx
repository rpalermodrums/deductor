import type { HTMLAttributes } from 'react'

type BadgeVariant = 'default' | 'good' | 'warn' | 'bad' | 'info'

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  readonly children: React.ReactNode
  readonly variant?: BadgeVariant
}

const variantStyles: Record<
  BadgeVariant,
  { bg: string; color?: string }
> = {
  default: { bg: 'var(--accent-bg)' },
  good: { bg: 'var(--good)', color: 'var(--good-ink)' },
  warn: { bg: 'var(--warn)', color: 'var(--warn-ink)' },
  bad: { bg: 'var(--bad)', color: 'var(--bad-ink)' },
  info: { bg: 'var(--info)', color: 'var(--info-ink)' },
}

export function Badge({
  children,
  variant = 'default',
  style,
  ...rest
}: BadgeProps) {
  const v = variantStyles[variant]

  return (
    <span
      style={{
        display: 'inline-block',
        background: v.bg,
        color: v.color,
        border: '2px solid var(--line)',
        borderRadius: 'var(--radius)',
        padding: '2px 6px',
        fontSize: 11,
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '0.08em',
        lineHeight: 1.2,
        boxShadow: '1px 1px 0 var(--line)',
        ...style,
      }}
      {...rest}
    >
      {children}
    </span>
  )
}
