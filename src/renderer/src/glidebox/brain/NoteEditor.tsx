import { useId, useState } from 'react'
import { ArrowLeft, X } from 'lucide-react'
import { GitHubMarkdownComposer } from '@/components/github/GitHubMarkdownComposer'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { extractIpcErrorMessage } from '@/runtime/errors/ipc-error'
import { BRAIN_NOTE_KINDS } from '../../../../shared/glidebox/brain/brain-types'
import { isChanged, mayLeave, saveDraft, useTab } from './brain-actions'
import { brainTab, patchBrainTab, type NoteDraft } from './brain-state'
import { NOTE_KINDS, rove, Tool } from './BrainParts'

const MAX_TITLE = 120
const MAX_LINE = 300
const MAX_TEXT = 20_000

export function NoteEditor({ draft }: { draft: NoteDraft }): React.JSX.Element {
  const tab = useTab()
  const { tabId } = tab
  const id = useId()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const change = (changes: Partial<NoteDraft>): void => {
    // The editor answers late sometimes; the newest draft is in the store.
    const now = brainTab(tabId)?.draft
    if (now) {
      patchBrainTab(tabId, { draft: { ...now, ...changes } })
    }
  }
  const tooLong = draft.body.length > MAX_TEXT
  const noTitle = draft.title.trim() === ''
  const noText = draft.body.trim() === ''
  const [tried, setTried] = useState(false)
  const save = (): void => {
    const now = brainTab(tabId)?.draft
    if (!now || saving) {
      return
    }
    if (noTitle || noText || tooLong) {
      setTried(true)
      if (noTitle) {
        document.getElementById(`${id}title`)?.focus()
      }
      return
    }
    setSaving(true)
    setError(null)
    void saveDraft(tab, now)
      .catch((failure) => setError(extractIpcErrorMessage(failure, 'The note was not saved.')))
      .finally(() => setSaving(false))
  }
  const leave = async (): Promise<void> => {
    if (await mayLeave(tab)) {
      patchBrainTab(tabId, { draft: null })
    }
  }
  const mac = getShortcutPlatform() === 'darwin'
  return (
    <form
      className="gbb-page"
      aria-label={draft.update ? 'Edit note' : 'New note'}
      onSubmit={(event) => {
        event.preventDefault()
        save()
      }}
      onKeyDown={(event) => {
        if ((mac ? event.metaKey : event.ctrlKey) && !event.altKey && event.key === 's') {
          event.preventDefault()
          event.stopPropagation()
          save()
        }
      }}
      // On the way down: the text editor keeps Esc for itself, even when it has nothing to close.
      onKeyDownCapture={(event) => {
        const { target } = event
        // The fields for a link or a picture close themselves, and so do menus.
        const other =
          target instanceof HTMLInputElement &&
          target.type !== 'checkbox' &&
          !target.id.startsWith(id)
        const menu = document.querySelector(
          '[data-radix-popper-content-wrapper] :is([role=menu], [role=listbox], [role=dialog])'
        )
        if (event.key === 'Escape' && !other && !menu && !isImeOwnedKeyboardEvent(event)) {
          event.preventDefault()
          event.stopPropagation()
          void leave()
        }
      }}
    >
      <div className="gbb-page-bar">
        {tab.narrow ? (
          <Tool label="Back (Esc)" onClick={() => void leave()}>
            <ArrowLeft />
          </Tool>
        ) : null}
        <b>{draft.update ? 'Edit note' : 'New note'}</b>
        <span className="gbg-space" />
        <button type="submit" className="gbb-do" data-main disabled={saving}>
          {saving ? 'Saving' : 'Save'}
          <ShortcutKeyCombo keys={mac ? ['⌘', 'S'] : ['Ctrl', 'S']} />
        </button>
        {tab.narrow ? null : (
          <Tool
            label={isChanged(draft) ? 'Discard and close (Esc)' : 'Close (Esc)'}
            onClick={() => void leave()}
          >
            <X />
          </Tool>
        )}
      </div>
      <div className="gbf-scroll scrollbar-sleek gbb-page-body gbb-form">
        {error ? (
          <p className="gbb-notice" role="alert">
            {error}
          </p>
        ) : null}
        <label htmlFor={`${id}title`}>Title</label>
        <input
          id={`${id}title`}
          autoFocus
          dir="auto"
          maxLength={MAX_TITLE}
          value={draft.title}
          placeholder="One idea, as a short sentence"
          aria-invalid={tried && noTitle}
          aria-describedby={`${id}need`}
          onChange={(event) => change({ title: event.target.value })}
        />
        {tried && noTitle ? (
          <small id={`${id}need`} className="gbb-need" role="alert">
            A note needs a title.
          </small>
        ) : null}
        <label htmlFor={`${id}line`}>When does this matter?</label>
        <input
          id={`${id}line`}
          dir="auto"
          maxLength={MAX_LINE}
          value={draft.description}
          placeholder="Read this before…"
          onChange={(event) => change({ description: event.target.value })}
        />
        <small>Agents find the note by this line and its title.</small>
        <span id={`${id}kind`} className="gbb-label">
          Kind
        </span>
        <div
          className="gbb-choices"
          role="radiogroup"
          aria-labelledby={`${id}kind`}
          onKeyDown={rove}
        >
          {BRAIN_NOTE_KINDS.map((kind) => (
            <button
              tabIndex={draft.kind === kind ? 0 : -1}
              key={kind}
              type="button"
              role="radio"
              aria-checked={draft.kind === kind}
              onClick={() => change({ kind })}
            >
              {NOTE_KINDS[kind]}
            </button>
          ))}
        </div>
        <span className="gbb-label">Text</span>
        <GitHubMarkdownComposer
          value={draft.body}
          placeholder="What should an agent know? Link other notes with [[title]]."
          minHeightClassName="min-h-56"
          onChange={(body) => change({ body })}
          onSubmitShortcut={save}
        />
        {tried && noText ? (
          <small className="gbb-need" role="alert">
            A note needs a text.
          </small>
        ) : null}
        {tooLong ? (
          <small role="alert">
            {draft.body.length - MAX_TEXT} characters too long. Split it into two notes.
          </small>
        ) : null}
        {draft.update ? null : (
          <label className="gbb-check">
            <input
              type="checkbox"
              checked={draft.everywhere ?? false}
              onChange={(event) => change({ everywhere: event.target.checked })}
            />
            Use in every project
          </label>
        )}
      </div>
    </form>
  )
}
