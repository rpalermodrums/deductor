import {
  type ButtonHTMLAttributes,
  type ReactNode,
  useState,
} from 'react'

type ButtonVariant =
  | 'default'
  | 'primary'
  | 'good'
  | 'warn'
  | 'bad'
  | 'ghost'
type ButtonSize = 'default' | 'small'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly children: ReactNode
  readonly variant?: ButtonVariant
  readonly size?: ButtonSize
  readonly full?: boolean
}

const variantStyles: Record<
  ButtonVariant,
  { bg: string; hoverBg?: string; border: string; color: string }
> = {
  default: {
    bg: 'var(--panel)',
    border: '3px solid var(--line)',
    color: 'var(--ink)',
  },
  primary: {
    bg: 'var(--accent)',
    hoverBg: 'color-mix(in srgb, var(--accent) 85%, black)',
    border: '3px solid var(--line)',
    color: '#fff',
  },
  good: {
    bg: 'var(--good)',
    border: '3px solid var(--line)',
    color: 'var(--ink)',
  },
  warn: {
    bg: 'var(--warn)',
    border: '3px solid var(--line)',
    color: 'var(--ink)',
  },
  bad: {
    bg: 'var(--bad)',
    border: '3px solid var(--line)',
    color: 'var(--ink)',
  },
  ghost: {
    bg: 'transparent',
    border: '3px solid transparent',
    color: 'var(--ink)',
  },
}

const sizeStyles: Record<
  ButtonSize,
  { padding: string; fontSize: number }
> = {
  default: { padding: '8px 16px', fontSize: 13 },
  small: { padding: '4px 10px', fontSize: 12 },
}

export function Button({
  children,
  variant = 'default',
  size = 'default',
  full = false,
  style,
  ...rest
}: ButtonProps) {
  const [hovered, setHovered] = useState(false)
  const [pressed, setPressed] = useState(false)
  const v = variantStyles[variant]
  const s = sizeStyles[size]
  const isGhost = variant === 'ghost'

  const computeTransform = (): string | undefined => {
    if (isGhost) return undefined
    if (pressed) return 'translate(2px, 2px)'
    if (hovered) return 'translate(1px, 1px)'
    return undefined
  }

  const computeBoxShadow = (): string | undefined => {
    if (isGhost) return undefined
    if (pressed) return '0 0 0 var(--line)'
    if (hovered) return '1px 1px 0 var(--line)'
    return 'var(--shadow-sm)'
  }

  return (
    <button
      type="button"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setPressed(false) }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      style={{
        background: hovered && v.hoverBg ? v.hoverBg : v.bg,
        border: v.border,
        borderRadius: 'var(--radius)',
        color: v.color,
        padding: s.padding,
        fontSize: s.fontSize,
        fontWeight: 700,
        fontFamily: 'var(--font)',
        textTransform: 'uppercase',
        letterSpacing: '0.08em',
        cursor: 'pointer',
        width: full ? '100%' : undefined,
        boxShadow: computeBoxShadow(),
        transform: computeTransform(),
        transition: 'transform 0.1s, box-shadow 0.1s, background 0.1s',
        ...style,
      }}
      {...rest}
    >
      {children}
    </button>
  )
}
