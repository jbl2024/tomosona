import { createLowlight } from 'lowlight'
import type { LanguageFn } from 'highlight.js'

/**
 * Module: codeBlockLowlight
 *
 * Purpose:
 * - Own the shared lowlight instance used by the code-block extension.
 * - Load highlight.js grammars lazily, one chunk per language, so the grammar
 *   catalog stays out of the startup bundle (previously `lowlight/common`
 *   embedded ~38 grammars statically).
 *
 * Boundary:
 * - Owns grammar registration and the language-name catalog for the UI.
 * - Does not decide when to re-render; callers dispatch a transaction after
 *   `ensureCodeBlockLanguage` resolves so the highlight plugin recomputes.
 */

// Each highlight.js grammar becomes its own lazy chunk via this glob.
const grammarModules = import.meta.glob<{ default: LanguageFn }>('/node_modules/highlight.js/lib/languages/*.js')

const GRAMMAR_PATH_PREFIX = '/node_modules/highlight.js/lib/languages/'

/** Canonical grammar names offered in the code-block language dropdown. */
export const codeBlockLanguageNames = [
  'arduino', 'bash', 'c', 'cpp', 'csharp', 'css', 'diff', 'go', 'graphql',
  'ini', 'java', 'javascript', 'json', 'kotlin', 'less', 'lua', 'makefile',
  'markdown', 'objectivec', 'perl', 'php', 'php-template', 'plaintext',
  'python', 'python-repl', 'r', 'ruby', 'rust', 'scss', 'shell', 'sql',
  'swift', 'typescript', 'vbnet', 'wasm', 'xml', 'yaml'
].sort()

/** Display aliases per canonical language, used by the dropdown filter. */
export const codeBlockLanguageAliases: Record<string, string[]> = {
  javascript: ['js', 'node', 'ecmascript'],
  typescript: ['ts'],
  python: ['py'],
  shell: ['sh', 'zsh'],
  cpp: ['c++'],
  csharp: ['c#', 'cs'],
  yaml: ['yml'],
  markdown: ['md'],
  plaintext: ['plain', 'plain text', 'text', 'txt', 'none']
}

// Fence label example: "```html" must load the xml grammar, so common fence
// aliases map to the canonical highlight.js grammar file.
const FENCE_ALIASES: Record<string, string> = {
  js: 'javascript', node: 'javascript', ecmascript: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript',
  ts: 'typescript',
  py: 'python', gyp: 'python', ipython: 'python', pycon: 'python-repl',
  sh: 'bash', zsh: 'bash',
  'c++': 'cpp', cc: 'cpp', 'h++': 'cpp', hpp: 'cpp', hh: 'cpp', hxx: 'cpp', cxx: 'cpp', h: 'c',
  'c#': 'csharp', cs: 'csharp',
  patch: 'diff', golang: 'go', gql: 'graphql', toml: 'ini', jsp: 'java',
  jsonc: 'json', kt: 'kotlin', kts: 'kotlin', pluto: 'lua',
  mk: 'makefile', mak: 'makefile', make: 'makefile',
  md: 'markdown', mkdown: 'markdown', mkd: 'markdown',
  mm: 'objectivec', objc: 'objectivec', 'obj-c': 'objectivec', 'obj-c++': 'objectivec', 'objective-c++': 'objectivec',
  pl: 'perl', pm: 'perl',
  text: 'plaintext', txt: 'plaintext',
  rb: 'ruby', gemspec: 'ruby', podspec: 'ruby', thor: 'ruby', irb: 'ruby',
  rs: 'rust', console: 'shell', shellsession: 'shell', vb: 'vbnet',
  html: 'xml', xhtml: 'xml', rss: 'xml', atom: 'xml', xjb: 'xml', xsd: 'xml', xsl: 'xml', plist: 'xml', wsf: 'xml', svg: 'xml',
  yml: 'yaml'
}

/** Shared lowlight instance, intentionally created without grammars. */
export const codeBlockLowlight = createLowlight()

/**
 * Resolves a fence label or dropdown alias to the canonical grammar name, or
 * `''` when the label is unknown/empty.
 */
export function resolveCodeBlockLanguage(label: string): string {
  const normalized = label.trim().toLowerCase()
  if (!normalized) return ''
  if (codeBlockLanguageNames.includes(normalized)) return normalized
  return FENCE_ALIASES[normalized] ?? ''
}

// In-flight registrations are shared so several blocks with the same language
// never load the same grammar chunk twice.
const pendingRegistrations = new Map<string, Promise<void>>()

/**
 * Registers the grammar for a code-fence language on first use. Unknown labels
 * are a no-op: the highlight plugin then falls back to auto-detection.
 */
export async function ensureCodeBlockLanguage(label: string): Promise<void> {
  const normalized = label.trim().toLowerCase()
  if (!normalized) return
  const canonical = FENCE_ALIASES[normalized] ?? normalized
  if (canonical === 'plaintext') return
  if (codeBlockLowlight.listLanguages().includes(canonical)) return

  const pending = pendingRegistrations.get(canonical)
  if (pending) return pending

  const loading = (async () => {
    const loader = grammarModules[`${GRAMMAR_PATH_PREFIX}${canonical}.js`]
    if (!loader) return
    const module = await loader()
    codeBlockLowlight.register(canonical, module.default)
  })().finally(() => {
    pendingRegistrations.delete(canonical)
  })
  pendingRegistrations.set(canonical, loading)
  return loading
}
