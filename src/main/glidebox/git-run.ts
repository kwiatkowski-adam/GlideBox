import { gitExecFileAsync } from '../git/command-runner/git-exec-file'

type Options = { stdin?: string; env?: NodeJS.ProcessEnv; timeout?: number }

/** The commands given file names, which are taken as they are, never as a pattern. The others must not get this:
 *  "git stash" then leaves new files behind, and commit hooks inherit it. */
const TAKES_FILES = new Set(['add', 'reset', 'restore', 'clean', 'diff'])

/** The user's own settings must not change the answers that are read here. */
const PLAIN = ['core.quotePath=false', 'diff.suppressBlankEmpty=false', 'log.showSignature=false']

/** Runs git in a repo. */
export async function git(repo: string, args: string[], options: Options = {}): Promise<string> {
  const { stdout } = await gitExecFileAsync(
    [
      ...(TAKES_FILES.has(args[0]) ? ['--literal-pathspecs'] : []),
      ...PLAIN.flatMap((setting) => ['-c', setting]),
      ...args
    ],
    { cwd: repo, ...options }
  )
  return stdout
}

/** Runs jobs a few at a time, so a long list of repos does not start a hundred programs at once. */
export async function inTurns<In, Out>(
  items: readonly In[],
  atOnce: number,
  job: (item: In) => Promise<Out>
): Promise<Out[]> {
  const results: Out[] = []
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const i = next++
      results[i] = await job(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(atOnce, items.length) }, worker))
  return results
}

/** One field of whatever a failed program threw, as text. */
export function failureText(
  error: unknown,
  field: 'stdout' | 'stderr' | 'message' | 'code'
): string {
  const value: unknown =
    typeof error === 'object' && error !== null ? Reflect.get(error, field) : undefined
  return typeof value === 'string' ? value : ''
}

/** The line of git's or gh's answer that says what went wrong. */
export function plainError(error: unknown): string {
  const lines = (failureText(error, 'stderr') || failureText(error, 'message') || String(error))
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('hint:'))
  const said = lines.filter((line) => /^(fatal|error|remote: error|!)/i.test(line))
  return (said.length > 0 ? said : lines)
    .slice(0, 3)
    .map((line) => line.replace(/^(remote: )?(fatal|error): /i, ''))
    .join(' ')
    .slice(0, 400)
}
