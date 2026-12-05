<script setup lang="ts">
import type { Extension } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { resolveSourceCursorExtensions, type SourceCursorStyle } from './sourceEditorCursor'

const props = defineProps<{
  modelValue: string
  languageLabel: string
  readOnly?: boolean
  wordWrap?: boolean
  scrollTop?: number
  scrollLeft?: number
  cursorStyle?: SourceCursorStyle
  cursorBlink?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  focus: []
  blur: []
  scroll: [position: { top: number; left: number }]
  'toggle-word-wrap': []
}>()

const rootEl = ref<HTMLDivElement | null>(null)
const editorView = shallowRef<EditorView | null>(null)
let suppressDocChange = false

/** CodeMirror runtime pieces, loaded on first mount of the source editor. */
type CodeMirrorRuntime = {
  basicSetup: typeof import('codemirror').basicSetup
  indentWithTab: typeof import('@codemirror/commands').indentWithTab
  EditorState: typeof import('@codemirror/state').EditorState
  view: typeof import('@codemirror/view')
  StreamLanguage: typeof import('@codemirror/language').StreamLanguage
  search: typeof import('@codemirror/search').search
  openSearchPanel: typeof import('@codemirror/search').openSearchPanel
  languageExtensionFor: (label: string) => Extension
}

let cmRuntime: CodeMirrorRuntime | null = null
let cmRuntimePromise: Promise<CodeMirrorRuntime> | null = null

// CodeMirror and its language packs load on first source-editor mount so the
// whole editor stack stays out of the startup bundle.
function loadCodeMirror(): Promise<CodeMirrorRuntime> {
  cmRuntimePromise ??= Promise.all([
    import('codemirror'),
    import('@codemirror/commands'),
    import('@codemirror/state'),
    import('@codemirror/view'),
    import('@codemirror/language'),
    import('@codemirror/search'),
    import('@codemirror/lang-css'),
    import('@codemirror/lang-html'),
    import('@codemirror/lang-javascript'),
    import('@codemirror/lang-json'),
    import('@codemirror/lang-markdown'),
    import('@codemirror/lang-python'),
    import('@codemirror/lang-rust'),
    import('@codemirror/lang-sql'),
    import('@codemirror/lang-xml'),
    import('@codemirror/lang-yaml'),
    import('@codemirror/legacy-modes/mode/toml'),
    import('@codemirror/legacy-modes/mode/shell'),
    import('@codemirror/legacy-modes/mode/dockerfile')
  ]).then(([codemirror, commands, state, view, language, searchModule, css, html, javascript, json, markdown, python, rust, sql, xml, yaml, toml, shell, dockerFile]) => ({
    basicSetup: codemirror.basicSetup,
    indentWithTab: commands.indentWithTab,
    EditorState: state.EditorState,
    view,
    StreamLanguage: language.StreamLanguage,
    search: searchModule.search,
    openSearchPanel: searchModule.openSearchPanel,
    languageExtensionFor: (label: string): Extension => {
      const normalized = label.trim().toLowerCase()
      switch (normalized) {
        case 'md': case 'markdown': return markdown.markdown()
        case 'js': case 'mjs': case 'cjs': case 'ts': case 'tsx': case 'jsx':
        case 'typescript': case 'javascript': return javascript.javascript({ typescript: ['ts', 'tsx', 'typescript'].includes(normalized), jsx: ['jsx', 'tsx'].includes(normalized) })
        case 'json': case 'jsonc': return json.json()
        case 'html': case 'htm': case 'vue': return html.html()
        case 'css': case 'scss': case 'less': return css.css()
        case 'xml': case 'svg': return xml.xml()
        case 'yaml': case 'yml': return yaml.yaml()
        case 'toml': return language.StreamLanguage.define(toml.toml)
        case 'sh': case 'bash': case 'zsh': case 'fish': return language.StreamLanguage.define(shell.shell)
        case 'dockerfile': return language.StreamLanguage.define(dockerFile.dockerFile)
        case 'py': case 'python': return python.python()
        case 'rs': case 'rust': return rust.rust()
        case 'sql': return sql.sql()
        default: return []
      }
    }
  }))
  return cmRuntimePromise
}

function emitScrollPosition() {
  const view = editorView.value
  if (!view) return
  emit('scroll', { top: view.scrollDOM.scrollTop, left: view.scrollDOM.scrollLeft })
}

const editorClass = computed(() => ({
  'tomosona-source-editor': true,
  'tomosona-source-editor--readonly': Boolean(props.readOnly)
}))

function buildState(cm: CodeMirrorRuntime, value: string) {
  return cm.EditorState.create({
    doc: value,
    extensions: [
      cm.basicSetup,
      cm.search(),
      cm.languageExtensionFor(props.languageLabel),
      resolveSourceCursorExtensions(cm.view, props.cursorStyle, props.cursorBlink),
      props.wordWrap !== false ? cm.view.EditorView.lineWrapping : [],
      cm.view.EditorView.editable.of(!props.readOnly),
      cm.view.EditorView.domEventHandlers({
        focus: () => emit('focus'),
        blur: () => emit('blur')
      }),
      cm.view.EditorView.updateListener.of((update) => {
        if (!update.docChanged) return
        if (suppressDocChange) return
        emit('update:modelValue', update.state.doc.toString())
      }),
      cm.view.keymap.of([cm.indentWithTab])
    ]
  })
}

/** Replaces the CodeMirror state (extensions, language) while keeping the document and scroll position. */
function rebuildState() {
  const view = editorView.value
  const cm = cmRuntime
  if (!view || !cm) return
  const scrollTop = view.scrollDOM.scrollTop
  const scrollLeft = view.scrollDOM.scrollLeft
  view.setState(buildState(cm, view.state.doc.toString()))
  requestAnimationFrame(() => {
    view.scrollDOM.scrollTop = scrollTop
    view.scrollDOM.scrollLeft = scrollLeft
  })
}

function syncFromProp(value: string) {
  const view = editorView.value
  if (!view) return
  const current = view.state.doc.toString()
  if (current === value) return
  suppressDocChange = true
  try {
    view.dispatch({
      changes: { from: 0, to: current.length, insert: value }
    })
  } finally {
    suppressDocChange = false
  }
}

function focus() {
  editorView.value?.focus()
}

function restoreScrollPosition() {
  const view = editorView.value
  if (!view) return
  view.scrollDOM.scrollTop = props.scrollTop ?? 0
  view.scrollDOM.scrollLeft = props.scrollLeft ?? 0
}

function openSearch() {
  const view = editorView.value
  if (view && cmRuntime) cmRuntime.openSearchPanel(view)
}

onMounted(() => {
  void initEditor()
})

async function initEditor() {
  const cm = await loadCodeMirror()
  cmRuntime = cm
  if (!rootEl.value || editorView.value) return
  editorView.value = new cm.view.EditorView({
    state: buildState(cm, props.modelValue),
    parent: rootEl.value
  })
  editorView.value.scrollDOM.addEventListener('scroll', emitScrollPosition)
  requestAnimationFrame(restoreScrollPosition)
}

watch(
  () => props.modelValue,
  (value) => {
    syncFromProp(value)
    // A programmatically replaced document can change the scroll height, so
    // the session's remembered offset is re-applied after the sync. Without
    // this, a session seeded by a pane move restores its scroll against the
    // still-empty pre-load document and the offset is lost.
    restoreScrollPosition()
  }
)

watch(
  () => props.readOnly,
  rebuildState
)

watch(() => props.wordWrap, rebuildState)

watch(() => [props.cursorStyle, props.cursorBlink], rebuildState)

watch([() => props.scrollTop, () => props.scrollLeft], restoreScrollPosition)

onBeforeUnmount(() => {
  editorView.value?.scrollDOM.removeEventListener('scroll', emitScrollPosition)
  editorView.value?.destroy()
  editorView.value = null
})

defineExpose({
  focus,
  openSearch
})
</script>

<template>
  <div
    ref="rootEl"
    :class="editorClass"
    :data-language-label="props.languageLabel"
    @tomosona:source-find.stop="openSearch"
  >
    <button
      type="button"
      class="tomosona-source-editor-wrap-toggle"
      :aria-pressed="props.wordWrap !== false"
      :title="props.wordWrap !== false ? 'Disable word wrap' : 'Enable word wrap'"
      @click="emit('toggle-word-wrap')"
    >
      {{ props.wordWrap !== false ? 'Wrap: on' : 'Wrap: off' }}
    </button>
  </div>
</template>

<style scoped>
.tomosona-source-editor {
  position: relative;
  height: 100%;
  min-height: 100%;
  width: 100%;
}

.tomosona-source-editor :deep(.cm-scroller) {
  font-family: var(--font-code);
  overflow: auto;
}

.tomosona-source-editor :deep(.cm-editor) {
  height: 100%;
  min-height: 100%;
  border: none;
  border-radius: 0;
  background: transparent;
}

.tomosona-source-editor :deep(.cm-gutters) {
  background: color-mix(in srgb, var(--surface-muted) 70%, transparent);
  border-right-color: color-mix(in srgb, var(--border-subtle) 70%, transparent);
  color: var(--text-dim);
}

.tomosona-source-editor :deep(.cm-activeLineGutter),
.tomosona-source-editor :deep(.cm-activeLine) {
  background: color-mix(in srgb, var(--surface-subtle) 72%, transparent);
}

.tomosona-source-editor-wrap-toggle {
  position: absolute;
  z-index: 2;
  top: 0.5rem;
  right: 0.75rem;
  border: 1px solid var(--border-subtle);
  border-radius: 0.375rem;
  background: color-mix(in srgb, var(--surface-bg) 88%, transparent);
  color: var(--text-dim);
  padding: 0.2rem 0.45rem;
  font-size: 0.72rem;
}

.tomosona-source-editor-wrap-toggle:hover {
  color: var(--text-main);
  background: var(--surface-subtle);
}
</style>
