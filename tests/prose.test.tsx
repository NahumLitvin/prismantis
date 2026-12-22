import { expect, mock, test } from 'claude-code/testing'

import { PROSE_STYLE_HINT } from '../hooks/help'
import type { Inline } from '../hooks/markdown'
import { displayText, parse } from '../hooks/markdown'
import { textRows } from '../hooks/layout'
import { proseHeight, shapeClauses, tokenizeProse } from '../hooks/prose'
import { PRESETS } from '../hooks/presets'

const hl = { numbers: true, paths: true }
const mocha = PRESETS['catppuccin-mocha']

const draw = (text: string) => ({
  plugin: 'prismantis',
  component: 'AssistantMessage' as const,
  props: { text, isFirstOfReply: true },
  viewport: { columns: 120, rows: 40 },
})

test('proseStyle off produces identical output to default', async $ => {
  const md = '**Verdict:** Keep the cache in memory because disk reads add 40ms of latency (measured on Vercel), so retries **never** stall unless the worker restarts.'
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...draw(md), surface })
    expect(await ui.find({ type: 'Text', text: /^│ $/ })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /^because$/ })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /^\(measured on Vercel\)$/ })).toBeUndefined()
    await ui.unmount()
  }
})

test('proseStyle shaped splits long sentences with indent guides, dims asides, preserves bold and italic, and colors tokens', { options: { proseStyle: 'shaped', replyStyle: 'off' } }, async $ => {
  const md = '**Verdict:** Keep the cache in memory because disk reads add 40ms of latency (measured on Vercel), so retries **never** stall unless the *background* worker restarts.'
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...draw(md), surface })
    expect(await ui.find({ type: 'Text', text: /^│ $/ })).toBeTruthy()
    const verdict = await ui.find({ type: 'Text', text: /^Verdict:$/ })
    expect(verdict?.props.bold).toBe(true)
    const neverNode = await ui.find({ type: 'Text', text: /^never$/ })
    expect(neverNode?.props.color).toBe(mocha.diffRemoved)
    const italicNode = await ui.find({ type: 'Text', text: /^background$/ })
    expect(italicNode?.props.italic).toBe(true)
    const becauseNode = await ui.find({ type: 'Text', text: /^because$/ })
    expect(becauseNode?.props.color).toBe(mocha.accent)
    const unlessNode = await ui.find({ type: 'Text', text: /^unless$/ })
    expect(unlessNode?.props.color).toBe(mocha.diffRemoved)
    const asideNode = await ui.find({ type: 'Text', text: /^\(measured on Vercel\)$/ })
    expect(asideNode?.props.dimColor).toBe(true)
    expect(asideNode?.props.italic).toBe(true)
    await ui.unmount()
  }
})

test('proseStyle clauses splits clauses and dims asides without extra prose word colors', { options: { proseStyle: 'clauses', replyStyle: 'off' } }, async $ => {
  const md = 'Keep the cache in memory because disk reads add 40ms of latency (measured on Vercel), so retries never stall unless the worker restarts.'
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...draw(md), surface })
    expect(await ui.find({ type: 'Text', text: /^│ $/ })).toBeTruthy()
    const asideNode = await ui.find({ type: 'Text', text: /^\(measured on Vercel\)$/ })
    expect(asideNode?.props.dimColor).toBe(true)
    expect(asideNode?.props.italic).toBe(true)
    expect(await ui.find({ type: 'Text', text: /^because$/ })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /^never$/ })).toBeUndefined()
    await ui.unmount()
  }
})

test('proseStyle highlight colors semantic tokens without splitting clauses', { options: { proseStyle: 'highlight', replyStyle: 'off' } }, async $ => {
  const md = 'Keep the cache in memory because disk reads add $2.4M in cost and 500mg of "pure" SSH latency on 2026-12-31 for 30 days unless Vercel stops.'
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...draw(md), surface })
    expect(await ui.find({ type: 'Text', text: /^│ $/ })).toBeUndefined()
    expect((await ui.find({ type: 'Text', text: /^because$/ }))?.props.color).toBe(mocha.accent)
    expect((await ui.find({ type: 'Text', text: /^unless$/ }))?.props.color).toBe(mocha.diffRemoved)
    expect((await ui.find({ type: 'Text', text: /^"pure"$/ }))?.props.color).toBe(mocha.codeString)
    expect((await ui.find({ type: 'Text', text: /^SSH$/ }))?.props.color).toBe(mocha.codeCommand)
    expect((await ui.find({ type: 'Text', text: /^Vercel$/ }))?.props.color).toBe(mocha.codeCommand)
    await ui.unmount()
  }
})

test('proseStyle shaped preserves nested list indentation', { options: { proseStyle: 'shaped', replyStyle: 'off' } }, async $ => {
  const md = [
    '- Top item stays aligned',
    '  - Nested item splits cleanly because the sentence runs past seventy-six characters when explaining caching, so indentation stays intact.',
  ].join('\n')
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...draw(md), surface })
    const nested = (await ui.findAll({ type: 'Box' })).find(b => b.props.paddingLeft === 2)
    expect(nested).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /^│ $/ })).toBeTruthy()
    await ui.unmount()
  }
})

test('Vietnamese and English tokenization handles diacritics, joiners, flippers, and anchors', async () => {
  const vi = 'Hệ thống không lưu mật khẩu dạng thô bởi vì dữ liệu có thể bị lộ, cho nên mọi yêu cầu bắt buộc phải đi qua SSH trừ khi chạy cục bộ.'
  const block = parse(vi, hl)[0]!
  expect(block.kind).toBe('paragraph')
  if (block.kind !== 'paragraph') return
  const lines = shapeClauses(block.inline)
  expect(lines.length).toBeGreaterThanOrEqual(3)
  expect(lines[0]!.depth).toBe(0)
  expect(lines[1]!.depth).toBe(1)

  const { spans } = tokenizeProse(vi, 'shaped', 0, true)
  const kinds = new Map(spans.filter(s => s.kind !== 'plain').map(s => [s.text.trim(), s.kind]))
  expect(kinds.get('không')).toBe('flipper')
  expect(kinds.get('bởi vì')).toBe('joiner')
  expect(kinds.get('cho nên')).toBe('joiner')
  expect(kinds.get('bắt buộc')).toBe('flipper')
  expect(kinds.get('phải')).toBe('flipper')
  expect(kinds.get('trừ khi')).toBe('flipper')
  expect(kinds.get('SSH')).toBe('name')

  const en = 'We can\'t ship $2.4M with 500mg at 3.5% before 2026-12-31 for 30 days because ADHD and "strict" limits must hold.'
  const enSpans = tokenizeProse(en, 'shaped', 0, true).spans
  const enKinds = new Map(enSpans.filter(s => s.kind !== 'plain').map(s => [s.text.trim(), s.kind]))
  expect(enKinds.get("can't")).toBe('flipper')
  expect(enKinds.get('$2.4M')).toBe('number')
  expect(enKinds.get('500mg')).toBe('number')
  expect(enKinds.get('3.5%')).toBe('number')
  expect(enKinds.get('2026-12-31')).toBe('number')
  expect(enKinds.get('30 days')).toBe('number')
  expect(enKinds.get('before')).toBe('joiner')
  expect(enKinds.get('because')).toBe('joiner')
  expect(enKinds.get('ADHD')).toBe('name')
  expect(enKinds.get('"strict"')).toBe('quote')
  expect(enKinds.get('must')).toBe('flipper')
})

test('words inside a file path keep the plain color', async () => {
  for (const path of ['C:\\Users\\Ada\\Tools\\Sync.ps1', '/home/Ada/Projects/Notes.md']) {
    expect(tokenizeProse(path, 'shaped', 0, true).spans).toEqual([{ kind: 'plain', text: path }])
    const sentence = `Open ${path} because Ada moved it.`
    const spans = tokenizeProse(sentence, 'shaped', 0, true).spans
    expect(spans.map(s => s.text).join('')).toBe(sentence)
    const start = sentence.indexOf(path)
    const end = start + path.length
    let at = 0
    const colored = spans.flatMap(s => {
      const from = at
      at += s.text.length
      return s.kind === 'plain' ? [] : [{ text: s.text.trim(), kind: s.kind, inPath: from < end && at > start }]
    })
    expect(colored.filter(s => s.inPath)).toEqual([])
    expect(colored.some(s => s.text === 'because' && s.kind === 'joiner' && !s.inPath)).toBe(true)
    expect(colored.some(s => s.text === 'Ada' && s.kind === 'name' && !s.inPath)).toBe(true)
  }
})

test('a quote that holds a file path keeps its quote color', async () => {
  for (const quote of ['"Read /tmp/Notes.md carefully"', '"C:\\Users\\Ada\\Sync.ps1"']) {
    expect(tokenizeProse(`Then run ${quote} today.`, 'shaped', 0, true).spans).toContainEqual({ kind: 'quote', text: quote })
  }
})

test('consecutive unstyled words merge into single runs to keep node count low', async () => {
  const plainSentence = 'The quick brown fox jumps over the lazy dog near the quiet river bank every single morning.'
  const { spans } = tokenizeProse(plainSentence, 'shaped', 0, true)
  expect(spans).toEqual([{ kind: 'plain', text: plainSentence }])

  const longProse = Array.from({ length: 40 }, () => plainSentence).join(' ')
  const { spans: longSpans } = tokenizeProse(longProse, 'shaped', 0, true)
  expect(longSpans.length).toBe(1)
})

test('proseStyle shaped stays well within node budget on long prose', { options: { proseStyle: 'shaped', replyStyle: 'off' } }, async $ => {
  const para = 'The worker drains queued events every cycle because downstream queues drop bursts silently, so batches stay bounded unless memory spikes.'
  const doc = Array.from({ length: 10 }, () => para).join('\n\n')
  const ui = await $.ui.mount({ ...draw(doc), surface: 'terminal' })
  const texts = await ui.findAll({ type: 'Text' })
  expect(texts.length).toBeLessThan(200)
  await ui.unmount()
})

test('hintsFor emits PROSE_STYLE_HINT only for shaped and clauses', { options: { proseStyle: 'shaped', diagramHints: false, issueHint: false } }, async ($, on) => {
  const seen: (readonly string[] | undefined)[] = []
  mock.env(on, {})
  on('prompt.submit', (_, e) => {
    seen.push(e.context)
    return { text: e.text, context: e.context }
  })
  await $.prompt.submit({ text: 'hi', wait: false, origin: { kind: 'composer' } })
  expect(seen[0]).toEqual([PROSE_STYLE_HINT])
})

test('hintsFor emits PROSE_STYLE_HINT for clauses', { options: { proseStyle: 'clauses', diagramHints: false, issueHint: false } }, async ($, on) => {
  const seen: (readonly string[] | undefined)[] = []
  mock.env(on, {})
  on('prompt.submit', (_, e) => {
    seen.push(e.context)
    return { text: e.text, context: e.context }
  })
  await $.prompt.submit({ text: 'hi', wait: false, origin: { kind: 'composer' } })
  expect(seen[0]).toEqual([PROSE_STYLE_HINT])
})

test('hintsFor omits PROSE_STYLE_HINT for off and highlight', { options: { proseStyle: 'highlight', diagramHints: false, issueHint: false } }, async ($, on) => {
  const seen: (readonly string[] | undefined)[] = []
  mock.env(on, {})
  on('prompt.submit', (_, e) => {
    seen.push(e.context)
    return { text: e.text, context: e.context }
  })
  await $.prompt.submit({ text: 'hi', wait: false, origin: { kind: 'composer' } })
  expect(seen[0]?.includes(PROSE_STYLE_HINT) ?? false).toBe(false)
})

test('hintsFor omits PROSE_STYLE_HINT by default (off)', { options: { diagramHints: false, issueHint: false } }, async ($, on) => {
  const seen: (readonly string[] | undefined)[] = []
  mock.env(on, {})
  on('prompt.submit', (_, e) => {
    seen.push(e.context)
    return { text: e.text, context: e.context }
  })
  await $.prompt.submit({ text: 'hi', wait: false, origin: { kind: 'composer' } })
  expect(seen[0]?.includes(PROSE_STYLE_HINT) ?? false).toBe(false)
})

test('an aside closed inside bold or italic stops dimming the text after it', { options: { proseStyle: 'shaped', replyStyle: 'off' } }, async $ => {
  for (const md of ['Short **`(`** remainder here.', 'Short (a **bold ending)** remainder here.', 'Short (an *italic ending)* remainder here.', 'Short (a ~~struck ending)~~ remainder here.']) {
    for (const surface of ['terminal', 'desktop'] as const) {
      const ui = await $.ui.mount({ ...draw(md), surface })
      const after = await ui.find({ type: 'Text', text: /^ remainder here\.$/ })
      expect(after).toBeTruthy()
      expect(after?.props.dimColor).not.toBe(true)
      await ui.unmount()
    }
  }
})

test('prose height measures a link as drawn, with its target', () => {
  const link = 'See [docs](https://example.com/a/very/long/path/that/keeps/going/and/going/for/a/while) now.'
  const inline = (parse(`> ${link}`, hl)[0] as { blocks: { inline: Inline[] }[] }).blocks[0]!.inline
  expect(proseHeight(inline, 30, 'highlight')).toBe(textRows(displayText(inline), 30))
  for (const mode of ['shaped', 'clauses'] as const) expect(proseHeight(inline, 30, mode)).toBeGreaterThanOrEqual(textRows(displayText(inline), 30))
})
