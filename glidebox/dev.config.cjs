// Packages GlideBox Dev: its own name, icon, data folders, links and command, so it can run beside GlideBox.
// glidebox/build.sh uses it in a clone of GlideBox-Dev.
const { execFileSync } = require('node:child_process')
const { copyFileSync, globSync, readFileSync, writeFileSync } = require('node:fs')
const { join, resolve } = require('node:path')

const appId = 'com.glidebox.desktop.dev.app'
const root = resolve(__dirname, '..')
// The packager reads this shared object, so set it before the config loads.
require('../src/shared/remote-runtime/orcad-distribution/local-build-compatibility-contract.json').appId =
  appId
const base = require('../config/electron-builder.config.cjs')

const quoted = (name) => new RegExp(`(["'\`])${name}\\1`, 'g')
const RULES = [
  [/com\.glidebox\.desktop(?!\.dev\.app)/g, appId],
  [quoted('glidebox'), '$1glidebox-dev$1'],
  [quoted('\\.glidebox'), '$1.glidebox-dev$1'],
  [quoted('/usr/local/bin/glidebox'), '$1/usr/local/bin/glidebox-dev$1'],
  [/\^glidebox:/g, '^glidebox-dev:'],
  // The name beside the app ID in dev-instance-identity.ts.
  [/(["'`])GlideBox\1(?=,\w+=["'`]com\.glidebox)/g, '$1GlideBox Dev$1']
]

/** Every rule must match in its folder, or an Orca update moved a name and Dev would share GlideBox's data. */
function separate(files, rules) {
  const used = new Set()
  for (const file of files) {
    const code = readFileSync(file, 'utf8')
    let next = code
    for (const rule of rules) {
      next = next.replace(rule[0], (...match) => {
        used.add(rule)
        return rule[1].replaceAll('$1', typeof match[1] === 'string' ? match[1] : '')
      })
    }
    if (next !== code) {
      writeFileSync(file, next)
    }
  }
  const unused = rules.filter((rule) => !used.has(rule))
  if (unused.length > 0) {
    throw new Error(
      `GlideBox Dev: nothing to rename for ${unused.map(([from]) => from).join(', ')}`
    )
  }
}

module.exports = {
  ...base,
  appId,
  productName: 'GlideBox Dev',
  protocols: [{ name: 'GlideBox Dev', schemes: ['glidebox-dev'] }],
  extraMetadata: { ...base.extraMetadata, name: 'glidebox-dev' },
  mac: { ...base.mac, icon: 'resources/glidebox/dev/icon.icns' },
  beforePack: async (context) => {
    separate(
      globSync('out/{main,cli,shared,relay}/**/*.{js,cjs,mjs}', { cwd: root }).map((file) =>
        join(root, file)
      ),
      RULES
    )
    return base.beforePack(context)
  },
  // Runs before the original afterPack, which signs everything changed here.
  afterPack: async (context) => {
    const contents = join(context.appOutDir, 'GlideBox Dev.app', 'Contents')
    const resources = join(contents, 'Resources')
    separate(
      [join(resources, 'bin', 'orca')],
      [
        [/MacOS\/GlideBox(?=")/g, 'MacOS/GlideBox Dev'],
        [/Application Support\/glidebox(?=")/g, 'Application Support/glidebox-dev']
      ]
    )
    for (const [app, name] of [
      ['Orca Computer Use.app', 'computer-use'],
      ['Orca Menu Bar.app', 'menu-bar']
    ]) {
      const plist = join(resources, app, 'Contents', 'Info.plist')
      execFileSync('plutil', [
        '-replace',
        'CFBundleIdentifier',
        '-string',
        `${appId}.${name}`,
        plist
      ])
    }
    execFileSync(process.execPath, [
      join(root, 'config/scripts/native-build/macos/build-notification-status-macos.mjs'),
      '--single-arch',
      '--bundle-id',
      appId,
      '--output',
      join(contents, 'MacOS', 'orca-notification-status')
    ])
    copyFileSync(
      join(root, 'resources', 'glidebox', 'dev', 'icon.png'),
      join(resources, 'app.asar.unpacked', 'resources', 'icon.png')
    )
    return base.afterPack(context)
  }
}
