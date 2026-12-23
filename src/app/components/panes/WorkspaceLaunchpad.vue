<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  BoltIcon,
  CalendarDaysIcon,
  MagnifyingGlassIcon,
  DocumentPlusIcon,
  DocumentTextIcon,
  StarIcon,
  RocketLaunchIcon,
} from '@heroicons/vue/24/outline'

type RecentWorkspaceCard = {
  path: string
  label: string
  subtitle: string
  recencyLabel: string
}

type RecentNoteCard = {
  path: string
  title: string
  relativePath: string
  recencyLabel: string
}

const props = defineProps<{
  mode: 'no-workspace' | 'workspace-launchpad'
  workspaceLabel: string
  recentWorkspaces: RecentWorkspaceCard[]
  favorites?: Array<{ path: string; relativePath: string }>
  recentViewedNotes: RecentNoteCard[]
  recentUpdatedNotes: RecentNoteCard[]
  showWizardAction: boolean
}>()

const activeRecentTab = ref<'viewed' | 'updated'>('viewed')
const resume = computed(() => activeRecentTab.value === 'viewed' ? props.recentViewedNotes[0] : null)
const recent = computed(() => activeRecentTab.value === 'viewed'
  ? props.recentViewedNotes.slice(1)
  : props.recentUpdatedNotes)
const showAll = ref(false)

const emit = defineEmits<{
  openWorkspace: []
  openWizard: []
  openCommandPalette: []
  openShortcuts: []
  openRecentWorkspace: [path: string]
  openToday: []
  openQuickOpen: []
  createNote: []
  openRecentNote: [path: string]
  quickStart: [kind: 'today' | 'command-palette']
}>()

function noteLocationLabel(path: string): string {
  const normalized = path.replace(/\\/g, '/').trim()
  if (!normalized || !normalized.includes('/')) return 'Root'
  const parts = normalized.split('/').filter(Boolean)
  if (parts.length <= 1) return 'Root'
  return parts.slice(0, -1).join(' / ')
}

function shortUpdatedLabel(value: string): string {
  // Compact relative recency, e.g. “opened 2 hours ago” becomes “2h ago”.
  const normalized = value.trim().toLowerCase().replace(/^(updated|opened)\s+/, '')
  if (normalized.startsWith('yesterday')) return 'Yesterday'
  const hoursMatch = normalized.match(/^(\d+)\s+hours?\s+ago$/)
  if (hoursMatch) return `${hoursMatch[1]}h ago`
  const minutesMatch = normalized.match(/^(\d+)\s+minutes?\s+ago$/)
  if (minutesMatch) return `${minutesMatch[1]}m ago`
  const daysMatch = normalized.match(/^(\d+)\s+days?\s+ago$/)
  if (daysMatch) return `${daysMatch[1]}d ago`
  const weeksMatch = normalized.match(/^(\d+)\s+weeks?\s+ago$/)
  if (weeksMatch) return `${weeksMatch[1]}w ago`
  const monthsMatch = normalized.match(/^(\d+)\s+months?\s+ago$/)
  if (monthsMatch) return `${monthsMatch[1]}mo ago`
  const yearsMatch = normalized.match(/^(\d+)\s+years?\s+ago$/)
  if (yearsMatch) return `${yearsMatch[1]}y ago`
  return value.replace(/^updated\s+/i, '')
}
</script>

<template>
  <section class="launchpad-shell" :data-launchpad-mode="mode">
    <div class="home-content">
      <header>
        <p class="eyebrow">{{ mode === 'no-workspace' ? 'Tomosona' : 'Home' }}</p>
        <h2>{{ mode === 'no-workspace' ? 'Open a workspace' : workspaceLabel || 'Workspace' }}</h2>
      </header>
      <template v-if="mode === 'no-workspace'">
        <div class="launchpad-toolbar">
          <button type="button" class="primary" @click="emit('openWorkspace')"><BoltIcon /> Open folder</button>
          <button v-if="showWizardAction" type="button" @click="emit('openWizard')"><RocketLaunchIcon /> Create workspace</button>
        </div>
        <section v-if="recentWorkspaces.length">
          <h3>Recent workspaces</h3>
          <button v-for="workspace in recentWorkspaces" :key="workspace.path" type="button" class="file-row"
            @click="emit('openRecentWorkspace', workspace.path)">
            <BoltIcon />
            <span class="file-copy"><strong>{{ workspace.label }}</strong><small>{{ workspace.subtitle }}</small></span>
            <small>{{ workspace.recencyLabel }}</small>
          </button>
        </section>
      </template>
      <template v-else>
        <div class="launchpad-toolbar">
          <button type="button" class="primary" @click="emit('createNote')"><DocumentPlusIcon /> New note</button>
          <button type="button" @click="emit('openToday')"><CalendarDaysIcon /> Today's note</button>
          <button type="button" @click="emit('openQuickOpen')"><MagnifyingGlassIcon /> Search</button>
          <button v-if="showWizardAction" type="button" @click="emit('openWizard')"><RocketLaunchIcon /> Setup wizard</button>
        </div>
        <section v-if="resume">
          <h3>Continue writing</h3>
          <button type="button" class="file-row resume" @click="emit('openRecentNote', resume.path)">
            <DocumentTextIcon />
            <span class="file-copy"><strong>{{ resume.title }}</strong><small>{{ noteLocationLabel(resume.relativePath) }}</small></span>
            <small>{{ shortUpdatedLabel(resume.recencyLabel) }}</small>
          </button>
        </section>
        <section>
          <div class="section-head">
            <h3>Recent files</h3>
            <div class="recent-tabs" role="tablist" aria-label="Recent file lists">
              <button v-for="tab in (['viewed', 'updated'] as const)" :key="tab" type="button" role="tab"
                :aria-selected="activeRecentTab === tab" :data-launchpad-tab="tab"
                @click="activeRecentTab = tab; showAll = false">{{ tab === 'viewed' ? 'Viewed' : 'Updated' }}</button>
            </div>
          </div>
          <button v-for="note in (showAll ? recent : recent.slice(0, 4))" :key="note.path" type="button" class="file-row"
            @click="emit('openRecentNote', note.path)">
            <DocumentTextIcon />
            <span class="file-copy"><strong>{{ note.title }}</strong><small>{{ noteLocationLabel(note.relativePath) }}</small></span>
            <small>{{ shortUpdatedLabel(note.recencyLabel) }}</small>
          </button>
          <p v-if="!recent.length" class="empty">{{ resume ? 'Other files you open will appear here.' : 'No recent files yet.' }}</p>
          <button v-if="recent.length > 4" type="button" class="show-all" @click="showAll = !showAll">{{ showAll ? 'Show less' : 'View all' }}</button>
        </section>
        <section v-if="favorites?.length">
          <h3>Favorites</h3>
          <button v-for="note in favorites" :key="note.path" type="button" class="file-row"
            @click="emit('openRecentNote', note.path)">
            <StarIcon />
            <span class="file-copy"><strong>{{ note.relativePath.split('/').pop()?.replace(/\.md$/i, '') }}</strong><small>{{ noteLocationLabel(note.relativePath) }}</small></span>
          </button>
        </section>
      </template>
    </div>
  </section>
</template>

<style scoped>
.launchpad-shell {
  min-height: 0;
  flex: 1;
  overflow-y: auto;
  background: var(--surface-bg);
  color: var(--text-main);
  font-size: 13px;
}
.home-content {
  max-width: 740px;
  margin: auto;
  padding: clamp(24px, 5cqw, 54px) clamp(14px, 5cqw, 46px);
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 24px;
}
.eyebrow { color: var(--text-dim); text-transform: uppercase; letter-spacing: .12em; font-size: 10px; }
section + section { margin-top: 5px; }
h2 { font-size: 26px; font-weight: 650; overflow-wrap: anywhere; }
h3 { font-size: 14px; font-weight: 650; }
svg { flex: none; width: 16px; height: 16px; }
.launchpad-toolbar, .section-head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.launchpad-toolbar button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: var(--panel-bg);
  border: 1px solid var(--ui-border);
  border-radius: 8px;
  padding: 8px 12px;
}
.launchpad-toolbar .primary { background: var(--button-primary-bg); color: var(--button-primary-text); border-color: var(--button-primary-border); }
.launchpad-toolbar button:hover { border-color: var(--accent); filter: brightness(.95); }
.section-head { justify-content: space-between; border-bottom: 1px solid var(--ui-border); padding-bottom: 6px; }
.recent-tabs { display: flex; gap: 2px; }
.recent-tabs button, .show-all { padding: 5px 8px; font-size: 12px; color: var(--text-dim); border-radius: 6px; }
.recent-tabs [aria-selected="true"], .recent-tabs button:hover, .show-all:hover { background: var(--surface-muted); color: var(--text-main); }
.file-row { width: 100%; display: flex; align-items: center; gap: 12px; padding: 9px; text-align: left; border-radius: 8px; }
.file-copy { display: grid; flex: 1; min-width: 0; }
strong, small { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
strong { font-weight: 550; }
.file-row > small { max-width: 42%; }
small, .empty { color: var(--text-dim); font-size: 12px; }
.empty { padding-block: 10px; }
.resume { margin-top: 8px; background: color-mix(in srgb, var(--accent) 8%, var(--surface-bg)); border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent); padding: 16px; }
.resume strong { font-size: 16px; }
.resume svg { width: 20px; height: 20px; color: var(--accent); }
.file-row:hover { background: var(--menu-hover-bg); }
@container editor-pane (max-width: 410px) {
  .home-content { gap: 16px; }
  .file-row > small { display: none; }
  .launchpad-toolbar button { padding: 6px 8px; }
}
</style>
