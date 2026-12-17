// On its own so the terminal's focus code can ask it without loading the file browser.

export const fileListElement = (tabId: string): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-glidebox-file-list="${CSS.escape(tabId)}"]`)

/** The tab that was asked for last while its list was not on screen yet. */
let waiting: string | null = null

/** Puts the keyboard in a file browser's list; false when the tab shows none. */
export function focusFileList(tabId: string, onlyIfUnclaimed = false): boolean {
  const list = fileListElement(tabId)
  waiting = list ? null : tabId
  const active = document.activeElement
  // A name being typed, or the search field, keeps the keyboard.
  const typing =
    (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) &&
    list?.closest('.gbf')?.contains(active)
  if (list && !typing && !(onlyIfUnclaimed && active && active !== document.body)) {
    list.focus({ preventScroll: true })
  }
  return list !== null
}

/** For a list that has just appeared: takes the keyboard if it was meant for it. */
export function focusNewFileList(tabId: string): void {
  if (waiting === tabId) {
    focusFileList(tabId)
  }
}
