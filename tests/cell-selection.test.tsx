import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { selectionInCell } from '../hooks/render'
import { cellButtons, cellMount, cellNote } from './cell-env'
import { claudeAt } from './claude-version'
import { clipboardEnv, recordCopies, recordToasts, startSession } from './clipboard-env'

const source = `| Host | Note | Port |\n|--|--|--:|\n| api | ${cellNote} | 443 |`
const selection = (on: On) => {
  const now: { answer?: { text: string; requestId: string }; wait?: Promise<void> } = {}
  on('ui.selection', async () => {
    await now.wait
    return { value: now.answer }
  })
  return now
}

test('cellCopy: a press right after selecting part of a wrapped cell copies only the selected part of that cell, once', { options: { cellCopy: true } }, async ($, on) => {
  clipboardEnv(on, 'other')
  claudeAt(on, '2.1.295')
  const copies = recordCopies(on)
  const toasts = recordToasts(on)
  const now = selection(on)
  await startSession($, on)
  const ui = await $.ui.mount(cellMount(source, 50))
  const lines = await cellButtons(ui, cellNote)
  expect(lines.length).toBeGreaterThan(2)
  now.answer = { text: 'balancer so the │ 443 │\n│     │ edge reaches the │     │', requestId: 'reply-1' }
  await ui.press({ key: lines[1]!.key })
  await ui.press({ key: lines[1]!.key })
  expect(copies).toEqual(['balancer so the edge reaches the', cellNote])
  expect(toasts).toEqual(['Copied selection', 'Copied'])
  await ui.unmount()
})

test('cellCopy copies the same words again once a press has seen the selection gone', { options: { cellCopy: true } }, async ($, on) => {
  clipboardEnv(on, 'other')
  claudeAt(on, '2.1.295')
  const copies = recordCopies(on)
  const now = selection(on)
  await startSession($, on)
  const ui = await $.ui.mount(cellMount(source, 50))
  const { key } = (await cellButtons(ui, cellNote))[0]!
  const picked = { text: 'load balancer', requestId: 'reply-1' }
  for (const answer of [picked, picked, undefined, picked]) {
    now.answer = answer
    await ui.press({ key })
  }
  expect(copies).toEqual(['load balancer', cellNote, cellNote, 'load balancer'])
  await ui.unmount()
})

test('cellCopy keeps a used selection used after a press in another reply', { options: { cellCopy: true } }, async ($, on) => {
  clipboardEnv(on, 'other')
  claudeAt(on, '2.1.295')
  const copies = recordCopies(on)
  const now = selection(on)
  await startSession($, on)
  const first = await $.ui.mount(cellMount(source, 50))
  const second = await $.ui.mount({ ...cellMount(source, 50), requestId: 'reply-2' })
  const { key } = (await cellButtons(first, cellNote))[0]!
  now.answer = { text: 'load balancer', requestId: 'reply-1' }
  await first.press({ key })
  await second.press({ key: (await cellButtons(second, cellNote))[0]!.key })
  await first.press({ key })
  expect(copies).toEqual(['load balancer', cellNote, cellNote])
  await first.unmount()
  await second.unmount()
})

test('cellCopy ignores a selection from another reply or outside the cell and copies the whole cell', { options: { cellCopy: true } }, async ($, on) => {
  clipboardEnv(on, 'other')
  claudeAt(on, '2.1.295')
  const copies = recordCopies(on)
  const now = selection(on)
  await startSession($, on)
  const ui = await $.ui.mount(cellMount(source, 50))
  const { key } = (await cellButtons(ui, cellNote))[0]!
  now.answer = { text: 'balancer so the', requestId: 'reply-2' }
  await ui.press({ key })
  now.answer = { text: 'Port\n443', requestId: 'reply-1' }
  await ui.press({ key })
  expect(copies).toEqual([cellNote, cellNote])
  await ui.unmount()
})

test('cellCopy keeps the selection for the next press when the copy failed', { options: { cellCopy: true } }, async ($, on) => {
  clipboardEnv(on, 'other')
  claudeAt(on, '2.1.295')
  const copies: string[] = []
  on('ui.copy', (_, e) => {
    copies.push(e.text)
    if (copies.length === 1) return { value: { isCopied: false as const, reason: 'no-clipboard' as never } }
    return { value: { isCopied: true as const } }
  })
  const toasts = recordToasts(on)
  const now = selection(on)
  await startSession($, on)
  const ui = await $.ui.mount(cellMount(source, 50))
  const { key } = (await cellButtons(ui, cellNote))[0]!
  now.answer = { text: 'load balancer', requestId: 'reply-1' }
  await ui.press({ key })
  await ui.press({ key })
  expect(copies).toEqual(['load balancer', 'load balancer'])
  expect(toasts).toEqual(['Copy failed: no-clipboard', 'Copied selection'])
  await ui.unmount()
})

test('cellCopy: a later press on another copy button wins over a cell still reading the selection', { options: { cellCopy: true } }, async ($, on) => {
  clipboardEnv(on, 'other')
  claudeAt(on, '2.1.295')
  const copies = recordCopies(on)
  const now = selection(on)
  await startSession($, on)
  const ui = await $.ui.mount(cellMount(source, 50))
  let answer = () => {}
  now.wait = new Promise(resolve => { answer = resolve })
  const md = (await ui.findAll({ type: 'Button' })).find(b => b.props.label === '⧉ md')!.key!
  const cell = ui.press({ key: (await cellButtons(ui, cellNote))[0]!.key })
  const table = ui.press({ key: md })
  for (let i = 0; i < 5; i++) await ui.findAll({ type: 'Button' })
  answer()
  await Promise.all([cell, table])
  expect(copies[copies.length - 1]).toBe(source)
  await ui.unmount()
})

test('selectionInCell keeps the part of a selection that lies in the cell, across box rules, plain gaps and CJK wraps', () => {
  expect(selectionInCell('load balancer so │ 443 │\n│     │ the edge │', cellNote)).toBe('load balancer so the edge')
  expect(selectionInCell('load balancer so    443\n        the edge', cellNote)).toBe('load balancer so the edge')
  expect(selectionInCell('很長的 │ x │\n│   │ 備註會 │', '中文內容很長的備註會折行')).toBe('很長的備註會')
  expect(selectionInCell('Port\n443', cellNote)).toBeUndefined()
})

test('selectionInCell joins lines that broke at a space and lines that broke inside a run', () => {
  expect(selectionInCell('中文內容很長的\n備註會 HTTPS\n折行', '中文內容很長的備註會 HTTPS 折行')).toBe('中文內容很長的備註會 HTTPS 折行')
})

test('selectionInCell keeps a box rule or a wide gap that belongs to the cell', () => {
  expect(selectionInCell('left│right', 'left│right tail')).toBe('left│right')
  expect(selectionInCell('left   right', 'left   right tail')).toBe('left right')
})
