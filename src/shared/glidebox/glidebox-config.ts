import { GLIDEBOX_OPTION_BY_KEY, GLIDEBOX_OPTIONS, type GlideboxOption } from './glidebox-options'

export type GlideboxValue = string | number | boolean
export type GlideboxColorMode = 'colors' | 'colors.light' | 'colors.dark'
export const GLIDEBOX_COLOR_MODES: readonly GlideboxColorMode[] = [
  'colors',
  'colors.light',
  'colors.dark'
]

/** The settings file after checking: only keys the user set, with bad values dropped. */
export type GlideboxConfig = {
  options: Record<string, GlideboxValue>
  colors: Record<GlideboxColorMode, Record<string, string>>
  /** Orca settings the file pins, such as terminalFontSize. */
  orca: Record<string, unknown>
  css: string
}

export type GlideboxSnapshot = {
  path: string
  config: GlideboxConfig
  /** Plain sentences about what in the file was ignored and why. */
  problems: string[]
}

/** Orca settings that may be pinned from the file: look only, never accounts, paths or permissions. */
export const GLIDEBOX_ORCA_KEYS: readonly string[] = [
  'theme',
  'appFontFamily',
  'editorFontFamily',
  'terminalFontFamily',
  'terminalFontSize',
  'terminalFontWeight',
  'terminalLineHeight',
  'terminalCursorStyle',
  'terminalCursorBlink',
  'terminalCursorOpacity',
  'terminalPaddingX',
  'terminalPaddingY',
  'terminalColorOverrides',
  'terminalColorOverridesLight',
  'terminalThemeDark',
  'terminalThemeLight',
  'terminalUseSeparateLightTheme'
]

export const EMPTY_GLIDEBOX_CONFIG: GlideboxConfig = {
  options: {},
  colors: { colors: {}, 'colors.light': {}, 'colors.dark': {} },
  orca: {},
  css: ''
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// Why: values land inside one CSS declaration; these characters would end it and change other rules.
const isCssValue = (value: string): boolean => value.length <= 400 && !/[{};]|\/\*|<\//.test(value)

/** The usable value, or null when it doesn't fit the option. Numbers outside the range are clamped. */
export function readGlideboxValue(option: GlideboxOption, value: unknown): GlideboxValue | null {
  switch (option.kind) {
    case 'number':
      return typeof value === 'number' && Number.isFinite(value)
        ? Math.min(option.max, Math.max(option.min, value))
        : null
    case 'choice':
      return option.choices.some(([choice]) => choice === value) ? (value as string) : null
    case 'switch':
      return typeof value === 'boolean' ? value : null
    default:
      return typeof value === 'string' &&
        value.trim() !== '' &&
        (option.css ? isCssValue(value) : value.length <= 8000)
        ? value.trim()
        : null
  }
}

export function parseGlideboxConfig(raw: unknown): { config: GlideboxConfig; problems: string[] } {
  const config: GlideboxConfig = structuredClone(EMPTY_GLIDEBOX_CONFIG)
  const problems: string[] = []
  if (!isRecord(raw)) {
    return { config, problems: ['The file must hold one { } object.'] }
  }
  for (const [key, value] of Object.entries(raw)) {
    const option = GLIDEBOX_OPTION_BY_KEY.get(key)
    if (option) {
      const read = readGlideboxValue(option, value)
      if (read === null) {
        problems.push(`"${key}" has a value that does not fit, so it is ignored.`)
      } else {
        config.options[key] = read
      }
    } else if ((GLIDEBOX_COLOR_MODES as readonly string[]).includes(key) && isRecord(value)) {
      for (const [token, color] of Object.entries(value)) {
        if (/^--[\w-]+$/.test(token) && typeof color === 'string' && isCssValue(color)) {
          config.colors[key as GlideboxColorMode][token] = color.trim()
        } else {
          problems.push(`"${token}" in "${key}" is not a colour, so it is ignored.`)
        }
      }
    } else if (key === 'orca' && isRecord(value)) {
      for (const [name, setting] of Object.entries(value)) {
        if (GLIDEBOX_ORCA_KEYS.includes(name)) {
          config.orca[name] = setting
        } else {
          problems.push(`"${name}" in "orca" cannot be set from this file.`)
        }
      }
    } else if (key === 'css' && typeof value === 'string') {
      config.css = value
    } else if (key !== '$schema') {
      problems.push(`"${key}" is not a setting GlideBox knows.`)
    }
  }
  return { config, problems }
}

export function glideboxValue<T extends GlideboxValue>(config: GlideboxConfig, key: string): T {
  return (config.options[key] ?? GLIDEBOX_OPTION_BY_KEY.get(key)?.fallback) as T
}

const FONT_FALLBACK: Record<string, string> = {
  'text.uiFont': 'system-ui, sans-serif',
  'text.codeFont': 'ui-monospace, monospace'
}

const declare = (entries: [string, string][]): string =>
  // Why !important: Orca writes plugin theme colours inline on the root, and these must win over them.
  entries.map(([name, value]) => `${name}:${value}!important`).join(';')

/** Only what the user set becomes CSS, so an empty file leaves Orca's own styles untouched. */
export function buildGlideboxCss(config: GlideboxConfig): string {
  const root: [string, string][] = []
  for (const option of GLIDEBOX_OPTIONS) {
    const value = config.options[option.key]
    if (value !== undefined && 'css' in option && option.css) {
      const fallback = FONT_FALLBACK[option.key]
      root.push([
        option.css,
        option.kind === 'number'
          ? `${value}${option.unit}`
          : `${value}${fallback ? `, ${fallback}` : ''}`
      ])
    }
  }
  const scale = config.options['text.scale']
  if (scale !== undefined) {
    root.push(['font-size', `${scale}%`])
  }
  const rules: [string, [string, string][]][] = [
    [':root', [...root, ...Object.entries(config.colors.colors)]],
    [':root:not(.dark)', Object.entries(config.colors['colors.light'])],
    [':root.dark', Object.entries(config.colors['colors.dark'])]
  ]
  return [
    ...rules.filter(([, entries]) => entries.length > 0).map(([at, e]) => `${at}{${declare(e)}}`),
    config.css
  ].join('\n')
}

/** Lets an editor, or Claude, see every option with its range while editing the file. */
export function glideboxJsonSchema(): Record<string, unknown> {
  const colorMap = { type: 'object', additionalProperties: { type: 'string' } }
  return {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: 'GlideBox layout and theme. Saved changes show in the app at once.',
    type: 'object',
    properties: {
      ...Object.fromEntries(
        GLIDEBOX_OPTIONS.map((option) => [
          option.key,
          {
            description: [option.group, option.label, option.help].filter(Boolean).join('. '),
            ...(option.fallback === '' ? {} : { default: option.fallback }),
            ...(option.kind === 'number'
              ? { type: 'number', minimum: option.min, maximum: option.max }
              : option.kind === 'choice'
                ? { enum: option.choices.map(([value]) => value) }
                : { type: option.kind === 'switch' ? 'boolean' : 'string' })
          }
        ])
      ),
      colors: {
        ...colorMap,
        description: 'CSS colour variables for both modes, e.g. --background'
      },
      'colors.light': { ...colorMap, description: 'The same, light mode only' },
      'colors.dark': { ...colorMap, description: 'The same, dark mode only' },
      orca: {
        type: 'object',
        description: `Orca look settings this file pins: ${GLIDEBOX_ORCA_KEYS.join(', ')}`
      },
      css: { type: 'string', description: 'Any CSS, for what no option covers' }
    }
  }
}
