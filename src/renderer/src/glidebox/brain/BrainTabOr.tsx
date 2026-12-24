import { lazy, Suspense } from 'react'
import { useAppStoreEntry } from '@/store/use-app-store-keys'
import { isBrainTabShell } from '../../../../shared/glidebox/brain/brain-tab'

const BrainTab = lazy(() => import('./BrainTab'))

export type BrainTabProps = { tabId: string; worktreeId: string; isVisible: boolean }

/** A terminal tab that is really a Brain tab shows that instead of a terminal. */
export function BrainTabOr({
  children,
  ...props
}: BrainTabProps & { children: React.ReactNode }): React.JSX.Element {
  const shell = useAppStoreEntry(
    'tabsByWorktree',
    props.worktreeId,
    (tabs) => tabs?.find((tab) => tab.id === props.tabId)?.shellOverride
  )
  return shell && isBrainTabShell(shell) ? (
    <Suspense fallback={null}>
      <BrainTab {...props} shell={shell} />
    </Suspense>
  ) : (
    <>{children}</>
  )
}
