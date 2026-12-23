<script setup lang="ts">
import { CalendarDaysIcon } from '@heroicons/vue/24/outline'
import { computed, nextTick, ref, watch } from 'vue'
import UiButton from '../../../shared/components/ui/UiButton.vue'
import UiField from '../../../shared/components/ui/UiField.vue'
import UiFilterableDropdown, { type FilterableDropdownItem } from '../../../shared/components/ui/UiFilterableDropdown.vue'
import UiInput from '../../../shared/components/ui/UiInput.vue'
import UiModalShell from '../../../shared/components/ui/UiModalShell.vue'
import { formatIsoDate } from '../../lib/appShellPaths'
import type { NewNoteTemplateDropdownItem } from '../../lib/newNoteTemplates'

/**
 * Module: WorkspaceEntryModals
 *
 * Purpose:
 * - Render the shell modals used to create files, create folders, open a
 *   specific daily note, and pick a template for new notes.
 */

/** Props required to render the workspace entry modals. */
const props = defineProps<{
  newFileVisible: boolean
  folderSuggestions?: string[]
  newFilePathInput: string
  newFileError: string
  newFileTemplateItems: NewNoteTemplateDropdownItem[]
  newFileTemplatePath: string
  newFolderVisible: boolean
  newFolderPathInput: string
  newFolderError: string
  openDateVisible: boolean
  openDateInput: string
  openDateError: string
}>()

/** Events emitted by the modals so the parent shell owns validation and actions. */
const emit = defineEmits<{
  closeNewFile: []
  updateNewFilePath: [value: string]
  keydownNewFile: [event: KeyboardEvent]
  selectNewFileTemplate: [value: string]
  submitNewFile: []
  closeNewFolder: []
  updateNewFolderPath: [value: string]
  keydownNewFolder: [event: KeyboardEvent]
  submitNewFolder: []
  closeOpenDate: []
  updateOpenDate: [value: string]
  keydownOpenDate: [event: KeyboardEvent]
  submitOpenDate: []
}>()

const templateMenuOpen = ref(false)
const templateMenuQuery = ref('')
const templateMenuActiveIndex = ref(0)
const notePathInputRef = ref<{ rootEl: HTMLInputElement | null } | null>(null)
const datePrefixShortcutLabel = computed(() => {
  if (typeof navigator === 'undefined') return 'Ctrl+D'
  return /Mac|iPhone|iPad|iPod/.test(navigator.platform) ? 'Cmd+D' : 'Ctrl+D'
})
const todayDatePrefix = computed(() => props.newFileVisible ? formatIsoDate(new Date()) : '')
const title = computed(() => props.newFilePathInput.slice(props.newFilePathInput.lastIndexOf('/') + 1))
const validTitle = computed(() => Boolean(title.value.trim()) && !['.', '..'].includes(title.value.trim()))
const folder = ref('')

// Keep a trailing slash while typing e.g. "Projects/" without duplicating it in the submitted path.
watch([() => props.newFileVisible, () => props.newFilePathInput], ([visible, path]) => {
  const parent = path.slice(0, Math.max(0, path.lastIndexOf('/')))
  if (!visible || folder.value.replace(/\/+$/, '') !== parent) folder.value = parent
}, { immediate: true })

function setTitle(value: string) {
  // A pasted path such as "projects/Plan" sets both fields.
  const parent = folder.value.trim().replace(/\/+$/, '')
  emit('updateNewFilePath', value.includes('/') || !parent ? value : `${parent}/${value}`)
}

function setFolder(value: string) {
  folder.value = value
  setTitle(title.value)
}

const selectedTemplateLabel = computed(() => {
  if (!props.newFileTemplatePath) return 'Blank note'
  return props.newFileTemplateItems.find((item) => item.path === props.newFileTemplatePath)?.label ?? 'Template unavailable'
})

function withDatePrefix(path: string, date: string): string {
  const lastSlash = path.lastIndexOf('/')
  const directory = lastSlash >= 0 ? path.slice(0, lastSlash + 1) : ''
  const fileName = lastSlash >= 0 ? path.slice(lastSlash + 1) : path
  // Replace a leading date, e.g. "2026-01-03 Notes", keeping the title intact.
  const withoutExistingDate = fileName.replace(/^\d{4}-\d{2}-\d{2}(?:[\s_-]+)?/, '').trimStart()
  return `${directory}${date}${withoutExistingDate ? ` ${withoutExistingDate}` : ''}`
}

async function prefixNewFilePathWithToday() {
  emit('updateNewFilePath', withDatePrefix(props.newFilePathInput, todayDatePrefix.value))
  await nextTick()
  const input = notePathInputRef.value?.rootEl
  if (!input) return
  input.focus()
  const length = input.value.length
  if (typeof input.setSelectionRange === 'function') {
    input.setSelectionRange(length, length)
  }
}

function onNotePathKeydown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'd') {
    event.preventDefault()
    void prefixNewFilePathWithToday()
    return
  }
  if (event.key === 'Enter' && (!validTitle.value || event.isComposing)) {
    event.preventDefault()
    return
  }
  emit('keydownNewFile', event)
}

function syncTemplateMenuState() {
  templateMenuQuery.value = ''
  templateMenuActiveIndex.value = Math.max(
    0,
    props.newFileTemplateItems.findIndex((item) => item.path === props.newFileTemplatePath)
  )
}

function onTemplateOpenChange(value: boolean) {
  templateMenuOpen.value = value
  if (!value) {
    templateMenuQuery.value = ''
    if (document.activeElement?.closest('.new-note-template-menu')) {
      document.getElementById('new-file-template-trigger')?.focus()
    }
    return
  }
  syncTemplateMenuState()
}

function onTemplateSelect(item: FilterableDropdownItem) {
  emit('selectNewFileTemplate', String((item as NewNoteTemplateDropdownItem).path ?? ''))
  void queueMicrotask(() => {
    const input = notePathInputRef.value?.rootEl
    if (!input) return
    input.focus()
    const length = input.value.length
    if (typeof input.setSelectionRange === 'function') {
      input.setSelectionRange(length, length)
    }
  })
}

watch(
  () => props.newFileVisible,
  (visible) => {
    if (!visible) return
    templateMenuOpen.value = false
    templateMenuQuery.value = ''
    templateMenuActiveIndex.value = 0
  }
)

watch(
  () => props.newFileTemplateItems,
  () => {
    if (!templateMenuOpen.value) return
    syncTemplateMenuState()
  }
)

watch(
  () => props.newFileTemplatePath,
  () => {
    if (!templateMenuOpen.value) return
    syncTemplateMenuState()
  }
)
</script>

<template>
  <UiModalShell
    :model-value="newFileVisible"
    title="New note"
    labelledby="new-file-title"
    width="sm"
    panel-class="confirm-modal"
    @close="emit('closeNewFile')"
  >
    <UiField for-id="new-file-input" label="Title" :error="newFileError">
      <template #default="{ describedBy, invalid }">
        <UiInput ref="notePathInputRef" id="new-file-input" data-new-file-input="true"
          :model-value="title" placeholder="Note title..." :invalid="invalid" :aria-describedby="describedBy"
          @update:model-value="setTitle" @keydown="onNotePathKeydown" />
      </template>
    </UiField>
    <UiField for-id="new-file-folder" label="Folder">
      <UiInput id="new-file-folder" size="sm" list="new-file-folders" placeholder="Workspace root"
        :model-value="folder" @update:model-value="setFolder" @keydown="onNotePathKeydown" />
      <datalist id="new-file-folders">
        <option v-for="name in folderSuggestions" :key="name" :value="name" />
      </datalist>
    </UiField>
    <div class="new-file-options">
      <UiFilterableDropdown
        :items="newFileTemplateItems"
        :model-value="templateMenuOpen"
        :query="templateMenuQuery"
        :active-index="templateMenuActiveIndex"
        menu-class="new-note-template-menu"
        filter-placeholder="Search templates..."
        :max-height="260"
        menu-mode="portal"
        @open-change="onTemplateOpenChange"
        @query-change="templateMenuQuery = $event"
        @active-index-change="templateMenuActiveIndex = $event"
        @select="onTemplateSelect"
      >
        <template #trigger="{ toggleMenu }">
          <UiButton
            id="new-file-template-trigger"
            :title="`Template — ${selectedTemplateLabel}`"
            type="button"
            variant="secondary"
            size="sm"
            class="new-file-template-trigger"
            @click="toggleMenu"
          >
            <span class="new-file-template-trigger__label">{{ newFileTemplatePath ? selectedTemplateLabel : '+ Template' }}</span>
            <span aria-hidden="true" class="new-file-template-trigger__chevron">▾</span>
          </UiButton>
        </template>
      </UiFilterableDropdown>
      <UiButton
        type="button"
        size="sm"
        variant="secondary"
        class="new-file-date-prefix"
        :title="`Prefix with ${todayDatePrefix}`"
        :aria-label="`Prefix note path with ${todayDatePrefix}`"
        @click="prefixNewFilePathWithToday"
      >
        <CalendarDaysIcon aria-hidden="true" />
        <span>Today</span>
        <kbd>{{ datePrefixShortcutLabel }}</kbd>
      </UiButton>
    </div>
    <template #footer>
      <UiButton size="sm" variant="ghost" @click="emit('closeNewFile')">Cancel</UiButton>
      <UiButton size="sm" variant="primary" :disabled="!validTitle" @click="emit('submitNewFile')">Create</UiButton>
    </template>
  </UiModalShell>

  <UiModalShell
    :model-value="newFolderVisible"
    title="New Folder"
    description="Enter a workspace-relative folder path."
    labelledby="new-folder-title"
    describedby="new-folder-description"
    width="sm"
    panel-class="confirm-modal"
    @close="emit('closeNewFolder')"
  >
    <UiField for-id="new-folder-input" label="Folder path" :error="newFolderError">
      <template #default="{ describedBy, invalid }">
        <UiInput
          id="new-folder-input"
          :model-value="newFolderPathInput"
          size="sm"
          data-new-folder-input="true"
          placeholder="new-folder"
          :invalid="invalid"
          :aria-describedby="describedBy"
          @update:model-value="emit('updateNewFolderPath', $event)"
          @keydown="emit('keydownNewFolder', $event)"
        />
      </template>
    </UiField>
    <template #footer>
      <UiButton size="sm" variant="ghost" @click="emit('closeNewFolder')">Cancel</UiButton>
      <UiButton size="sm" variant="primary" @click="emit('submitNewFolder')">Create</UiButton>
    </template>
  </UiModalShell>

  <UiModalShell
    :model-value="openDateVisible"
    title="Open Specific Date"
    description="Enter a date as `YYYY-MM-DD`."
    labelledby="open-date-title"
    describedby="open-date-description"
    width="sm"
    panel-class="confirm-modal"
    @close="emit('closeOpenDate')"
  >
    <UiField for-id="open-date-input" label="Date" :error="openDateError">
      <template #default="{ describedBy, invalid }">
        <UiInput
          id="open-date-input"
          :model-value="openDateInput"
          size="sm"
          data-open-date-input="true"
          placeholder="2026-02-22"
          :invalid="invalid"
          :aria-describedby="describedBy"
          @update:model-value="emit('updateOpenDate', $event)"
          @keydown="emit('keydownOpenDate', $event)"
        />
      </template>
    </UiField>
    <template #footer>
      <UiButton size="sm" variant="ghost" @click="emit('closeOpenDate')">Cancel</UiButton>
      <UiButton size="sm" variant="primary" @click="emit('submitOpenDate')">Open</UiButton>
    </template>
  </UiModalShell>
</template>

<style scoped>
.new-file-template-trigger {
  width: 100%;
  justify-content: space-between;
}

.new-file-template-trigger__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.new-file-template-trigger__chevron {
  flex: 0 0 auto;
  margin-left: 0.5rem;
}

.new-file-options {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  flex-wrap: wrap;
}
.new-file-options > :first-child { min-width: 0; max-width: 100%; }

.new-file-date-prefix {
  flex: 0 0 auto;
  gap: 0.4rem;
  padding-inline: 0.65rem;
}

.new-file-date-prefix :deep(svg) {
  width: 1rem;
  height: 1rem;
}

.new-file-date-prefix kbd {
  border: 1px solid var(--shortcuts-keys-border);
  border-radius: 0.25rem;
  background: var(--shortcuts-keys-bg);
  color: var(--shortcuts-keys-text);
  font-family: var(--font-code);
  font-size: 0.65rem;
  font-weight: 600;
  line-height: 1;
  padding: 0.16rem 0.28rem;
}

</style>
