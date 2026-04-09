import type { HTMLAttributes, ReactNode } from 'react'

type NoteVariant = 'default' | 'good' | 'warn' | 'bad' | 'info'

interface NoteProps extends HTMLAttributes<HTMLDivElement> {
  readonly children: ReactNode
  readonly variant?: NoteVariant
}

const variantStyles: Record<
  NoteVariant,
  { bg: string; color?: string }
> = {
  default: { bg: 'var(--accent-bg)' },
  good: { bg: 'var(--good)', color: 'var(--good-ink)' },
  warn: { bg: 'var(--warn)', color: 'var(--warn-ink)' },
  bad: { bg: 'var(--bad)', color: 'var(--bad-ink)' },
  info: { bg: 'var(--info)', color: 'var(--info-ink)' },
}

export function Note({
  children,
  variant = 'default',
  style,
  ...rest
}: NoteProps) {
  const v = variantStyles[variant]

  return (
    <div
      style={{
        background: v.bg,
        color: v.color,
        border: '3px solid var(--line)',
        borderRadius: 'var(--radius)',
        padding: '12px 16px',
        fontSize: 13,
        lineHeight: 1.5,
        boxShadow: 'var(--shadow-sm)',
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  )
}
