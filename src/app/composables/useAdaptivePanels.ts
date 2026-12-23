/** Keep preferred dock positions separate from temporary, space-constrained panels. */
import { computed, onMounted, onUnmounted, ref, watch, type Ref } from 'vue'
import type { SidebarMode } from './useWorkspaceState'

type PanelOptions = {
  sidebarVisible: Ref<boolean>
  rightPaneVisible: Ref<boolean>
  setSidebarMode: (mode: SidebarMode) => void
  leftPaneWidth: Ref<number>
  rightPaneWidth: Ref<number>
  paneCount: Readonly<Ref<number>>
}

/** Reserve the activity rail and room for one editor or the two columns of the grid. */
export function useAdaptivePanels(options: PanelOptions) {
  const width = ref(window.innerWidth)
  const temporary = ref<'left' | 'right' | null>(null)
  const pinned = ref(true)
  const railWidth = 44
  const splitterWidth = 2
  const editorWidth = computed(() => options.paneCount.value > 1 ? 2 * 450 + 6 : 540)
  const budget = computed(() => width.value - railWidth - editorWidth.value)
  const leftFits = computed(() => budget.value >= options.leftPaneWidth.value + splitterWidth)
  const leftDocked = computed(() => leftFits.value && options.sidebarVisible.value)
  const rightFits = computed(() => budget.value >= options.rightPaneWidth.value + splitterWidth
    + (leftDocked.value ? options.leftPaneWidth.value + splitterWidth : 0))
  const rightDocked = computed(() => rightFits.value && pinned.value && options.rightPaneVisible.value)
  const sidebarVisible = computed(() => leftDocked.value || temporary.value === 'left')
  const rightPaneVisible = computed(() => rightDocked.value || temporary.value === 'right')

  // A splitter drag should stop at the limit instead of hiding its own handle.
  function resizeLimit(side: 'left' | 'right') {
    const otherWidth = side === 'left'
      ? (rightDocked.value ? options.rightPaneWidth.value + splitterWidth : 0)
      : (leftDocked.value ? options.leftPaneWidth.value + splitterWidth : 0)
    return budget.value - otherWidth - splitterWidth
  }

  function dismiss() {
    temporary.value = null
  }

  function toggleSidebar() {
    if (leftFits.value) {
      dismiss()
      options.sidebarVisible.value = !options.sidebarVisible.value
    } else {
      temporary.value = temporary.value === 'left' ? null : 'left'
    }
  }

  function setSidebarMode(mode: SidebarMode) {
    options.setSidebarMode(mode)
    temporary.value = leftFits.value ? null : 'left'
  }

  function toggleRightPane() {
    if (rightFits.value && pinned.value) {
      dismiss()
      options.rightPaneVisible.value = !options.rightPaneVisible.value
    } else {
      temporary.value = temporary.value === 'right' ? null : 'right'
    }
  }

  function togglePin() {
    if (!rightFits.value) return
    pinned.value = !pinned.value
    options.rightPaneVisible.value = pinned.value
    temporary.value = pinned.value ? null : 'right'
  }

  // Never write a forced collapse back to the user's dock preferences.
  watch(leftFits, (fits) => {
    if (fits && temporary.value === 'left') dismiss()
  })
  watch(rightFits, (fits) => {
    if (fits && pinned.value && temporary.value === 'right') dismiss()
  })

  function syncWidth() {
    width.value = window.innerWidth
  }

  function outside(event: Event) {
    if (!temporary.value || !(event.target instanceof Element)) return
    const inside = temporary.value === 'left' ? '.activity-bar, .left-sidebar, .explorer-context-menu, .search-autocomplete-menu' : '.right-pane'
    if (!event.target.closest(inside + ', [data-panel-toggle]')) dismiss()
  }

  function escape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !temporary.value || event.defaultPrevented) return
    if (document.querySelector('[aria-modal="true"]')) return
    const side = temporary.value
    dismiss()
    event.preventDefault()
    event.stopPropagation()
    document.querySelector<HTMLElement>(`[data-panel-toggle="${side}"]:is(button), [data-panel-toggle="${side}"] button`)?.focus()
  }

  onMounted(() => {
    window.addEventListener('resize', syncWidth)
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', escape)
  })
  onUnmounted(() => {
    window.removeEventListener('resize', syncWidth)
    document.removeEventListener('pointerdown', outside, true)
    document.removeEventListener('keydown', escape)
  })

  return {
    sidebarVisible, rightPaneVisible, temporary, rightFits,
    toggleSidebar, setSidebarMode, toggleRightPane, togglePin, dismiss, resizeLimit
  }
}
