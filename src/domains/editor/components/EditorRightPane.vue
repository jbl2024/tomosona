<script setup lang="ts">
/**
 * EditorRightPane
 *
 * Purpose:
 * - Render note metadata, outline, and links.
 *
 * Boundaries:
 * - Owns inspector tabs and delegates layout and note mutations.
 * - Emits user intents and relies on the shell for navigation, state updates,
 *   and cross-surface orchestration.
 */
import { onMounted, ref, watch } from 'vue'
import { XMarkIcon, ClockIcon, KeyIcon, LockClosedIcon, LockOpenIcon, ShieldExclamationIcon, StarIcon as StarOutlineIcon } from '@heroicons/vue/24/outline'
import { StarIcon as StarSolidIcon } from '@heroicons/vue/24/solid'
import UiButton from '../../../shared/components/ui/UiButton.vue'

type HeadingNode = { level: 1 | 2 | 3; text: string; current?: boolean }
type PropertyPreviewRow = { key: string; value: string }
type MetadataRow = { label: string; value: string }

const props = defineProps<{
  width: number
  floating?: boolean
  canPin?: boolean
  activeNotePath: string
  activeNoteTitle: string
  activeStateLabel: string
  activeNoteSourceToggleLabel?: string
  pageProtected?: boolean
  pageLocked?: boolean
  canProtectPage?: boolean
  backlinkCount: number
  canToggleFavorite: boolean
  isFavorite: boolean
  indexingState: 'indexed' | 'indexing' | 'out_of_sync'
  outline: HeadingNode[]
  backlinks: string[]
  backlinksLoading: boolean
  backlinksError: string
  metadataRows: MetadataRow[]
  canEditProperties?: boolean
  propertiesPreview: PropertyPreviewRow[]
  propertyParseErrorCount: number
  toRelativePath: (path: string) => string
}>()

const emit = defineEmits<{
  'toggle-pin': []
  dismiss: []
  'edit-property': [key: string]
  'toggle-favorite': []
  'open-note-history': []
  'active-note-toggle-source-mode': []
  'page-protection-action': [action: 'protect' | 'unprotect' | 'change' | 'lock']
  'outline-click': [payload: { index: number; heading: HeadingNode }]
  'backlink-open': [path: string]
}>()

const tabs = ['Outline', 'Links', 'Details'] as const
const tab = ref<typeof tabs[number]>('Outline')
const content = ref<HTMLElement | null>(null)

watch([tab, () => props.activeNotePath], () => {
  if (content.value) content.value.scrollTop = 0
})
function revealCurrentHeading() {
  content.value?.querySelector<HTMLElement>('[aria-current]')?.scrollIntoView?.({ block: 'nearest' })
}
onMounted(revealCurrentHeading)
watch([tab, () => props.outline.findIndex((heading) => heading.current)], revealCurrentHeading, { flush: 'post' })
</script>

<template>
  <aside class="right-pane" :class="{ floating }" aria-label="Note inspector" :style="floating ? undefined : { width: `${props.width}px` }">
    <div class="pane-tabs" role="group" aria-label="Note information">
      <button v-for="name in tabs" :key="name" type="button" class="section-title"
        :aria-pressed="tab === name" @click="tab = name">{{ name }}</button>
      <button type="button" class="pin-btn" :disabled="canPin === false"
        :title="canPin === false ? 'Make the window wider to pin this panel' : floating ? 'Pin panel' : 'Unpin panel'"
        :aria-label="floating ? 'Pin panel' : 'Unpin panel'" :aria-pressed="!floating" @click="emit('toggle-pin')">
        <svg viewBox="0 0 24 24" stroke="currentColor" :fill="floating ? 'none' : 'currentColor'" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">
          <path d="M14 3l7 7-3 1-4 5v3l-9-9h3l5-4zM9.5 14.5L3 21" />
        </svg>
      </button>
      <button v-if="floating" type="button" aria-label="Close panel" @click="emit('dismiss')"><XMarkIcon /></button>
    </div>
    <div ref="content" class="pane-content">
      <section v-if="tab === 'Outline'" class="pane-section">
        <div v-if="!outline.length" class="empty-state">{{ activeNotePath ? 'No headings in this note' : 'No active note' }}</div>
        <button
          v-for="(heading, index) in outline"
          :key="index"
          type="button"
          class="pane-item outline-row"
          :aria-current="heading.current ? 'location' : undefined"
          :style="{ paddingLeft: `${(heading.level - 1) * 12 + 8}px` }"
          @click="emit('outline-click', { index, heading })"
        >{{ heading.text }}</button>
      </section>
      <section v-else-if="tab === 'Links'" class="pane-section">
        <div class="section-heading">Backlinks <span class="count">{{ backlinkCount }}</span></div>
        <div v-if="backlinksLoading" class="empty-state">Loading...</div>
        <div v-else-if="backlinksError" class="empty-state">{{ backlinksError }}</div>
        <div v-else-if="!backlinks.length" class="empty-state">No backlinks yet</div>
        <template v-else>
          <button v-for="path in backlinks" :key="path" type="button" class="pane-item backlink-row"
            @click="emit('backlink-open', path)">{{ toRelativePath(path) }}</button>
        </template>
      </section>
      <section v-else class="pane-section">
        <div class="note-header">
          <p class="note-title">{{ props.activeNoteTitle || 'No active note' }}</p>
          <p v-if="props.activeNotePath" class="note-path" :title="props.toRelativePath(props.activeNotePath)">{{ props.toRelativePath(props.activeNotePath) }}</p>
          <div v-if="props.activeNotePath && (props.activeStateLabel !== 'saved' || props.pageProtected)" class="note-status">
            <span v-if="props.activeStateLabel !== 'saved'">{{ props.activeStateLabel }}</span>
            <span v-if="props.pageProtected">{{ props.pageLocked ? 'Locked' : 'Protected' }}</span>
          </div>
        </div>
        <div class="metadata-grid">
          <div v-for="row in props.metadataRows" :key="row.label" class="meta-row"><span class="meta-label">{{ row.label }}</span><span class="meta-value" :title="row.value">{{ row.value }}</span></div>
          <div v-if="props.propertyParseErrorCount" class="empty-state">{{ props.propertyParseErrorCount }} parse error{{ props.propertyParseErrorCount > 1 ? 's' : '' }}</div>
          <template v-else>
            <div v-for="row in props.propertiesPreview" :key="row.key" class="meta-row">
              <span class="meta-label">{{ row.key }}</span>
              <button v-if="canEditProperties && !pageLocked" type="button" class="meta-value"
                :aria-label="`Edit ${row.key}`" :title="`Edit ${row.key} · ${row.value}`"
                @click="emit('edit-property', row.key)">{{ row.value || 'Edit' }}</button>
              <span v-else class="meta-value" :title="row.value">{{ row.value }}</span>
            </div>
            <div v-if="!props.propertiesPreview.length" class="empty-state">No properties</div>
          </template>
        </div>
      </section>
    </div>
    <div class="pane-toolbar-actions">
      <UiButton variant="ghost" size="sm" :class-name="`utility-note-btn favorite-toggle-btn ${props.isFavorite ? 'favorite-toggle-btn--active' : ''}`" :disabled="!props.canToggleFavorite" :aria-pressed="props.isFavorite" :title="props.isFavorite ? 'Remove from favorites' : 'Add to favorites'" :aria-label="props.isFavorite ? 'Remove from favorites' : 'Add to favorites'" @click="emit('toggle-favorite')">
        <StarSolidIcon v-if="props.isFavorite" /><StarOutlineIcon v-else />
      </UiButton>
      <UiButton v-if="props.canProtectPage && !props.pageProtected" size="sm" variant="ghost" class-name="utility-note-btn" title="Protect with password" aria-label="Protect with password" @click="emit('page-protection-action', 'protect')"><LockClosedIcon /></UiButton>
      <template v-if="props.canProtectPage && props.pageProtected">
        <UiButton size="sm" variant="ghost" class-name="utility-note-btn" @click="emit('page-protection-action', 'unprotect')" title="Remove protection" aria-label="Remove protection"><ShieldExclamationIcon /></UiButton>
        <UiButton size="sm" variant="ghost" class-name="utility-note-btn" @click="emit('page-protection-action', 'change')" title="Change password" aria-label="Change password"><KeyIcon /></UiButton>
        <UiButton v-if="!props.pageLocked" size="sm" variant="ghost" class-name="utility-note-btn" @click="emit('page-protection-action', 'lock')" title="Lock page" aria-label="Lock page"><LockOpenIcon /></UiButton>
      </template>
      <UiButton variant="ghost" size="sm" class-name="history-toggle-btn utility-note-btn" :disabled="!props.activeNotePath" title="Open Note History" aria-label="Open Note History" @click="emit('open-note-history')"><ClockIcon /></UiButton>
      <UiButton v-if="props.activeNoteSourceToggleLabel" variant="ghost" size="sm" class-name="utility-note-btn tertiary-note-btn" :disabled="!props.activeNotePath" @click="emit('active-note-toggle-source-mode')"><span class="source-icon" aria-hidden="true">&lt;/&gt;</span>{{ props.activeNoteSourceToggleLabel }}</UiButton>
    </div>
  </aside>
</template>

<style scoped>
.right-pane {
  flex: none;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--right-pane-bg);
  border-left: 1px solid var(--right-pane-border);
  color: var(--right-pane-text);
}
.right-pane.floating {
  position: absolute;
  z-index: 45;
  top: 8px;
  right: 10px;
  width: clamp(280px, 34vw, 360px);
  max-width: calc(100% - 24px);
  max-height: calc(100% - 20px);
  border: 1px solid var(--right-pane-border);
  border-radius: 12px;
  box-shadow: var(--menu-shadow);
}
.pane-tabs {
  display: flex;
  flex: none;
  align-items: center;
  gap: 4px;
  padding-inline: 8px;
  border-bottom: 1px solid var(--right-pane-border);
}
.pane-tabs button { padding: 10px 5px; border-bottom: 2px solid transparent; }
.pane-tabs button:hover { color: var(--accent); }
.pane-tabs .section-title[aria-pressed="true"] { border-color: var(--accent); }
.pane-tabs .pin-btn { margin-left: auto; }
.pin-btn:disabled { opacity: .45; }
.pane-tabs svg { width: 15px; height: 15px; }
.pane-content { flex: 1 1 auto; overflow: auto; overscroll-behavior: contain; }
.floating .pane-content { max-height: 55vh; }
.note-header { padding: 0 0 18px; }
.note-title { margin: 0; color: var(--right-pane-text); font-size: 19px; font-weight: 700; line-height: 1.25; overflow-wrap: anywhere; }
.note-path { margin: 5px 0 0; color: var(--right-pane-text-dim); font-size: 11px; overflow-wrap: anywhere; }
.note-status { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.note-status span { border-radius: 4px; background: var(--right-pane-card-bg); color: var(--right-pane-text-dim); padding: 3px 6px; font-size: 10px; text-transform: capitalize; }
.pane-toolbar-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 2px; padding: 6px 8px; border-top: 1px solid var(--right-pane-border); }
.utility-note-btn { justify-content: flex-start; color: var(--right-pane-text-dim); }
.favorite-toggle-btn--active :deep(svg) { color: var(--right-pane-favorite); }
.favorite-toggle-btn :deep(svg), .utility-note-btn :deep(svg) { width: 14px; height: 14px; }
.source-icon { font-size: 10px; width: 14px; }
.pane-section { padding: 12px; }
.section-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
.section-title { margin: 0; color: var(--right-pane-text); font-size: 13px; font-weight: 650; }
.count { color: var(--right-pane-text-dim); font-size: 11px; }
.pane-item { display: block; width: 100%; border: 0; background: transparent; text-align: left; padding: 8px; border-radius: 6px; font-size: 13px; line-height: 1.4; color: var(--right-pane-text-soft); overflow-wrap: anywhere; }
.pane-item:hover, .pane-item:focus-visible { background: var(--right-pane-item-hover); color: var(--right-pane-text); }
.outline-row { border-left: 3px solid transparent; border-radius: 0 6px 6px 0; }
.outline-row[aria-current] {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 15%, transparent);
  color: var(--right-pane-text);
}
.metadata-grid { display: flex; flex-direction: column; gap: 8px; padding: 3px 0; }
.meta-row { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; }
.meta-label { color: var(--right-pane-text-dim); font-size: 11px; overflow-wrap: anywhere; }
button.meta-value { min-height: 24px; text-decoration: underline dotted; text-underline-offset: 3px; }
button.meta-value:hover { color: var(--properties-accent); }
.meta-value { color: var(--right-pane-text); font-size: 12px; text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.empty-state { color: var(--right-pane-text-dim); font-size: 12px; line-height: 1.45; }
</style>
