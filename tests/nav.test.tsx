import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { NAV_KEEP, NAV_PAGES, navConfirmed, navPress, navRefused, newNav, noteSeen, spotsOf, textKey, toolKey } from '../hooks/nav'
import type { Entry, Seen } from '../hooks/nav'

const engine = (on: On) =>
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

const you = (text: string): Entry => ({ role: 'user', text, toolUses: [] })
const claude = (text: string, tools: string[] = []): Entry => ({ role: 'assistant', text, toolUses: tools.map(tool_use_id => ({ tool_use_id })) })
const SESSION = [you('first prompt'), claude('reply one'), claude('', ['t1']), you(''), claude('reply two'), you('second prompt'), claude('reply three')]
const top = { first: 0, last: 3, of: 4 }

const navOf = (session: Entry[], list: [id: string, key: string, onScreen: Seen | null, isMessage?: boolean][]) => {
  const nav = newNav()
  nav.spots = spotsOf(session)
  for (const [id, key, onScreen, isMessage = true] of list) noteSeen(nav, id, key, onScreen, isMessage)
  return nav
}

const band = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 75, scroll: { offset: 0, bodyRows: 10 }, view: {} }
const fullscreen = { columns: 80, rows: 24, isFullscreen: true }

test('message nav takes the order from the session, not from the order rows are drawn in', () => {
  const nav = navOf(SESSION, [['r3', textKey('reply three'), top], ['r1', textKey('reply one'), null], ['p2', textKey('second prompt'), null], ['p1', textKey('first prompt'), null]])
  expect(navPress(nav, 'up')).toEqual({ to: 'p2' })
})

test('message nav pages toward a message not drawn yet, and the next press lands on it', () => {
  const nav = navOf(SESSION, [['r3', textKey('reply three'), top]])
  expect(navPress(nav, 'up')).toEqual({ reveal: 'r3', block: 'end' })
  noteSeen(nav, 'r2', textKey('reply two'), top, true)
  noteSeen(nav, 'p2', textKey('second prompt'), { first: 0, last: 1, of: 2 }, true)
  expect(navPress(nav, 'up')).toEqual({ to: 'p2' })
  expect(navPress(nav, 'up')).toEqual({ to: 'r2' })
})

test('message nav steps down to the next message, paging from the bottom row while it is not drawn', () => {
  const nav = navOf(SESSION, [['r1', textKey('reply one'), top], ['t1', toolKey('t1'), { first: 0, last: 0, of: 1 }, false]])
  expect(navPress(nav, 'down')).toEqual({ reveal: 't1', block: 'start' })
  noteSeen(nav, 'r2', textKey('reply two'), null, true)
  expect(navPress(nav, 'down')).toEqual({ to: 'r2' })
})

test('message nav stops paging toward a message it cannot find', () => {
  const nav = navOf(SESSION, [['r3', textKey('reply three'), top]])
  for (let page = 0; page < NAV_PAGES; page++) expect(navPress(nav, 'up')).toEqual({ reveal: 'r3', block: 'end' })
  noteSeen(nav, 'r2', textKey('reply two'), top, true)
  noteSeen(nav, 'r1', textKey('reply one'), null, true)
  expect(navPress(nav, 'up')).toEqual({ to: 'r1' })
})

test('after a jump, rows left from the screen it jumped away from no longer count as on screen', () => {
  const nav = navOf(SESSION, [['p1', textKey('first prompt'), top], ['r1', textKey('reply one'), null], ['r2', textKey('reply two'), null]])
  expect(navPress(nav, 'down')).toEqual({ to: 'r1' })
  expect(navPress(nav, 'down')).toEqual({ to: 'r2' })
  expect(navPress(nav, 'up')).toEqual({ to: 'r1' })
})

test('message nav pages from the known row next to the target, not from a far screen edge', () => {
  const nav = navOf(SESSION, [['p1', textKey('first prompt'), top], ['r3', textKey('reply three'), { first: 0, last: 2, of: 3 }]])
  expect(navPress(nav, 'down')).toEqual({ reveal: 'p1', block: 'start' })
})

test('message nav drops a page target that turns out to be another agent\'s message', () => {
  const session = [you('first prompt'), you('Agent "refactor" finished'), claude('reply')]
  const nav = navOf(session, [['reply', textKey('reply'), top]])
  expect(navPress(nav, 'up')).toEqual({ reveal: 'reply', block: 'end' })
  noteSeen(nav, 'agent', textKey('Agent "refactor" finished'), top, false)
  noteSeen(nav, 'p1', textKey('first prompt'), null, true)
  expect(navPress(nav, 'up')).toEqual({ to: 'p1' })
})

test('after the page limit, message nav moves past the target it could not find instead of paging again', () => {
  const nav = navOf(SESSION, [['r2', textKey('reply two'), null], ['r3', textKey('reply three'), top]])
  for (let page = 0; page < NAV_PAGES; page++) expect(navPress(nav, 'up')).toEqual({ reveal: 'r3', block: 'end' })
  expect(navPress(nav, 'up')).toEqual({ to: 'r2' })
})

test('your own prompt that starts with < is a stop, while Claude Code\'s own tags are not', () => {
  const session = [you('<div>fix this</div>'), you('<command-name>/mcp</command-name>'), you('<task-notification>done</task-notification>'), claude('reply')]
  const nav = navOf(session, [['div', textKey('<div>fix this</div>'), null], ['reply', textKey('reply'), top]])
  expect(navPress(nav, 'up')).toEqual({ to: 'div' })
})

test('a prompt of your own in a dash-named tag of its own is a stop', () => {
  const session = [you('<my-widget>fix this</my-widget>'), claude('reply')]
  const nav = navOf(session, [['w', textKey('<my-widget>fix this</my-widget>'), null], ['reply', textKey('reply'), top]])
  expect(navPress(nav, 'up')).toEqual({ to: 'w' })
})

for (const tag of ['task-notification', 'command-name', 'local-command-caveat', 'local-command-stdout', 'system-reminder', 'bash-input', 'teammate-message', 'cross-session-message']) {
  test(`Claude Code's own <${tag}> entries are not stops`, () => {
    const session = [you('first prompt'), you(`<${tag}>x</${tag}>`), claude('reply')]
    const nav = navOf(session, [['p1', textKey('first prompt'), null], ['reply', textKey('reply'), top]])
    expect(navPress(nav, 'up')).toEqual({ to: 'p1' })
  })
}

test('a row prismantis draws as your prompt is a stop whatever its text starts with', () => {
  const session = [you('<system-reminder>typed by hand</system-reminder>'), claude('reply')]
  const nav = navOf(session, [['p1', textKey('<system-reminder>typed by hand</system-reminder>'), null], ['reply', textKey('reply'), top]])
  expect(navPress(nav, 'up')).toEqual({ to: 'p1' })
})

test('a jump Claude Code refuses leaves message nav where it was', () => {
  const nav = navOf(SESSION, [['p1', textKey('first prompt'), top], ['r1', textKey('reply one'), null], ['r2', textKey('reply two'), null]])
  expect(navPress(nav, 'down')).toEqual({ to: 'r1' })
  navRefused(nav, nav.presses)
  expect(navPress(nav, 'down')).toEqual({ to: 'r1' })
})

test('a refused page does not use up one of the pages', () => {
  const nav = navOf(SESSION, [['r2', textKey('reply two'), null], ['r3', textKey('reply three'), top]])
  for (let page = 0; page < NAV_PAGES; page++) {
    expect(navPress(nav, 'up')).toEqual({ reveal: 'r3', block: 'end' })
    navRefused(nav, nav.presses)
  }
  expect(navPress(nav, 'up')).toEqual({ reveal: 'r3', block: 'end' })
})

for (const order of [[0, 1], [1, 0]]) {
  test(`two quick jumps both refused (${order.join(' then ')}) leave message nav where the screen is`, () => {
    const nav = navOf(SESSION, [['p1', textKey('first prompt'), top], ['r1', textKey('reply one'), null], ['r2', textKey('reply two'), null]])
    navPress(nav, 'down')
    const first = nav.presses
    navPress(nav, 'down')
    const marks = [first, nav.presses]
    for (const at of order) navRefused(nav, marks[at]!)
    expect(navPress(nav, 'down')).toEqual({ to: 'r1' })
  })
}

test('a screen report that comes while a jump is pending outlives its refusal', () => {
  const nav = navOf(SESSION, [['p1', textKey('first prompt'), top], ['r1', textKey('reply one'), null]])
  expect(navPress(nav, 'down')).toEqual({ to: 'r1' })
  const mark = nav.presses
  noteSeen(nav, 'p1', textKey('first prompt'), { first: 2, last: 3, of: 4 }, true)
  navRefused(nav, mark)
  expect(navPress(nav, 'up')).toEqual({ to: 'p1' })
})

test('a confirmed jump stays when a later one is refused', () => {
  const nav = navOf(SESSION, [['p1', textKey('first prompt'), top], ['r1', textKey('reply one'), null], ['r2', textKey('reply two'), null]])
  navPress(nav, 'down')
  navConfirmed(nav, nav.presses)
  navPress(nav, 'down')
  navRefused(nav, nav.presses)
  expect(navPress(nav, 'down')).toEqual({ to: 'r2' })
})

test('a refusal that comes after a newer press is ignored', () => {
  const nav = navOf(SESSION, [['p1', textKey('first prompt'), top], ['r1', textKey('reply one'), null], ['r2', textKey('reply two'), null]])
  navPress(nav, 'down')
  const first = nav.presses
  expect(navPress(nav, 'down')).toEqual({ to: 'r2' })
  navRefused(nav, first)
  expect(navPress(nav, 'up')).toEqual({ to: 'r1' })
})

test('a repeated prompt seen after a jump is placed below the row the jump landed on', () => {
  const session = [you('yes'), claude('one'), you('yes'), claude('two')]
  const nav = navOf(session, [['y1', textKey('yes'), top], ['one', textKey('one'), { first: 0, last: 1, of: 2 }]])
  expect(navPress(nav, 'down')).toEqual({ to: 'one' })
  noteSeen(nav, 'y2', textKey('yes'), { first: 0, last: 1, of: 2 }, true)
  expect(navPress(nav, 'down')).toEqual({ to: 'y2' })
})

test('a repeated prompt cut at the bottom edge is placed below the rows above it', () => {
  const session = [you('yes'), claude('one'), you('yes'), claude('two')]
  const nav = navOf(session, [['one', textKey('one'), top], ['y2', textKey('yes'), { first: 0, last: 0, of: 2 }]])
  expect(navPress(nav, 'down')).toEqual({ to: 'y2' })
})

test('a repeated prompt that came in cut at the bottom edge keeps its spot once fully on screen', () => {
  const session = [you('yes'), claude('one'), you('yes'), claude('two')]
  const nav = navOf(session, [['one', textKey('one'), top]])
  noteSeen(nav, 'y2', textKey('yes'), { first: 0, last: 0, of: 2 }, true)
  noteSeen(nav, 'y2', textKey('yes'), { first: 0, last: 1, of: 2 }, true)
  expect(navPress(nav, 'down')).toEqual({ to: 'y2' })
})

test('a repeated prompt that came in cut at the top edge keeps its spot once fully on screen', () => {
  const session = [you('yes'), claude('a'), claude('b'), claude('one'), you('yes')]
  const nav = navOf(session, [['a', textKey('a'), null], ['one', textKey('one'), top]])
  noteSeen(nav, 'y1', textKey('yes'), { first: 2, last: 3, of: 4 }, true)
  noteSeen(nav, 'y1', textKey('yes'), { first: 0, last: 3, of: 4 }, true)
  expect(navPress(nav, 'down')).toEqual({ to: 'a' })
})

test('a repeated prompt placed after a jump keeps its spot after a wheel scroll', () => {
  const session = [you('yes'), claude('one'), you('yes'), claude('two')]
  const nav = navOf(session, [['y1', textKey('yes'), top], ['one', textKey('one'), { first: 0, last: 1, of: 2 }]])
  expect(navPress(nav, 'down')).toEqual({ to: 'one' })
  noteSeen(nav, 'y2', textKey('yes'), { first: 0, last: 1, of: 2 }, true)
  noteSeen(nav, 'one', textKey('one'), { first: 2, last: 3, of: 4 }, true)
  expect(navPress(nav, 'down')).toEqual({ to: 'y2' })
})

test('a copy of a repeated prompt left below the screen is never taken for the one above', () => {
  const session = [you('yes'), claude('one'), you('yes'), claude('two')]
  const nav = navOf(session, [['one', textKey('one'), null], ['y2', textKey('yes'), top], ['two', textKey('two'), top]])
  expect(navPress(nav, 'up')).toEqual({ to: 'one' })
  expect(navPress(nav, 'up')).toEqual({ reveal: 'one', block: 'end' })
})

test('message nav goes back to the start of a message whose top is scrolled off before the one above it', () => {
  const nav = navOf(SESSION, [['r3', textKey('reply three'), { first: 4, last: 9, of: 12 }]])
  expect(navPress(nav, 'up')).toEqual({ to: 'r3' })
})

test('message nav counts a message showing all but the blank row above it as at its start', () => {
  const nav = navOf(SESSION, [['r3', textKey('reply three'), { first: 1, last: 6, of: 7 }], ['p2', textKey('second prompt'), null]])
  expect(navPress(nav, 'up')).toEqual({ to: 'p2' })
})

test('a tool row at the top of the screen anchors message nav by its tool id without being a stop', () => {
  const nav = navOf(SESSION, [['r1', textKey('reply one'), null], ['t1', toolKey('t1'), { first: 2, last: 3, of: 4 }, false], ['r2', textKey('reply two'), top]])
  expect(navPress(nav, 'up')).toEqual({ to: 'r1' })
  expect(navPress(nav, 'down')).toEqual({ to: 'r2' })
})

test('a prompt sent twice is only taken once its copy is on screen, so message nav never jumps to the other one', () => {
  const session = [you('yes'), claude('one'), you('yes'), claude('two')]
  const nav = navOf(session, [['y2', textKey('yes'), null], ['two', textKey('two'), top]])
  expect(navPress(nav, 'up')).toEqual({ reveal: 'two', block: 'end' })
  noteSeen(nav, 'y2', textKey('yes'), { first: 0, last: 1, of: 2 }, true)
  expect(navPress(nav, 'up')).toEqual({ to: 'y2' })
})

test('a repeated prompt on screen is placed next to the rows around it', () => {
  const session = [you('yes'), claude('one'), claude('two'), you('yes'), claude('three')]
  const nav = navOf(session, [['y1', textKey('yes'), top], ['one', textKey('one'), top]])
  expect(navPress(nav, 'down')).toEqual({ to: 'one' })
})

test('message nav passes over notifications and other agents\' messages', () => {
  const session = [you('first prompt'), you('<task-notification>done</task-notification>'), you('Agent "refactor" finished'), claude('reply')]
  const nav = navOf(session, [['p1', textKey('first prompt'), null], ['agent', textKey('Agent "refactor" finished'), null, false], ['reply', textKey('reply'), top]])
  expect(navPress(nav, 'up')).toEqual({ to: 'p1' })
})

test('with only rows it cannot place on screen, like slash commands at the bottom, ▲ goes to the last message and ▼ nowhere', () => {
  const rows: [string, string, Seen | null][] = [['r3', textKey('reply three'), null], ['cmd', textKey('/reload-plugins'), top]]
  expect(navPress(navOf(SESSION, rows), 'up')).toEqual({ to: 'r3' })
  expect(navPress(navOf(SESSION, rows), 'down')).toBeUndefined()
})

test('message nav has nowhere to go at either end, or before the session is read', () => {
  expect(navPress(navOf(SESSION, [['p1', textKey('first prompt'), top]]), 'up')).toBeUndefined()
  expect(navPress(navOf(SESSION, [['r3', textKey('reply three'), top]]), 'down')).toBeUndefined()
  expect(navPress(navOf([], [['r3', textKey('reply three'), top]]), 'up')).toBeUndefined()
})

test('message nav ignores rows the surface does not place, as on the main screen, and says when the session needs reading', () => {
  const nav = newNav()
  expect(noteSeen(nav, 'p1', textKey('first prompt'), undefined, true)).toBe(false)
  expect(nav.rows.size).toBe(0)
  expect(noteSeen(nav, 'p1', textKey('first prompt'), null, true)).toBe(true)
  expect(noteSeen(nav, 'p1', textKey('first prompt'), top, true)).toBe(false)
})

test('a row whose text grows takes its new key, so a streamed reply can still be placed', () => {
  const nav = navOf([you('first prompt'), claude('a reply that grew')], [['p1', textKey('first prompt'), null], ['r1', textKey('a reply'), top]])
  expect(noteSeen(nav, 'r1', textKey('a reply that grew'), top, true)).toBe(true)
  expect(navPress(nav, 'up')).toEqual({ to: 'p1' })
})

test('message nav keeps the newest rows and drops the oldest past its limit', () => {
  const nav = newNav()
  for (let i = 0; i <= NAV_KEEP; i++) noteSeen(nav, `m${i}`, textKey(`m${i}`), null, true)
  expect(nav.rows.size).toBe(NAV_KEEP)
  expect(nav.rows.has('m0')).toBe(false)
})

test('message nav keeps only the keys of the session, not its text', () => {
  expect(spotsOf([claude('a reply that goes on '.repeat(20), ['t9'])])).toEqual([{ keys: [toolKey('t9'), textKey('a reply that goes on '.repeat(20))], text: textKey('a reply that goes on '.repeat(20)), stop: true }])
  expect(textKey('a reply that goes on '.repeat(20)).length).toBeLessThan(90)
})

test('messageNav draws ▲ and ▼ at the right end of the band above the prompt in fullscreen, under what draws beneath', { options: { messageNav: true } }, async ($, on) => {
  engine(on)
  const ui = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'AbovePrompt', props: band, viewport: fullscreen })
  expect((await ui.find({ key: 'nav-up' }))?.props).toMatchObject({ label: '▲', hotkey: 'k' })
  expect((await ui.find({ key: 'nav-down' }))?.props).toMatchObject({ label: '▼', hotkey: 'j' })
  const row = (await ui.findAll({ type: 'Box' })).find(box => box.props.justifyContent === 'flex-end')
  expect(row?.children.map(child => (child as { props?: { key?: string } }).props?.key)).toEqual(['nav-up', 'nav-down'])
  expect(await ui.find({ text: /^engine$/ })).toBeDefined()
  await ui.unmount()
})

test('a press after a failed session read reads the session again', { options: { messageNav: true } }, async ($, on) => {
  engine(on)
  const clock = mock.clock(on)
  let reads = 0
  on('session.messages', () => (++reads === 1 ? { deny: 'not now' } : { value: [] }))
  await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'AssistantMessage', requestId: 'r1', props: { text: 'reply', isFirstOfReply: true, onScreen: top }, viewport: fullscreen })
  await clock.advance(200)
  expect(reads).toBe(1)
  const ui = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'AbovePrompt', props: band, viewport: fullscreen })
  await ui.press({ key: 'nav-up' })
  await clock.advance(200)
  expect(reads).toBe(2)
  await ui.unmount()
})

test('messageNav is off by default', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'AbovePrompt', props: band, viewport: fullscreen })
  expect(await ui.find({ key: 'nav-up' })).toBeUndefined()
  await ui.unmount()
})

for (const [name, props, viewport, surface] of [
  ['on the main screen', band, { ...fullscreen, isFullscreen: false }, 'terminal'],
  ['while a survey holds the band', { ...band, hasSurvey: true }, fullscreen, 'terminal'],
  ['over an agent\'s transcript', { ...band, view: { agentId: 'a1' } }, fullscreen, 'terminal'],
  ['on the desktop app', band, fullscreen, 'desktop'],
] as const) {
  test(`messageNav draws no buttons ${name}`, { options: { messageNav: true } }, async ($, on) => {
    engine(on)
    const ui = await $.ui.mount({ plugin: 'prismantis', surface, component: 'AbovePrompt', props, viewport })
    expect(await ui.find({ key: 'nav-up' })).toBeUndefined()
    expect(await ui.find({ text: /^engine$/ })).toBeDefined()
    await ui.unmount()
  })
}

test('messageNav leaves out the engine\'s empty band beneath its row', { options: { messageNav: true } }, async ($, on) => {
  on('ui.render', () => ({ type: 'engine', ref: 1 }) as never)
  const ui = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'AbovePrompt', props: band, viewport: fullscreen })
  expect(JSON.stringify(await ui.drawn())).not.toContain('"engine"')
  expect(await ui.find({ key: 'nav-up' })).toBeDefined()
  await ui.unmount()
})

test('/clear forgets the rows of the cleared session, so ▼ on the last message of the next one has nowhere to go and reads the session', { options: { messageNav: true } }, async ($, on) => {
  engine(on)
  const clock = mock.clock(on)
  let reads = 0
  on('session.messages', () => (reads++, { value: SESSION as never }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  const draw = async (requestId: string, text: string) => {
    await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'UserMessage', requestId, props: { text, origin: { kind: 'composer' } as never, isExpanded: true, onScreen: top }, viewport: fullscreen })
    await clock.advance(200)
  }
  await draw('old1', 'first prompt')
  await draw('old2', 'second prompt')
  await $.session.end({ reason: 'clear', sessionId: 'old', resume: { id: 'old' } })
  await draw('new1', 'reply three')
  const ui = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'AbovePrompt', props: band, viewport: fullscreen })
  const before = reads
  await ui.press({ key: 'nav-down' })
  await clock.advance(200)
  expect(reads).toBe(before + 1)
  await ui.unmount()
})
