// The Brain tab with an invented project and an engine that keeps its notes in memory.
import { Toaster } from '@/components/ui/sonner'
import { ConfirmationDialogProvider } from '@/components/dismiss/confirmation/confirmation-dialog'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import { brainTabShell } from '../../../../shared/glidebox/brain/brain-tab'
import { EMPTY_GLIDEBOX_CONFIG } from '../../../../shared/glidebox/glidebox-config'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { useGlideboxStore } from '../glidebox-store'
import { makeEngine, ROOT } from './brain-demo-engine'
import BrainTab from './BrainTab'

const WORKTREE = `repo-1::${ROOT}`

const setup = (size: number) => (): void => {
  const snapshot = (options: Record<string, string | number | boolean>) => ({
    path: '',
    problems: [],
    config: { ...EMPTY_GLIDEBOX_CONFIG, options }
  })
  useGlideboxStore.setState(snapshot({}))
  Object.assign(window.api, {
    glidebox: {
      brain: makeEngine(size),
      patch: async (changes: Record<string, boolean>) => snapshot(changes)
    }
  })
}

const store = {
  worktreesByRepo: {
    'repo-1': [
      makeWorktree({
        id: WORKTREE,
        repoId: 'repo-1',
        path: ROOT,
        displayName: 'garden-planner',
        hostId: 'local'
      })
    ]
  }
}

const show = (width: string, height: string) => (): React.JSX.Element => (
  <ConfirmationDialogProvider>
    <div style={{ width, height, display: 'flex' }}>
      <BrainTab tabId="brain-demo" worktreeId={WORKTREE} isVisible shell={brainTabShell()} />
    </div>
    <Toaster />
  </ConfirmationDialogProvider>
)

const whole = show('calc(100vw - 32px)', 'calc(100vh - 32px)')

/** Fills the window: open it in a browser to try every screen. */
export const demo = defineFixture({ store, setup: setup(620), render: whole })
export const small = defineFixture({ store, setup: setup(0), render: whole })
export const huge = defineFixture({ store, setup: setup(5000), render: whole })
export const narrow = defineFixture({ store, setup: setup(620), render: show('400px', '640px') })
