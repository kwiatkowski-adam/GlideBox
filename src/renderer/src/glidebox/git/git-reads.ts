/** A timer waits this many times as long as the last read took, so reading never keeps a Mac busy. */
const REST = 25

type Reads = {
  /** One read of each thing at a time. `fresh` waits for a read that starts after now. */
  read: (key: string, fresh: boolean, job: () => Promise<void>) => Promise<void>
  isResting: (key: string) => boolean
}

export function createReads(): Reads {
  const running = new Map<string, { now: Promise<void>; next?: Promise<void> }>()
  const restUntil = new Map<string, number>()
  const read: Reads['read'] = (key, fresh, job) => {
    const known = running.get(key)
    if (known) {
      return fresh
        ? (known.next ??= known.now.catch(() => {}).then(() => read(key, false, job)))
        : known.now
    }
    const start = performance.now()
    const now = job().finally(() => {
      const end = performance.now()
      restUntil.set(key, end + (end - start) * REST)
      running.delete(key)
    })
    running.set(key, { now })
    return now
  }
  return {
    read,
    isResting: (key) => running.has(key) || performance.now() < (restUntil.get(key) ?? 0)
  }
}
