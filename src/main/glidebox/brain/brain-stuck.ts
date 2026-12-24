// Recognises that an agent failed the same way twice. The error's text is untrusted: it is compared and
// searched with, and never saved, shown or taken for a person's words.

/* eslint-disable no-control-regex -- terminal colours start with a control character. */
const COLOURS = /\x1b\[[0-9;]*[A-Za-z]/g
const SAYS_WHY =
  /error|fail|cannot|can't|could not|not found|no such|denied|refused|exception|fatal|undefined|missing|unable|invalid|unknown|unexpected|timed out|timeout|already in use|conflict/i

/** The line that says what went wrong; the first one when none does. */
function telling(error: string): { exit: string; line: string } {
  // Only the start: a failed test run can print megabytes.
  const lines = error
    .slice(0, 20_000)
    .replace(COLOURS, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const exit = /^Exit code (\d+)$/.exec(lines[0] ?? '')?.[1]
  const rest = exit === undefined ? lines : lines.slice(1)
  return { exit: exit ?? '', line: rest.find((line) => SAYS_WHY.test(line)) ?? rest[0] ?? '' }
}

/** The line without what differs each time: paths, ids, numbers. */
const lasting = (line: string): string =>
  line
    .toLowerCase()
    .replace(
      /(?:[a-z]:)?(?:[\\/]|\.{1,2}[\\/]|~[\\/])[^\s"'`:,;()]+|\b[\w@.-]+(?:[\\/][\w@.-]+)+/g,
      ' '
    )
    .replace(/\b0x[0-9a-f]+\b|\b[0-9a-f]{7,}\b/g, ' ')
    .replace(/\d+(?:[.:,]\d+)*/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 300)

/**
 * What stays the same when the same thing fails again: `key` tells two failures apart, `question` is
 * what to search for. Null when the error says nothing.
 */
export function errorFingerprint(
  tool: string,
  error: string
): { key: string; question: string } | null {
  const { exit, line } = telling(error)
  const question = lasting(line)
  return /\p{L}{3}/u.test(question) ? { key: `${tool}|${exit}|${question}`, question } : null
}
