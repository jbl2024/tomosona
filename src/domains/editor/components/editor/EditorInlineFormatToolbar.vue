<script setup lang="ts">
import { ChevronDownIcon, EllipsisHorizontalIcon, CodeBracketIcon, LinkIcon } from '@heroicons/vue/24/outline'
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import EditorBlockFormatPalette from './EditorBlockFormatPalette.vue'
import EditorBlockMenu from './EditorBlockMenu.vue'
import type { BlockMenuActionItem } from '../../lib/tiptap/blockMenu/types'
import type { InlineFormatMark, InlineFormatMarkOrLink } from '../../composables/useInlineFormatToolbar'

/**
 * EditorInlineFormatToolbar
 *
 * Presentational component for inline formatting controls + link popover.
 * It intentionally owns no editor state; callers pass state via props and
 * handle mutations through emitted events.
 *
 * How to use:
 * - Bind `open/left/top` and active marks from `useInlineFormatToolbar`.
 * - Forward emitted events back to composable actions.
 * - Pass block menu actions from `useBlockMenuControls` to expose structural
 *   commands next to text selection actions.
 *
 * Important:
 * - Buttons use `@mousedown.prevent` to avoid collapsing editor selection.
 * - Link input emits on Enter/Escape for keyboard-only flows and accepts `#section` fragments.
 */
const props = defineProps<{
  open: boolean
  left: number
  top: number
  activeMarks: Record<InlineFormatMarkOrLink, boolean>
  blockLabel: string
  blockMenuActions: BlockMenuActionItem[]
  blockMenuConvertActions: BlockMenuActionItem[]
  linkPopoverOpen: boolean
  linkValue: string
  linkError: string
}>()

const emit = defineEmits<{
  'toggle-mark': [mark: InlineFormatMark]
  unai: []
  'open-link': []
  'wrap-wikilink': []
  'extract-note': []
  'select-block-action': [item: BlockMenuActionItem]
  'copy-as': [format: 'markdown' | 'html' | 'plain']
  'apply-link': []
  unlink: []
  'cancel-link': []
  'measure': [{ height: number; width: number }]
  'update:linkValue': [value: string]
}>()

const toolbarEl = ref<HTMLDivElement | null>(null)
const linkInputEl = ref<HTMLInputElement | null>(null)
const blockMenuButtonEl = ref<HTMLButtonElement | null>(null)
const blockMenuLeft = ref(0)
const blockMenuTop = ref(0)
const paletteOpen = ref(false)
const secondaryMenuEl = ref<HTMLDivElement | null>(null)
const copyFormats = [
  { id: 'markdown', label: 'Markdown' },
  { id: 'html', label: 'HTML' },
  { id: 'plain', label: 'Plain text' }
] as const
const blockMenuOpen = ref(false)
const blockMenuIndex = ref(0)
let toolbarResizeObserver: ResizeObserver | null = null

function reportToolbarHeight() {
  const rect = toolbarEl.value?.getBoundingClientRect()
  emit('measure', {
    height: rect?.height ?? 0,
    width: rect?.width ?? 0
  })
}

watch(
  () => props.linkPopoverOpen,
  (open) => {
    if (!open) return
    void nextTick(() => {
      linkInputEl.value?.focus()
      linkInputEl.value?.select()
    })
  }
)

watch(
  () => props.open,
  (open) => {
    if (!open) {
      paletteOpen.value = false
      blockMenuOpen.value = false
      toolbarResizeObserver?.disconnect()
      emit('measure', { height: 0, width: 0 })
      return
    }
    void nextTick(() => {
      reportToolbarHeight()
      if (!toolbarEl.value || typeof ResizeObserver === 'undefined') return
      toolbarResizeObserver?.disconnect()
      toolbarResizeObserver = new ResizeObserver(() => {
        reportToolbarHeight()
      })
      toolbarResizeObserver.observe(toolbarEl.value)
    })
  }
)

watch(
  () => props.linkPopoverOpen,
  (open) => {
    if (!open) return
    paletteOpen.value = false
    blockMenuOpen.value = false
  }
)

function closeSecondaryMenu(event: Event) {
  if (event instanceof KeyboardEvent) {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
  } else if (event.target instanceof Node) {
    if (secondaryMenuEl.value?.contains(event.target) || blockMenuButtonEl.value?.contains(event.target)) return
  }
  blockMenuOpen.value = false
}

watch(blockMenuOpen, (open, _, onCleanup) => {
  if (!open) return
  document.addEventListener('pointerdown', closeSecondaryMenu, true)
  window.addEventListener('keydown', closeSecondaryMenu, true)
  onCleanup(() => {
    document.removeEventListener('pointerdown', closeSecondaryMenu, true)
    window.removeEventListener('keydown', closeSecondaryMenu, true)
  })
})

function onViewportChange() {
  if (!blockMenuOpen.value) return
  positionBlockMenu()
}

onMounted(() => {
  window.addEventListener('resize', onViewportChange)
  window.addEventListener('scroll', onViewportChange, true)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onViewportChange)
  window.removeEventListener('scroll', onViewportChange, true)
  toolbarResizeObserver?.disconnect()
  toolbarResizeObserver = null
})

/**
 * Handles keyboard submit/cancel while editing URL.
 */
function onLinkInputKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    event.preventDefault()
    emit('apply-link')
    return
  }
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('cancel-link')
  }
}

function onCopyAs(format: 'markdown' | 'html' | 'plain') {
  emit('copy-as', format)
  blockMenuOpen.value = false
}

function closeLinkPopoverIfOpen() {
  if (!props.linkPopoverOpen) return
  emit('cancel-link')
}

function openPalette() {
  blockMenuOpen.value = false
  closeLinkPopoverIfOpen()
  paletteOpen.value = true
}

function onToggleBlockMenu() {
  if (blockMenuOpen.value) {
    blockMenuOpen.value = false
    return
  }

  paletteOpen.value = false
  closeLinkPopoverIfOpen()
  blockMenuIndex.value = 0
  blockMenuOpen.value = true
  void nextTick(() => {
    positionBlockMenu()
  })
}

function positionBlockMenu() {
  const button = blockMenuButtonEl.value
  if (!button) return

  const viewportPadding = 8
  const menuWidth = 256
  const menuHeight = secondaryMenuEl.value?.offsetHeight || 380
  const rect = button.getBoundingClientRect()

  let left = rect.right - menuWidth
  if (left + menuWidth > window.innerWidth - viewportPadding) {
    left = window.innerWidth - menuWidth - viewportPadding
  }
  if (left < viewportPadding) {
    left = viewportPadding
  }

  let top = rect.bottom + 8
  if (top + menuHeight > window.innerHeight - viewportPadding) {
    top = Math.max(viewportPadding, rect.top - menuHeight - 8)
  }

  blockMenuLeft.value = left
  blockMenuTop.value = top
}

function onSelectBlockAction(item: BlockMenuActionItem) {
  paletteOpen.value = false
  emit('select-block-action', item)
  blockMenuOpen.value = false
}
</script>

<template>
  <div
    ref="toolbarEl"
    v-if="open"
    class="inline-format-toolbar absolute z-40 -translate-x-1/2 -translate-y-full rounded-lg border p-1"
    :style="{ left: `${left}px`, top: `${top}px` }"
  >
    <EditorBlockFormatPalette
      v-if="paletteOpen"
      :actions="blockMenuConvertActions"
      @close="paletteOpen = false"
      @select="onSelectBlockAction"
    />
    <div v-else class="format-actions">
      <template v-if="blockLabel && blockMenuConvertActions.some(item => !item.disabled)">
        <button
          type="button"
          class="inline-format-toolbar-btn inline-flex items-center gap-1 rounded-md px-2 text-xs font-medium"
          data-action="block-format-toggle"
          :aria-label="`Change block format (${blockLabel})`"
          title="Change block format"
          @mousedown.prevent
          @click="openPalette"
        >
          {{ blockLabel }} <ChevronDownIcon class="h-3 w-3" />
        </button>
        <span class="divider" aria-hidden="true" />
      </template>
      <button
        type="button"
        class="inline-format-toolbar-btn inline-flex items-center justify-center rounded-md px-2 py-1 text-xs font-bold transition-all duration-150 active:translate-y-px active:scale-[0.98]"
        data-action="bold"
        :class="activeMarks.bold ? 'inline-format-toolbar-btn--active' : ''"
        @mousedown.prevent
        @click="emit('toggle-mark', 'bold')"
      >
        B
      </button>
      <button
        type="button"
        class="inline-format-toolbar-btn inline-flex items-center justify-center rounded-md px-2 py-1 text-xs italic transition-all duration-150 active:translate-y-px active:scale-[0.98]"
        data-action="italic"
        :class="activeMarks.italic ? 'inline-format-toolbar-btn--active' : ''"
        @mousedown.prevent
        @click="emit('toggle-mark', 'italic')"
      >
        I
      </button>
      <button
        type="button"
        class="inline-format-toolbar-btn inline-flex items-center justify-center rounded-md px-2 py-1 text-xs underline transition-all duration-150 active:translate-y-px active:scale-[0.98]"
        data-action="underline"
        :class="activeMarks.underline ? 'inline-format-toolbar-btn--active' : ''"
        @mousedown.prevent
        @click="emit('toggle-mark', 'underline')"
      >
        U
      </button>
      <button
        type="button"
        class="inline-format-toolbar-btn inline-flex items-center justify-center rounded-md px-2 py-1 text-xs line-through transition-all duration-150 active:translate-y-px active:scale-[0.98]"
        data-action="strike"
        :class="activeMarks.strike ? 'inline-format-toolbar-btn--active' : ''"
        @mousedown.prevent
        @click="emit('toggle-mark', 'strike')"
      >
        S
      </button>
      <button
        type="button"
        class="inline-format-toolbar-btn inline-flex items-center justify-center rounded-md px-2 py-1 text-xs transition-all duration-150 active:translate-y-px active:scale-[0.98]"
        data-action="code"
        aria-label="Code"
        title="Code"
        :class="activeMarks.code ? 'inline-format-toolbar-btn--active' : ''"
        @mousedown.prevent
        @click="emit('toggle-mark', 'code')"
      >
        <CodeBracketIcon class="h-4 w-4" />
      </button>
      <span class="divider" aria-hidden="true" />
      <button
        type="button"
        class="inline-format-toolbar-btn inline-flex items-center justify-center rounded-md px-2 py-1 text-xs transition-all duration-150 active:translate-y-px active:scale-[0.98]"
        data-action="link"
        aria-label="Link"
        title="Link"
        :class="activeMarks.link ? 'inline-format-toolbar-btn--active' : ''"
        @mousedown.prevent
        @click="emit('open-link')"
      >
        <LinkIcon class="h-4 w-4" />
      </button>
      <button
        type="button"
        class="inline-format-toolbar-btn inline-flex items-center justify-center rounded-md px-2 py-1 text-xs font-mono transition-all duration-150 active:translate-y-px active:scale-[0.98]"
        data-action="wikilink"
        aria-label="Wikilink"
        title="Wikilink"
        @mousedown.prevent
        @click="emit('wrap-wikilink')"
      >
        [[ ]]
      </button>
      <button
        type="button"
        class="inline-format-toolbar-btn inline-flex items-center justify-center rounded-md px-2 py-1 text-xs transition-all duration-150 active:translate-y-px active:scale-[0.98]"
        data-action="extract-note"
        aria-label="Extract selection into note"
        title="Extract selection into note"
        @mousedown.prevent
        @click="emit('extract-note')"
      >
        Note
      </button>
      <span class="divider" aria-hidden="true" />
      <button
        type="button"
        class="inline-format-toolbar-btn inline-flex items-center justify-center rounded-md px-2 py-1 text-xs font-semibold transition-all duration-150 active:translate-y-px active:scale-[0.98]"
        data-action="unai"
        aria-label="UnAI: simplify typography"
        title="UnAI: replace smart punctuation"
        @mousedown.prevent
        @click="emit('unai')"
      >
        UnAI
      </button>
      <div class="relative">
        <button
          ref="blockMenuButtonEl"
          type="button"
          class="inline-format-toolbar-btn inline-flex items-center justify-center rounded-md px-2 py-1 text-xs font-semibold transition-all duration-150 active:translate-y-px active:scale-[0.98]"
          data-action="block-menu-toggle"
          aria-label="Block actions"
          title="Block actions"
          @mousedown.prevent
          @click="onToggleBlockMenu"
        >
          <EllipsisHorizontalIcon class="h-4 w-4" />
        </button>
        <Teleport to="body">
          <div
            v-if="blockMenuOpen"
            ref="secondaryMenuEl"
            class="fixed z-50"
            :style="{ left: `${blockMenuLeft}px`, top: `${blockMenuTop}px` }"
          >
            <EditorBlockMenu
              :open="blockMenuOpen"
              :index="blockMenuIndex"
              :actions="blockMenuActions"
              @update:index="blockMenuIndex = $event"
              @select="onSelectBlockAction"
              @close="blockMenuOpen = false"
            >
              <div class="copy-options" @keydown.stop>
                <button
                  v-for="format in copyFormats"
                  :key="format.id"
                  type="button"
                  class="inline-format-toolbar-menu-item block w-full rounded-md px-2.5 py-2 text-left text-sm"
                  :data-action="`copy-as-${format.id}`"
                  @mousedown.prevent
                  @click="onCopyAs(format.id)"
                >
                  Copy as {{ format.label }}
                </button>
              </div>
            </EditorBlockMenu>
          </div>
        </Teleport>
      </div>
    </div>

    <div
      v-if="linkPopoverOpen"
      class="inline-format-toolbar-popover absolute left-1/2 top-full z-40 mt-2 w-72 -translate-x-1/2 rounded-md border p-2"
      @mousedown.stop
    >
      <input
        ref="linkInputEl"
        type="text"
        class="inline-format-toolbar-input w-full rounded border px-2 py-1 text-xs outline-none"
        placeholder="#ma-section or https://example.com"
        :value="linkValue"
        data-testid="link-input"
        @input="emit('update:linkValue', ($event.target as HTMLInputElement).value)"
        @keydown="onLinkInputKeydown"
      >
      <p v-if="linkError" class="inline-format-toolbar-error mt-1 text-[11px]">{{ linkError }}</p>
      <div class="mt-2 flex justify-end gap-1">
        <button type="button" class="inline-format-toolbar-text-btn px-2 py-1 text-xs" data-action="cancel-link" @click="emit('cancel-link')">Cancel</button>
        <button type="button" class="inline-format-toolbar-text-btn px-2 py-1 text-xs" data-action="unlink" @click="emit('unlink')">Remove</button>
        <button type="button" class="inline-format-toolbar-text-btn inline-format-toolbar-text-btn--strong px-2 py-1 text-xs font-semibold" data-action="apply-link" @click="emit('apply-link')">Apply</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.inline-format-toolbar,
.inline-format-toolbar-popover {
  border-color: var(--editor-menu-border);
  background: var(--editor-menu-bg);
  box-shadow: var(--editor-menu-shadow);
}

.inline-format-toolbar {
  overflow: visible;
  width: min(28rem, calc(100% - 16px));
  box-sizing: border-box;
}

.format-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 2px;
  animation: reveal-actions 150ms ease-out;
}

@keyframes reveal-actions {
  from { opacity: 0; transform: translateY(2px); }
}

@media (prefers-reduced-motion: reduce) {
  .format-actions { animation: none; }
}

.inline-format-toolbar-btn {
  height: 1.75rem;
  padding-inline: 0.4rem;
}

.divider {
  height: 1rem;
  width: 1px;
  background: var(--editor-menu-border);
}

.copy-options {
  border-top: 1px solid var(--editor-menu-section-border);
  padding-top: 0.25rem;
  margin-top: 0.25rem;
}

.inline-format-toolbar-btn,
.inline-format-toolbar-menu-item,
.inline-format-toolbar-text-btn {
  color: var(--editor-menu-text);
}

.inline-format-toolbar-btn:hover,
.inline-format-toolbar-menu-item:hover,
.inline-format-toolbar-text-btn:hover {
  background: var(--editor-menu-hover-bg);
  color: var(--editor-menu-text-strong);
}

.inline-format-toolbar-btn:active {
  background: var(--editor-menu-active-bg);
}

.inline-format-toolbar-btn--active {
  background: var(--editor-menu-active-bg);
  color: var(--editor-menu-text-strong);
}

.inline-format-toolbar-input {
  border-color: var(--input-border);
  background: var(--input-bg);
  color: var(--input-text);
}

.inline-format-toolbar-input:focus {
  border-color: var(--input-focus-border);
  box-shadow: 0 0 0 2px var(--input-focus-ring);
}

.inline-format-toolbar-error {
  color: var(--danger);
}

.inline-format-toolbar-text-btn--strong {
  color: var(--accent);
}
</style>
