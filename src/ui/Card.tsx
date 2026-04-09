import { type HTMLAttributes, type ReactNode, useState } from 'react'

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  readonly children: ReactNode
}

export function Card({ children, style, ...rest }: CardProps) {
  const [hovered, setHovered] = useState(false)

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: 'var(--panel)',
        border: '4px solid var(--line)',
        borderRadius: 'var(--radius)',
        padding: 16,
        boxShadow: hovered
          ? '2px 2px 0 var(--line)'
          : 'var(--shadow-md)',
        transform: hovered ? 'translate(2px, 2px)' : undefined,
        transition: 'transform 0.12s, box-shadow 0.12s',
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  )
}
