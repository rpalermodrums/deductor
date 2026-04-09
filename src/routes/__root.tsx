/// <reference types="vite/client" />
import '~/styles/globals.css'
import '~/styles/shell.css'
import { type ReactNode, useState, useCallback } from 'react'
import {
  Outlet,
  createRootRoute,
  HeadContent,
  Scripts,
} from '@tanstack/react-router'
import { AppShell } from '~/components/AppShell'
import { ToastProvider } from '~/components/ToastProvider'
import { KeyboardShortcuts } from '~/components/KeyboardShortcuts'
import { ShortcutHelp } from '~/components/ShortcutHelp'
import { ErrorBoundary } from '~/components/ErrorBoundary'
import { getDefaultWorkspaceWithSummary } from '~/server/workspace'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1',
      },
      {
        title: 'Deduction Finder',
      },
    ],
  }),
  loader: () => getDefaultWorkspaceWithSummary(),
  component: RootComponent,
})

function RootComponent() {
  const { workspace, summary } = Route.useLoaderData()
  const [helpOpen, setHelpOpen] = useState(false)

  const toggleHelp = useCallback(() => {
    setHelpOpen((prev) => !prev)
  }, [])

  const closeHelp = useCallback(() => {
    setHelpOpen(false)
  }, [])

  return (
    <RootDocument>
      <ToastProvider>
        <KeyboardShortcuts onToggleHelp={toggleHelp} />
        <ShortcutHelp open={helpOpen} onClose={closeHelp} />
        <AppShell workspace={workspace} summary={summary}>
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </AppShell>
      </ToastProvider>
    </RootDocument>
  )
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
