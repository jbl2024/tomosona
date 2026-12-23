<script setup lang="ts">
import { ArrowLeftIcon, CodeBracketIcon, ListBulletIcon, NumberedListIcon } from '@heroicons/vue/24/outline'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { BlockMenuActionItem, TurnIntoType } from '../../lib/tiptap/blockMenu/types'

const props = defineProps<{
  actions: BlockMenuActionItem[]
  gutter?: boolean
}>()
const emit = defineEmits<{
  select: [item: BlockMenuActionItem]
  close: []
}>()

const palette = ref<HTMLDivElement | null>(null)
const below = ref(false)
const mod = navigator.platform.toLowerCase().includes('mac') ? 'Cmd' : 'Ctrl'
const shortcuts: Partial<Record<TurnIntoType, string>> = {
  paragraph: 'Alt+0',
  heading1: 'Alt+1',
  heading2: 'Alt+2',
  heading3: 'Alt+3',
  bulletList: 'Shift+8',
  orderedList: 'Shift+7',
  taskList: 'Shift+9',
  codeBlock: 'Alt+C'
}

function tooltip(item: BlockMenuActionItem) {
  const shortcut = item.turnIntoType && shortcuts[item.turnIntoType]
  return shortcut ? `${item.label} (${mod}+${shortcut})` : item.label
}

function onOutsidePress(event: Event) {
  if (!(event.target instanceof Node) || palette.value?.contains(event.target)) return
  if (props.gutter && palette.value?.parentElement?.querySelector('.tomosona-block-structure-label')?.contains(event.target)) return
  emit('close')
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    emit('close')
  } else if (!['Shift', 'Alt', 'Control', 'Meta'].includes(event.key) && event.target instanceof Node && !palette.value?.contains(event.target)) {
    emit('close')
  }
}

// The gutter is already positioned in the scrolling pane. Keep its popover
// inside that pane even at the first line or in a narrow split.
function placeGutterPalette() {
  const el = palette.value
  const holder = el?.closest('.editor-holder')
  const anchor = el?.parentElement
  if (!el || !holder || !anchor) return
  const pane = holder.getBoundingClientRect()
  const rect = anchor.getBoundingClientRect()
  el.style.maxWidth = `${Math.max(0, pane.right - rect.left - 8)}px`
  below.value = rect.top - pane.top < el.offsetHeight + 16
  if (below.value) {
    const controls = anchor.querySelector('.tomosona-block-controls')
    const offset = Math.max(anchor.offsetHeight, controls?.scrollHeight ?? 0)
    el.style.top = `${offset + 10}px`
  } else {
    el.style.removeProperty('top')
  }
}

let observer: ResizeObserver | undefined
onMounted(() => {
  document.addEventListener('pointerdown', onOutsidePress, true)
  window.addEventListener('keydown', onKeydown, true)
  if (!props.gutter) return
  placeGutterPalette()
  const holder = palette.value?.closest('.editor-holder')
  if (holder && typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(placeGutterPalette)
    observer.observe(holder)
  }
  window.addEventListener('scroll', placeGutterPalette, true)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onOutsidePress, true)
  window.removeEventListener('keydown', onKeydown, true)
  window.removeEventListener('scroll', placeGutterPalette, true)
  observer?.disconnect()
})
</script>

<template>
  <div
    ref="palette"
    role="group"
    aria-label="Block format"
    class="block-format-palette"
    :class="{ 'is-gutter': gutter, 'is-below': below }"
    @mousedown.prevent.stop
  >
    <button type="button" aria-label="Back" title="Back (Esc)" data-action="format-back" @click.stop="emit('close')">
      <ArrowLeftIcon class="h-4 w-4" />
    </button>
    <template v-for="item in actions" :key="item.id">
      <span v-if="['paragraph', 'bulletList', 'quote'].includes(item.turnIntoType ?? '')" class="divider" aria-hidden="true" />
      <button
        type="button"
        :data-action="item.id"
        :title="tooltip(item)"
        :aria-label="item.label"
        :aria-pressed="Boolean(item.active)"
        :disabled="item.disabled"
        @click.stop="item.active ? emit('close') : emit('select', item)"
      >
        <ListBulletIcon v-if="item.turnIntoType === 'bulletList'" class="h-4 w-4" />
        <NumberedListIcon v-else-if="item.turnIntoType === 'orderedList'" class="h-4 w-4" />
        <svg v-else-if="item.turnIntoType === 'taskList'" class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h10M8 11l4 4L22 4" />
        </svg>
        <CodeBracketIcon v-else-if="item.turnIntoType === 'codeBlock'" class="h-4 w-4" />
        <span v-else-if="item.turnIntoType === 'quote'" class="quote">&ldquo;</span>
        <span v-else-if="item.turnIntoType === 'paragraph'" class="text-base">&para;</span>
        <span v-else>H{{ item.turnIntoType?.slice(-1) }}</span>
      </button>
    </template>
  </div>
</template>

<style scoped>
.block-format-palette {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 2px;
  width: 100%;
  color: var(--editor-menu-text);
  animation: reveal-format 150ms ease-out;
}

.is-gutter {
  position: absolute;
  left: 0;
  bottom: calc(100% + 10px);
  width: 25rem;
  padding: 4px;
  border: 1px solid var(--editor-menu-border);
  border-radius: 0.5rem;
  background: var(--editor-menu-bg);
  box-shadow: var(--editor-menu-shadow);
}

.is-gutter::before {
  content: '';
  position: absolute;
  left: 14px;
  bottom: -5px;
  width: 9px;
  height: 9px;
  background: var(--editor-menu-bg);
  border: solid var(--editor-menu-border);
  border-width: 0 1px 1px 0;
  transform: rotate(45deg);
}

.is-below {
  bottom: auto;
}

.is-below::before {
  top: -5px;
  transform: rotate(225deg);
}

button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 1.75rem;
  min-width: 1.95rem;
  border-radius: 0.35rem;
  font-size: 0.8rem;
  font-weight: 500;
}

button:enabled:hover {
  background: var(--editor-menu-hover-bg);
  color: var(--editor-menu-text-strong);
}

button[aria-pressed="true"] {
  background: var(--editor-menu-active-bg);
  color: var(--editor-menu-text-strong);
}

button:disabled {
  color: var(--editor-menu-disabled);
}

.divider {
  height: 1rem;
  width: 1px;
  background: var(--editor-menu-border);
}

.quote {
  font: bold 1.5rem/1 Georgia, serif;
  transform: translateY(0.2em);
}

@keyframes reveal-format {
  from { opacity: 0; transform: translateY(2px); }
}

@media (prefers-reduced-motion: reduce) {
  .block-format-palette { animation: none; }
}
</style>
