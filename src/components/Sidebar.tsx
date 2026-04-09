import { Link, useLocation } from '@tanstack/react-router'
import type { EvaluationSummary } from '~/services/evaluation'
import { formatMoney } from '~/lib/format'

const ROUTES = [
  { path: '/overview', label: 'Overview' },
  { path: '/profile', label: 'Tax Profile' },
  { path: '/sources', label: 'Data Sources' },
  { path: '/imports', label: 'Imports' },
  { path: '/review', label: 'Review Inbox' },
  { path: '/travel', label: 'Travel Review' },
  { path: '/business', label: 'Business Expenses' },
  { path: '/itemized', label: 'Personal Itemized' },
  { path: '/city', label: 'NY / NYC Review' },
  { path: '/exports', label: 'Export Packet' },
  { path: '/settings', label: 'Settings' },
] as const

function getCurrentPageLabel(pathname: string): string {
  const route = ROUTES.find((r) => pathname.startsWith(r.path))
  return route?.label ?? 'Overview'
}

interface SidebarProps {
  readonly workspaceName: string
  readonly summary: EvaluationSummary
}

export function Sidebar({ workspaceName, summary }: SidebarProps) {
  const location = useLocation()
  const currentPage = getCurrentPageLabel(location.pathname)

  return (
    <aside className="sidebar">
      <div className="brand">
        <h1>Deduction Finder</h1>
        <p>Local-first deduction reconstruction for self-employed NYC filers.</p>
      </div>

      <nav className="nav" aria-label="Main navigation">
        {ROUTES.map((route) => (
          <Link
            key={route.path}
            to={route.path}
            activeOptions={{ exact: route.path === '/overview' }}
            activeProps={{ className: 'active' }}
          >
            {route.label}
          </Link>
        ))}
      </nav>

      <div className="sidebar-section">
        <div className="eyebrow">{workspaceName}</div>
        <div className="sidebar-kpis">
          <div className="mini">
            <div className="label">Accepted business</div>
            <div className="val">{formatMoney(summary.acceptedBusinessMinor)}</div>
          </div>
          <div className="mini">
            <div className="label">Claims needing attention</div>
            <div className="val">{summary.unresolvedCount}</div>
          </div>
          <div className="mini">
            <div className="label">Duplicate clusters</div>
            <div className="val">{summary.duplicateClusterCount}</div>
          </div>
        </div>
      </div>

      <div className="sidebar-section tiny">
        <strong>Current page:</strong> {currentPage}
        <br />
        <strong>Mode:</strong> Demo
        <br />
      </div>
    </aside>
  )
}
