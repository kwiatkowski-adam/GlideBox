// A Brain tab is saved as a terminal tab whose shell has this name, like a Git tab. No program runs in it.

const SHELL = 'glidebox-brain'

/** What a Brain tab saves as its shell; `session` is the agent session whose uses to show first. */
export const brainTabShell = (session?: string): string => (session ? `${SHELL}:${session}` : SHELL)
export const isBrainTabShell = (shell: string | null | undefined): boolean =>
  shell === SHELL || shell?.startsWith(`${SHELL}:`) === true
export const brainTabSession = (shell: string): string | null =>
  shell.slice(SHELL.length + 1) || null
