import { useCallback, useState } from 'react'
import { Button, Chip } from '~/ui'
import { ConfirmDialog } from '~/components/ConfirmDialog'
import { useToast } from '~/components/ToastProvider'
import { seedDemo, resetBlank } from '~/server/demo'
import type { EvaluationSummary } from '~/services/evaluation'

type ConfirmTarget = 'reload' | 'blank' | null

interface TopbarProps {
  readonly workspaceName: string
  readonly taxYear: number
  readonly summary: EvaluationSummary
}

export function Topbar({ workspaceName, taxYear, summary }: TopbarProps) {
  const { addToast } = useToast()
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget>(null)
  const [busy, setBusy] = useState(false)

  const executeReloadDemo = useCallback(async () => {
    try {
      setBusy(true)
      await seedDemo()
      addToast('Demo workspace loaded.', 'good')
      window.location.reload()
    } catch {
      addToast('Failed to load demo workspace.', 'bad')
    } finally {
      setBusy(false)
      setConfirmTarget(null)
    }
  }, [addToast])

  const executeBlank = useCallback(async () => {
    try {
      setBusy(true)
      await resetBlank()
      addToast('Workspace reset to blank.', 'good')
      window.location.reload()
    } catch {
      addToast('Failed to reset workspace.', 'bad')
    } finally {
      setBusy(false)
      setConfirmTarget(null)
    }
  }, [addToast])

  const handleConfirm = useCallback(() => {
    if (confirmTarget === 'reload') {
      void executeReloadDemo()
    } else if (confirmTarget === 'blank') {
      void executeBlank()
    }
  }, [confirmTarget, executeReloadDemo, executeBlank])

  const handleCancel = useCallback(() => {
    setConfirmTarget(null)
  }, [])

  const confirmConfig: Record<
    Exclude<ConfirmTarget, null>,
    { title: string; message: string; confirmLabel: string; variant: 'default' | 'danger' }
  > = {
    reload: {
      title: 'Reload seeded demo?',
      message:
        'This will replace your current workspace data with the demo dataset. This action cannot be undone.',
      confirmLabel: 'Reload demo',
      variant: 'danger',
    },
    blank: {
      title: 'Start blank workspace?',
      message:
        'This will permanently delete all current workspace data and start fresh. This action cannot be undone.',
      confirmLabel: 'Start blank',
      variant: 'danger',
    },
  }

  const activeConfirm = confirmTarget ? confirmConfig[confirmTarget] : null

  return (
    <>
      <div className="topbar">
        <div className="left">
          <Chip>{workspaceName}</Chip>
          <Chip>Tax Year {String(taxYear)}</Chip>
          <Chip variant="good">{summary.totalClaims} claims</Chip>
          <Chip variant="warn">{summary.travelReviewCount} travel reviews</Chip>
          <Chip variant="bad">{summary.unresolvedCount} unresolved</Chip>
        </div>
        <div className="right">
          <Button
            size="small"
            disabled={busy}
            onClick={() => setConfirmTarget('reload')}
          >
            Reload seeded demo
          </Button>
          <Button
            size="small"
            disabled={busy}
            onClick={() => setConfirmTarget('blank')}
          >
            Start blank
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmTarget !== null}
        title={activeConfirm?.title ?? ''}
        message={activeConfirm?.message ?? ''}
        confirmLabel={activeConfirm?.confirmLabel}
        variant={activeConfirm?.variant}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </>
  )
}
