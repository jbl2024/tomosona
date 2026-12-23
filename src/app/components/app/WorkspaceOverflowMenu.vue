<script setup lang="ts">
import { EllipsisHorizontalIcon, SwatchIcon } from '@heroicons/vue/24/outline'
import { ref } from 'vue'
import UiIconButton from '../../../shared/components/ui/UiIconButton.vue'
import UiMenu from '../../../shared/components/ui/UiMenu.vue'
import UiMenuList from '../../../shared/components/ui/UiMenuList.vue'
import UiSeparator from '../../../shared/components/ui/UiSeparator.vue'

/**
 * Module: WorkspaceOverflowMenu
 *
 * Purpose:
 * - Render the app-shell overflow menu as a presentational component.
 * - Keep menu content and button wiring out of `App.vue`.
 */

/** Props required to render the workspace overflow menu. */
const props = defineProps<{
  open: boolean
  hasWorkspace: boolean
  zoomPercentLabel: string
  activeThemeLabel: string
  showDebugTools?: boolean
}>()

/** Events emitted for each menu action so the parent can keep state ownership. */
const emit = defineEmits<{
  toggle: []
  openCommandPalette: []
  openShortcuts: []
  openAbout: []
  openDesignSystemDebug: []
  openSettings: []
  closeWorkspace: []
  zoomIn: []
  zoomOut: []
  resetZoom: []
  openThemePicker: []
}>()

const wrapRef = ref<HTMLElement | null>(null)
const shortcut = /Mac|iPhone|iPad|iPod/.test(navigator.platform) ? 'Cmd+,' : 'Ctrl+,'

function dismiss() {
  emit('toggle')
  wrapRef.value?.querySelector('button')?.focus()
}

/** Returns true when the provided DOM target lives inside the overflow menu wrapper. */
function containsTarget(target: Node | null): boolean {
  return Boolean(target && wrapRef.value?.contains(target))
}

defineExpose({
  containsTarget
})
</script>

<template>
  <div ref="wrapRef" class="overflow-wrap">
    <UiIconButton
      class-name="toolbar-icon-btn"
      aria-label="View options"
      title="View options"
      :aria-expanded="open"
      :active="open"
      @click="emit('toggle')"
    >
      <EllipsisHorizontalIcon />
    </UiIconButton>
    <UiMenu v-if="open" keyboard class-name="overflow-menu" @dismiss="dismiss">
      <UiMenuList>
        <button type="button" class="ui-menu-item overflow-item" @click="emit('openSettings')">
          Settings… <kbd class="overflow-meta">{{ shortcut }}</kbd>
        </button>
        <button type="button" class="ui-menu-item overflow-item" @click="emit('openThemePicker')">
          <SwatchIcon class="overflow-item-icon" /> Appearance
          <span class="overflow-meta" :title="activeThemeLabel">{{ activeThemeLabel }}</span>
        </button>
      </UiMenuList>
      <div class="zoom-row" role="group" aria-label="Editor zoom">
        <span>Zoom</span>
        <button type="button" aria-label="Zoom out" title="Zoom out" @click="emit('zoomOut')">−</button>
        <button type="button" aria-label="Reset zoom" title="Reset zoom" @click="emit('resetZoom')">{{ zoomPercentLabel }}</button>
        <button type="button" aria-label="Zoom in" title="Zoom in" @click="emit('zoomIn')">+</button>
      </div>
      <UiSeparator class="overflow-divider" />
      <UiMenuList>
        <button type="button" class="ui-menu-item overflow-item" @click="emit('openShortcuts')">Keyboard shortcuts</button>
        <button type="button" class="ui-menu-item overflow-item" @click="emit('openCommandPalette')">Command palette</button>
        <button v-if="showDebugTools" type="button" class="ui-menu-item overflow-item" @click="emit('openDesignSystemDebug')">Design system debug</button>
      </UiMenuList>
      <UiSeparator class="overflow-divider" />
      <UiMenuList>
        <button type="button" class="ui-menu-item overflow-item" @click="emit('openAbout')">About Tomosona</button>
        <button v-if="hasWorkspace" type="button" class="ui-menu-item overflow-item" data-tone="danger" @click="emit('closeWorkspace')">Close workspace</button>
      </UiMenuList>
    </UiMenu>
  </div>
</template>

<style scoped>
.overflow-wrap {
  position: relative;
}

.overflow-menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 50;
  width: min(278px, calc(100vw - 24px));
  max-height: calc(100vh - 68px);
  overflow-y: auto;
}

.overflow-item {
  justify-content: flex-start;
}

.overflow-item-icon {
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  flex: 0 0 auto;
}

.overflow-meta {
  color: var(--text-dim);
  font-size: 11px;
  margin-left: auto;
  max-width: 48%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.zoom-row {
  display: flex;
  gap: 3px;
  padding: 3px 8px 3px 11px;
  align-items: center;
  font-size: 12px;
  color: var(--menu-text);
}

.zoom-row span { margin-right: auto; }
.zoom-row button { min-width: 28px; padding: 5px 8px; border-radius: 6px; background: var(--surface-muted); }
.zoom-row button:hover { background: var(--menu-hover-bg); }
.overflow-divider { margin: 4px 0; }
</style>
