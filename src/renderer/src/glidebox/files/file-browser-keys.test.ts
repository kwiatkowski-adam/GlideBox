import { expect, it } from 'vitest'
import { commandFor, FILE_KEYS } from './file-browser-keys'

const press = (key: string, more: object = {}) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...more
})

it('keeps the keys of superfile', () => {
  const does = (key: string, more?: object) => commandFor(press(key, more), 'list')?.command
  expect(['Enter', 'ArrowRight', 'l'].map((key) => does(key))).toEqual(['open', 'open', 'open'])
  expect(['ArrowLeft', 'h', 'Backspace'].map((key) => does(key))).toEqual(Array(3).fill('parent'))
  expect(['/', '.', 'f', 'v', 'c'].map((key) => does(key))).toEqual([
    'search',
    'hidden',
    'preview',
    'select',
    'copyFolderPath'
  ])
  expect(['c', 'x', 'v', 'd', 'r', 'n', 'p'].map((key) => does(key, { ctrlKey: true }))).toEqual([
    'copy',
    'cut',
    'paste',
    'trash',
    'rename',
    'newFile',
    'copyPath'
  ])
  expect(commandFor(press('K', { shiftKey: true }), 'list')).toEqual({
    command: 'up',
    extend: true
  })
})

it('walks along a row in the gallery and leaves other keys to the app', () => {
  expect(commandFor(press('ArrowLeft'), 'gallery')?.command).toBe('left')
  expect(commandFor(press('Backspace'), 'gallery')?.command).toBe('parent')
  expect(commandFor(press('d', { metaKey: true }), 'list')).toBeNull()
  expect(commandFor(press('t', { metaKey: true }), 'list')).toBeNull()
})

it('gives no key two meanings', () => {
  const keys = FILE_KEYS.flatMap((group) => group.keys.flatMap((key) => key.keys))
  expect(new Set(keys).size).toBe(keys.length)
})
