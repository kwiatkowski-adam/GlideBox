// Text as the index and a question both see it.

const UNSPACED =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u
let segmenter: Intl.Segmenter | undefined

/** Puts spaces between the words of languages written without them; SQLite would see one long word. */
export function searchable(text: string): string {
  if (!UNSPACED.test(text)) {
    return text
  }
  segmenter ??= new Intl.Segmenter(undefined, { granularity: 'word' })
  return Array.from(segmenter.segment(text), (part) => part.segment).join(' ')
}

const COMMON = new Set(
  'a an the is are was be to of and or in on for with it its this that these my me i you your we our please can do does how what why which then so not no from at as by if have has make made just all any some'.split(
    ' '
  )
)
const MAX_WORDS = 60

/** The words of a question that can tell one thing from another. */
export function questionWords(question: string): string[] {
  // A pasted log or file must not cost more than its start.
  const words =
    searchable(question.slice(0, 8_000))
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? []
  const telling = words.filter(
    (word) => !COMMON.has(word) && (word.length > 1 || UNSPACED.test(word))
  )
  return [...new Set(telling)].slice(0, MAX_WORDS)
}

/**
 * The match score from which a hint is worth an agent's attention: more for a longer prompt, and scaled
 * by what a word only one entry has is worth in a library this size, as the scores themselves are.
 * Measured on SkillRet with 3 to 1,000 skills, on requests the rule was not tuned on: names the right
 * one for 40-70% of requests, speaks on 2-6% of requests no skill fits.
 */
export function hintScore(words: number, library: number): number {
  const rareWord = Math.log((library - 0.5) / 1.5)
  // With one or two entries no word tells them apart.
  return library < 3 ? Infinity : (Math.min(15, Math.max(6, words + 1)) * rareWord) / FULL_WEIGHT
}

/** What such a word is worth with 100 entries, where the numbers were tuned. */
const FULL_WEIGHT = Math.log(99.5 / 1.5)

export const roughTokens = (text: string): number => Math.ceil(text.length / 4)

const MAX_HEADING = 500

export type DocSection = { slug: string; title: string; text: string }

/** A document's parts by its headings, so an agent opens the one it needs. */
export function docSections(text: string): DocSection[] {
  const parts: { title: string; lines: string[] }[] = [{ title: '', lines: [] }]
  let fence: string | null = null
  for (const line of text.split(/\r?\n/)) {
    const mark = /^\s{0,3}(```+|~~~+)/.exec(line)?.[1]
    if (mark) {
      fence = fence === null ? mark : mark.startsWith(fence) ? null : fence
    }
    // The pattern's time grows with the square of the line, so a crafted long one would freeze the app.
    const heading =
      fence === null && line.length <= MAX_HEADING
        ? /^#{1,3}\s+(.+?)\s*#*$/.exec(line)?.[1]
        : undefined
    if (heading) {
      parts.push({ title: heading, lines: [line] })
    } else {
      parts.at(-1)?.lines.push(line)
    }
  }
  const seen = new Map<string, number>()
  return parts.flatMap(({ title, lines }) => {
    const body = lines.join('\n').trim()
    if (!body) {
      return []
    }
    const base =
      title
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
        .replace(/^-+|-+$/g, '') || 'top'
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    return [{ slug: n === 1 ? base : `${base}-${n}`, title, text: body }]
  })
}

/** The first line of prose, as a description for a text that has none. */
export function firstProse(text: string): string {
  const line = text
    .split('\n')
    .find(
      (candidate) =>
        /[\p{L}\p{N}]/u.test(candidate) && !/^\s*(#|```|~~~|<|\||!\[|---)/.test(candidate)
    )
  return (line ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
}
