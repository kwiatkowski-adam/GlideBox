import { expect, test, vi } from 'vitest'
import { createReads } from './git-reads'

test('a timer joins the running read, and a change gets one that starts after it', async () => {
  const reads = createReads()
  const ends: (() => void)[] = []
  const job = vi.fn(() => new Promise<void>((resolve) => ends.push(resolve)))
  const first = reads.read('r', false, job)
  expect(reads.read('r', false, job)).toBe(first)
  const fresh = reads.read('r', true, job)
  expect(reads.read('r', true, job)).toBe(fresh)
  expect(job).toHaveBeenCalledTimes(1)
  ends[0]()
  await first
  await vi.waitFor(() => expect(job).toHaveBeenCalledTimes(2))
  ends[1]()
  await fresh
})

test('a failed read does not block the next one', async () => {
  const reads = createReads()
  const failing = reads.read('r', false, () => Promise.reject(new Error('no')))
  const fresh = reads.read('r', true, () => Promise.resolve())
  await expect(failing).rejects.toThrow('no')
  await expect(fresh).resolves.toBeUndefined()
})
