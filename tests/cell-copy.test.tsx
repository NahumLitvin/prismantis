import { expect, test } from 'claude-code/testing'

import { setupParts, setupSteps, setupText } from '../hooks/help'
import { parse } from '../hooks/markdown'
import { PRESET_NAMES } from '../hooks/presets'
import { renderBlocks } from '../hooks/render'
import { resolveStyle } from '../hooks/theme'
import { cellButtons, cellMount, cellNote } from './cell-env'
import { claudeAt } from './claude-version'
import { clipboardEnv, recordCopies, recordToasts, startSession } from './clipboard-env'

const source = `| Item | Note |\n|--|--|\n| tls | ${cellNote} |\n| docs | [guide](https://example.com/guide) |`

test('cellCopy: pressing any line of a wrapped table cell copies the whole cell', { options: { cellCopy: true } }, async ($, on) => {
  clipboardEnv(on, 'other')
  claudeAt(on, '2.1.295')
  const copies = recordCopies(on)
  const toasts = recordToasts(on)
  await startSession($, on)
  const ui = await $.ui.mount(cellMount(source))
  const lines = await cellButtons(ui, cellNote)
  expect(lines.length).toBeGreaterThan(1)
  await ui.press({ key: lines[lines.length - 1]!.key })
  expect(copies).toEqual([cellNote])
  expect(toasts).toEqual(['Copied'])
  await ui.unmount()
})

type Node = { type?: string; key?: string; props?: Record<string, unknown>; hover?: { scope?: string; inverse?: boolean }; children?: unknown[] }
const cellHovers = (node: unknown, out: { key: string; scope?: string; inverse?: boolean }[] = []) => {
  if (node === null || typeof node !== 'object') return out
  const { hover, props, children } = node as Node
  const key = String((node as Node).key ?? props?.key ?? '')
  if (key.endsWith('.cell')) out.push({ key, ...(hover ?? (props?.hover as Node['hover'])) })
  for (const child of children ?? []) cellHovers(child, out)
  return out
}

test('cellCopy lights every line of a wrapped cell together under the pointer, and no other cell', { options: { cellCopy: true } }, async ($, on) => {
  clipboardEnv(on, 'other')
  claudeAt(on, '2.1.295')
  await startSession($, on)
  const ui = await $.ui.mount(cellMount(source))
  const noteKeys = (await cellButtons(ui, cellNote)).map(b => b.key)
  const hovers = cellHovers(await ui.drawn())
  const note = hovers.filter(h => noteKeys.includes(h.key))
  expect(note.length).toBeGreaterThan(1)
  expect(note[0]!.scope).toBeTruthy()
  expect(note.every(h => h.inverse === true && h.scope === note[0]!.scope)).toBe(true)
  expect(hovers.filter(h => !noteKeys.includes(h.key)).every(h => h.scope !== note[0]!.scope)).toBe(true)
  await ui.unmount()
})

test('cellCopy leaves header cells and cells with a link unpressable', { options: { cellCopy: true } }, async ($, on) => {
  clipboardEnv(on, 'other')
  claudeAt(on, '2.1.295')
  await startSession($, on)
  const ui = await $.ui.mount(cellMount(source))
  const texts = (await cellButtons(ui)).map(b => b.text)
  for (const text of ['Item', 'Note', 'guide']) expect(texts).not.toContain(text)
  expect(texts).toContain('tls')
  await ui.unmount()
})

test('table cells are not buttons by default', async ($, on) => {
  clipboardEnv(on, 'other')
  claudeAt(on, '2.1.295')
  await startSession($, on)
  const ui = await $.ui.mount(cellMount(source))
  expect(await cellButtons(ui)).toEqual([])
  await ui.unmount()
})

test('cellCopy draws no cell buttons before Claude Code 2.1.295, where a Button holds no colored text', { options: { cellCopy: true } }, async ($, on) => {
  clipboardEnv(on, 'other')
  claudeAt(on, '2.1.294')
  await startSession($, on)
  const ui = await $.ui.mount(cellMount(source))
  expect(await cellButtons(ui)).toEqual([])
  await ui.unmount()
})

for (const surface of ['desktop', 'vscode', 'mobile'] as const) {
  test(`cellCopy draws no cell buttons outside the terminal (${surface})`, { options: { cellCopy: true } }, async ($, on) => {
    clipboardEnv(on, 'other')
    claudeAt(on, '2.1.295')
    await startSession($, on)
    const ui = await $.ui.mount({ ...cellMount(source), surface })
    expect(await cellButtons(ui)).toEqual([])
    await ui.unmount()
  })
}

test('cellCopy draws a table of long cells whole, with the text after it', { options: { cellCopy: true } }, async ($, on) => {
  clipboardEnv(on, 'other')
  claudeAt(on, '2.1.295')
  await startSession($, on)
  const long = Array.from({ length: 160 }, () => 'word').join(' ')
  const ui = await $.ui.mount(cellMount(`| A | B | C |\n|--|--|--|\n| ${long} | ${long} | ${long} |\n| ${long} | ${long} | last |\n\nThe end.`, 80))
  expect(await ui.find({ type: 'Text', text: /^The end\.$/ })).toBeDefined()
  await ui.unmount()
})

const pressAll = async (ui: Parameters<typeof cellButtons>[0] & { press: (q: { key: string }) => Promise<unknown> }) => {
  for (const { key } of await cellButtons(ui)) await ui.press({ key })
}

const looks = [
  ['treeTable', { treeTable: 'full' }, '| Area | Service | Task |\n|:--|:--|:--|\n| core | api | boot |\n| core | api | sync |\n| core | worker | draw |\n| web | ui | paint |\n| web | ui | route |'],
  ['groupTable', { groupTable: 'full' }, '| Service | Region |\n|--|--|\n| api | east |\n| api | west |\n| worker | east |\n| worker | west |'],
  ['heatTable', { heatTable: 'bars' }, '| Region | Requests | p99 |\n|:--|--:|--:|\n| us-east | 1200 | 84 ms |\n| us-west | 900 | 91 ms |\n| eu-west | 640 | 120 ms |\n| ap-south | 480 | 132 ms |\n| sa-east | 96 | 140 ms |'],
] as const
for (const [name, options, text] of looks) {
  test(`cellCopy copies a cell as written, without what ${name} draws in it`, { options: { cellCopy: true, ...options } }, async ($, on) => {
    clipboardEnv(on, 'other')
    claudeAt(on, '2.1.295')
    const copies = recordCopies(on)
    await startSession($, on)
    const ui = await $.ui.mount(cellMount(text, 80))
    const written = text.split('\n').slice(2).flatMap(line => line.split('|').map(c => c.trim()).filter(Boolean))
    const drawn = (await cellButtons(ui)).map(b => b.text)
    expect(drawn.some(t => !written.includes(t))).toBe(true)
    await pressAll(ui)
    expect(copies.length).toBe(drawn.length)
    expect(copies.filter(c => !written.includes(c))).toEqual([])
    await ui.unmount()
  })
}

test('cellCopy leaves the footnote number out of the copied text', { options: { cellCopy: true } }, async ($, on) => {
  clipboardEnv(on, 'other')
  claudeAt(on, '2.1.295')
  const copies = recordCopies(on)
  await startSession($, on)
  const ui = await $.ui.mount(cellMount('| Item | Qty |\n|--|--|\n| pears | a dozen or so in every box that ships[^n] |\n\n[^n]: Counted at close.', 30))
  await pressAll(ui)
  expect(copies).toContain('a dozen or so in every box that ships')
  expect(copies.some(c => c.includes('¹'))).toBe(false)
  await ui.unmount()
})

test('cellCopy works in a table stacked as cards', { options: { cellCopy: true, tableLayout: 'stacked' } }, async ($, on) => {
  clipboardEnv(on, 'other')
  claudeAt(on, '2.1.295')
  const copies = recordCopies(on)
  await startSession($, on)
  const ui = await $.ui.mount(cellMount(source))
  const lines = await cellButtons(ui, cellNote)
  expect(lines.length).toBeGreaterThan(1)
  await ui.press({ key: lines[1]!.key })
  expect(copies).toEqual([cellNote])
  expect((await cellButtons(ui)).map(b => b.text)).not.toContain('guide')
  await ui.unmount()
})

const plan = '````plan\n| P |\n|--|\n| five |\n````'
test('cellCopy gives every cell of a reply its own key, in quotes, lists and plans too', { options: { cellCopy: true, planStyle: 'card' } }, async ($, on) => {
  clipboardEnv(on, 'other')
  claudeAt(on, '2.1.295')
  const copies = recordCopies(on)
  await startSession($, on)
  const table = (word: string, lead = '') => `${lead}| T |\n${lead}|--|\n${lead}| ${word} |`
  const ui = await $.ui.mount(cellMount(`${table('one')}\n\n${table('two', '> ')}\n\ntext\n\n${table('three', '> ')}\n\n- item\n\n${table('four', '  ')}\n\n${plan}`, 80))
  const keys = (await cellButtons(ui)).map(b => b.key)
  expect(new Set(keys).size).toBe(keys.length)
  await pressAll(ui)
  expect(copies).toEqual(['one', 'two', 'three', 'four', 'five'])
  await ui.unmount()
})

test('cellCopy tells apart the cells of plans inside two plans', { options: { cellCopy: true, planStyle: 'card' } }, async ($, on) => {
  clipboardEnv(on, 'other')
  claudeAt(on, '2.1.295')
  const copies = recordCopies(on)
  await startSession($, on)
  const outer = (word: string) => `\`\`\`\`\`plan\n${plan.replace('five', word)}\n\`\`\`\`\``
  const ui = await $.ui.mount(cellMount(`${outer('one')}\n\n${outer('two')}`, 80))
  const keys = (await cellButtons(ui)).map(b => b.key)
  expect(keys.length).toBe(2)
  expect(new Set(keys).size).toBe(2)
  await pressAll(ui)
  expect(copies).toEqual(['one', 'two'])
  await ui.unmount()
})

test('the setup preview draws its table without cell buttons', { options: { cellCopy: true } }, async ($, on) => {
  clipboardEnv(on, 'other')
  claudeAt(on, '2.1.295')
  await startSession($, on)
  const ui = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'CommandOutput', props: { command: 'prismantis', args: 'setup', text: setupText(setupParts(PRESET_NAMES, setupSteps(PRESET_NAMES).findIndex(s => s.key === 'tableStyle'))), isErrored: false } })
  expect((await ui.findAll({ type: 'Text' })).some(t => t.text.includes('┌'))).toBe(true)
  expect(await cellButtons(ui)).toEqual([])
  await ui.unmount()
})

test('cellCopy leaves a table cell whose path or code span is a link as text, since a Button holds no Link', async ($, on) => {
  const style = { ...resolveStyle({ cellCopy: true }), copyCell: async () => {}, httpLinks: true, fileLinks: 'file://', pathLinks: true, home: '/home/me', cwd: '/work/app' }
  const blocks = parse('| File | Note |\n|--|--|\n| /work/app/src/a.ts | plain |\n| `/work/app/src/b.ts` | plain |', { numbers: true, paths: true })
  on('ui.render', ($, e) => {
    const el = $.ui.resolve(e)
    return <el.Box flexDirection="column">{renderBlocks(el, style, blocks, 80)}</el.Box>
  })
  const ui = await $.ui.mount({ ...cellMount(''), plugin: 'test' })
  expect((await ui.findAll({ type: 'Link' })).length).toBe(2)
  expect((await ui.findAll({ type: 'Button' })).map(b => b.props.label)).toEqual(['plain', 'plain'])
  await ui.unmount()
})
