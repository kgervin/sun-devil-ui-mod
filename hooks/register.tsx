import { atom, read, update } from 'claude-code'
import type { Register, ThemeSetArgs, ThemeMessageRule } from 'claude-code'

import type { Recent, Task } from '../types'
import { makeColors } from './make-colors.js'
import { registerIsscCards } from './issc-cards'

// ASU EdPlus Deck Design System tokens
const MAROON = '#8c1d40' // asu-maroon
const MAROON_DARK = '#6c102d' // asu-maroon-dark
const GOLD = '#ffc627' // asu-gold
const NIGHT = '#0f0f0f' // ink-900
const CARD = '#191919' // ink-800
const TEXT = '#ffffff' // white
const GREEN = '#78be20' // asu-green / status-on-track
const BLUE = '#00a3e0' // asu-blue
const ORANGE = '#ff7f32' // asu-orange
const PINK = '#e74973' // asu-pink
const PANE = 'sun-devil-today'
const RECENT_PANE = 'sun-devil-recent'
const RECENT_KEY = 'recent' // $.store key: sessions seen, newest first
const KEEP = 20 // sessions kept in the store
const SHOW = 4 // cards shown

const { theme } = makeColors({
  label: 'Sun Devil',
  roles: { accent: GOLD, danger: PINK, success: GREEN, warning: ORANGE, pro: BLUE },
  dark: {
    gray: {
      anchors: {
        'surface-0': NIGHT,
        'surface-1': '#141414',
        'surface-2': CARD,
        'surface-3': '#1f1f1f',
        'text-primary': TEXT,
        'text-secondary': '#cfcfcf',
        'text-muted': '#a8a8a8',
      },
    },
  },
  light: {
    gray: {
      anchors: {
        'surface-0': '#ffffff',
        'surface-1': '#ffffff',
        'surface-2': '#ffffff',
        'text-primary': '#000000',
        'text-secondary': '#444444',
        'text-muted': '#6f6f6f',
      },
    },
  },
})

const bubble: ThemeMessageRule = { radius: 0, paddingX: 20, paddingY: 14 } // hard corners

const LOOK: ThemeSetArgs = {
  colors: theme,
  style: {
    Text: { fontFamily: ['sans'] }, // Neue Haas is licensed; neo-grotesque fallback
    Heading: { fontWeight: 'bold', letterSpacing: -0.5 },
    UserMessage: {
      ...bubble,
      backgroundColor: MAROON,
      color: TEXT,
      borderColor: MAROON_DARK,
      borderWidth: 1,
    },
    AssistantMessage: {
      ...bubble,
      backgroundColor: CARD,
      color: TEXT,
      borderColor: '#444444',
      borderWidth: 1,
    },
    ToolUse: { color: GOLD },
  },
}

const seed: Task[] = [
  { id: 'essay', label: 'Finish essay outline', isDone: true },
  { id: 'calc', label: 'Review Calc II notes', isDone: false },
  { id: 'cover', label: 'Send cover letter draft', isDone: false },
]
const tasks = atom({ plugin: 'sun-devil', key: 'tasks' } as const, seed, { shape: 'tasks-1' })
const recent = atom({ plugin: 'sun-devil', key: 'recent' } as const, [] as Recent[], {
  shape: 'recent-1',
})

const isRecent = (x: unknown): x is Recent =>
  typeof x === 'object' &&
  x !== null &&
  typeof (x as Recent).id === 'string' &&
  typeof (x as Recent).title === 'string' &&
  typeof (x as Recent).cwd === 'string' &&
  typeof (x as Recent).at === 'number'

const loadRecent = async (get: (key: string) => Promise<unknown>): Promise<Recent[]> => {
  const raw = await get(RECENT_KEY)

  return Array.isArray(raw) ? raw.filter(isRecent) : []
}

const folderName = (cwd: string) => cwd.split('/').filter(Boolean).pop() ?? 'home'

const shorten = (text: string, max = 60) => {
  const line = text.replace(/\s+/g, ' ').trim()

  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

const ago = (then: number, now: number) => {
  const mins = Math.max(0, Math.round((now - then) / 60000))

  if (mins < 1) return 'Edited just now'
  if (mins < 60) return `Edited ${mins} min ago`
  const hours = Math.round(mins / 60)

  if (hours < 24) return `Edited ${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.round(hours / 24)

  if (days === 1) return 'Edited yesterday'
  if (days < 7) return `Edited ${days} days ago`
  const weeks = Math.round(days / 7)

  return weeks === 1 ? 'Edited last week' : `Edited ${weeks} weeks ago`
}

export const register: Register = on => {
  registerIsscCards(on)

  on('session.start', async ($, e, next) => {
    try {
      await $.theme.set(LOOK)
    } catch (error) {
      $.ui.log(String(error))
      await $.theme.set({ colors: theme })
    }
    await $.command.register({ name: 'today', description: 'Open the Today side panel' })
    await $.command.register({
      name: 'recent',
      description: 'Open Pick up where you left off',
    })
    $.ui.toast('Sun Devil theme on')

    const result = await next(e)

    const here = await $.session.id()
    const others = (await loadRecent(key => $.store.get(key))).filter(r => r.id !== here)

    await update($, recent, () => others)
    if (others.length > 0) {
      await $.ui.open({ id: RECENT_PANE, title: 'Pick up where you left off' })
    }

    return result
  })

  on('command.run', { command: 'recent' }, async $ => {
    await $.ui.open({ id: RECENT_PANE, title: 'Pick up where you left off' })

    return { text: 'Pick up where you left off opened.' }
  })

  // Record this session: its first prompt is its title, each prompt its last activity.
  on('prompt.submit', async ($, e, next) => {
    const text = e.text.trim()

    if (e.command === undefined && e.isMeta !== true && text !== '') {
      const id = await $.session.id()
      const cwd = await $.session.cwd()
      const at = await $.clock.now()
      const list = await loadRecent(key => $.store.get(key))
      const prior = list.find(r => r.id === id)
      const entry: Recent = { id, cwd, at, title: prior?.title ?? shorten(text) }

      await $.store.set(RECENT_KEY, [entry, ...list.filter(r => r.id !== id)].slice(0, KEEP))
    }

    return next(e)
  })

  on('command.run', { command: 'today' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Today' })

    return { text: 'Today panel opened.' }
  })

  on('turn.complete', ($, e, next) => {
    $.ui.toast('Done. Ask anything, Sun Devil.')

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) {
      return next(e)
    }
    const { Box, Text } = $.ui.resolve(e)
    const model = await $.session.model()
    const time = new Date(await $.clock.now()).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    })

    return (
      <Box backgroundColor={MAROON} paddingX={2} justifyContent="space-between">
        <Box>
          <Text color={GOLD} bold>
            SUN DEVIL MODE{'   '}
          </Text>
          <Text color={TEXT}>{model}</Text>
        </Box>
        <Text color={TEXT}>{time} · Tempe</Text>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: RECENT_PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const list = (await read($, recent)).slice(0, SHOW)
    const now = await $.clock.now()

    if (list.length === 0) {
      return (
        <Box flexDirection="column" gap={1}>
          <Text color={GOLD} bold>
            PICK UP WHERE YOU LEFT OFF
          </Text>
          <Text dimColor>No earlier sessions yet. They show here once you've worked in one.</Text>
        </Box>
      )
    }

    return (
      <Box flexDirection="column" gap={1}>
        <Text color={GOLD} bold>
          PICK UP WHERE YOU LEFT OFF
        </Text>
        {list.map(r => (
          <Box
            key={r.id}
            flexDirection="column"
            backgroundColor={CARD}
            borderStyle="round"
            borderColor={MAROON}
            paddingX={1}
          >
            <Text color={GOLD} bold>
              {folderName(r.cwd).toUpperCase()}
            </Text>
            <Text color={TEXT} bold>
              {r.title}
            </Text>
            <Text dimColor>{ago(r.at, now)}</Text>
            <Button
              key={`resume-${r.id}`}
              label="Copy resume command"
              onPress={async press => {
                const copied = await $.ui.copy({
                  text: `claude --resume ${r.id}`,
                  surface: press.surface,
                })

                $.ui.toast(
                  copied.isCopied
                    ? 'Resume command copied. Paste it in a terminal.'
                    : `Run: claude --resume ${r.id}`,
                )
              }}
            />
          </Box>
        ))}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const list = await read($, tasks)
    const done = list.filter(t => t.isDone).length
    const pct = list.length === 0 ? 0 : Math.round((done / list.length) * 100)

    return (
      <Box flexDirection="column" gap={1}>
        <Text color={GOLD} bold>
          TODAY
        </Text>
        {list.map(t => (
          <Box key={t.id} justifyContent="space-between" backgroundColor={CARD} paddingX={1}>
            <Button
              label={t.label}
              onPress={() =>
                update($, tasks, all =>
                  all.map(x => (x.id === t.id ? { ...x, isDone: !x.isDone } : x)),
                )
              }
            />
            <Text color={t.isDone ? GREEN : GOLD} bold>
              {t.isDone ? 'Complete' : 'To do'}
            </Text>
          </Box>
        ))}
        <Box justifyContent="space-between">
          <Text dimColor>Today's progress</Text>
          <Text color={GOLD} bold>
            {done} of {list.length}
          </Text>
        </Box>
        <Box backgroundColor="#444444" width="100%">
          <Box backgroundColor={GOLD} width={`${pct}%`}>
            <Text> </Text>
          </Box>
        </Box>
      </Box>
    )
  })
}
