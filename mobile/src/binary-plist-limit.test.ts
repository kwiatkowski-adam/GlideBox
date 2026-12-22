import { createRequire } from 'node:module'
import { expect, it } from 'vitest'

// The way to the parser that `expo prebuild` takes, so a second copy cannot slip past the patch.
function loadSimplePlist(): { parse: (data: Buffer) => unknown } {
  let from = createRequire(import.meta.url)
  for (const name of ['expo', '@expo/config-plugins', 'xcode']) {
    from = createRequire(from.resolve(name))
  }
  return from('simple-plist')
}

/** Arrays that each hold the next one twice: `depth` tiny objects expand to 2^depth. */
function doublingPlist(depth: number): Buffer {
  const arrays = Array.from({ length: depth }, (_, i) => [0xa2, i + 1, i + 1])
  const body = Buffer.from([...Buffer.from('bplist00'), ...arrays.flat(), 0x09])
  const offsets = Array.from({ length: depth + 1 }, (_, i) => 8 + i * 3)
  const trailer = Buffer.alloc(32)
  trailer[6] = 1
  trailer[7] = 1
  trailer.writeUInt32BE(depth + 1, 12)
  trailer.writeUInt32BE(body.length, 28)
  return Buffer.concat([body, Buffer.from(offsets), trailer])
}

it('stops a tiny binary plist that expands without end (GHSA-rwwr-mcmf-whxp)', () => {
  const { parse } = loadSimplePlist()
  expect(parse(doublingPlist(2))).toEqual([
    [true, true],
    [true, true]
  ])
  expect(() => parse(doublingPlist(21))).toThrow('maxExpandedObjectCount exceeded')
})
