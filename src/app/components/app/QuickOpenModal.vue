<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CommandLineIcon, DocumentTextIcon, FolderIcon, MagnifyingGlassIcon } from '@heroicons/vue/24/outline'
import { palettePrefixes, parsePaletteQuery } from '../../lib/paletteSearch'
import type {
  PaletteResult,
  PaletteResultCategory,
  PalettePassageMatch,
  PaletteTabActionId,
  QuickOpenActionGroup,
  QuickOpenBrowseAction,
  QuickOpenResult,
  QuickOpenTabMenu,
  QuickOpenTabMenuItem
} from '../../composables/useAppQuickOpen'
import { parseSearchSnippet } from '../../../shared/lib/searchSnippets'

/**
 * QuickOpenModal
 *
 * Purpose:
 * - Render the universal palette: unified categorized results for a query,
 *   grouped commands in `>` mode, and the browse state (recent notes,
 *   favorites, quick actions).
 *
 * Boundaries:
 * - Stateless presentational component.
 * - Parent owns query state, keyboard handling, and command execution.
 */

const props = defineProps<{
  visible: boolean
  query: string
  isActionMode: boolean
  hasTextQuery: boolean
  actionGroups: QuickOpenActionGroup[]
  recentResults: QuickOpenResult[]
  browseActionResults: QuickOpenBrowseAction[]
  /** Context-suggested actions ranked first in the browse state. */
  suggestionResults?: QuickOpenBrowseAction[]
  fileResults: QuickOpenResult[]
  /** Unified categorized results for a universal query. */
  categories?: PaletteResultCategory[]
  /** Favorite notes suggested in the browse state. */
  favoriteResults?: QuickOpenResult[]
  activeIndex: number
  /** Secondary-actions menu opened with Tab on a note result. */
  tabMenu?: QuickOpenTabMenu | null
  /** Rows of the open secondary-actions menu. */
  tabMenuItems?: QuickOpenTabMenuItem[]
}>()

const emit = defineEmits<{
  close: []
  'update:query': [value: string]
  keydown: [event: KeyboardEvent]
  'select-action': [id: string]
  'select-result': [item: QuickOpenResult]
  'select-palette-result': [result: PaletteResult]
  'set-active-index': [index: number]
  'open-tab-menu': [path: string, title: string]
  'close-tab-menu': []
  'set-tab-menu-item-index': [index: number]
  'run-tab-menu-action': [menu: QuickOpenTabMenu, action: PaletteTabActionId]
}>()

const input = ref<HTMLInputElement | null>(null)
const list = ref<HTMLElement | null>(null)
const search = computed(() => parsePaletteQuery(props.query))
const filters = [
  { id: 'universal', label: 'All' },
  { id: 'notes', label: 'Notes' },
  { id: 'content', label: 'Content' },
  { id: 'commands', label: 'Commands' }
] as const
const placeholders = {
  universal: 'Search notes, content, or commands...',
  notes: 'Search note titles...',
  content: 'Search inside notes...',
  commands: 'Search commands...',
  help: 'Search help...'
}
const mac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)
const canOpenNote = computed(() => {
  if (props.isActionMode || props.tabMenu) return false
  if (props.hasTextQuery) {
    const result = paletteCategories.value.flatMap((category) => category.results)[props.activeIndex]
    return result?.kind === 'note'
  }
  const index = props.activeIndex - suggestionRows.value.length
  return index >= 0 && index < props.recentResults.length + favoriteRows.value.length
})

watch(() => props.query, () => {
  if (list.value) list.value.scrollTop = 0
})

function selectFilter(mode: keyof typeof palettePrefixes) {
  emit('update:query', palettePrefixes[mode] + search.value.text)
  input.value?.focus()
}

const paletteCategories = computed(() => props.categories ?? [])
const favoriteRows = computed(() => props.favoriteResults ?? [])
const suggestionRows = computed(() => props.suggestionResults ?? [])
const tabMenu = computed(() => props.tabMenu ?? null)
const tabMenuRows = computed(() => props.tabMenuItems ?? [])

function isTabMenuOpenFor(path: string) {
  return tabMenu.value?.path === path
}

function toggleTabMenu(path: string, title: string) {
  if (isTabMenuOpenFor(path)) emit('close-tab-menu')
  else emit('open-tab-menu', path, title)
}

function passageParts(match: PalettePassageMatch) {
  return parseSearchSnippet(match.snippet)
}

/**
 * True when the passage row continues a same-note group: consecutive matches
 * from one note share the group's title, so only the snippet differs.
 */
function isPassageContinuation(category: PaletteResultCategory, index: number): boolean {
  if (index <= 0) return false
  const previous = category.results[index - 1]
  const current = category.results[index]
  return current.kind === 'passage' && previous.kind === 'passage' && previous.path === current.path
}

/** True when the query produced no results beyond the create action. */
const hasNoPaletteResults = computed(() =>
  !props.isActionMode
  && props.hasTextQuery
  && paletteCategories.value.every((category) => category.id === 'create')
)

function isActionAvailable(item: { isEnabled?: () => boolean }): boolean {
  return item.isEnabled?.() ?? true
}

function quickOpenItemKey(item: QuickOpenResult): string {
  if (item.kind === 'daily') return `daily-${item.date}`
  if (item.kind === 'recent') return `recent-${item.path}`
  return item.path
}

function paletteResultKey(result: PaletteResult, index: number): string {
  if (result.kind === 'note') return `note-${result.path}`
  if (result.kind === 'command') return `command-${result.actionId}`
  if (result.kind === 'daily') return `daily-${result.date}`
  if (result.kind === 'help') return `help-${result.id}`
  if (result.kind === 'passage') return `passage-${result.path}-${index}`
  return `create-${index}`
}

function paletteResultTitle(result: PaletteResult): string {
  if (result.kind === 'note' || result.kind === 'passage') return result.title
  if (result.kind === 'command') return result.label
  if (result.kind === 'daily') return result.exists ? `Open daily note ${result.date}` : `Create daily note ${result.date}`
  if (result.kind === 'help') return result.label
  return `Create "${result.title}"`
}

function paletteResultMeta(result: PaletteResult): string {
  if (result.kind === 'note') return result.folder
  if (result.kind === 'passage') return result.folder || 'Root'
  if (result.kind === 'help') return result.description
  return ''
}

function firstPassageMatch(result: PaletteResult): PalettePassageMatch | null {
  return result.kind === 'passage' && result.matches.length ? result.matches[0] : null
}

function switchToCommandSearch() {
  selectFilter('commands')
}

const actionSections = computed(() => {
  let startIndex = 0
  return props.actionGroups.map((group) => {
    const nextGroup = {
      ...group,
      startIndex
    }
    startIndex += group.items.length
    return nextGroup
  })
})

function onQuickOpenInput(event: Event) {
  const value = (event.target as HTMLInputElement).value
  emit('update:query', search.value.prefix + value)
}

function onQuickOpenKeydown(event: KeyboardEvent) {
  if (event.isComposing) {
    event.stopPropagation()
    return
  }
  if (!props.tabMenu && event.key === 'Backspace' && !search.value.text && search.value.prefix) {
    event.preventDefault()
    selectFilter('universal')
    return
  }
  if (!props.tabMenu && event.altKey && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
    event.preventDefault()
    event.stopPropagation()
    const index = filters.findIndex((filter) => filter.id === search.value.mode)
    const delta = event.key === 'ArrowDown' ? 1 : -1
    selectFilter(filters[(index + delta + filters.length) % filters.length].id)
    return
  }
  emit('keydown', event)
}
</script>

<template>
  <div v-if="visible" class="modal-overlay search-overlay" :class="{ 'mac-search': mac }" @click.self="emit('close')">
    <div
      class="modal quick-open"
      data-modal="quick-open"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-open-title"
      aria-describedby="quick-open-description"
      tabindex="-1"
    >
      <h3 id="quick-open-title" class="sr-only">Quick open</h3>
      <p id="quick-open-description" class="sr-only">
        Switch scope with Alt and the up or down arrow. Type a question mark for help.
      </p>
      <div class="search-field">
        <MagnifyingGlassIcon aria-hidden="true" />
        <input
          ref="input"
          :value="search.text"
          data-quick-open-input="true"
          :aria-label="placeholders[search.mode]"
          :placeholder="placeholders[search.mode]"
          @input="onQuickOpenInput"
          @keydown="onQuickOpenKeydown"
        />
        <button type="button" aria-label="Close search" @click="emit('close')">Esc</button>
      </div>
      <div class="search-filters" role="group" aria-label="Search scope" title="Switch scope (Alt + Up / Down)">
        <button
          v-for="filter in filters" :key="filter.id" type="button"
          :aria-pressed="search.mode === filter.id"
          @click="selectFilter(filter.id)"
        >{{ filter.label }}</button>
        <button v-if="search.mode === 'help'" type="button" aria-pressed="true" @click="selectFilter('universal')">Help ×</button>
      </div>
      <div ref="list" class="modal-list">
        <template v-if="isActionMode">
          <section v-for="group in actionSections" :key="group.family" class="modal-section">
            <p class="modal-section-title">{{ group.label }}</p>
            <div
              v-for="(item, index) in group.items"
              :key="item.id"
              class="palette-row"
              :class="{ active: activeIndex === group.startIndex + index, unavailable: !isActionAvailable(item) }"
              @mousemove="emit('set-active-index', group.startIndex + index)"
            >
              <button
                type="button"
                class="palette-row-main"
                :disabled="!isActionAvailable(item)"
                @click="isActionAvailable(item) && emit('select-action', item.id)"
              >
                <span class="palette-row-title">{{ item.label }}</span>
                <span v-if="item.description" class="palette-row-meta">{{ item.description }}</span>
                <span v-if="!isActionAvailable(item) && item.unavailableReason" class="palette-row-meta">{{ item.unavailableReason }}</span>
              </button>
              <span v-if="!isActionAvailable(item)" class="palette-badge">Unavailable</span>
              <span v-else-if="item.shortcutLabel" class="palette-shortcut">{{ item.shortcutLabel }}</span>
            </div>
          </section>
        </template>
        <template v-else-if="hasTextQuery && paletteCategories.length">
          <p v-if="hasNoPaletteResults" class="placeholder">No results for "{{ query }}"</p>
          <p v-if="hasNoPaletteResults" class="palette-hint">
            <button type="button" class="palette-hint-button" @click="switchToCommandSearch">Search in commands</button>
          </p>
          <section v-for="category in paletteCategories" :key="category.id" class="modal-section">
            <p class="modal-section-title">{{ category.label }}</p>
            <template v-for="(result, index) in category.results" :key="paletteResultKey(result, index)">
              <div
                v-if="result.kind === 'note'"
                class="palette-row"
                :class="{ active: activeIndex === category.startIndex + index }"
                @mousemove="emit('set-active-index', category.startIndex + index)"
              >
                <button
                  type="button"
                  class="palette-row-main"
                  @click="emit('select-palette-result', result)"
                >
                  <span class="note-result">
                    <DocumentTextIcon aria-hidden="true" />
                    <span class="palette-row-title">{{ result.title }}</span>
                    <FolderIcon aria-hidden="true" />
                    <span class="palette-row-meta" :title="result.folder || 'Root'">{{ result.folder || 'Root' }}</span>
                  </span>
                </button>
                <button
                  type="button"
                  class="palette-more"
                  title="More actions (Tab)"
                  :aria-expanded="isTabMenuOpenFor(result.path)"
                  @click.stop="toggleTabMenu(result.path, result.title)"
                >
                  More
                </button>
              </div>
              <button
                v-else-if="result.kind !== 'passage'"
                type="button"
                class="palette-row palette-row-main"
                :class="{ active: activeIndex === category.startIndex + index }"
                @click="emit('select-palette-result', result)"
                @mousemove="emit('set-active-index', category.startIndex + index)"
              >
                <span class="palette-row-title">
                  <CommandLineIcon v-if="result.kind === 'command'" aria-hidden="true" />{{ paletteResultTitle(result) }}
                </span>
                <span v-if="paletteResultMeta(result)" class="palette-row-meta">{{ paletteResultMeta(result) }}</span>
              </button>
              <div v-if="result.kind === 'note' && isTabMenuOpenFor(result.path)" class="palette-tab-menu" data-quick-open-tab-menu="true">
                <button
                  v-for="(item, itemIndex) in tabMenuRows"
                  :key="item.id"
                  type="button"
                  class="palette-tab-menu-item"
                  :class="{ active: tabMenu && tabMenu.itemIndex === itemIndex }"
                  @click="tabMenu && emit('run-tab-menu-action', tabMenu, item.id)"
                  @mousemove="emit('set-tab-menu-item-index', itemIndex)"
                >
                  {{ item.label }}
                </button>
              </div>
              <div
                v-if="result.kind === 'passage'"
                class="palette-row"
                :class="{ active: activeIndex === category.startIndex + index, grouped: isPassageContinuation(category, index) }"
                @mousemove="emit('set-active-index', category.startIndex + index)"
              >
                <button
                  type="button"
                  class="palette-row-main"
                  @click="emit('select-palette-result', result)"
                >
                  <template v-if="!isPassageContinuation(category, index)">
                    <span class="palette-row-title">{{ result.title }}</span>
                    <span class="palette-row-meta">{{ result.folder || 'Root' }}</span>
                  </template>
                  <span v-if="firstPassageMatch(result)" class="palette-row-snippet">
                    <template v-for="(part, partIndex) in passageParts(firstPassageMatch(result)!)" :key="partIndex">
                      <mark v-if="part.highlighted" class="palette-snippet-mark">{{ part.text }}</mark>
                      <template v-else>{{ part.text }}</template>
                    </template>
                  </span>
                </button>
              </div>
            </template>
          </section>
        </template>
        <template v-else-if="hasTextQuery">
          <button
            v-for="(item, index) in fileResults"
            :key="quickOpenItemKey(item)"
            type="button"
            class="modal-item"
            :class="{ active: activeIndex === index }"
            @click="emit('select-result', item)"
            @mousemove="emit('set-active-index', index)"
          >
            {{ item.label }}
          </button>
        </template>
        <template v-else>
          <section v-if="suggestionRows.length" class="modal-section">
            <p class="modal-section-title">Suggested</p>
            <button
              v-for="(item, index) in suggestionRows"
              :key="item.id"
              type="button"
              class="modal-item modal-item-browse"
              :class="{ active: activeIndex === index }"
              @click="emit('select-action', item.id)"
              @mousemove="emit('set-active-index', index)"
            >
              <span class="modal-item-main">{{ item.label }}</span>
            </button>
          </section>
          <section v-if="recentResults.length" class="modal-section">
            <p class="modal-section-title">Recent notes</p>
            <button
              v-for="(item, index) in recentResults"
              :key="quickOpenItemKey(item)"
              type="button"
              class="modal-item modal-item-browse"
              :class="{ active: activeIndex === suggestionRows.length + index }"
              @click="emit('select-result', item)"
              @mousemove="emit('set-active-index', suggestionRows.length + index)"
            >
              <span class="modal-item-main">{{ item.label }}</span>
              <span v-if="item.kind === 'recent'" class="modal-item-meta">{{ item.recencyLabel }}</span>
            </button>
          </section>
          <section v-if="favoriteRows.length" class="modal-section">
            <p class="modal-section-title">Favorites</p>
            <button
              v-for="(item, index) in favoriteRows"
              :key="quickOpenItemKey(item)"
              type="button"
              class="modal-item modal-item-browse"
              :class="{ active: activeIndex === suggestionRows.length + recentResults.length + index }"
              @click="emit('select-result', item)"
              @mousemove="emit('set-active-index', suggestionRows.length + recentResults.length + index)"
            >
              <span class="modal-item-main">{{ item.label }}</span>
            </button>
          </section>
          <section v-if="browseActionResults.length" class="modal-section">
            <p class="modal-section-title">Quick actions</p>
            <button
              v-for="(item, index) in browseActionResults"
              :key="item.id"
              type="button"
              class="modal-item modal-item-browse"
              :class="{ active: activeIndex === suggestionRows.length + recentResults.length + favoriteRows.length + index }"
              @click="emit('select-action', item.id)"
              @mousemove="emit('set-active-index', suggestionRows.length + recentResults.length + favoriteRows.length + index)"
            >
              <span class="modal-item-main">{{ item.label }}</span>
            </button>
          </section>
        </template>
        <div v-if="isActionMode && !actionSections.length" class="placeholder">No matching actions</div>
        <div v-else-if="hasTextQuery && !paletteCategories.length && !fileResults.length" class="placeholder">
          {{ search.text.trim() ? 'No matching results' : placeholders[search.mode] }}
        </div>
        <div v-else-if="!isActionMode && !hasTextQuery && !recentResults.length && !favoriteRows.length && !browseActionResults.length" class="placeholder">
          No recent notes yet
        </div>
      </div>
      <footer class="search-hints">
        <span><kbd>↑ ↓</kbd> Navigate</span>
        <span><kbd>Enter</kbd> {{ canOpenNote ? 'Open' : 'Select' }}</span>
        <template v-if="canOpenNote">
          <span><kbd>{{ mac ? 'Cmd' : 'Ctrl' }} + Enter</kbd> New tab</span>
          <span><kbd>{{ mac ? 'Option' : 'Alt' }} + Enter</kbd> Adjacent pane</span>
        </template>
      </footer>
    </div>
  </div>
</template>


<style scoped>
.modal-overlay.search-overlay {
  padding-top: 6px;
  background: color-mix(in srgb, var(--modal-backdrop) 45%, transparent);
}

@media (max-width: 840px) {
  .modal-overlay.mac-search { padding-left: 74px; padding-right: 8px; }
  .mac-search .quick-open { width: 100%; }
}

@media (max-width: 560px) {
  .modal-overlay.mac-search { padding: 52px 8px 0; }
  .mac-search .modal.quick-open { max-height: calc(100vh - 60px); }
}

.modal.quick-open {
  display: flex;
  flex-direction: column;
  width: min(680px, calc(100vw - 32px));
  max-height: calc(100vh - 24px);
  padding: 0;
  overflow: hidden;
  border-radius: 12px;
  box-shadow: var(--menu-shadow);
  border-color: var(--command-palette-border);
  background: var(--command-palette-bg);
}

.search-field, .search-filters, .search-hints, .note-result {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--input-text);
}

.search-field {
  padding: 7px 12px;
  background: var(--input-bg);
  border: 2px solid var(--accent);
  border-radius: 11px;
}
.search-field input {
  flex: 1;
  min-width: 0;
  font-size: 15px;
  outline: none;
  background: transparent;
}
.search-field svg, .note-result svg, .palette-row-title svg {
  display: inline-block;
  flex: none;
  width: 17px;
  height: 17px;
}
.note-result .palette-row-title { max-width: 60%; }
.note-result svg:nth-child(3) { color: var(--accent); margin-left: 6px; }
.palette-row-title svg { margin-right: 10px; }
.search-filters, .search-hints {
  padding-inline: 16px;
  gap: 18px;
  flex-wrap: wrap;
}
.search-filters { border-bottom: 1px solid var(--command-palette-border); }
.search-filters button {
  font-size: 13px;
  padding: 10px 3px;
  border-bottom: 2px solid transparent;
}
.search-filters button[aria-pressed="true"] { border-color: var(--accent); font-weight: 650; }
.search-filters button:hover { color: var(--accent); }
.search-hints {
  border-top: 1px solid var(--command-palette-border);
  padding-block: 10px;
  color: var(--text-dim);
  font-size: 11px;
  justify-content: space-between;
  gap: 6px;
}
.search-hints kbd, .search-field button {
  font: inherit;
  font-size: 11px;
  border-radius: 4px;
  background: var(--command-palette-item-bg);
  border: 1px solid var(--command-palette-border);
  padding: 2px 5px;
}
.modal-list {
  padding: 8px 12px 12px;
  max-height: min(62vh, 550px);
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.modal-item {
  border: 1px solid transparent;
  background: transparent;
  border-radius: 6px;
  padding: 9px 10px;
  text-align: left;
  font-size: 13px;
  color: var(--command-palette-item-text);
}

.modal-item-browse {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.modal-item.active {
  box-shadow: inset 3px 0 var(--accent);
  background: color-mix(in srgb, var(--accent) 15%, var(--command-palette-bg));
  color: var(--command-palette-item-text);
}

.modal-section {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.modal-section + .modal-section {
  padding-top: 8px;
  border-top: 1px solid var(--command-palette-border);
}

.modal-section-title {
  margin: 4px 2px 0;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-dim);
}

.modal-item-main {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.modal-item-meta {
  flex: 0 0 auto;
  font-size: 11px;
  color: var(--text-dim);
}

/* Unified palette rows: two-line layout with title, meta, and side hints. */
.palette-row {
  display: flex;
  align-items: center;
  gap: 8px;
  border: 1px solid transparent;
  background: transparent;
  border-radius: 6px;
  padding: 9px 10px;
  text-align: left;
  font-size: 14px;
  color: var(--command-palette-item-text);
}

.palette-row:not(.palette-row-main) > .palette-row-main {
  flex: 1 1 auto;
  min-width: 0;
  display: grid;
  gap: 2px;
  border: 0;
  background: transparent;
  padding: 0;
  font: inherit;
  color: inherit;
  text-align: left;
}

.palette-row-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.palette-row-meta {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  color: var(--text-dim);
}

.palette-row.active {
  box-shadow: inset 3px 0 var(--accent);
  background: color-mix(in srgb, var(--accent) 15%, var(--command-palette-bg));
  color: var(--command-palette-item-text);
}

.palette-row.unavailable {
  opacity: 0.6;
}

.palette-badge {
  flex: 0 0 auto;
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--text-faint);
}

.palette-shortcut {
  flex: 0 0 auto;
  font-size: 11px;
  color: var(--text-dim);
}

/* Content passage rows: snippet line with highlighted match marks. */
.palette-row-snippet {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  color: var(--text-dim);
}

.palette-snippet-mark {
  background: color-mix(in srgb, var(--accent) 25%, transparent);
  color: inherit;
  font-weight: 700;
}

/* Same-note passage continuation rows share the group title; indent the
   snippet so the visual group stays readable. */
.palette-row.grouped .palette-row-main {
  padding-left: 12px;
}

/* Secondary-actions toggle on note rows; stays visually quiet so the main
   open path dominates. */
.palette-more {
  flex: 0 0 auto;
  border: 1px solid transparent;
  background: transparent;
  border-radius: 4px;
  padding: 2px 6px;
  font: inherit;
  font-size: 11px;
  color: var(--text-dim);
  cursor: pointer;
}

.palette-more:hover,
.palette-more[aria-expanded='true'] {
  border-color: var(--command-palette-item-active-border);
  background: var(--command-palette-item-active-bg);
  color: var(--command-palette-item-active-text);
}

/* Secondary-actions menu rendered under its note row. */
.palette-tab-menu {
  margin: 1px 0 2px 12px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.palette-tab-menu-item {
  border: 1px solid transparent;
  background: transparent;
  border-radius: 6px;
  padding: 4px 8px;
  text-align: left;
  font-size: 12px;
  color: var(--command-palette-item-text);
}

.palette-tab-menu-item.active {
  border-color: var(--command-palette-item-active-border);
  background: var(--command-palette-item-active-bg);
  color: var(--command-palette-item-active-text);
}

.palette-hint {
  margin: 2px;
}

.palette-hint-button {
  border: 0;
  background: transparent;
  padding: 0;
  font: inherit;
  font-size: 12px;
  color: var(--accent);
  cursor: pointer;
  text-decoration: underline;
}

/* Locations still distinguish identically named notes on a narrow screen. */
@media (max-width: 560px) {
  .palette-shortcut { display: none; }
  .note-result { gap: 6px; }
  .note-result .palette-row-title { max-width: 50%; }
  .search-hints { justify-content: flex-start; gap: 8px 14px; }
}
</style>
