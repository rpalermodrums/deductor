import type { HTMLAttributes } from 'react'

type ChipVariant = 'default' | 'good' | 'warn' | 'bad' | 'info'

interface ChipProps extends HTMLAttributes<HTMLSpanElement> {
  readonly children: React.ReactNode
  readonly variant?: ChipVariant
}

const variantStyles: Record<
  ChipVariant,
  { bg: string; color?: string }
> = {
  default: { bg: 'var(--accent-bg)' },
  good: { bg: 'var(--good)', color: 'var(--good-ink)' },
  warn: { bg: 'var(--warn)', color: 'var(--warn-ink)' },
  bad: { bg: 'var(--bad)', color: 'var(--bad-ink)' },
  info: { bg: 'var(--info)', color: 'var(--info-ink)' },
}

export function Chip({
  children,
  variant = 'default',
  style,
  ...rest
}: ChipProps) {
  const v = variantStyles[variant]

  return (
    <span
      style={{
        display: 'inline-block',
        background: v.bg,
        color: v.color,
        border: '2px solid var(--line)',
        borderRadius: 'var(--radius)',
        padding: '4px 8px',
        fontSize: 12,
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '0.08em',
        lineHeight: 1,
        boxShadow: '1px 1px 0 var(--line)',
        ...style,
      }}
      {...rest}
    >
      {children}
    </span>
  )
}
