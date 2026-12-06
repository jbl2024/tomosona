/** Owns the active page's protection badge, refresh lifecycle and global change listener. */
import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { pageProtectionStatus } from '../../shared/api/pageProtectionApi'

/**
 * Tracks the active page while rejecting responses for a different current path.
 * Lookups fail closed for the active markdown page. Call inside a component setup
 * so the global protection-change listener is removed on unmount.
 */
export function useActivePageProtection(activeFilePath: Readonly<Ref<string>>, isMarkdownPath: (path: string) => boolean) {
  const activeProtection = ref({ isProtected: false, isLocked: false })
  async function refreshActiveProtection(path: string) {
    if (!path || !isMarkdownPath(path)) {
      activeProtection.value = { isProtected: false, isLocked: false }
      return
    }
    try {
      const [status] = await pageProtectionStatus([path])
      if (activeFilePath.value === path && status) activeProtection.value = status
    } catch {
      if (activeFilePath.value === path) activeProtection.value = { isProtected: false, isLocked: true }
    }
  }
  watch(activeFilePath, (path) => {
    activeProtection.value = { isProtected: false, isLocked: Boolean(path) }
    void refreshActiveProtection(path)
  }, { immediate: true, flush: 'sync' })
  const onProtectionChanged = () => { void refreshActiveProtection(activeFilePath.value) }
  onMounted(() => window.addEventListener('page-protection-changed', onProtectionChanged))
  onBeforeUnmount(() => window.removeEventListener('page-protection-changed', onProtectionChanged))

  return { activeProtection, refreshActiveProtection }
}
