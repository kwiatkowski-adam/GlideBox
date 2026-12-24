// The Brain's switches in glidebox.json, for processes that run without the app too.
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { parseGlideboxConfig } from '../../../shared/glidebox/glidebox-config'
import { GLIDEBOX_OPTION_BY_KEY } from '../../../shared/glidebox/glidebox-options'

export type BrainSetting = 'brain.on' | 'brain.shortList' | 'brain.longChats'

/** Read each time: the file is small, and a switch must work at once. */
export function brainSetting(key: BrainSetting): boolean {
  let options: Record<string, unknown> = {}
  try {
    const text = readFileSync(join(homedir(), '.glidebox', 'glidebox.json'), 'utf8')
    options = parseGlideboxConfig(JSON.parse(text.replace(/^﻿/, ''))).config.options
  } catch {
    // No file, or one being edited: the defaults hold.
  }
  return (options[key] ?? GLIDEBOX_OPTION_BY_KEY.get(key)?.fallback) === true
}
