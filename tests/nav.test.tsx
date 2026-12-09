import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { NAV_KEEP, navTargets, newNav, noteSeen } from '../hooks/nav'
import type { Seen } from '../hooks/nav'

const engine = (on: On) =>
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

const rows = (list: [id: string, onScreen: Seen | null, isMessage?: boolean][]) => {
  const nav = newNav()
  for (const [id, onScreen, isMessage = true] of list) noteSeen(nav, id, onScreen, isMessage)
  return nav
}

const band = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 75, scroll: { offset: 0, bodyRows: 10 }, view: {} }
const fullscreen = { columns: 80, rows: 24, isFullscreen: true }

test('message nav steps up to the messages above the one at the top of the screen, nearest first, and down to the ones below', () => {
  const nav = rows([['p1', null], ['r1', null], ['t1', null, false], ['r2', { first: 0, last: 5, of: 6 }], ['p2', { first: 0, last: 3, of: 4 }]])
  expect(navTargets(nav, 'up')).toEqual(['r1', 'p1'])
  expect(navTargets(nav, 'down')).toEqual(['p2'])
})

test('message nav goes back to the start of a message whose top is scrolled off before the one above it', () => {
  const nav = rows([['p1', null], ['r1', null], ['r2', { first: 4, last: 9, of: 12 }]])
  expect(navTargets(nav, 'up')).toEqual(['r2', 'r1', 'p1'])
})

test('message nav counts a message showing all but the blank row above it as at its start', () => {
  const nav = rows([['p1', null], ['r1', { first: 1, last: 6, of: 7 }]])
  expect(navTargets(nav, 'up')).toEqual(['p1'])
})

test('a tool row at the top of the screen anchors message nav without being a stop', () => {
  const nav = rows([['p1', null], ['r1', null], ['t1', { first: 2, last: 3, of: 4 }, false], ['t2', { first: 0, last: 1, of: 2 }, false], ['r2', { first: 0, last: 5, of: 6 }]])
  expect(navTargets(nav, 'up')).toEqual(['r1', 'p1'])
  expect(navTargets(nav, 'down')).toEqual(['r2'])
})

test('message nav follows a row back on screen and off it again', () => {
  const nav = rows([['p1', { first: 0, last: 2, of: 3 }], ['r1', { first: 0, last: 5, of: 6 }]])
  noteSeen(nav, 'p1', null, true)
  expect(navTargets(nav, 'up')).toEqual(['p1'])
  noteSeen(nav, 'p1', { first: 0, last: 2, of: 3 }, true)
  expect(navTargets(nav, 'up')).toEqual([])
  expect(navTargets(nav, 'down')).toEqual(['r1'])
})

test('with nothing on screen message nav steps up from the last message and has nowhere to go down', () => {
  const nav = rows([['p1', null], ['t1', null, false], ['r1', null]])
  expect(navTargets(nav, 'up')).toEqual(['r1', 'p1'])
  expect(navTargets(nav, 'down')).toEqual([])
})

test('message nav ignores rows the surface does not place, as on the main screen', () => {
  const nav = newNav()
  noteSeen(nav, 'p1', undefined, true)
  expect(nav.order).toEqual([])
  expect(navTargets(nav, 'up')).toEqual([])
})

test('message nav keeps the newest rows and drops the oldest past its limit', () => {
  const nav = newNav()
  for (let i = 0; i <= NAV_KEEP; i++) noteSeen(nav, `m${i}`, null, true)
  expect(nav.order).toHaveLength(NAV_KEEP)
  expect(nav.order[0]).toBe('m1')
  expect(nav.seen.has('m0')).toBe(false)
  expect(nav.messages.has('m0')).toBe(false)
})

test('messageNav draws ▲ and ▼ at the right end of the band above the prompt in fullscreen, under what draws beneath', { options: { messageNav: true } }, async ($, on) => {
  engine(on)
  const ui = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'AbovePrompt', props: band, viewport: fullscreen })
  expect((await ui.find({ key: 'nav-up' }))?.props.label).toBe('▲')
  expect((await ui.find({ key: 'nav-down' }))?.props.label).toBe('▼')
  const row = (await ui.findAll({ type: 'Box' })).find(box => box.props.justifyContent === 'flex-end')
  expect(row?.children.map(child => (child as { props?: { key?: string } }).props?.key)).toEqual(['nav-up', 'nav-down'])
  expect(await ui.find({ text: /^engine$/ })).toBeDefined()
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
