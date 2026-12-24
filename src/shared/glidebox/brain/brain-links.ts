import type { BrainItem } from './brain-types'

/** What `[[name]]` means: a ref, a note's id, its file name, a title, or a skill. */
export function linkTargets(items: readonly BrainItem[]): (name: string) => string | undefined {
  const names = new Map<string, string>()
  for (const { ref, title, kind } of items) {
    const file = ref.split('#')[0]
    const bare = file.slice(file.indexOf(':') + 1)
    for (const name of [
      file,
      bare,
      bare.split('/').at(-1) ?? bare,
      ...(kind === 'doc' ? [] : [title])
    ]) {
      // The first to have a name keeps it, except that notes come before everything.
      const key = name.toLowerCase().replace(/\.mdx?$/, '')
      if (!names.has(key) || (kind === 'note' && !names.get(key)?.startsWith('note:'))) {
        names.set(key, file)
      }
    }
  }
  return (name) => names.get(name.toLowerCase().replace(/\.mdx?$/, ''))
}
