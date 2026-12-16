import { expect, it } from 'vitest'
import {
  fileBrowserShell,
  fileBrowserStartPath,
  goToMessage,
  isFileBrowserShell,
  parseFileBrowserEvent,
  pathsForPrompt,
  pathSteps
} from './file-browser'

const encode = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString('base64')

it('keeps the start path in the shell name', () => {
  const shell = fileBrowserShell('/a b/Zażółć:1')
  expect(isFileBrowserShell(shell)).toBe(true)
  expect(fileBrowserStartPath(shell)).toBe('/a b/Zażółć:1')
  expect(fileBrowserStartPath(fileBrowserShell())).toBeNull()
  expect(['/bin/zsh', 'glidebox-filesystem', undefined].some(isFileBrowserShell)).toBe(false)
})

it('reads reports and drops anything else printed under the same code', () => {
  const event = { event: 'open', folder: '/ż', path: '/ż/ó.md', row: 4, column: 2 }
  expect(parseFileBrowserEvent(encode(event))).toEqual(event)
  expect(parseFileBrowserEvent('not base64!')).toBeNull()
  expect(parseFileBrowserEvent(encode({ event: 'delete', folder: '/' }))).toBeNull()
  expect(parseFileBrowserEvent(encode({ ...event, selected: [1] }))).toBeNull()
})

it('sends paths that survive any characters', () => {
  const message = goToMessage('/ż/a\nb')
  const [start, end] = ['\x1b[200~glidebox:go:', '\x1b[201~']
  expect(message.startsWith(start) && message.endsWith(end)).toBe(true)
  const sent = message.slice(start.length, -end.length)
  expect(Buffer.from(sent, 'base64').toString()).toBe('/ż/a\nb')
})

it('splits a folder into clickable steps and quotes paths with spaces', () => {
  expect(pathSteps('/Users/me').map((step) => step.path)).toEqual(['/', '/Users', '/Users/me'])
  expect(pathSteps('/')).toHaveLength(1)
  expect(pathsForPrompt(['/a/b.md', '/a b.md'])).toBe('/a/b.md "/a b.md"')
})
