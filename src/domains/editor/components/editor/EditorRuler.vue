<!--
  Document ruler for structural and editorial navigation. It owns viewport
  mapping and pointer navigation, but leaves signal extraction in editorSignals.
-->
<script setup lang="ts">
import type { Transaction } from '@tiptap/pm/state'
import type { Editor } from '@tiptap/vue-3'
import { computed, ref, shallowRef, watch } from 'vue'
import {
  assignEditorSignalLanes,
  buildEditorSignalSummary,
  collectEditorHeadingRanges,
  collectEditorSignalRanges,
  type EditorHeadingRange,
  type EditorSignalDirection,
  type EditorSignalKind,
  type EditorSignalRange,
  type PositionedEditorSignal
} from '../../lib/editorSignals'
import {
  EDITOR_FIND_PLUGIN_KEY,
  getEditorFindState,
  setEditorFindActiveMatch,
  stepEditorFindMatch
} from '../../lib/tiptap/extensions/EditorFind'
import { getSpellcheckState } from '../../lib/tiptap/extensions/Spellcheck'
import { createEditorRulerGeometry } from './editorRulerGeometry'

const props = defineProps<{
  editor: Editor | null
  path: string
  scrollElement: HTMLElement | null
  visible: boolean
  spellcheckEnabled: boolean
}>()

const emit = defineEmits<{
  'signal-summary': [summary: ReturnType<typeof buildEditorSignalSummary>]
}>()

type PositionedHeading = EditorHeadingRange & { topPercent: number }

const headings = shallowRef<PositionedHeading[]>([])
const signals = shallowRef<PositionedEditorSignal[]>([])
const scrollTop = ref(0)
const scrollHeight = ref(1)
const clientHeight = ref(1)
let ranges: EditorSignalRange[] = []
let rangesDirty = true
let markerSources: ReturnType<typeof readMarkerSources> | null = null
const geometry = createEditorRulerGeometry()
const TYPING_IDLE_MS = 120
const MAX_MARKER_DELAY_MS = 400
let lastEditAt = -Infinity
let lastPaintAt = -Infinity
let typingTimer = 0
let rebuildFrame = 0
let dragPointerId: number | null = null
let dragOffset = 0

const viewportStyle = computed(() => ({
  top: `${(scrollTop.value / scrollHeight.value) * 100}%`,
  height: `${Math.min(100, (clientHeight.value / scrollHeight.value) * 100)}%`
}))

function syncScrollMetrics() {
  const element = props.scrollElement
  if (!element) return
  scrollTop.value = element.scrollTop
  scrollHeight.value = Math.max(1, element.scrollHeight)
  clientHeight.value = Math.max(1, element.clientHeight)
}

// Selection and active-match changes keep these immutable inputs intact.
// A dictionary refresh or a new search can change them without editing the doc.
function readMarkerSources(editor: Editor) {
  const state = editor.state
  const find = EDITOR_FIND_PLUGIN_KEY.getState(state)
  return {
    doc: state.doc,
    matches: find?.matches,
    query: find?.query,
    spelling: getSpellcheckState(state).decorations
  }
}

function stopDeferring() {
  if (typingTimer) window.clearTimeout(typingTimer)
  typingTimer = 0
  lastEditAt = -Infinity
}

function invalidateLayout() {
  stopDeferring()
  geometry.reset()
  scheduleRebuild()
}

function onTransaction({ transaction }: { transaction: Transaction }) {
  const editor = props.editor
  if (!editor) return
  const next = readMarkerSources(editor)
  const previous = markerSources
  if (previous && next.doc === previous.doc && next.matches === previous.matches
    && next.query === previous.query && next.spelling === previous.spelling) return
  markerSources = next
  rangesDirty = true

  // Appended document changes are not covered by the original step map.
  if (!props.visible || transaction.before !== previous?.doc || transaction.doc !== next.doc
    || !transaction.docChanged || !geometry.recordEdit(transaction)) {
    invalidateLayout()
    return
  }

  const now = performance.now()
  if (typingTimer) window.clearTimeout(typingTimer)
  typingTimer = 0
  if (now - lastEditAt < TYPING_IDLE_MS && now - lastPaintAt < MAX_MARKER_DELAY_MS) {
    const delay = Math.min(TYPING_IDLE_MS, MAX_MARKER_DELAY_MS - (now - lastPaintAt))
    typingTimer = window.setTimeout(() => {
      typingTimer = 0
      scheduleRebuild()
    }, delay)
  }
  lastEditAt = now
  scheduleRebuild()
}

function refreshRanges() {
  if (!rangesDirty) return
  rangesDirty = false
  const editor = props.editor
  markerSources = editor ? readMarkerSources(editor) : null
  ranges = collectEditorSignalRanges(editor)
  emit('signal-summary', buildEditorSignalSummary(props.path, ranges, {
    spellcheckEnabled: props.spellcheckEnabled,
    findActive: Boolean(markerSources?.query)
  }))
}

function rebuildMarkers() {
  rebuildFrame = 0
  const editor = props.editor
  const scroller = props.scrollElement
  refreshRanges()
  if (!props.visible || !editor || editor.isDestroyed || !scroller) {
    headings.value = []
    signals.value = []
    return
  }

  // Keep counters and status-bar targets fresh even while deferring layout.
  if (typingTimer) return
  lastPaintAt = performance.now()
  syncScrollMetrics()
  const origin = scroller.getBoundingClientRect().top - scrollTop.value
  const rect = editor.view.dom.getBoundingClientRect()
  const positionPercent = geometry.beginFrame({
    width: rect.width,
    height: rect.height,
    top: rect.top - origin,
    scrollHeight: scrollHeight.value
  }, (pos) => editor.view.coordsAtPos(pos).top - origin)

  headings.value = collectEditorHeadingRanges(editor).map((heading) => ({
    ...heading,
    topPercent: positionPercent(heading.from)
  }))
  signals.value = assignEditorSignalLanes(ranges.map((signal) => ({
    ...signal,
    topPercent: positionPercent(signal.from)
  })))
}

function scheduleRebuild() {
  if (typeof window === 'undefined') {
    rebuildMarkers()
    return
  }
  if (!rebuildFrame) rebuildFrame = window.requestAnimationFrame(rebuildMarkers)
}

function scrollToTop(top: number) {
  props.scrollElement?.scrollTo({ top: Math.max(0, top), behavior: 'auto' })
}

function scrollFromPointer(event: PointerEvent, offset = 0) {
  const scroller = props.scrollElement
  const target = event.currentTarget as HTMLElement
  if (!scroller || !target.clientHeight) return
  const ratio = Math.min(1, Math.max(0, (event.clientY - target.getBoundingClientRect().top - offset) / target.clientHeight))
  scrollToTop(ratio * scroller.scrollHeight - scroller.clientHeight / 2)
}

function onPointerDown(event: PointerEvent) {
  const target = event.currentTarget as HTMLElement
  target.setPointerCapture(event.pointerId)
  dragPointerId = event.pointerId
  const viewport = (event.target as HTMLElement).closest<HTMLElement>('.editor-ruler-viewport')
  if (viewport) {
    dragOffset = event.clientY - viewport.getBoundingClientRect().top - viewport.clientHeight / 2
    return
  }
  dragOffset = 0
  scrollFromPointer(event)
}

function onPointerMove(event: PointerEvent) {
  if (dragPointerId !== event.pointerId) return
  scrollFromPointer(event, dragOffset)
}

function onPointerEnd(event: PointerEvent) {
  if (dragPointerId !== event.pointerId) return
  dragPointerId = null
  dragOffset = 0
}

function scrollRangeIntoView(range: Pick<EditorSignalRange, 'from' | 'to'>, options?: { focus?: boolean }) {
  const editor = props.editor
  const scroller = props.scrollElement
  if (!editor || !scroller) return
  try {
    const start = editor.view.coordsAtPos(range.from)
    const end = editor.view.coordsAtPos(range.to)
    const scrollerRect = scroller.getBoundingClientRect()
    const documentTop = Math.min(start.top, end.top) - scrollerRect.top + scroller.scrollTop
    scrollToTop(documentTop - scroller.clientHeight / 2)
    if (options?.focus) editor.chain().focus().setTextSelection({ from: range.from, to: range.to }).run()
  } catch {
    // Stale marker positions are rebuilt on the next editor transaction.
  }
}

function activateSignal(signal: EditorSignalRange) {
  if (signal.kind === 'find') {
    const matchIndex = getEditorFindState(props.editor).matches.findIndex((match) => match.from === signal.from && match.to === signal.to)
    if (matchIndex >= 0) setEditorFindActiveMatch(props.editor, matchIndex)
  }
  scrollRangeIntoView(signal, { focus: signal.kind !== 'find' })
}

function activateMarker(signal: PositionedEditorSignal) {
  refreshRanges()
  const { from, to } = geometry.currentRange(signal)
  if (from >= to) return
  const current = ranges.find((item) => item.kind === signal.kind && item.from < to && item.to > from)
  if (current) activateSignal(current)
}

function activateHeading(heading: PositionedHeading) {
  scrollRangeIntoView(geometry.currentRange(heading))
}

function navigateSignal(kind: EditorSignalKind, direction: EditorSignalDirection) {
  const editor = props.editor
  refreshRanges()
  const available = ranges.filter((signal) => signal.kind === kind).sort((left, right) => left.from - right.from)
  if (!editor || !available.length) return

  if (kind === 'find') {
    const findState = stepEditorFindMatch(editor, direction)
    const match = findState.activeIndex >= 0 ? findState.matches[findState.activeIndex] : null
    if (match) scrollRangeIntoView(match)
    return
  }

  const cursor = editor.state.selection.from
  const target = direction > 0
    ? available.find((signal) => signal.from > cursor) ?? available[0]
    : [...available].reverse().find((signal) => signal.from < cursor) ?? available[available.length - 1]
  activateSignal(target)
}

function onKeydown(event: KeyboardEvent) {
  const scroller = props.scrollElement
  if (!scroller) return
  const steps: Partial<Record<string, number>> = {
    ArrowUp: -Math.max(24, scroller.clientHeight * 0.08),
    ArrowDown: Math.max(24, scroller.clientHeight * 0.08),
    PageUp: -scroller.clientHeight,
    PageDown: scroller.clientHeight
  }
  if (event.key === 'Home') scrollToTop(0)
  else if (event.key === 'End') scrollToTop(scroller.scrollHeight)
  else if (steps[event.key] !== undefined) scrollToTop(scroller.scrollTop + (steps[event.key] ?? 0))
  else return
  event.preventDefault()
}

watch(() => [props.editor, props.scrollElement, props.visible], (_value, _oldValue, onCleanup) => {
  const editor = props.editor
  const scroller = props.visible ? props.scrollElement : null
  editor?.on('transaction', onTransaction)
  scroller?.addEventListener('scroll', syncScrollMetrics, { passive: true })
  const observer = scroller && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(invalidateLayout) : null
  if (scroller) observer?.observe(scroller)
  if (editor && !editor.isDestroyed) observer?.observe(editor.view.dom)
  invalidateLayout()

  onCleanup(() => {
    editor?.off('transaction', onTransaction)
    scroller?.removeEventListener('scroll', syncScrollMetrics)
    observer?.disconnect()
    stopDeferring()
    geometry.reset()
    if (rebuildFrame) window.cancelAnimationFrame(rebuildFrame)
    rebuildFrame = 0
    rangesDirty = true
    markerSources = null
    ranges = []
  })
}, { immediate: true, flush: 'post' })

watch(() => [props.path, props.spellcheckEnabled], () => {
  rangesDirty = true
  invalidateLayout()
})

defineExpose({ navigateSignal })
</script>

<template>
  <div
    v-if="visible"
    class="editor-ruler"
    aria-label="Document navigation ruler"
    role="scrollbar"
    aria-orientation="vertical"
    :aria-valuenow="Math.round(scrollTop)"
    :aria-valuemax="Math.max(0, Math.round(scrollHeight - clientHeight))"
    tabindex="0"
    @pointerdown.prevent="onPointerDown"
    @pointermove.prevent="onPointerMove"
    @pointerup="onPointerEnd"
    @pointercancel="onPointerEnd"
    @keydown="onKeydown"
  >
    <button
      v-for="(heading, index) in headings"
      :key="`heading:${index}`"
      type="button"
      class="editor-ruler-heading"
      :class="`editor-ruler-heading--h${heading.level}`"
      :style="{ top: `${heading.topPercent}%` }"
      :title="heading.text || `Heading level ${heading.level}`"
      :aria-label="`Go to heading: ${heading.text || `level ${heading.level}`}`"
      @pointerdown.stop
      @click.stop="activateHeading(heading)"
    />
    <button
      v-for="(signal, index) in signals"
      :key="`${signal.kind}:${index}`"
      type="button"
      class="editor-ruler-signal"
      :class="`editor-ruler-signal--${signal.kind}`"
      :style="{
        top: `calc(${signal.topPercent}% + ${signal.overflowOffset}px)`,
        right: `${2 + signal.lane * 3}px`
      }"
      :title="signal.kind === 'spellcheck' ? 'Spelling issue' : signal.kind === 'find' ? 'Search result' : 'Link'"
      :aria-label="signal.kind === 'spellcheck' ? 'Go to spelling issue' : signal.kind === 'find' ? 'Go to search result' : 'Go to link'"
      @pointerdown.stop
      @click.stop="activateMarker(signal)"
    />
    <span class="editor-ruler-viewport" :style="viewportStyle" aria-hidden="true" />
  </div>
</template>

<style scoped>
.editor-ruler {
  position: absolute;
  z-index: 8;
  top: 8px;
  right: 2px;
  bottom: 8px;
  width: 24px;
  border-left: 1px solid color-mix(in srgb, var(--border-subtle) 62%, transparent);
  background: color-mix(in srgb, var(--surface-bg) 96%, var(--surface-muted));
  cursor: pointer;
  user-select: none;
  touch-action: none;
}

.editor-ruler:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--accent) 52%, transparent);
  outline-offset: -2px;
}

.editor-ruler-heading,
.editor-ruler-signal {
  position: absolute;
  z-index: 2;
  min-width: 0;
  padding: 0;
  border: 0;
  border-radius: 2px;
  cursor: pointer;
  transform: translateY(-50%);
}

.editor-ruler-heading {
  left: 2px;
  height: 2px;
  background: color-mix(in srgb, var(--text-dim) 74%, transparent);
}

.editor-ruler-heading::before {
  content: '';
  position: absolute;
  inset: -5px -2px;
}

.editor-ruler-heading--h1 { width: 9px; }
.editor-ruler-heading--h2 { width: 7px; }
.editor-ruler-heading--h3 { width: 5px; }

.editor-ruler-signal {
  width: 2px;
  height: 5px;
}

.editor-ruler-signal--spellcheck { background: var(--editor-signal-spellcheck); }
.editor-ruler-signal--find { background: var(--editor-signal-find); }
.editor-ruler-signal--link { background: var(--editor-signal-link); }

.editor-ruler-heading:hover,
.editor-ruler-heading:focus-visible,
.editor-ruler-signal:hover,
.editor-ruler-signal:focus-visible {
  z-index: 4;
  outline: 2px solid color-mix(in srgb, currentColor 48%, transparent);
  outline-offset: 1px;
}

.editor-ruler-viewport {
  position: absolute;
  z-index: 1;
  right: 0;
  left: 0;
  min-height: 14px;
  border: 1px solid color-mix(in srgb, var(--accent) 34%, transparent);
  border-radius: 3px;
  background: color-mix(in srgb, var(--accent) 9%, transparent);
  cursor: grab;
}

.editor-ruler:active .editor-ruler-viewport {
  cursor: grabbing;
}
</style>
