import { ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../../shared/api/indexApi', () => ({
  readPropertyKeys: vi.fn().mockResolvedValue([]),
  readPropertyValueSuggestions: vi.fn().mockResolvedValue([]),
}))

import { useFrontmatterProperties } from './useFrontmatterProperties'

function makeOptions(path = 'note.md') {
  return {
    currentPath: ref(path),
    getCurrentTitle: () => 'Note',
    getCurrentBodyMarkdown: () => 'body',
    loadPropertyTypeSchema: vi.fn().mockResolvedValue({}),
    savePropertyTypeSchema: vi.fn().mockResolvedValue(undefined),
    onDirty: vi.fn(),
    emitProperties: vi.fn(),
  }
}

describe('useFrontmatterProperties', () => {
  it('parses and stores frontmatter for the active path', () => {
    const options = makeOptions('a.md')
    const state = useFrontmatterProperties(options)

    state.parseAndStoreFrontmatter('a.md', '---\ntitle: Hello\ntags: [x, y]\n---\nbody')

    expect(state.activeFrontmatter.value).not.toBeNull()
    expect(state.activeFields.value.length).toBe(2)
    expect(state.activeFields.value[0].key).toBe('title')
    expect(state.activeFields.value[0].value).toBe('Hello')
    expect(state.activeRawYaml.value).toContain('title: Hello')
    expect(state.canUseStructuredProperties.value).toBe(true)
  })

  it('exposes parse errors and blocks structured mode', () => {
    const options = makeOptions('bad.md')
    const state = useFrontmatterProperties(options)

    state.parseAndStoreFrontmatter('bad.md', '---\n: invalid\n---\nbody')

    expect(state.activeParseErrors.value.length).toBeGreaterThan(0)
    expect(state.canUseStructuredProperties.value).toBe(false)
  })

  it('returns null frontmatter when no path is active', () => {
    const options = makeOptions('')
    const state = useFrontmatterProperties(options)

    expect(state.activeFrontmatter.value).toBeNull()
    expect(state.activeFields.value).toEqual([])
    expect(state.activeRawYaml.value).toBe('')
  })

  it('moves path-scoped state on rename', () => {
    const options = makeOptions('old.md')
    const state = useFrontmatterProperties(options)

    state.parseAndStoreFrontmatter('old.md', '---\nkey: value\n---\nbody')
    expect(state.frontmatterByPath.value['old.md']).toBeDefined()

    options.currentPath.value = 'new.md'
    state.movePathState('old.md', 'new.md')

    expect(state.frontmatterByPath.value['old.md']).toBeUndefined()
    expect(state.frontmatterByPath.value['new.md']).toBeDefined()
    expect(state.activeFrontmatter.value).not.toBeNull()
  })

  it('adds and removes property fields', () => {
    const options = makeOptions('note.md')
    const state = useFrontmatterProperties(options)

    state.parseAndStoreFrontmatter('note.md', '---\nexisting: 1\n---\nbody')
    expect(state.activeFields.value.length).toBe(1)

    state.addPropertyField('newKey')
    expect(state.activeFields.value.length).toBe(2)
    const newIndex = state.activeFields.value.findIndex((f) => f.key === 'newKey')
    expect(newIndex).toBeGreaterThanOrEqual(0)

    state.removePropertyField(newIndex)
    expect(state.activeFields.value.length).toBe(1)
    expect(state.activeFields.value.some((f) => f.key === 'newKey')).toBe(false)
  })

  it('emits properties with parse error count', () => {
    const options = makeOptions('note.md')
    const state = useFrontmatterProperties(options)

    state.parseAndStoreFrontmatter('note.md', '---\ntitle: Test\n---\nbody')
    expect(options.emitProperties).toHaveBeenCalledWith(
      expect.objectContaining({
        path: 'note.md',
        parseErrorCount: 0,
        items: expect.arrayContaining([
          expect.objectContaining({ key: 'title', value: 'Test' }),
        ]),
      })
    )
  })

  it('toggles properties visibility for the active path', () => {
    const options = makeOptions('note.md')
    const state = useFrontmatterProperties(options)

    expect(state.propertiesExpanded('note.md')).toBe(false)
    state.togglePropertiesVisibility()
    expect(state.propertiesExpanded('note.md')).toBe(true)
    state.togglePropertiesVisibility()
    expect(state.propertiesExpanded('note.md')).toBe(false)
  })

  it('serializes edited property values back into raw YAML', () => {
    const options = makeOptions('note.md')
    const state = useFrontmatterProperties(options)

    state.parseAndStoreFrontmatter('note.md', '---\ntitle: Old\n---\nbody')
    expect(state.activeRawYaml.value).toContain('title: Old')

    // Edit the first field's value — the raw YAML must reflect the change.
    state.onPropertyValueInput(0, 'New Title')
    expect(state.activeRawYaml.value).toContain('New Title')
    expect(state.activeRawYaml.value).not.toContain('title: Old')
    // The structured field is also updated.
    expect(state.activeFields.value[0].value).toBe('New Title')
  })
})
