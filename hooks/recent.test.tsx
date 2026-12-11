import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'sun-devil',
  component: 'Pane',
  requestId: 'sun-devil-recent',
  props: {
    title: 'Pick up where you left off',
    isFocused: false,
    bodyColumns: 40,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

const HOUR = 60 * 60 * 1000
const NOW = Date.UTC(2026, 11, 10, 22, 30)

test('earlier sessions show as cards, not this one', async ($, on) => {
  const stored = [
    { id: 'here', title: 'This session', cwd: '/x/now', at: NOW },
    { id: 'old', title: 'ASU 101 essay outline', cwd: '/Users/me/writing', at: NOW - 2 * HOUR },
  ]

  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'theme' } }))
  on('session.id', () => ({ value: 'here' }))
  on('clock.now', () => ({ value: NOW }))
  on('store.get', () => ({ value: stored }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })

    expect((await ui.find({ type: 'Text', text: /ASU 101/ }))?.text).toBe('ASU 101 essay outline')
    expect((await ui.find({ type: 'Text', text: /WRITING/ }))?.text).toBe('WRITING')
    expect((await ui.find({ type: 'Text', text: /Edited/ }))?.text).toBe('Edited 2 hours ago')
    expect(await ui.find({ type: 'Text', text: /This session/ })).toBeUndefined()
    await ui.unmount()
  }
})

test('with nothing stored the panel says so', async ($, on) => {
  on('clock.now', () => ({ value: NOW }))

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  expect((await ui.find({ type: 'Text', text: /No earlier/ }))?.text).toMatch(/No earlier sessions/)
  await ui.unmount()
})
