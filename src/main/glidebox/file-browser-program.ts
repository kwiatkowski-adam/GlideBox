import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileBrowserStartPath, isFileBrowserShell } from '../../shared/glidebox/file-browser'

const PROGRAM = 'glidebox-spf'

/** The program and arguments behind a file browser tab's shell; null for every ordinary shell. */
export function fileBrowserLaunch(
  shell: string | undefined,
  cwd: string | undefined
): { shellOverride: string; terminalShellArgs: string[] } | null {
  if (!shell || !isFileBrowserShell(shell)) {
    return null
  }
  const program = [
    process.resourcesPath ? join(process.resourcesPath, 'glidebox', PROGRAM) : '',
    join(process.cwd(), 'resources', 'glidebox', 'bin', PROGRAM),
    // `electron out/main/index.js` from another folder.
    join(__dirname, '..', '..', 'resources', 'glidebox', 'bin', PROGRAM)
  ].find((candidate) => candidate && existsSync(candidate))
  if (!program) {
    throw new Error('The file browser is missing from this build. Run glidebox/spf/build.sh.')
  }
  const start = fileBrowserStartPath(shell) ?? cwd
  return { shellOverride: program, terminalShellArgs: start ? ['--', start] : [] }
}
