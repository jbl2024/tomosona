<script setup lang="ts">
import { onMounted, onUpdated, ref, watch } from 'vue'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
  ClipboardDocumentIcon,
  DocumentDuplicateIcon,
  DocumentTextIcon,
  TrashIcon,
} from '@heroicons/vue/24/outline'
import type { BlockMenuActionItem } from '../../lib/tiptap/blockMenu/types'

const props = defineProps<{
  open: boolean
  index: number
  actions: BlockMenuActionItem[]
}>()

const emit = defineEmits<{
  'update:index': [value: number]
  select: [item: BlockMenuActionItem]
  close: []
  'menu-el': [value: HTMLDivElement | null]
}>()

const rootEl = ref<HTMLDivElement | null>(null)
function syncRootEl() {
  emit('menu-el', rootEl.value)
}

watch(() => props.open, (open) => {
  if (open) requestAnimationFrame(() => rootEl.value?.focus())
})

onMounted(syncRootEl)
onUpdated(syncRootEl)

function onMenuKeydown(event: KeyboardEvent) {
  if (!props.open) return

  if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
    return
  }

  if (!props.actions.length) return

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    let next = props.index
    for (let i = 0; i < props.actions.length; i += 1) {
      next = (next + 1) % props.actions.length
      if (!props.actions[next]?.disabled) break
    }
    emit('update:index', next)
    return
  }

  if (event.key === 'ArrowUp') {
    event.preventDefault()
    let next = props.index
    for (let i = 0; i < props.actions.length; i += 1) {
      next = (next - 1 + props.actions.length) % props.actions.length
      if (!props.actions[next]?.disabled) break
    }
    emit('update:index', next)
    return
  }

  if (event.key === 'Enter') {
    event.preventDefault()
    const item = props.actions[props.index]
    if (!item || item.disabled) return
    emit('select', item)
  }
}

const ICONS: Record<string, unknown> = {
  insert_above: ArrowUpIcon,
  insert_below: ArrowDownIcon,
  move_up: ArrowUturnLeftIcon,
  move_down: ArrowUturnRightIcon,
  duplicate: DocumentDuplicateIcon,
  copy_anchor: ClipboardDocumentIcon,
  delete: TrashIcon,
}
</script>

<template>
  <div
    v-if="props.open"
    ref="rootEl"
    tabindex="-1"
    class="tomosona-block-menu z-40 w-64 rounded-xl border p-1.5 outline-none"
    @keydown="onMenuKeydown"
  >
    <button
      v-for="(item, idx) in props.actions"
      :key="item.id"
      type="button"
      class="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm"
      :class="[
        item.disabled
          ? 'tomosona-block-menu-item tomosona-block-menu-item--disabled cursor-not-allowed'
          : 'tomosona-block-menu-item',
        idx === props.index && !item.disabled ? 'tomosona-block-menu-item--active' : '',
      ]"
      @mouseenter="!item.disabled && emit('update:index', idx)"
      @mousedown.prevent
      @click.stop.prevent="!item.disabled && emit('select', item)"
    >
      <component :is="ICONS[item.actionId] ?? DocumentTextIcon" class="h-4 w-4 shrink-0" />
      <span class="truncate">{{ item.label }}</span>
    </button>

    <slot />
  </div>
</template>

<style scoped>
.tomosona-block-menu {
  max-height: calc(100vh - 16px);
  overflow-y: auto;
  border-color: var(--editor-menu-border);
  background: var(--editor-menu-bg);
  box-shadow: var(--editor-menu-shadow);
}

.tomosona-block-menu-item {
  color: var(--editor-menu-text);
}

.tomosona-block-menu-item:hover {
  background: var(--editor-menu-hover-bg);
  color: var(--editor-menu-text-strong);
}

.tomosona-block-menu-item--active {
  background: var(--editor-menu-active-bg);
  color: var(--editor-menu-text-strong);
}

.tomosona-block-menu-item--disabled {
  color: var(--editor-menu-disabled);
}
</style>
