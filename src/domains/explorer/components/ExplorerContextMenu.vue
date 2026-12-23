<script setup lang="ts">
import type { Component } from 'vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  ArrowTopRightOnSquareIcon,
  DocumentPlusIcon,
  FolderPlusIcon,
  TrashIcon
} from '@heroicons/vue/24/outline'
import UiMenu from '../../../shared/components/ui/UiMenu.vue'
import UiMenuList from '../../../shared/components/ui/UiMenuList.vue'

/** Actions handled by the explorer for its current context target. */
export type MenuAction =
  | 'open'
  | 'split'
  | 'open-external'
  | 'reveal'
  | 'convert-to-word'
  | 'rename'
  | 'delete'
  | 'duplicate'
  | 'move-to'
  | 'preview'
  | 'new-file'
  | 'new-folder'
  | 'cut'
  | 'copy'
  | 'paste'

const props = defineProps<{
  x: number
  y: number
  canOpen: boolean
  canPaste: boolean
  canRename: boolean
  canDelete: boolean
  canConvert: boolean
  canPreview?: boolean
  openTarget?: 'existing' | 'new' | 'split'
}>()

const emit = defineEmits<{
  action: [action: MenuAction]
  dismiss: []
}>()

const menuRef = ref<InstanceType<typeof UiMenu> | null>(null)
const clampedX = ref(0)
const clampedY = ref(0)

function createMenuItem(
  id: MenuAction,
  label: string,
  icon: Component | null
): { id: MenuAction; label: string; icon: Component | null } {
  return { id, label, icon }
}

const items = computed((): Array<{ id: MenuAction; label: string; icon: Component | null }> => {
  return [
    createMenuItem('open', props.openTarget === 'existing' ? 'Switch to tab' : props.openTarget ? 'Open in new tab' : 'Open', null),
    ...(props.openTarget === 'split' ? [createMenuItem('split', 'Open in split view', null)] : []),
    ...(props.canPreview ? [createMenuItem('preview', 'Quick preview', null)] : []),
    createMenuItem('rename', 'Rename', null),
    createMenuItem('duplicate', 'Duplicate', null),
    createMenuItem('move-to', 'Move to…', null),
    createMenuItem('new-file', 'New note', DocumentPlusIcon as Component),
    createMenuItem('new-folder', 'New folder', FolderPlusIcon as Component),
    createMenuItem('cut', 'Cut', null),
    createMenuItem('copy', 'Copy', null),
    createMenuItem('paste', 'Paste', null),
    createMenuItem('open-external', 'Open externally', ArrowTopRightOnSquareIcon as Component),
    createMenuItem('reveal', 'Reveal in file manager', null),
    ...(props.canConvert ? [createMenuItem('convert-to-word', 'Convert to Word', null)] : []),
    createMenuItem('delete', 'Delete', TrashIcon as Component)
  ]
})

const requiresTarget: MenuAction[] = ['open', 'open-external', 'reveal', 'move-to', 'duplicate', 'copy', 'cut']

function isDisabled(id: MenuAction): boolean {
  if (requiresTarget.includes(id)) return !props.canOpen
  if (id === 'convert-to-word') return !props.canConvert
  if (id === 'rename') return !props.canRename
  if (id === 'delete') return !props.canDelete
  if (id === 'paste') return !props.canPaste
  return false
}

/** Explains why an action is unavailable instead of silently disabling it. */
function disabledReason(id: MenuAction): string {
  if (requiresTarget.includes(id) && !props.canOpen) return 'Select a file or folder first'
  if (id === 'convert-to-word' && !props.canConvert) return 'Only Markdown notes can be converted'
  if (id === 'rename' && !props.canRename) return 'Select an entry to rename'
  if (id === 'delete' && !props.canDelete) return 'Select an entry to delete'
  if (id === 'paste' && !props.canPaste) return 'Copy or cut something first'
  return ''
}

function onAction(id: MenuAction) {
  if (isDisabled(id)) return
  emit('action', id)
}

function recomputePosition() {
  const margin = 8
  const menuEl = menuRef.value?.getRootEl() ?? null
  const width = menuEl?.offsetWidth ?? 230
  const height = menuEl?.offsetHeight ?? 320

  let x = props.x
  let y = props.y

  if (x + width > window.innerWidth - margin) {
    x = Math.max(margin, window.innerWidth - width - margin)
  }
  if (y + height > window.innerHeight - margin) {
    y = Math.max(margin, window.innerHeight - height - margin)
  }

  clampedX.value = x
  clampedY.value = y
}

watch(
  () => [props.x, props.y],
  async () => {
    await nextTick()
    recomputePosition()
  },
  { immediate: true }
)

onMounted(() => {
  window.addEventListener('resize', recomputePosition)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', recomputePosition)
})
</script>

<template>
  <Teleport to="body">
    <UiMenu
      ref="menuRef"
      keyboard
      @dismiss="emit('dismiss')"
      class-name="explorer-context-menu fixed z-[120] w-60 max-w-[calc(100vw-16px)]"
      :style="{ left: `${clampedX}px`, top: `${clampedY}px` }"
      @click.stop
    >
      <UiMenuList>
        <button
          v-for="item in items"
          :key="item.id"
          type="button"
          role="menuitem"
          class="ui-menu-item explorer-context-menu-item"
          :class="{ 'group-start': ['rename', 'new-file', 'cut', 'open-external', 'delete'].includes(item.id) }"
          :data-tone="item.id === 'delete' ? 'danger' : undefined"
          :disabled="isDisabled(item.id)"
          :title="isDisabled(item.id) ? disabledReason(item.id) : undefined"
          :aria-disabled="isDisabled(item.id)"
          @click="onAction(item.id)"
        >
          <span v-if="item.icon" class="ui-menu-item-icon" aria-hidden="true">
            <component :is="item.icon" />
          </span>
          <span v-else class="ui-menu-item-icon-spacer" aria-hidden="true"></span>
          {{ item.label }}
        </button>
      </UiMenuList>
    </UiMenu>
  </Teleport>
</template>

<style scoped>
.explorer-context-menu {
  max-height: calc(100vh - 16px);
  overflow-y: auto;
}
.explorer-context-menu .explorer-context-menu-item {
  justify-content: flex-start;
  padding: 5px 9px;
}
.explorer-context-menu-item.group-start {
  margin-top: 6px;
  position: relative;
}
.explorer-context-menu-item.group-start::before {
  content: '';
  position: absolute;
  inset: -4px 4px auto;
  border-top: 1px solid var(--menu-border);
}
</style>
