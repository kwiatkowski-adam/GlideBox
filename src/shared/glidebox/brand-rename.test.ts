import { describe, expect, it } from 'vitest'
import { TERMINAL_THEME_CATALOG } from '../terminal-themes/terminal-theme-catalog'
import { readFileSync } from 'node:fs'
import { brandSource, renameOrca } from '../../../config/build-plugins/glidebox-brand'

describe('GlideBox brand plugin', () => {
  it('renames copy and fixes the words around it', () => {
    expect(renameOrca("Restart Orca. This isn't an Orca terminal; it's Orca's.")).toBe(
      "Restart GlideBox. This isn't a GlideBox terminal; it's GlideBox's."
    )
    expect(renameOrca("Redémarrer l'app d'Orca")).toBe("Redémarrer l'app de GlideBox")
    expect(renameOrca('Orcaを再起動')).toBe('GlideBoxを再起動')
  })

  it('keeps names other software depends on', () => {
    for (const name of [
      'Orca Cloud',
      'Orca Computer Use',
      '/Applications/Orca.app',
      'Orca Menu Bar.app',
      '[Orca: your live work now]',
      'OrcaLogo',
      'ORCA_HOME'
    ]) {
      expect(renameOrca(name)).toBe(name)
    }
  })

  it('gives a new install a terminal theme that exists', () => {
    for (const file of [
      'src/shared/settings/default-global-settings.ts',
      'src/shared/terminal-themes/terminal-theme-defaults.ts'
    ]) {
      const name = brandSource(`/${file}`, readFileSync(file, 'utf8')).match(
        /'(GlideBox [^']+)'/
      )?.[1]
      expect(TERMINAL_THEME_CATALOG[name!]?.background).toBe('#0e0e0d')
    }
  })

  it('touches only translated copy outside the interface folders', () => {
    const code = `translate('a.b', 'Quit Orca?'); join(home, 'Orca'); throw new Error('Orca failed')`
    expect(brandSource('/x/src/main/git/a.ts', code)).toBe(
      `translate('a.b', 'Quit GlideBox?'); join(home, 'Orca'); throw new Error('Orca failed')`
    )
    expect(brandSource('/x/src/renderer/src/i18n/locales/en.json', '{"Orca":"Orca"}')).toBe(
      '{"Orca":"GlideBox"}'
    )
  })
})
