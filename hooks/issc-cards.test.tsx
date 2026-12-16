import { expect, test } from 'claude-code/testing'

const travel = {
  bottom_line: 'Fix 2 things before your trip to Kenya.',
  summary: 'Checked against your return date.',
  data: {
    trip: { depart: '2026-12-18', return: '2027-01-08', destination_country: 'Kenya' },
    checks: [
      { item: 'F-1 visa stamp', ok: true, detail: 'Valid until Jan 30, 2027.' },
      { item: 'I-20 travel signature', ok: false, detail: 'Expired Dec 5, 2026.' },
    ],
    carry_these: ['Valid passport', 'Valid F-1 visa'],
  },
  next_steps: ['Submit the Travel I-20 Request today.'],
  private_data_used: { facts: ['Your registered trips'] },
  source: 'https://studyinthestates.dhs.gov/',
}

const row = (tool: string, output: unknown) =>
  ({
    plugin: 'sun-devil',
    component: 'ToolUse',
    props: { tool_use_id: 't1', tool, input: {}, isRunning: false, isErrored: false, isInterrupted: false, output },
  }) as const

test('a plan_travel answer draws as table cards', async $ => {
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...row('mcp__issc-connect__plan_travel', JSON.stringify(travel)), surface })

    expect((await ui.find({ type: 'Text', text: /TRAVEL CHECK/ }))?.text).toMatch(/TRAVEL CHECK/)
    expect((await ui.find({ type: 'Text', text: /^CHECKS$/ }))?.text).toBe('CHECKS')
    expect((await ui.find({ type: 'Text', text: /1 to fix, 1 fine/ }))?.text).toBe('1 to fix, 1 fine')
    expect((await ui.find({ type: 'Text', text: /Expired Dec 5/ }))?.text).toMatch(/Expired/)
    expect((await ui.find({ type: 'Text', text: /CARRY THESE/ }))?.text).toMatch(/CARRY THESE/)
    expect((await ui.find({ type: 'Text', text: /Kenya ·/ }))?.text).toMatch(/2026-12-18/)
    await ui.unmount()
  }
})

test('other tools keep their plain row', async $ => {
  const ui = await $.ui.mount({ ...row('Bash', 'ok'), surface: 'desktop' })

  expect(await ui.find({ type: 'Text', text: /CHECKS/ })).toBeUndefined()
  await ui.unmount()
})

test('a folded group with an ISSC call opens, others stay folded', async ($, on) => {
  let expanded: boolean | undefined
  on('ui.render', { component: 'ToolGroup' }, (_, e, next) => {
    expanded = e.props.isExpanded
    return next(e)
  })
  for (const [tool, want] of [['mcp__issc-connect__plan_travel', true], ['Bash', false]] as const) {
    const ui = await $.ui.mount({
      plugin: 'sun-devil',
      component: 'ToolGroup',
      surface: 'desktop',
      props: {
        calls: [{ tool_use_id: 't1', tool, input: {}, isRunning: false, isErrored: false, isInterrupted: false }],
        isActive: false,
        isExpanded: false,
      },
    })
    expect(expanded).toBe(want)
    await ui.unmount()
  }
})
