// Draws every GlideBox icon from resources/glidebox/*.svg. Run on a Mac: node glidebox/icons.mjs
// GLIDEBOX_CHROMIUM=<path> uses a browser other than the one Playwright downloads.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const art = (name) => readFileSync(`resources/glidebox/${name}.svg`, 'utf8')
const full = art('icon')
const small = art('icon-small')
// Windows and Linux tiles fill the square; macOS keeps its margin.
const wide = (svg) => svg.replace('viewBox="0 0 1024 1024"', 'viewBox="92 92 840 840"')
const mark = art('mark').replace('fill="#ffffff"', 'fill="#000000"')

const browser = await chromium.launch({ executablePath: process.env.GLIDEBOX_CHROMIUM })
const page = await browser.newPage()
async function draw(svg, size, pad = 0) {
  await page.setViewportSize({ width: size, height: size })
  const inner = size - pad * 2
  const sized = svg.replace(/(<svg[^>]*?) width="\d+" height="\d+"/, '$1')
  await page.setContent(
    `<style>*{margin:0}svg{display:block;position:absolute;left:${pad}px;top:${pad}px;width:${inner}px;height:${inner}px}</style>${sized}`
  )
  return page.screenshot({ omitBackground: true })
}
const iconFor = (size) => (size <= 64 ? small : full)

async function drawIcns(big, little, out) {
  const set = join(mkdtempSync(join(tmpdir(), 'glidebox-icon-')), 'icon.iconset')
  mkdirSync(set)
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const px = size * scale
      // Finder lists show the smallest sizes without a margin.
      const svg = px <= 64 ? wide(little) : big
      writeFileSync(
        join(set, `icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`),
        await draw(svg, px)
      )
    }
  }
  execFileSync('iconutil', ['-c', 'icns', set, '-o', out])
}
await drawIcns(full, small, 'resources/build/icon.icns')
// GlideBox Dev, the second app: see glidebox/dev.config.cjs.
await drawIcns(art('dev/icon'), art('dev/icon-small'), 'resources/glidebox/dev/icon.icns')
writeFileSync('resources/glidebox/dev/icon.png', await draw(art('dev/icon'), 256))

writeFileSync('resources/build/icon.png', await draw(full, 1024))
for (const name of ['icon', 'icon-dev', 'icon-dev-mac']) {
  writeFileSync(`resources/${name}.png`, await draw(full, 256))
}
// The two other icons in Settings: black on the whole ink, and black on Chalk.
const tile = (fill) =>
  `<svg viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">${full.match(/<defs>[\s\S]*<\/defs>/)[0]}<rect x="100" y="100" width="824" height="824" rx="186" fill="${fill}"/><path transform="translate(219.96 209.6) scale(.56)" fill="#050505" d="${mark.match(/ d="([^"]+)"/)[1]}"/></svg>`
writeFileSync('resources/glidebox/icon-ink.png', await draw(tile('url(#ink)'), 1024))
writeFileSync('resources/glidebox/icon-chalk.png', await draw(tile('#f4f3f3'), 1024))
// Template images: macOS recolours them for the menu bar.
writeFileSync('resources/glidebox/menu-barTemplate.png', await draw(mark, 22, 3))
writeFileSync('resources/glidebox/menu-barTemplate@2x.png', await draw(mark, 44, 6))

const sizes = [16, 32, 48, 64, 128, 256]
const images = []
for (const size of sizes) {
  images.push(await draw(wide(iconFor(size)), size))
}
const header = Buffer.alloc(6 + sizes.length * 16)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(sizes.length, 4)
let offset = header.length
sizes.forEach((size, i) => {
  const at = 6 + i * 16
  header[at] = header[at + 1] = size % 256
  header.writeUInt16LE(1, at + 4)
  header.writeUInt16LE(32, at + 6)
  header.writeUInt32LE(images[i].length, at + 8)
  header.writeUInt32LE(offset, at + 12)
  offset += images[i].length
})
writeFileSync('resources/build/icon.ico', Buffer.concat([header, ...images]))
await browser.close()
