import type { ReactNode } from 'react'
import type { Workspace } from '~/services/workspace'
import type { EvaluationSummary } from '~/services/evaluation'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

interface AppShellProps {
  readonly children: ReactNode
  readonly workspace: Workspace
  readonly summary: EvaluationSummary
}

export function AppShell({ children, workspace, summary }: AppShellProps) {
  return (
    <div className="app">
      <Sidebar workspaceName={workspace.name} summary={summary} />
      <main className="main">
        <Topbar workspaceName={workspace.name} taxYear={workspace.taxYear} summary={summary} />
        {children}
      </main>
    </div>
  )
}
