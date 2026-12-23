import { describe, expect, it, vi } from 'vitest'
import { basicSetup } from 'codemirror'
import { EditorState } from '@codemirror/state'
import * as viewModule from '@codemirror/view'
import { getDrawSelectionConfig } from '@codemirror/view'
import { resolveSourceCursorExtensions } from './sourceEditorCursor'

describe('resolveSourceCursorExtensions', () => {
  it('keeps the native caret for the bar style and unknown values', () => {
    expect(resolveSourceCursorExtensions(viewModule, 'bar', true)).toEqual([])
    expect(resolveSourceCursorExtensions(viewModule, undefined, undefined)).toEqual([])
  })

  it('draws a themed cursor for block and underline styles', () => {
    expect(resolveSourceCursorExtensions(viewModule, 'block', true).length).toBeGreaterThan(0)
    expect(resolveSourceCursorExtensions(viewModule, 'underline', true).length).toBeGreaterThan(0)
  })

  it('uses an exact 4 px width for the thick bar', () => {
    const theme = vi.spyOn(viewModule.EditorView, 'theme')
    resolveSourceCursorExtensions(viewModule, 'thick-bar', false)
    expect(theme).toHaveBeenLastCalledWith(expect.objectContaining({
      '.cm-cursor': expect.objectContaining({ width: '4px', borderLeft: 'none' })
    }))
    theme.mockRestore()
  })

  it('slows the blink cycle to 2.4s while blinking is enabled', () => {
    const state = EditorState.create({
      extensions: [basicSetup, ...resolveSourceCursorExtensions(viewModule, 'block', true)]
    })
    expect(getDrawSelectionConfig(state).cursorBlinkRate).toBe(2400)
  })

  it('disables blinking without registering a second cursor layer', () => {
    const state = EditorState.create({
      extensions: [basicSetup, ...resolveSourceCursorExtensions(viewModule, 'block', false)]
    })
    expect(getDrawSelectionConfig(state).cursorBlinkRate).toBe(0)
  })
})
