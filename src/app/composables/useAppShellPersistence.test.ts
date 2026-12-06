import { effectScope, nextTick, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createInitialLayout, useMultiPaneWorkspaceState } from './useMultiPaneWorkspaceState'
import { type ThemePreference } from './useAppTheme'
import { useAppShellPersistence } from './useAppShellPersistence'
import {
  clampEditorZoom,
  normalizeSidebarMode,
  readPersistedEditorZoom,
  readPersistedMultiPaneLayout,
  readPersistedSidebarMode
} from '../lib/appShellPersistence'
import { SYSTEM_DARK_THEME_ID } from '../../shared/lib/themeRegistry'

function resetStorage() {
  window.sessionStorage.clear()
  window.localStorage.clear()
}

const scopes: ReturnType<typeof effectScope>[] = []

function harness() {
  const scope = effectScope()
  scopes.push(scope)
  return scope.run(() => useAppShellPersistence({
    theme: {
      themePreference: ref<ThemePreference>('system'),
      loadThemePreference: vi.fn(), persistThemePreference: vi.fn(), applyTheme: vi.fn()
    },
    workspace: { sidebarMode: ref<'explorer' | 'favorites' | 'search'>('explorer') },
    layout: ref(createInitialLayout()),
    storageKeys: { sidebarMode: 'shell:sidebar', editorZoom: 'shell:zoom', multiPane: 'shell:layout' }
  }))!
}

describe('useAppShellPersistence', () => {
  afterEach(() => {
    for (const scope of scopes.splice(0)) scope.stop()
    resetStorage()
    vi.restoreAllMocks()
  })

  it('owns independent zoom refs and hydrates them without overwriting storage', () => {
    window.localStorage.setItem('shell:zoom', '1.25')
    const first = harness()
    const second = harness()
    expect(first.editorZoom.value).toBe(1)
    first.initializeShellPersistence()
    expect(first.editorZoom.value).toBe(1.25)
    expect(second.editorZoom.value).toBe(1)
    first.syncEditorZoom(() => 1.4)
    expect(first.editorZoom.value).toBe(1.4)
    expect(window.localStorage.getItem('shell:zoom')).toBe('1.25')
  })

  it.each([['invalid', 1], ['NaN', 1], ['0.1', 0.8], ['2', 1.6]])('hydrates stored zoom %s as %s', (stored, expected) => {
    window.localStorage.setItem('shell:zoom', String(stored))
    const api = harness()
    api.initializeShellPersistence()
    expect(api.editorZoom.value).toBe(expected)
  })

  it.each([NaN, Infinity, -Infinity])('uses storage when the editor reports %s', (value) => {
    window.localStorage.setItem('shell:zoom', '1.25')
    const api = harness()
    api.syncEditorZoom(() => value)
    expect(api.editorZoom.value).toBe(1.25)
  })

  it('hydrates stored shell state and keeps persistence in sync', async () => {
    window.sessionStorage.setItem('shell:sidebar', 'favorites')
    window.sessionStorage.setItem('shell:previous', 'search')
    window.localStorage.setItem('shell:zoom', '1.25')

    const themePreference = ref<ThemePreference>('system')
    const themeLoad = vi.fn(() => {
      themePreference.value = SYSTEM_DARK_THEME_ID
    })
    const themePersist = vi.fn()
    const themeApply = vi.fn()
    const sidebarMode = ref<'explorer' | 'favorites' | 'search'>('explorer')
    const layout = useMultiPaneWorkspaceState(createInitialLayout()).layout

    const scope = effectScope()
    const api = scope.run(() => useAppShellPersistence({
      theme: {
        themePreference,
        loadThemePreference: themeLoad,
        persistThemePreference: themePersist,
        applyTheme: themeApply
      },
      workspace: {
        sidebarMode,
      },
      layout,
      storageKeys: {
        sidebarMode: 'shell:sidebar',
        editorZoom: 'shell:zoom',
        multiPane: 'shell:layout'
      }
    }))

    if (!api) throw new Error('Expected shell persistence controller')
    const { editorZoom } = api
    api.initializeShellPersistence()
    expect(themeLoad).toHaveBeenCalled()
    expect(themePreference.value).toBe('tomosona-dark')
    expect(sidebarMode.value).toBe('favorites')
    expect(editorZoom.value).toBe(1.25)
    expect(themeApply).toHaveBeenCalled()

    sidebarMode.value = 'search'
    await nextTick()
    expect(window.sessionStorage.getItem('shell:sidebar')).toBe('search')
    expect(window.sessionStorage.getItem('shell:previous')).toBe('search')

    layout.value = createInitialLayout()
    await nextTick()
    expect(window.sessionStorage.getItem('shell:layout')).toContain('"activePaneId"')

    expect(api?.syncEditorZoom(() => 1.789)).toBeUndefined()
    expect(editorZoom.value).toBe(1.6)

    scope.stop()
  })

  it('parses persisted shell storage with sane fallbacks', () => {
    window.sessionStorage.setItem('shell:sidebar', 'favorites')
    window.localStorage.setItem('shell:zoom', '1.789')
    window.sessionStorage.setItem('shell:layout', JSON.stringify(createInitialLayout()))

    expect(normalizeSidebarMode('search')).toBe('search')
    expect(normalizeSidebarMode('bogus')).toBeNull()
    expect(readPersistedSidebarMode('shell:sidebar')).toBe('favorites')
    expect(readPersistedEditorZoom('shell:zoom')).toBe(1.6)
    expect(clampEditorZoom(0.1)).toBe(0.8)
    expect(readPersistedMultiPaneLayout('shell:layout')).not.toBeNull()
  })
})
