import { Brain } from 'lucide-react'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { brainIsHere, openSessionUses } from './brain-tabs'

/** In the menu of a chat: what the Brain gave this session. */
export function SessionUsesMenuItem({
  worktreeId,
  sessionId
}: {
  worktreeId: string
  sessionId: string
}): React.JSX.Element | null {
  return brainIsHere() ? (
    <DropdownMenuItem onSelect={() => openSessionUses(worktreeId, sessionId)}>
      <Brain />
      What this session used
    </DropdownMenuItem>
  ) : null
}
