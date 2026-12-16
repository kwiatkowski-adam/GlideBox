import { expect, it } from 'vitest'
import { fileIcon, readIconTypes } from './file-icons'

const file = { directory: false }
const family = (name: string): string => fileIcon(name, file).family

it('finds an icon by whole name, then by the longest ending', () => {
  expect(family('clip.MOV')).toBe('video')
  expect(family('a.test.ts')).toBe('code')
  expect(family('title.aep')).toBe('design')
  expect(family('.gitignore')).toBe('data')
  expect(fileIcon('package.json', file).glyph).not.toBe(fileIcon('other.json', file).glyph)
  expect(fileIcon('.env.production', file).glyph).toBe(fileIcon('.env', file).glyph)
  expect(fileIcon('Dockerfile.dev', file).glyph).toBe(fileIcon('Dockerfile', file).glyph)
  // A program without an ending is not a Go file because of its name.
  expect(family('go')).toBe('other')
  expect(family('')).toBe('other')
})

it('gives folders their own icons, also when they are named like a file', () => {
  const folder = { directory: true }
  const plain = fileIcon('src.ts', folder)
  expect(plain.family).toBe('folder')
  expect(fileIcon('src.ts', { ...folder, open: true }).glyph).not.toBe(plain.glyph)
  expect(fileIcon('Downloads', folder).glyph).not.toBe(plain.glyph)
})

it('reads the own icons from Settings and skips what it cannot use', () => {
  const own = readIconTypes(
    'psd=#31a8ff, *.blend = orange , Makefile=\ue20f #6fb7ff, broken, x=1;2'
  )
  expect([...own.keys()]).toEqual(['psd', 'blend', 'makefile'])
  expect(own.get('makefile')).toEqual({ glyph: '\ue20f', color: '#6fb7ff' })
  expect(fileIcon('Cover.PSD', file, own).own?.color).toBe('#31a8ff')
  expect(fileIcon('Makefile', file, own).own?.glyph).toBe('\ue20f')
  expect(fileIcon('b.ts', file, own).own).toBeUndefined()
})
