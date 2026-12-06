import { createApp, defineComponent, h, nextTick } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'

const hoisted = vi.hoisted(() => ({
  readImageDataUrl: vi.fn(async (path: string) => {
    const mime = path.endsWith('.svg') ? 'image/svg+xml' : 'image/png'
    return `data:${mime};base64,${btoa(path)}`
  }),
  readPdfDataUrl: vi.fn(async (path: string) => `data:application/pdf;base64,${btoa(path)}`),
  renderPandocPreviewHtml: vi.fn(async (path: string) => `<html><body><main>${path}</main></body></html>`),
  renderSpreadsheetPreviewHtml: vi.fn(async (path: string) => `<html><body><section>${path}</section></body></html>`)
}))

const previewIframeCsp =
  "default-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src 'self' data:; media-src data:"

vi.mock('../../../shared/api/workspaceApi', () => ({
  readImageDataUrl: hoisted.readImageDataUrl,
  readPdfDataUrl: hoisted.readPdfDataUrl,
  renderPandocPreviewHtml: hoisted.renderPandocPreviewHtml,
  renderSpreadsheetPreviewHtml: hoisted.renderSpreadsheetPreviewHtml
}))

import FileInspectorPaneSurface from './FileInspectorPaneSurface.vue'

function mountInspector(path = '/vault/assets/report.bin') {
  const root = document.createElement('div')
  document.body.appendChild(root)

  const openExternally = vi.fn(async () => {})

  const app = createApp(defineComponent({
    setup() {
      return () => h(FileInspectorPaneSurface, {
        path,
        openExternally
      })
    }
  }))

  app.mount(root)
  return { app, root, openExternally }
}

async function flushUi() {
  await nextTick()
  await Promise.resolve()
  await nextTick()
}

describe('FileInspectorPaneSurface', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    document.documentElement.classList.remove('dark')
    delete document.documentElement.dataset.theme
    delete document.documentElement.dataset.colorScheme
    document.documentElement.style.removeProperty('--editor-body-text')
    document.documentElement.style.removeProperty('--editor-link')
    document.documentElement.style.removeProperty('--editor-code-bg')
    hoisted.readImageDataUrl.mockClear()
    hoisted.readPdfDataUrl.mockClear()
    hoisted.renderPandocPreviewHtml.mockClear()
    hoisted.renderSpreadsheetPreviewHtml.mockClear()
  })

  it('keeps file details out of the inspector surface and focuses on actions plus preview', async () => {
    const mounted = mountInspector()
    await flushUi()

    expect(mounted.root.textContent).toContain('Open natively')
    expect(mounted.root.textContent).toContain('Preview unavailable')
    expect(mounted.root.textContent).toContain('BIN')
    expect(mounted.root.textContent).not.toContain('report.bin')
    expect(mounted.root.textContent).not.toContain('Favorite')
    expect(mounted.root.textContent).not.toContain('Document')
    expect(mounted.root.textContent).not.toContain('Behavior')

    mounted.root.querySelector<HTMLButtonElement>('button')?.click()
    await nextTick()

    expect(mounted.openExternally).toHaveBeenCalledOnce()
    expect(mounted.root.querySelector('iframe')).toBeNull()

    mounted.app.unmount()
  })

  it('renders pdf files in the native browser viewer', async () => {
    const mounted = mountInspector('/vault/assets/report.pdf')
    await flushUi()

    const iframe = mounted.root.querySelector<HTMLIFrameElement>('iframe')
    expect(iframe).toBeTruthy()
    expect(iframe?.getAttribute('src')).toBe(
      `data:application/pdf;base64,${btoa('/vault/assets/report.pdf')}`
    )
    expect(hoisted.readPdfDataUrl).toHaveBeenCalledWith('/vault/assets/report.pdf')

    mounted.app.unmount()
  })

  it('renders image files in the native browser viewer', async () => {
    const mounted = mountInspector('/vault/assets/photo.png')
    await flushUi()

    const image = mounted.root.querySelector<HTMLImageElement>('img')
    expect(image).toBeTruthy()
    expect(image?.getAttribute('src')).toBe(`data:image/png;base64,${btoa('/vault/assets/photo.png')}`)
    expect(image?.getAttribute('alt')).toBe('Preview for photo.png')
    expect(hoisted.readImageDataUrl).toHaveBeenCalledWith('/vault/assets/photo.png')

    mounted.app.unmount()
  })

  it('renders svg files in the native browser viewer', async () => {
    const mounted = mountInspector('/vault/assets/logo.svg')
    await flushUi()

    const image = mounted.root.querySelector<HTMLImageElement>('img')
    expect(image).toBeTruthy()
    expect(image?.getAttribute('src')).toBe(`data:image/svg+xml;base64,${btoa('/vault/assets/logo.svg')}`)
    expect(hoisted.readImageDataUrl).toHaveBeenCalledWith('/vault/assets/logo.svg')

    mounted.app.unmount()
  })

  it('renders pandoc-supported files as html previews', async () => {
    document.documentElement.classList.add('dark')
    document.documentElement.dataset.theme = 'tokyo-night'
    document.documentElement.dataset.colorScheme = 'dark'
    document.documentElement.style.setProperty('--editor-body-text', 'rgb(208, 215, 222)')
    document.documentElement.style.setProperty('--editor-link', 'rgb(125, 207, 255)')
    document.documentElement.style.setProperty('--editor-code-bg', 'rgb(34, 37, 56)')

    const mounted = mountInspector('/vault/assets/report.docx')
    await flushUi()

    const iframe = mounted.root.querySelector<HTMLIFrameElement>('iframe')
    expect(iframe).toBeTruthy()
    expect(iframe?.getAttribute('src')).toBeNull()
    expect(iframe?.getAttribute('srcdoc')).toContain('<main>/vault/assets/report.docx</main>')
    expect(iframe?.getAttribute('srcdoc')).toContain('color-scheme: dark')
    expect(iframe?.getAttribute('srcdoc')).toContain('--pandoc-scale: 1;')
    expect(iframe?.getAttribute('srcdoc')).toContain('--editor-link: rgb(125, 207, 255);')
    expect(iframe?.getAttribute('srcdoc')).toContain('--editor-code-bg: rgb(34, 37, 56);')
    expect(iframe?.getAttribute('srcdoc')).toContain('font-size: calc(var(--editor-font-size-base, 1rem) * var(--editor-zoom, 1) * var(--pandoc-scale, 1));')
    expect(iframe?.getAttribute('srcdoc')).toContain('width: 800px;')
    expect(iframe?.getAttribute('srcdoc')).toContain('box-sizing: border-box;')
    expect(iframe?.getAttribute('srcdoc')).toContain('background: #ffffff;')
    expect(iframe?.getAttribute('srcdoc')).toContain('box-shadow:')
    expect(iframe?.getAttribute('srcdoc')).toContain('padding: 0.5rem 1.25rem 2rem;')
    expect(iframe?.getAttribute('srcdoc')).toContain('padding: 3rem 4rem;')
    expect(iframe?.getAttribute('srcdoc')).toContain('min-height: calc(100vh - 2.5rem);')
    // neutralize pandoc's own template styles (body max-width/padding) so the page stays centered
    expect(iframe?.getAttribute('srcdoc')).toContain('max-width: none;')
    expect(iframe?.getAttribute('srcdoc')).toContain('scrollbar-gutter: stable both-edges;')
    // docx page breaks render as separate sheets stacked with a gap
    expect(iframe?.getAttribute('srcdoc')).toContain('flex-direction: column;')
    expect(iframe?.getAttribute('srcdoc')).toContain('gap: 1.5rem;')
    // in-iframe paginator is injected so docx page size splits the preview into sheets
    expect(iframe?.getAttribute('srcdoc')).toContain('paginatePandocPreview')
    expect(iframe?.getAttribute('srcdoc')).toContain('data-page-h')
    expect(iframe?.getAttribute('srcdoc')).toContain('overflow-wrap: break-word;')
    expect(iframe?.getAttribute('srcdoc')).not.toContain('white-space: pre-wrap')
    expect(iframe?.getAttribute('srcdoc')).not.toContain('white-space: break-spaces')
    expect(iframe?.getAttribute('srcdoc')).toContain('list-style: disc;')
    expect(iframe?.getAttribute('srcdoc')).toContain('border-left: 0;')
    expect(iframe?.getAttribute('srcdoc')).toContain('event.metaKey || event.ctrlKey')
    expect(iframe?.getAttribute('csp')).toBe(previewIframeCsp)
    expect(iframe?.getAttribute('sandbox')).toBe('allow-scripts')
    expect(hoisted.renderPandocPreviewHtml).toHaveBeenCalledWith('/vault/assets/report.docx')
    expect(hoisted.renderSpreadsheetPreviewHtml).not.toHaveBeenCalled()

    mounted.app.unmount()
  })

  it('renders spreadsheet files with automatic sheet tabs', async () => {
    const mounted = mountInspector('/vault/assets/report.xlsx')
    await flushUi()

    const iframe = mounted.root.querySelector<HTMLIFrameElement>('iframe')
    expect(iframe).toBeTruthy()
    expect(iframe?.getAttribute('src')).toBeNull()
    expect(iframe?.getAttribute('srcdoc')).toContain('<section>/vault/assets/report.xlsx</section>')
    expect(iframe?.getAttribute('csp')).toBe(previewIframeCsp)
    expect(hoisted.renderSpreadsheetPreviewHtml).toHaveBeenCalledWith('/vault/assets/report.xlsx')
    expect(hoisted.renderPandocPreviewHtml).not.toHaveBeenCalled()

    mounted.app.unmount()
  })

  it('renders ods files with the spreadsheet preview pipeline', async () => {
    const mounted = mountInspector('/vault/assets/report.ods')
    await flushUi()

    const iframe = mounted.root.querySelector<HTMLIFrameElement>('iframe')
    expect(iframe).toBeTruthy()
    expect(iframe?.getAttribute('src')).toBeNull()
    expect(iframe?.getAttribute('srcdoc')).toContain('<section>/vault/assets/report.ods</section>')
    expect(iframe?.getAttribute('csp')).toBe(previewIframeCsp)
    expect(hoisted.renderSpreadsheetPreviewHtml).toHaveBeenCalledWith('/vault/assets/report.ods')
    expect(hoisted.renderPandocPreviewHtml).not.toHaveBeenCalled()

    mounted.app.unmount()
  })
})
