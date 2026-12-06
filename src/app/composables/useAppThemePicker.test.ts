import { effectScope, nextTick, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAppThemePicker } from './useAppThemePicker'
import type { ThemePickerItem } from '../lib/appShellPresentation'
import type { ThemePreference } from './useAppTheme'

const scopes: ReturnType<typeof effectScope>[] = []
afterEach(() => { for (const scope of scopes.splice(0)) scope.stop() })

function harness() {
  const items = ref<ThemePickerItem[]>([
    { kind: 'system', id: 'system', label: 'System', meta: 'System', previewThemeIds: [] },
    { kind: 'theme', id: 'tokyo-night', label: 'Tokyo Night', meta: 'Dark', colorScheme: 'dark', group: 'official' }
  ])
  const options = {
    themePreference: ref<ThemePreference>('system'), getItems: () => items.value,
    isQuickOpenVisible: vi.fn(() => true), closeQuickOpen: vi.fn(), closeOverflowMenu: vi.fn(),
    rememberFocusBeforeModalOpen: vi.fn(), restoreFocusAfterModalClose: vi.fn(),
    focusThemePickerInput: vi.fn(), scrollThemePickerActiveItemIntoView: vi.fn(),
    applyTheme: vi.fn(), applyThemePreview: vi.fn()
  }
  const scope = effectScope()
  scopes.push(scope)
  return { ...scope.run(() => useAppThemePicker(options))!, options, items }
}

describe('useAppThemePicker', () => {
  it('owns opening/reset/focus and closes quick-open without restoring its focus', async () => {
    const h = harness()
    h.themePickerQuery.value = 'old'
    h.themePickerHasPreview.value = true
    expect(h.openThemePickerFromPalette()).toBe(true)
    await nextTick()
    expect(h.options.closeQuickOpen).toHaveBeenCalledWith(false)
    expect(h.options.rememberFocusBeforeModalOpen).toHaveBeenCalledOnce()
    expect(h.themePickerVisible.value).toBe(true)
    expect(h.themePickerQuery.value).toBe('')
    expect(h.themePickerHasPreview.value).toBe(false)
    expect(h.options.focusThemePickerInput).toHaveBeenCalledOnce()
  })

  it('rolls preview back on Escape while leaving the persisted preference unchanged', async () => {
    const h = harness()
    await h.openThemePickerModal()
    h.previewThemePickerItem('tokyo-night')
    expect(h.options.applyThemePreview).toHaveBeenCalledWith('tokyo-night')
    expect(h.options.themePreference.value).toBe('system')
    const escape = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })
    h.onThemePickerInputKeydown(escape)
    await nextTick()
    expect(escape.defaultPrevented).toBe(true)
    expect(h.options.applyTheme).toHaveBeenCalledOnce()
    expect(h.themePickerVisible.value).toBe(false)
    expect(h.themePickerHasPreview.value).toBe(false)
    expect(h.options.restoreFocusAfterModalClose).toHaveBeenCalledOnce()
  })

  it('commits a selected preview and resets transient state without rolling it back', async () => {
    const h = harness()
    await h.openThemePickerModal()
    h.previewThemePickerItem('tokyo-night')
    h.selectThemeFromModal('tokyo-night')
    await nextTick()
    expect(h.options.themePreference.value).toBe('tokyo-night')
    expect(h.options.applyTheme).not.toHaveBeenCalled()
    expect(h.themePickerVisible.value).toBe(false)
    expect(h.themePickerQuery.value).toBe('')
    expect(h.themePickerActiveIndex.value).toBe(0)
    expect(h.themePickerHasPreview.value).toBe(false)
  })

  it('wraps keyboard selection, previews it, and selects it on Enter', async () => {
    const h = harness()
    await h.openThemePickerModal()
    h.onThemePickerInputKeydown(new KeyboardEvent('keydown', { key: 'ArrowUp' }))
    expect(h.themePickerActiveIndex.value).toBe(1)
    expect(h.options.applyThemePreview).toHaveBeenCalledWith('tokyo-night')
    h.onThemePickerInputKeydown(new KeyboardEvent('keydown', { key: 'Enter' }))
    expect(h.options.themePreference.value).toBe('tokyo-night')
    expect(h.themePickerVisible.value).toBe(false)
  })

  it('resets the cursor on query changes and tolerates an empty filtered list', async () => {
    const h = harness()
    await h.openThemePickerModal()
    h.moveThemePickerSelection(1)
    await nextTick()
    h.themePickerQuery.value = 'missing'
    h.items.value = []
    await nextTick()
    expect(h.themePickerActiveIndex.value).toBe(0)
    h.options.applyThemePreview.mockClear()
    h.moveThemePickerSelection(1)
    h.onThemePickerEnter()
    expect(h.options.applyThemePreview).not.toHaveBeenCalled()
    expect(h.options.themePreference.value).toBe('system')
    expect(h.themePickerVisible.value).toBe(true)
  })

  it('closes overflow before opening and keeps state independent between instances', async () => {
    const h = harness()
    const other = harness()
    h.openThemePickerFromOverflow()
    await nextTick()
    expect(h.options.closeOverflowMenu).toHaveBeenCalledOnce()
    expect(h.themePickerVisible.value).toBe(true)
    expect(other.themePickerVisible.value).toBe(false)
    h.closeThemePickerModal()
    expect(h.options.applyTheme).not.toHaveBeenCalled()
    expect(h.setThemeFromPalette('tokyo-night')).toBe(true)
    expect(h.options.themePreference.value).toBe('tokyo-night')
  })
})
