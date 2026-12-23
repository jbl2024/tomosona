import { createApp, defineComponent, h, nextTick } from 'vue'
import { afterEach, describe, expect, it } from 'vitest'
import WorkspaceLaunchpad from './WorkspaceLaunchpad.vue'

function mountLaunchpad(noWorkspace = false) {
  const opened: string[] = []
  const root = document.createElement('div')
  document.body.appendChild(root)

  const app = createApp(defineComponent({
    setup() {
      return () => h(WorkspaceLaunchpad, {
        mode: noWorkspace ? 'no-workspace' : 'workspace-launchpad',
        onOpenRecentNote: (path: string) => opened.push(path),
        workspaceLabel: 'vault',
        recentWorkspaces: [],
        recentViewedNotes: [{
          path: '/vault/viewed.md',
          title: 'Viewed note',
          relativePath: 'viewed.md',
          recencyLabel: 'opened 2 hours ago'
        }],
        recentUpdatedNotes: [{
          path: '/vault/updated.md',
          title: 'Updated note',
          relativePath: 'updated.md',
          recencyLabel: 'updated 1 hour ago'
        }],
        showWizardAction: noWorkspace
      })
    }
  }))

  app.mount(root)
  return { app, root, opened }
}

describe('WorkspaceLaunchpad', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('limits the first launch to opening or creating a workspace', () => {
    const mounted = mountLaunchpad(true)
    expect(Array.from(mounted.root.querySelectorAll('button'), (button) => button.textContent?.trim()))
      .toEqual(['Open folder', 'Create workspace'])
    mounted.app.unmount()
  })

  it('defaults to viewed notes and switches to updated notes', async () => {
    const mounted = mountLaunchpad()
    await nextTick()

    expect(mounted.root.textContent).toContain('Continue writing')
    mounted.root.querySelector<HTMLButtonElement>('.resume')?.click()
    expect(mounted.opened).toEqual(['/vault/viewed.md'])
    expect(mounted.root.textContent?.match(/Viewed note/g)).toHaveLength(1)
    expect(mounted.root.textContent).not.toContain('Updated note')

    mounted.root.querySelector<HTMLButtonElement>('[data-launchpad-tab="updated"]')?.click()
    await nextTick()

    expect(mounted.root.textContent).toContain('Updated note')
    expect(mounted.root.textContent).not.toContain('Viewed note')

    mounted.app.unmount()
  })

  it('labels the recents surface as files', async () => {
    const mounted = mountLaunchpad()
    await nextTick()

    expect(mounted.root.textContent).toContain('Recent files')
    expect(mounted.root.querySelector('[role="tablist"]')?.getAttribute('aria-label')).toBe('Recent file lists')

    mounted.app.unmount()
  })
})
