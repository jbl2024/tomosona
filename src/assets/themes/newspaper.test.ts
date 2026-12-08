import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { useAppTheme } from '../../app/composables/useAppTheme'
import { getAppThemeById, isThemeId } from '../../shared/lib/themeRegistry'

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8')

describe('Newspaper theme', () => {
  it('previews, persists and restores as a light theme', () => {
    localStorage.clear()
    const root = document.createElement('html')
    const theme = useAppTheme({ root })
    expect(isThemeId('newspaper')).toBe(true)
    expect(getAppThemeById('newspaper').label).toBe('Newspaper')
    theme.applyThemePreview('newspaper')
    expect(root.dataset.theme).toBe('newspaper')
    expect(localStorage.getItem('tomosona.theme.preference')).toBeNull()
    theme.setThemePreference('newspaper')
    expect(root.dataset.colorScheme).toBe('light')
    expect(root.classList.contains('dark')).toBe(false)
    const restored = useAppTheme({ root })
    restored.loadThemePreference()
    expect(restored.activeThemeId.value).toBe('newspaper')
    restored.setThemePreference('tomosona-dark')
    expect(root.dataset.theme).toBe('tomosona-dark')
    localStorage.clear()
  })

  it('keeps the tab strip light, the active tab dark, and separators invisible', () => {
    const css = read('src/assets/themes/newspaper.css')
    for (const token of [
      '--tab-strip-bg: #F5F5F5',
      '--tab-border: #D4D4D4',
      '--tab-text: #525252',
      '--tab-active-bg: #171717',
      '--tab-active-text: #FFFFFF',
      '--tab-hover-bg: #E5E5E5',
      '--tabbar-tab-active-pane-bg: #F5F5F5',
      '--tabbar-tab-separator: transparent'
    ]) expect(css).toContain(token)
    expect(css).toContain("html[data-theme='newspaper'] .pane-tab-item:not(.active):hover")
    expect(css).toContain('background: var(--tab-hover-bg)')
  })

  it('keeps folder names, context labels and controls legible on selected rows', () => {
    const css = read('src/assets/themes/newspaper.css')
    const selectedRow = css.match(/html\[data-theme='newspaper'\] \.explorer-item--selected,\s*html\[data-theme='newspaper'\] \.explorer-item--active \{([^}]+)\}/)?.[1]
    expect(selectedRow).toContain('--explorer-row-text-strong: #ffffff')
    expect(selectedRow).toContain('--explorer-row-hover-text: #ffffff')
    expect(selectedRow).toContain('--text-dim: #ffffff')
    expect(selectedRow).toContain('--explorer-row-hover-bg: #333333')
  })

  it('keeps H1 headings free of full-width decorative dividers', () => {
    const css = read('src/assets/themes/newspaper.css')
    const heading = css.slice(css.indexOf(".ProseMirror h1 {")).split('}')[0]
    expect(heading).toContain('line-height: 1.1')
    expect(heading).not.toContain('border-bottom')
    expect(heading).not.toContain('padding-bottom')
  })

  it('uses compact paragraph spacing and line height', () => {
    const css = read('src/assets/themes/newspaper.css')
    expect(css).toContain("html[data-theme='newspaper'] .editor-holder .ProseMirror {\n  line-height: 1.45;")
    expect(css).toContain("html[data-theme='newspaper'] .editor-holder .ProseMirror > p:not(.is-empty) {\n  margin-block: 0.45rem;")
  })

  it('ships real local font files and licenses for editorial text and italics', () => {
    const css = read('src/assets/fonts.css')
    for (const slug of ['newsreader', 'source-serif-4', 'ibm-plex-mono']) {
      expect(existsSync(resolve('public/fonts', `${slug}-LICENSE.txt`))).toBe(true)
      for (const style of ['normal', 'italic']) {
        const name = `${slug}-latin-${slug === 'ibm-plex-mono' ? '400' : 'wght'}-${style}.woff2`
        expect(css).toContain(`/fonts/${name}`)
        expect(readFileSync(resolve('public/fonts', name)).subarray(0, 4).toString()).toBe('wOF2')
      }
    }
  })

  it('scopes editorial styling and removes colored file icons and decorative elevation', () => {
    const css = read('src/assets/themes/newspaper.css')
    expect(read('src/assets/theme-tokens.css')).toContain('./themes/newspaper.css')
    expect(css).toContain("html[data-theme='newspaper']")
    expect(css).toContain('--explorer-icon-pdf: currentColor')
    expect(css).toContain('--shadow-panel: none')
    expect(css).toContain('--editor-cursor-color: #B3262D')
    expect(css).toContain('--editor-textarea-caret: #B3262D')
    expect(css).toContain('--editor-heading-1-size: 40px')
    expect(css).toContain('text-transform: uppercase')
    expect(css).not.toContain('gradient(')
  })
})
