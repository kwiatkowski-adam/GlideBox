import { resolve } from 'node:path'
import type { Plugin } from 'vite'

// GlideBox: renames Orca while building, so Orca's own files stay untouched and its updates merge cleanly.
// Names that are contracts (paths, env variables, hook markers, agent prompts, real Orca services) stay as they are.
const REPO_URL = 'https://github.com/kwiatkowski-adam/GlideBox'
const MARK_PATH =
  'M255 125H935A160 160 0 0 1 775 290H275V790A167 167 0 0 1 108 623V280A155 155 0 0 1 255 125ZM275 790H490L655 622H440V458H935V952H770V742L558 955H435A160 160 0 0 1 275 795Z'

const ART: readonly (readonly [suffix: string, file: string])[] = [
  ['resources/logo.svg', 'mark.svg'],
  ['app-icons/orca-watercolor.png', 'icon-ink.png'],
  ['app-icons/orca-watercolor-mac.png', 'icon-ink.png'],
  ['app-icons/orca-watercolor-preview.webp', 'icon-ink.png'],
  ['app-icons/orca-blue.png', 'icon-chalk.png'],
  ['app-icons/orca-blue-preview.webp', 'icon-chalk.png'],
  ['tray/orca-menu-barTemplate.png', 'menu-barTemplate.png'],
  ['tray/orca-menu-barTemplate@2x.png', 'menu-barTemplate@2x.png']
]

const LITERALS: readonly (readonly [from: string, to: string])[] = [
  ["'Classic Orca'", "'GlideBox'"],
  ["'Watercolor Orca'", "'GlideBox Ink'"],
  ["'Blue Orca'", "'GlideBox Chalk'"],
  // New installs start with the brand's terminal; a theme someone already has stays.
  ["terminalThemeDark: 'Ghostty Default Style Dark'", "terminalThemeDark: 'GlideBox Dark'"],
  ["THEME_DARK = 'Ghostty Default Style Dark'", "THEME_DARK = 'GlideBox Dark'"],
  ["ORCA_REPO = 'stablyai/orca'", "ORCA_REPO = 'kwiatkowski-adam/GlideBox'"]
]

// What the person reads in the window and the menus. Everything else in main is renamed in translated copy only.
const INTERFACE_DIRS =
  /\/src\/(?:renderer|main\/(?:menu|tray|window|startup)|shared\/(?:feature-education|host-copy))\//
// Reports typed here go to Orca's makers, so these keep saying Orca.
const SENT_TO_ORCA = /\/(?:crash-report|sidebar-feedback)\//
const LOCALE = /\/src\/renderer\/src\/i18n\/(?:locales\/[^/]+|en-runtime-required)\.json$/
const SOURCE = /\/src\/(?:main|shared|renderer)\/.*\.tsx?$/

const KEEP =
  '(?! (?:Cloud|Relay|Mobile|Account|Computer Use|Nerd Font|Agents\\b|[\\w ]+\\.app)\\b)(?!\\.app|\\.exe|/|\\\\(?![\'"n]))'
const WORD = new RegExp(`(?<![[/\\\\.@])\\bOrca\\b${KEEP}`, 'g')
const ARTICLE = new RegExp(`\\b([Aa])n (?=Orca\\b${KEEP})`, 'g')
const FRENCH = new RegExp(`\\b([Dd]|[Qq]u|[Jj]usqu|[Ll]orsqu)['’](?=Orca\\b${KEEP})`, 'g')
const STRING = `(?:'(?:[^'\\\\\\n]|\\\\.)*'|"(?:[^"\\\\\\n]|\\\\.)*"|\`(?:[^\`\\\\]|\\\\.)*\`)`
/** A catalog key followed by its English, however the translate function is called. */
const COPY = new RegExp(
  `(['"][A-Za-z][\\w-]*(?:\\.[\\w-]+)+['"],\\s*)(${STRING}(?:\\s*\\+\\s*${STRING})*)`,
  'g'
)

export function renameOrca(text: string): string {
  return text
    .replace(ARTICLE, '$1 ')
    .replace(FRENCH, (_match, word: string) => `${word}e `)
    .replace(WORD, 'GlideBox')
}

function renameCatalog(value: unknown): unknown {
  if (typeof value === 'string') {
    return value === 'ORCA' ? 'GlideBox' : renameOrca(value)
  }
  return value && typeof value === 'object'
    ? Object.fromEntries(Object.entries(value).map(([key, child]) => [key, renameCatalog(child)]))
    : value
}

export function brandSource(id: string, code: string): string {
  const path = id.replaceAll('\\', '/').split('?')[0]
  // With ?url or ?asset the module only holds the file's address; generateBundle renames those.
  if (LOCALE.test(path)) {
    return id.includes('?') ? code : JSON.stringify(renameCatalog(JSON.parse(code)))
  }
  if (!SOURCE.test(path) || SENT_TO_ORCA.test(path)) {
    return code
  }
  let next = code
  for (const [from, to] of LITERALS) {
    next = next.replaceAll(from, to)
  }
  if (INTERFACE_DIRS.test(path)) {
    next = renameOrca(next)
      .replaceAll("'ORCA'", "'GlideBox'")
      .replace(/https:\/\/github\.com\/stablyai\/orca(?=['"]|\/issues)/g, REPO_URL)
      // Orca's whale is drawn inline in a few places.
      .replaceAll('"0 0 318.60232 202.66667"', '"108 125 827 830"')
      .replaceAll('translate(-6.6666669,-70.666669)', 'translate(0,0)')
      .replace(/"m 177\.81311,248\.33334[^"]*"/g, `"${MARK_PATH}"`)
    return next
  }
  return next.replace(COPY, (_match, key: string, copy: string) => key + renameOrca(copy))
}

export function createGlideboxBrandPlugin(): Plugin {
  return {
    name: 'glidebox-brand',
    enforce: 'pre',
    resolveId(source, importer) {
      const [file, query] = source.split('?')
      const art = importer && ART.find(([suffix]) => file.endsWith(suffix))
      return art
        ? this.resolve(
            resolve('resources/glidebox', art[1]) + (query ? `?${query}` : ''),
            importer,
            { skipSelf: true }
          )
        : null
    },
    transform(code, id) {
      const branded = brandSource(id, code)
      return branded === code ? null : { code: branded, map: null }
    },
    transformIndexHtml: (html) =>
      html
        .replace(
          /(<title>)([^<]*)/,
          (_match, tag: string, title: string) => tag + renameOrca(title)
        )
        .replace(
          /type="image\/webp" href="[^"]*orca-blue-preview\.webp"/,
          'type="image/png" href="../../resources/icon.png"'
        ),
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        // Catalogs loaded by URL are copied, not transformed.
        for (const output of Object.values(bundle)) {
          if (
            output.type === 'asset' &&
            [output.fileName, ...output.originalFileNames].some((name) =>
              /(?:i18n\/locales\/[^/]+|(?:chunks|assets)\/(?:de|en|es|fr|ja|ko|pt|ru|tr|zh|zh-Hant)-[\w-]{8})\.json$/.test(
                name
              )
            )
          ) {
            const text =
              typeof output.source === 'string'
                ? output.source
                : Buffer.from(output.source).toString('utf8')
            output.source = JSON.stringify(renameCatalog(JSON.parse(text)))
          }
        }
      }
    }
  }
}
