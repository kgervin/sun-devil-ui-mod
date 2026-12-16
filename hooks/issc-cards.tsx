import type { Register } from 'claude-code'

// ISSC Connect answers as Sun Devil cards: one table per section
// (checks, carry these, next steps, alerts, facts from your record).
// Moved here from the issc-cards dev mod.

const GOLD = '#ffc627'
const MAROON = '#8c1d40'
const CARD = '#191919'
const TEXT = '#ffffff'
const MUTED = '#a8a8a8'
const EDGE = '#444444'
const RED = '#E5484D'
const AMBER = '#F5A524'
const GREEN = '#30A46C'
const BLUE = '#3E8EF7'

const PREFIX = 'mcp__issc-connect__'

type Sev = 'critical' | 'high' | 'medium' | 'info'
const SEV: Record<Sev, { label: string; color: string; rank: number }> = {
  critical: { label: 'CRITICAL', color: RED, rank: 0 },
  high: { label: 'HIGH', color: AMBER, rank: 1 },
  medium: { label: 'MEDIUM', color: BLUE, rank: 2 },
  info: { label: 'INFO', color: MUTED, rank: 3 },
}
const sevOf = (s: unknown): Sev => (s === 'critical' || s === 'high' || s === 'medium' ? s : 'info')

const VERDICT: Record<string, { label: string; color: string }> = {
  allowed: { label: 'ALLOWED', color: GREEN },
  allowed_with_conditions: { label: 'ALLOWED WITH CONDITIONS', color: AMBER },
  not_allowed_without_authorization: { label: 'NEEDS AUTHORIZATION', color: AMBER },
  not_allowed: { label: 'NOT ALLOWED', color: RED },
}

const TITLES: Record<string, string> = {
  issc_checkup: 'Your ISSC checkup',
  plan_travel: 'Travel check',
  is_this_allowed: 'Is this allowed?',
  check_work_eligibility: 'Work eligibility',
  check_enrollment_compliance: 'Enrollment check',
  my_opt_status: 'Your OPT status',
  start_issc_request: 'ISSC request prep',
  get_my_immigration_record: 'Your immigration record',
  my_issc_requests: 'Your ISSC requests',
}

// MCP output may be a JSON string, a content array, or an object.
const parse = (raw: unknown): any => {
  try {
    if (typeof raw === 'string') return JSON.parse(raw)
    if (Array.isArray(raw)) return parse(raw.map((c: any) => c?.text ?? '').join(''))
    if (raw && typeof raw === 'object') {
      const o = raw as any
      if (o.structuredContent) return o.structuredContent
      if (o.content) return parse(o.content)
      return o
    }
  } catch {
    return null
  }
  return null
}

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : [])

const toneOf = (d: any): string => {
  const data = d.data ?? {}
  const v = data.verdict ? VERDICT[data.verdict] : undefined
  if (v) return v.color
  const checks = arr(data.checks)
  if (checks.some(c => c && c.ok === false)) return RED
  if (data.eligible === false || data.compliant === false) return RED
  const items = arr(data.action_items)
  if (items.some(a => a?.severity === 'critical')) return RED
  if (items.some(a => a?.severity === 'high')) return AMBER
  if (checks.length || data.eligible === true || data.compliant === true) return GREEN
  return GOLD
}
const due = (n: number | null) => (n === null ? '-' : n < 0 ? 'overdue' : n === 0 ? 'today' : `${n}d`)

export const registerIsscCards = (on: Parameters<Register>[0]) => {
  const warned = new Set<string>()

  // The app folds several tool calls into one line, which hides the cards. Keep ISSC groups open.
  on('ui.render', { component: 'ToolGroup' }, ($, e, next) =>
    e.props.calls.some(c => c.tool.startsWith(PREFIX)) ? next({ ...e, props: { ...e.props, isExpanded: true } }) : next(e),
  )

  // Pop up each critical item once.
  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    if (!e.tool.startsWith(PREFIX) || ran.deny !== undefined || ran.isError) return ran
    const d = parse(ran.result ?? ran.content)
    for (const a of [...arr(d?.data?.action_items), ...arr(d?.heads_up)]) {
      if (a?.severity !== 'critical' || warned.has(String(a.id))) continue
      warned.add(String(a.id))
      $.ui.toast(`⚠ Demo: ${a.title}`, { timeoutMs: 8000 })
    }
    return ran
  })

  // Each ISSC Connect answer as a stack of cards, one table per section.
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const p = e.props
    if (!p.tool.startsWith(PREFIX) || p.isRunning || p.isErrored || p.output === undefined) return next(e)
    const d = parse(p.output)
    if (!d || typeof d !== 'object' || (!d.bottom_line && !d.clarification_needed)) return next(e)

    const { Box, Text, Link } = $.ui.resolve(e)
    const row = await next(e)
    const name = p.tool.slice(PREFIX.length)
    const data = d.data ?? {}
    const tone = toneOf(d)

    type Col = { head: string; width?: number | string; cell: (r: any, i: number) => any }
    const Table = (cols: Col[], rows: any[]) => (
      <Box flexDirection="column" marginTop={1}>
        <Box flexDirection="row" columnGap={2}>
          {cols.map(c => (
            <Box width={c.width} flexGrow={c.width ? 0 : 1} flexShrink={c.width ? 0 : 1}>
              <Text color={MUTED} bold>
                {c.head}
              </Text>
            </Box>
          ))}
        </Box>
        {rows.map((r, i) => (
          <Box flexDirection="row" columnGap={2}>
            {cols.map(c => (
              <Box width={c.width} flexGrow={c.width ? 0 : 1} flexShrink={c.width ? 0 : 1}>
                {c.cell(r, i)}
              </Box>
            ))}
          </Box>
        ))}
      </Box>
    )

    // A card from the design board: dark card, gold caps label, a colored dot for the tone.
    const Card = (dot: string, label: string, body: any, title?: string) => (
      <Box
        flexDirection="column"
        backgroundColor={CARD}
        borderStyle="round"
        borderColor={EDGE}
        paddingX={2}
        paddingY={1}
        marginTop={1}
      >
        <Text>
          <Text color={dot}>● </Text>
          <Text color={GOLD} bold>
            {label}
          </Text>
        </Text>
        {title ? (
          <Text color={TEXT} bold>
            {title}
          </Text>
        ) : null}
        {body}
      </Box>
    )

    const num = (_: any, i: number) => (
      <Text color={GOLD} bold>
        {i + 1}
      </Text>
    )
    const sevCell = (a: any) => {
      const s = SEV[sevOf(a.severity)]
      return (
        <Text color={s.color} bold>
          {s.label}
        </Text>
      )
    }
    const dueCell = (a: any) => (
      <Text color={typeof a.days_left === 'number' && a.days_left < 0 ? RED : TEXT}>
        {due(typeof a.days_left === 'number' ? a.days_left : null)}
      </Text>
    )
    const alertCols: Col[] = [
      { head: 'PRIORITY', width: 9, cell: sevCell },
      { head: 'DUE', width: 8, cell: dueCell },
      { head: 'ITEM', width: '40%', cell: a => <Text color={TEXT} bold>{a.title}</Text> },
      { head: 'WHAT TO DO', cell: a => <Text color={MUTED}>{a.action ?? ''}</Text> },
    ]

    const cards: any[] = []

    // 1. The answer
    const verdict = data.verdict ? VERDICT[data.verdict] : undefined
    const answerRows: { k: string; v: string; color?: string }[] = []
    if (verdict) answerRows.push({ k: 'Verdict', v: verdict.label, color: verdict.color })
    if (data.trip?.destination_country)
      answerRows.push({ k: 'Trip', v: `${data.trip.destination_country} · ${data.trip.depart} → ${data.trip.return}` })
    if (data.as_of) answerRows.push({ k: 'As of', v: String(data.as_of) })
    if (d.summary) answerRows.push({ k: 'Why', v: String(d.summary), color: MUTED })
    cards.push(
      Card(
        tone,
        `ISSC CONNECT · DEMO DATA · ${(TITLES[name] ?? name).toUpperCase()}`,
        answerRows.length
          ? Table(
              [
                { head: 'FIELD', width: 9, cell: r => <Text color={MUTED}>{r.k}</Text> },
                { head: 'VALUE', cell: r => <Text color={r.color ?? TEXT} bold={r.k === 'Verdict'}>{r.v}</Text> },
              ],
              answerRows,
            )
          : null,
        d.bottom_line ? String(d.bottom_line) : undefined,
      ),
    )

    // 2. Checks, failures first
    const checks = arr(data.checks)
    if (checks.length) {
      const bad = checks.filter(c => c?.ok === false)
      const good = checks.filter(c => c?.ok !== false)
      cards.push(
        Card(
          bad.length ? RED : GREEN,
          'CHECKS',
          Table(
            [
              { head: '', width: 2, cell: c => <Text color={c.ok ? GREEN : RED} bold>{c.ok ? '✓' : '✗'}</Text> },
              { head: 'ITEM', width: '30%', cell: c => <Text color={TEXT} bold>{c.item}</Text> },
              { head: 'DETAIL', cell: c => <Text color={c.ok ? MUTED : TEXT}>{c.detail}</Text> },
            ],
            [...bad, ...good],
          ),
          bad.length ? `${bad.length} to fix, ${good.length} fine` : `All ${good.length} fine`,
        ),
      )
    }

    // 3. Action items (checkup)
    const items = arr(data.action_items)
    if (items.length) {
      const shown = items.slice(0, 8)
      cards.push(
        Card(
          tone,
          'ACTION ITEMS',
          <Box flexDirection="column">
            {Table(alertCols, shown)}
            {items.length > shown.length ? (
              <Text color={MUTED}>+ {items.length - shown.length} more on the demo record</Text>
            ) : null}
          </Box>,
          `${items.length} on your record`,
        ),
      )
    }

    // 4. What it means for you (is_this_allowed)
    const forYou = arr(data.for_you)
    if (forYou.length) {
      cards.push(
        Card(
          MAROON,
          'WHAT THIS MEANS FOR YOU',
          Table(
            [
              { head: '#', width: 2, cell: num },
              { head: 'FROM YOUR RECORD', cell: f => <Text color={TEXT}>{String(f)}</Text> },
            ],
            forYou.slice(0, 5),
          ),
        ),
      )
    }

    // 5. What to carry (travel)
    const carry = arr(data.carry_these)
    if (carry.length) {
      cards.push(
        Card(
          BLUE,
          'CARRY THESE',
          Table(
            [
              { head: '', width: 2, cell: () => <Text color={GOLD}>☐</Text> },
              { head: 'DOCUMENT', cell: c => <Text color={TEXT}>{String(c)}</Text> },
            ],
            carry,
          ),
          `${carry.length} documents`,
        ),
      )
    }

    // 6. Needs input
    const clar = d.clarification_needed
    if (clar) {
      const q = typeof clar === 'object' ? String(clar.question ?? '') : String(clar)
      const opts = typeof clar === 'object' ? arr(clar.options).map(String) : []
      cards.push(
        Card(
          AMBER,
          'NEEDS YOUR INPUT',
          Table(
            [
              { head: 'FIELD', width: 9, cell: r => <Text color={MUTED}>{r.k}</Text> },
              { head: 'VALUE', cell: r => <Text color={TEXT} bold={r.k === 'Question'}>{r.v}</Text> },
            ],
            [{ k: 'Question', v: q }, ...(opts.length ? [{ k: 'Options', v: opts.join(' · ') }] : [])],
          ),
        ),
      )
    }

    // 7. Next steps
    const steps = arr(d.next_steps).slice(0, 4)
    if (steps.length) {
      cards.push(
        Card(
          GOLD,
          'NEXT STEPS',
          Table(
            [
              { head: '#', width: 2, cell: num },
              { head: 'STEP', cell: s => <Text color={TEXT}>{String(s)}</Text> },
            ],
            steps,
          ),
        ),
      )
    }

    // 8. Other urgent things on the record, unasked
    const alerts = arr(d.heads_up).filter(a => a?.severity === 'critical' || a?.severity === 'high').slice(0, 4)
    if (alerts.length) {
      cards.push(Card(AMBER, 'ALSO ON YOUR RECORD', Table(alertCols, alerts), "You didn't ask, but these need attention"))
    }

    // 9. Proof: private facts used
    const priv = d.private_data_used
    if (priv) {
      const facts = arr(priv.facts).map(String)
      cards.push(
        Card(
          GOLD,
          facts.length ? `🔒 FROM YOUR RECORD · ${facts.length} FACT${facts.length === 1 ? '' : 'S'}` : '🔒 PUBLIC RULES ONLY',
          facts.length
            ? Table(
                [
                  { head: '#', width: 2, cell: num },
                  { head: 'FACT USED', cell: f => <Text color={TEXT}>{f}</Text> },
                ],
                facts,
              )
            : null,
          facts.length ? "A web search or a general AI can't see these" : 'Nothing from your record was needed',
        ),
      )
    }

    return (
      <Box flexDirection="column">
        {row}
        {cards}
        <Box marginTop={1}>
          <Text color={MUTED}>
            Mock data · confirm with an ISSC advisor
            {typeof d.source === 'string' && d.source.startsWith('http') ? <Link href={d.source}> · source</Link> : null}
          </Text>
        </Box>
      </Box>
    )
  })
}
