import type { On } from 'claude-code'
import type { Engine, TestBody } from 'claude-code/testing'
import { expect, mock, test } from 'claude-code/testing'

import { helpText, OPENCODE_CHARTS, opencodeShowcase, setupParts, setupText, showcaseText } from '../hooks/help'
import { inlineText, parse } from '../hooks/markdown'
import { tableHtml, tableText } from '../hooks/html'
import { chartCells, diagramPalette, distinctHues, inlineMarks, mermaidText, shortenEdgeLabels } from '../hooks/mermaid'
import type { TerminalEnv } from '../hooks/render'
import { diffOutput, drawsHyperlinks, isReadOnlyCall, renderBashEdits, renderBlocks, tableArt, takesClickableMarks, takesEditorLinks, takesHttpLinks } from '../hooks/render'
import { longestWord, width, wrapRanges } from '../hooks/layout'
import { PRESET_NAMES, PRESETS } from '../hooks/presets'
import { resolveStyle } from '../hooks/theme'
import { claudeAt, linksHttp } from './claude-version'
import { clipboardEnv, recordCopies, recordToasts } from './clipboard-env'

const hl = { numbers: true, paths: true }

const tableOf = (source: string) => {
  const [table] = parse(source, hl)
  if (table?.kind !== 'table') throw new Error('not a table')
  return table
}

const mount = (text: string, columns = 120) => ({
  plugin: 'prismantis',
  component: 'AssistantMessage' as const,
  props: { text, isFirstOfReply: true },
  viewport: { columns, rows: 40 },
  surface: 'terminal' as const,
})

const drawn = (node: unknown): string =>
  typeof node === 'string' ? node : ((node as { children?: unknown[] }).children ?? []).map(drawn).join('')

const stubClipboard = (on: On) => {
  clipboardEnv(on, 'other')
  return recordCopies(on)
}

test('a long run of backticks parses in linear time', async () => {
  const started = Date.now()
  parse('`'.repeat(32000), hl)
  expect(Date.now() - started < 100).toBe(true)
})

test('a TypeScript block of 9000-character words draws fast, as plain code', async $ => {
  const word = 'eyJhbGciOiJIUzI1NiJ9'.repeat(450)
  const lines = Array.from({ length: 8 }, (_, i) => `const t${i} = ${word}`).join('\n')
  const started = Date.now()
  const ui = await $.ui.mount(mount(`Tokens:\n\n\`\`\`ts\n${lines}\n\`\`\``))
  expect(Date.now() - started < 10000).toBe(true)
  expect(await ui.find({ type: 'Text', text: /^const$/ })).toBeUndefined()
  expect(drawn(await ui.find({ type: 'Box' }))).toContain(word.slice(0, 200))
  await ui.unmount()
})

test('a four-backtick fence keeps triple-backtick examples inside one code block', async () => {
  const blocks = parse('````md\n```bash\nls\n```\n````', hl)
  expect(blocks.map(b => b.kind)).toEqual(['code'])
  const [code] = blocks
  if (code?.kind !== 'code') throw new Error('not code')
  expect(code.lines).toEqual(['```bash', 'ls', '```'])
})

test('a fence after a bracketed prefix like a timestamp still opens its block', async () => {
  const blocks = parse('[14:47:41] ```figure\n  {dim:left end}\n   2  4\n```\n\nSome prose after.', hl)
  expect(blocks.map(b => b.kind)).toEqual(['paragraph', 'code', 'paragraph'])
  const [, figure] = blocks
  if (figure?.kind !== 'code') throw new Error('not code')
  expect(figure.lang).toBe('figure')
  expect(figure.lines).toEqual(['  {dim:left end}', '   2  4'])
  expect(parse('[note] see ```js``` here', hl).map(b => b.kind)).toEqual(['paragraph'])
})

for (const [input, expected] of [
  ['## Using C#', [{ kind: 'text', text: 'Using C#' }]],
  ['## Title ##', [{ kind: 'text', text: 'Title' }]],
  ['[Foo](https://e.org/wiki/Foo_(bar)) ok', [{ kind: 'link', text: 'Foo', href: 'https://e.org/wiki/Foo_(bar)' }, { kind: 'text', text: ' ok' }]],
  ['[Foo](<https://e.org/a b (c d).md>) ok', [{ kind: 'link', text: 'Foo', href: 'https://e.org/a%20b%20(c%20d).md' }, { kind: 'text', text: ' ok' }]],
  ['[Foo](<https://e.org/a b> "title") ok', [{ kind: 'link', text: 'Foo', href: 'https://e.org/a%20b' }, { kind: 'text', text: ' ok' }]],
  ['![Foo](<./a b.png>)', [{ kind: 'image', text: 'Foo', src: './a b.png' }]],
  ['![Foo](<C:/My Photos/a.png>)', [{ kind: 'image', text: 'Foo', src: 'C:/My Photos/a.png' }]],
  ['![Foo](<C:\\My Photos\\a.png>)', [{ kind: 'image', text: 'Foo', src: 'C:\\My Photos\\a.png' }]],
  ['![Foo](<file:///C:/My Photos/a.png>)', [{ kind: 'image', text: 'Foo', src: 'file:///C:/My%20Photos/a.png' }]],
  ['[Foo](<a b) ok', [{ kind: 'text', text: '[Foo](<a b) ok' }]],
  ['see https://e.org/wiki/Foo_(bar) ok', [{ kind: 'text', text: 'see ' }, { kind: 'link', text: 'https://e.org/wiki/Foo_(bar)', href: 'https://e.org/wiki/Foo_(bar)' }, { kind: 'text', text: ' ok' }]],
  ['see (https://e.org/x) ok', [{ kind: 'text', text: 'see (' }, { kind: 'link', text: 'https://e.org/x', href: 'https://e.org/x' }, { kind: 'text', text: ') ok' }]],
  ['[`render.tsx`](hooks/render.tsx)', [{ kind: 'link', text: 'render.tsx', href: 'hooks/render.tsx' }]],
  ['call f(*args, **kwargs) now', [{ kind: 'text', text: 'call f(*args, **kwargs) now' }]],
  ['**a *b* c**', [{ kind: 'strong', children: [{ kind: 'text', text: 'a ' }, { kind: 'emphasis', children: [{ kind: 'text', text: 'b' }] }, { kind: 'text', text: ' c' }] }]],
  ['f(_a, _)', [{ kind: 'text', text: 'f(_a, _)' }]],
  ['f(*args, **kwargs) and **b**', [{ kind: 'text', text: 'f(*args, **kwargs) and ' }, { kind: 'strong', children: [{ kind: 'text', text: 'b' }] }]],
] as const) test(`inline markdown: ${input}`, async () => {
  const [block] = parse(input, hl)
  expect(block && 'inline' in block ? block.inline : block).toEqual(expected)
})

test('a one-dash delimiter row makes a table', async () => {
  const table = tableOf('| a | b |\n|-|-|\n| x | y |')
  expect(table.header.length).toBe(2)
  expect(table.rows.length).toBe(1)
})

test('an escaped trailing pipe stays in the cell', async () => {
  const [table] = parse('| a | b |\n|---|---|\n| x | y\\|', hl)
  if (table?.kind !== 'table') throw new Error('not a table')
  expect(table.rows[0]?.[1]?.map(n => ('text' in n ? n.text : '')).join('')).toBe('y|')
})

for (const surface of ['terminal', 'desktop'] as const) test(`tables copy their exact Markdown on ${surface}`, async ($, on) => {
  const copied = stubClipboard(on)
  const source = '| a | b |\n|:--|--:|\n| `x\\|y` | **2** |'
  const ui = await $.ui.mount({ ...mount(source), surface })
  await ui.press({ key: 'copy0' })
  expect(copied).toEqual([source])
  await ui.unmount()
})

test('tab-separated copying unescapes pipes and drops inline formatting', async () => {
  expect(tableText(tableOf('| a | b |\n|:--|--:|\n| `x\\|y` | **2** |'))).toBe('a\tb\nx|y\t2')
})

test('HTML table copying escapes content and preserves safe inline formatting', async () => {
  const source = '| <Title> | Link |\n|:--:|--|\n| **bold *italic*** ~~old~~ `x<y` & "quoted" | [go](https://example.com/?a=1&b="2") |\n| <script>alert | [bad](javascript:alert) |\n| short |'
  const html = tableHtml(tableOf(source))
  expect(html).toContain('<th style="text-align: center">&lt;Title&gt;</th>')
  expect(html).toContain('<em>italic</em>')
  expect(html).toContain('<del>old</del>')
  expect(html).toContain('<code style="white-space: pre-wrap">x&lt;y</code> &amp; &quot;quoted&quot;')
  expect(html).toContain('<a href="https://example.com/?a=1&amp;b=&quot;2&quot;">go</a>')
  expect(html).toContain('&lt;script&gt;alert')
  expect(html).not.toContain('javascript:')
  expect(html).toContain('<td style="text-align: left"></td>')
})

test('tab-separated copying quotes embedded separators and literal quotes', async () => {
  expect(tableText(tableOf('| Name | Value |\n|--|--|\n| `a\tb` | "quoted" |'))).toBe('Name\tValue\n"a\tb"\t"""quoted"""')
})

test('tab-separated copying keeps link targets', async () => {
  expect(tableText(tableOf('| Docs | Site |\n|--|--|\n| [guide](https://x.y/z) | https://a.b |'))).toBe('Docs\tSite\nguide (https://x.y/z)\thttps://a.b')
})

test('HTML copying preserves repeated spaces inside code', async () => {
  expect(tableHtml(tableOf('| Code |\n|--|\n| `a  b` |'))).toContain('<code style="white-space: pre-wrap">a  b</code>')
})

test('copying a list returns its exact markdown', async ($, on) => {
  const copied = stubClipboard(on)
  const source = '- **bold** item\n  - `code` child'
  const ui = await $.ui.mount(mount(source))
  const [button] = await ui.findAll({ type: 'Button' })
  await ui.press({ key: button!.key! })
  expect(copied).toEqual([source])
  await ui.unmount()
})

test('table columns never exceed the terminal width', async $ => {
  const ui = await $.ui.mount(mount('| a | bbbbbbbbbbbbbbbb | c | d | e |\n|---|---|---|---|---|\n| 1 | 2 | 3 | 4 | 5 |', 24))
  const cells = (await ui.findAll({ type: 'Box' })).filter(b => typeof b.props.width === 'number' && b.props.flexShrink === 0).slice(1)
  const firstRow = cells.slice(0, 5).map(b => b.props.width as number)
  expect(firstRow.reduce((a, b) => a + b, 0) + 2 * 4 <= 20).toBe(true)
  await ui.unmount()
})

test('a boxed row that wraps keeps its borders on every line', async $ => {
  const file = 'handoffs/handoff-scheduled-event-pushes-21082026.md'
  const evidence = 'Its blocking question is unanswered; BACKLOG row 16 cites it'
  const ui = await $.ui.mount(mount(`| File | Evidence |\n|---|---|\n| ${file} | ${evidence} |`, 40))
  const lines = await ui.findAll({ type: 'Text', text: /^│ $/ })
  const cells = (await ui.findAll({ type: 'Box' })).filter(b => typeof b.props.width === 'number' && b.props.flexShrink === 0).slice(-2 * (lines.length - 1))
  expect(lines.length > 3).toBe(true)
  expect(cells.every(b => drawn(b).length <= (b.props.width as number))).toBe(true)
  expect(cells.filter((_, i) => i % 2 === 0).map(drawn).join('')).toBe(file)
  expect(cells.filter((_, i) => i % 2 === 1).map(drawn).join(' ')).toBe('Its blocking question is unanswered; BACKLOG row 16 cites it')
  expect((await ui.find({ type: 'Text', text: /^16$/ }))?.props.color).toBe(PRESETS['catppuccin-mocha'].number)
  await ui.unmount()
})

for (const [kind, cell] of [
  ['named link', 'see [docs](https://github.com/org/repo/blob/main/docs/spec.md) for more'],
  ['bare URL', 'https://example.com/a/rather/long/path/that/cannot/fit/on/one/line'],
] as const) {
  test(`a row too wide for its ${kind} stacks as cards and keeps the ${kind} whole`, { options: { tableLayout: 'auto' } }, async $ => {
    const url = kind === 'named link' ? 'https://github.com/org/repo/blob/main/docs/spec.md' : 'https://example.com/a/rather/long/path/that/cannot/fit/on/one/line'
    const ui = await $.ui.mount(mount(`| n | link |\n|---|---|\n| 1 | ${cell} |`, 40))
    const links = await ui.findAll({ type: 'Link' })
    const href = (l: { props?: Record<string, unknown> }) => (typeof l.props?.href === 'string' ? l.props.href : '')
    expect(await ui.find({ type: 'Text', text: /^┌[─┬]+┐$/ })).toBeUndefined()
    expect((await ui.findAll({ type: 'Box' })).filter(b => b.props.overflow === 'hidden' && b.props.height === 0)).toHaveLength(0)
    expect((await ui.findAll({ type: 'Box' })).some(b => b.props.position === 'absolute' && drawn(b).includes('│'))).toBe(false)
    expect(await ui.findAll({ type: 'Text', text: /^link *$/ })).toHaveLength(1)
    expect(links.every(l => href(l) === url)).toBe(true)
    if (kind === 'bare URL') expect(links).toHaveLength(3)
    await ui.unmount()
  })
}

test('a link column is sized for the URL it shows', { options: { replyStyle: 'off' } }, async $ => {
  const url = 'https://example.com/a/rather/long/path'
  const ui = await $.ui.mount(mount(`| link | n |\n|---|---|\n| [go](${url}) | 1 |`))
  const cells = (await ui.findAll({ type: 'Box' })).filter(b => typeof b.props.width === 'number' && b.props.flexShrink === 0).slice(1)
  expect((cells[0]?.props.width as number) >= `go (${url})`.length).toBe(true)
  await ui.unmount()
})

test('highlight colors follow the theme in use: red', { options: { codeFlagColor: '#ff0000' } }, async $ => {
  const ui = await $.ui.mount(mount('```ts\nconst same = 1\n```'))
  expect((await ui.find({ type: 'Text', text: /^const$/ }))?.props.color).toBe('#ff0000')
  await ui.unmount()
})

test('highlight colors follow the theme in use: green', { options: { codeFlagColor: '#00ff00' } }, async $ => {
  const ui = await $.ui.mount(mount('```ts\nconst same = 1\n```'))
  expect((await ui.find({ type: 'Text', text: /^const$/ }))?.props.color).toBe('#00ff00')
  await ui.unmount()
})

test('presets stay intact', async () => {
  expect(PRESETS.dracula.tableHeader).toBe('#f1fa8c')
})

test('code blocks draw no frame, so a mouse selection copies only the code', { options: { replyStyle: 'off' } }, async $ => {
  const ui = await $.ui.mount(mount('```bash\nls -la\n```'))
  expect((await ui.findAll({ type: 'Box' })).some(b => b.props.borderStyle !== undefined)).toBe(false)
  await ui.unmount()
})

test('stadium, cylinder and arrow-joined boxes get colors, containers stay plain', async $ => {
  const t = PRESETS['catppuccin-mocha']
  const source = '```mermaid\ngraph LR\n  subgraph S [Group]\n    A[Edge]\n  end\n  U([Users]) --> A\n  A --> DB[(db)]\n  B[Backup] --> A\n```'
  const ui = await $.ui.mount(mount(source, 160))
  const color = async (re: RegExp) => (await ui.find({ type: 'Text', text: re }))?.props.color
  for (const label of [/^Users$/, /^Edge$/, /^db$/, /^Backup$/]) {
    const c = await color(label)
    expect(c !== undefined && c !== t.diagramText).toBe(true)
  }
  const group = (await ui.findAll({ type: 'Text' })).find(s => s.text.trim() === 'Group' && s.props.color !== undefined)
  expect(group?.props.color).toBe(t.diagramText)
  await ui.unmount()
})

test('an edge label after a space still draws both nodes', async $ => {
  const ui = await $.ui.mount(mount('```mermaid\ngraph LR\n  A --> |deploy| B\n```', 160))
  expect(await ui.find({ type: 'Text', text: /^B$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /deploy/ })).toBeDefined()
  await ui.unmount()
})

test('copying a quote returns its text without the > markers', async ($, on) => {
  const copied = stubClipboard(on)
  const ui = await $.ui.mount(mount('> built a mod\n> with **colors**'))
  const [button] = await ui.findAll({ type: 'Button' })
  await ui.press({ key: button!.key! })
  expect(copied).toEqual(['built a mod\nwith **colors**'])
  await ui.unmount()
})

test('edge labels with spaces keep the line out of their gaps', async $ => {
  const ui = await $.ui.mount(mount('```mermaid\ngraph TD\n  A -->|push = build| B\n```', 160))
  const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text)
  expect(texts.some(t => t.includes('push = build'))).toBe(true)
  expect(texts.some(t => t.includes('push =│build'))).toBe(false)
  await ui.unmount()
})

test('a chart that opens with a %% comment still draws', async $ => {
  const ui = await $.ui.mount(mount('```mermaid\n%% weekly deploys\nxychart-beta\n  x-axis [a, b]\n  bar [1, 2]\n```', 160))
  expect((await ui.findAll({ type: 'Text' })).some(t => /^█+$/.test(t.text))).toBe(true)
  await ui.unmount()
})

test('a left-to-right flowchart too wide for the terminal draws top-down instead of as source', async () => {
  const chain = ['flowchart LR', ...['A', 'B', 'C', 'D', 'E'].map((n, i, a) => (i ? `  ${a[i - 1]} --> ${n}["step ${n} with a long label"]` : '')).filter(Boolean)].join('\n')
  const art = mermaidText(chain, false, 100)
  expect(art).not.toBeNull()
  expect(art!.split('\n').every(l => width(l) <= 98)).toBe(true)
  expect(art).toContain('▼')
})

test('a top-down or bottom-up flowchart draws its edge labels off box borders', async () => {
  for (const dir of ['TD', 'BT']) {
    const art = mermaidText(`flowchart ${dir}\n  A{A?} -- yes --> B[B]\n  A -- no --> C{C?}\n  C -- yes --> D[D]\n  C -- no --> E[E]`, false, 100)!
    expect(art.match(/yes|no/g)?.length).toBe(4)
    expect(art).not.toMatch(/[┌└◇]─*(yes|no)─*[┐┘◇]/)
  }
})

test('a GitHub alert draws its title and body, and copies its text without the > markers or the alert tag', async ($, on) => {
  const copied = stubClipboard(on)
  const ui = await $.ui.mount(mount('> [!WARNING]\n> disk is almost full'))
  expect(await ui.find({ type: 'Text', text: /^Warning$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^disk is almost full$/ })).toBeDefined()
  const [button] = await ui.findAll({ type: 'Button' })
  await ui.press({ key: button!.key! })
  expect(copied).toEqual(['disk is almost full'])
  await ui.unmount()
})

test('a bar chart shows each value, drops label quotes and highlights the tallest bar', async $ => {
  const ui = await $.ui.mount(mount('```mermaid\nxychart-beta\n  x-axis ["Q1", "Q2", "Q3"]\n  bar [5, 12, 8]\n```', 160))
  const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text)
  expect(texts.some(t => /\b12\b/.test(t) && !t.includes('┤'))).toBe(true)
  expect(texts.some(t => t.includes('"'))).toBe(false)
  await ui.unmount()
})

test('H1 gets a box and H2 a heavy rule by default', async $ => {
  const ui = await $.ui.mount(mount('# Title\n\n## Section'))
  expect(await ui.find({ type: 'Text', text: /^━+$/ })).toBeDefined()
  expect(await ui.find({ type: 'Box', text: /Title/ })).toBeDefined()
  await ui.unmount()
})

test('chart labels never run together', async $ => {
  const ui = await $.ui.mount(mount('```mermaid\nxychart-beta\n  x-axis [Dog, Human, Pigeon, Shrimp]\n  bar [2, 3, 4, 16]\n```', 120))
  const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text)
  expect(texts.some(t => /Human\s+Pigeon\s+Shrimp/.test(t))).toBe(true)
  await ui.unmount()
})

const best = (fn: () => void, runs = 5) => {
  let min = Infinity
  for (let i = 0; i < runs; i++) {
    const t = performance.now()
    fn()
    min = Math.min(min, performance.now() - t)
  }
  return min
}

const rows = (n: number) => `| id | name | pods |\n|---|---|---|\n${Array.from({ length: n }, (_, i) => `| ${i} | svc-${i} | ${i * 3} |`).join('\n')}`
const prose = (n: number) => Array.from({ length: n }, (_, i) => `Paragraph ${i} with **bold**, \`code\`, 99.9% and ~/src/app.ts here.\n\n- item ${i}\n- item ${i + 1}`).join('\n\n')
const quoted = (n: number) => prose(n).split('\n').map((line, i) => `${i % 3 ? '> > ' : '> '}${line}`).join('\n')

test('parse cost grows linearly with reply size', { timeoutMs: 20000 }, async () => {
  for (const make of [rows, prose, quoted]) {
    parse(make(200), hl)
    const small = Math.max(best(() => parse(make(200), hl)), 0.05)
    const large = best(() => parse(make(2000), hl))
    expect(large < small * 40).toBe(true)
  }
})

test('parse cost grows linearly on long backtick cells and unclosed $$ lines', { timeoutMs: 20000 }, async () => {
  const cell = (n: number) => `| a |\n|---|\n| ${'`'.repeat(n * 6)} |`
  const unclosed = (n: number) => Array.from({ length: n }, () => '$$x').join('\n')
  for (const make of [cell, unclosed]) {
    parse(make(500), hl)
    const small = Math.max(best(() => parse(make(500), hl)), 0.05)
    const large = best(() => parse(make(5000), hl))
    expect(large < small * 40).toBe(true)
  }
})

test('an underscore with a letter of any script on its outer side stays in the word', () => {
  const words = (source: string) => {
    const [block] = parse(source, { numbers: false, paths: false })
    return block?.kind === 'paragraph' ? block.inline : []
  }
  expect(words('報告_v2版_最終稿.mp4')).toEqual([{ kind: 'text', text: '報告_v2版_最終稿.mp4' }])
  expect(words('檔名__v2__最終')).toEqual([{ kind: 'text', text: '檔名__v2__最終' }])
  expect(words('./हिन्दी_v2_.pdf')).toEqual([{ kind: 'text', text: './हिन्दी_v2_.pdf' }])
  expect(words('報告_a **bold** b_末').map(n => n.kind)).toEqual(['text', 'strong', 'text'])
  expect(words('snake_case_name')).toEqual([{ kind: 'text', text: 'snake_case_name' }])
  expect(words('這是 _重點_，那是 __粗體__。').map(n => n.kind)).toEqual(['text', 'emphasis', 'text', 'strong', 'text'])
})

test('parse stays inside a generous budget on a large reply', async () => {
  expect(best(() => parse(prose(2000), hl)) < 1000).toBe(true)
  expect(best(() => parse(rows(2000), hl)) < 1000).toBe(true)
})

test('a 300-row table draws inside its budget', async $ => {
  const started = performance.now()
  const ui = await $.ui.mount(mount(rows(300), 160))
  expect(performance.now() - started < 3000).toBe(true)
  await ui.unmount()
})

test('a 400-line highlighted code block stays under the engine node limit and its time budget', async $ => {
  const code = `\`\`\`ts\n${Array.from({ length: 400 }, (_, i) => `const v${i} = await fetch("/api/${i}", { retries: ${i % 5} })`).join('\n')}\n\`\`\``
  const started = performance.now()
  const ui = await $.ui.mount(mount(code, 160))
  expect(performance.now() - started < 3000).toBe(true)
  await ui.unmount()
})

test('a half-streamed reply with an open fence and a cut table still draws', async $ => {
  for (const text of ['intro\n\n```mermaid\nflowchart LR\n  A --> B', '| a | b |\n|---|', '```ts\nconst x =', '> [!NOTE', '**bold and `cod', '> - item\n> ```ts\n> const x =', '> | a | b |\n> |---|', '> > [!NOTE', '> [!TIP]\n>']) {
    const ui = await $.ui.mount(mount(text))
    expect(await ui.findAll({ type: 'Text' })).toBeDefined()
    await ui.unmount()
  }
})

test('a line holding only a tag draws dim on its own, never as a path or joined to the paragraph next to it', () => {
  const blocks = parse('Answer text.\n\n<tldr>\n- First point, see /tmp/example.\n\nA closing sentence.\n</tldr>', hl)
  expect(blocks.map(b => b.kind)).toEqual(['paragraph', 'paragraph', 'list', 'paragraph', 'paragraph'])
  expect(blocks[1]).toMatchObject({ inline: [{ kind: 'dim', text: '<tldr>' }], raw: '<tldr>' })
  expect(blocks[3]?.raw).toBe('A closing sentence.')
  expect(blocks[4]).toMatchObject({ inline: [{ kind: 'dim', text: '</tldr>' }], raw: '</tldr>' })
  expect(parse('a <b>bold</b> word\n<br/>', hl).map(b => b.kind === 'paragraph' && b.inline.some(n => n.kind === 'dim'))).toEqual([false])
})

test('a tag line with attributes draws dim like a bare one, and a br line stays a break', () => {
  const blocks = parse('<div align="center">\n  <img src="a.png" width="80">\n</div>', hl)
  expect(blocks.map(b => b.kind === 'paragraph' && b.inline.map(n => n.kind))).toEqual([['dim'], ['dim'], ['dim']])
  expect(parse('a line\n<br />\nnext', hl).map(b => b.kind)).toEqual(['paragraph'])
  expect(parse('a line\n<br>\nnext', hl).map(b => b.kind === 'paragraph' && inlineText(b.inline))).toEqual(['a line', '<br>', 'next'])
})

test('setext underlines make headings, and a rule after a blank line stays a rule', () => {
  const blocks = parse('Title\n=====\n\nSub with\ntwo lines\n---\ntext\n\n---\n\n===\n\nכותרת\n---', hl)
  expect(blocks.map(b => (b.kind === 'heading' ? [b.level, inlineText(b.inline)] : b.kind))).toEqual([[1, 'Title'], [2, 'Sub with two lines'], 'paragraph', 'rule', 'paragraph', [2, 'כותרת']])
  expect(blocks[1]?.raw).toBe('Sub with\ntwo lines\n---')
})

test('figure role markup outside a figure draws as its text in table cells and prose, and code keeps it', () => {
  const [table] = parse('| Tool | Fits a sidecar? |\n|---|---|\n| A | {ok:✓} single binary |\n| B | {warn:✗} needs tinyproxy |', hl)
  expect(table?.kind === 'table' && table.rows.map(row => inlineText(row[1]!))).toEqual(['✓ single binary', '✗ needs tinyproxy'])
  const [prose] = parse('Also {ok:healthy} and **{strong:bold}**, but `{ok:1}`, {err:x} and {id:42} stay.', hl)
  expect(prose?.kind === 'paragraph' && inlineText(prose.inline)).toBe('Also healthy and bold, but {ok:1}, {err:x} and {id:42} stay.')
})

test('the help screen shows every element prismantis draws', async () => {
  const blocks = parse(showcaseText(Object.keys(PRESETS)), hl)
  expect(showcaseText(Object.keys(PRESETS))).toContain('promptStyle')
  expect(blocks.some(b => b.kind === 'paragraph' && b.inline.some(n => n.kind === 'number' && n.text === '2026-12-07'))).toBe(true)
  expect(showcaseText(Object.keys(PRESETS))).toContain('`wide`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`replyStyle`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`You ●`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('A paste of 4 lines or more')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`highlightOutput`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`clock`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`messageNav`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`tableLayout`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`★ Insight ─────────────────────────────────────`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('scroll-07-training-notes.md')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`statusMatrix`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('### Test report')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`testMatrix`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('### Benchmarks')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`benchTable`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('### Schema')
  expect(showcaseText(Object.keys(PRESETS))).toContain('quadrantChart\n    title Feature priorities')
  expect(showcaseText(Object.keys(PRESETS))).toContain('mindmap\n    root((Release))')
  expect(showcaseText(Object.keys(PRESETS))).toContain('journey\n    title First order')
  expect(showcaseText(Object.keys(PRESETS))).toContain('kanban\n    todo[To do]')
  expect(showcaseText(Object.keys(PRESETS))).toContain('gitGraph\n    commit id: "init"')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`schemaTable`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('| org_id | bigint |')
  expect(showcaseText(Object.keys(PRESETS))).toContain('### Comparison')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`compareTable`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('| mantis | 9.2 | 1 |')
  expect(showcaseText(Object.keys(PRESETS))).toContain('### API')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`apiTable`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('| DELETE | /v1/scrolls/:id | API key | Remove a scroll |')
  expect(showcaseText(Object.keys(PRESETS))).toContain('### Key-value')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`kvTable`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('| token | abc123 | env | unset |')
  expect(showcaseText(Object.keys(PRESETS))).toContain('### Groups')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`groupTable`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('| api | us-east |')
  expect(showcaseText(Object.keys(PRESETS))).toContain('### Heatmap')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`heatTable`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('| us-east | 1200 | 84 ms |')
  expect(showcaseText(Object.keys(PRESETS))).toContain('### Tree')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`treeTable`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('| core | api | boot |')
  expect(showcaseText(Object.keys(PRESETS))).toContain('### Pivot')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`pivotTable`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('| Revenue | 120 | 148 |')
  expect(showcaseText(Object.keys(PRESETS))).toContain('### Status matrix')
  expect(showcaseText(Object.keys(PRESETS))).toContain('green for a pass, red for a failure, amber for a warning, gray for a wait')
  expect(showcaseText(Object.keys(PRESETS))).toContain('| Propagation | 88 | failed |')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`listMarker` to dash in')
  expect(showcaseText(Object.keys(PRESETS))).toContain('### Prose style')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`proseStyle`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('### Plans')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`planStyle`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('In Code Mode each script Claude runs draws as a code card')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`scriptStyle`')
  expect(blocks.some(b => b.kind === 'code' && b.lang === 'plan' && b.lines.includes('```mermaid'))).toBe(true)
  expect(helpText(Object.keys(PRESETS))).toContain('desktop app colors and flowcharts, plans and Code Mode scripts')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`bubbleLabels`')
  expect(helpText([])).toContain('bubble labels')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`promptAlign` set to `left`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`promptWidth` set to `full`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`promptTextAlign` set to `right`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`clockPosition` set to `below`')
  expect(helpText([])).toContain('width and text side')
  expect(helpText([])).toContain("times and where a prompt's time sits")
  expect(helpText([])).toContain('prompt side')
  expect(showcaseText([])).toContain('⧉ html')
  expect(showcaseText([])).toContain('`▣ png`')
  expect(showcaseText([])).toContain('src/app.ts:42, and Windows paths like C:\\work\\plan.md')
  expect(showcaseText([])).toContain('Log written to /tmp/prismantis.log')
  expect(showcaseText([])).toContain('`fullPaths` in `/config`')
  expect(showcaseText([])).toContain('<i>Reply</i>')
  expect(showcaseText([])).toContain('CopyQ')
  expect(showcaseText([])).toContain('plain text')
  expect(showcaseText([])).toContain('line "east" [')
  expect(showcaseText(Object.keys(PRESETS))).toContain('Set `folds` to `open` in `/config`')
  expect(blocks.some(b => b.kind === 'table' && b.align.includes('right') && b.align.includes('center'))).toBe(true)
  const kinds = new Set(blocks.map(b => b.kind))
  for (const kind of ['heading', 'paragraph', 'list', 'code', 'quote', 'alert', 'rule', 'table']) expect(kinds.has(kind as never)).toBe(true)
  expect(blocks.some(b => b.kind === 'quote' && b.blocks.filter(c => c.kind === 'paragraph').length >= 2 && b.blocks.some(c => c.kind === 'list') && b.blocks.some(c => c.kind === 'quote'))).toBe(true)
  expect(new Set(blocks.flatMap(b => (b.kind === 'heading' ? [b.level] : []))).size >= 4).toBe(true)
  expect(new Set(blocks.flatMap(b => (b.kind === 'alert' ? [b.level] : []))).size).toBe(5)
  const langs = blocks.flatMap(b => (b.kind === 'code' ? [b.lang] : []))
  for (const lang of ['bash', 'json', 'mermaid', 'math']) expect(langs.includes(lang)).toBe(true)
  const links = blocks.flatMap(b => (b.kind === 'paragraph' ? b.inline.filter(n => n.kind === 'link') : []))
  expect(links.some(l => l.kind === 'link' && l.text !== l.href) && links.some(l => l.kind === 'link' && l.text === l.href)).toBe(true)
  expect(links.some(l => l.kind === 'link' && l.href.endsWith('Foo_(bar)')) && links.some(l => l.kind === 'link' && l.text === 'render.tsx')).toBe(true)
  expect(links.some(l => l.kind === 'link' && l.href === `file://${l.text}`) && links.some(l => l.kind === 'link' && l.href.startsWith('file:///') && l.href !== `file://${l.text}`)).toBe(true)
  expect(blocks.some(b => b.kind === 'paragraph' && b.inline.some(n => n.kind === 'path' && n.text.startsWith('./')) && b.inline.some(n => n.kind === 'path' && n.text.startsWith('~/')))).toBe(true)
  expect(showcaseText([])).toContain('open on click in a terminal that draws hyperlinks')
  expect(showcaseText([])).toContain('/tmp/app.ts open on click')
  expect(showcaseText([])).toContain('slash commands like /config stay text')
  expect(showcaseText([])).toContain('the file each one read or edited opens on click')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`runningDot: blink`')
  expect(showcaseText(Object.keys(PRESETS))).toContain('`unreadPrompts`')
  expect(showcaseText([])).toContain('f(*args, **kwargs)')
  expect(showcaseText([])).toContain('Programs and launchers stay plain text')
  expect(showcaseText([])).toContain('[a note](obsidian://open?vault=notes&file=todo)')
  expect(showcaseText([])).toContain('[a new note](obsidian://new?vault=notes&name=x&content=y)')
  expect(showcaseText([])).toContain('[diagnostics](ms-msdt:/id) stay text')
  expect(showcaseText([])).toContain('[the release thread](https://example.slack.com/archives/C0123456789/p1700000000000100)')
  expect(showcaseText([])).toContain('[the draft](file:///home/me/drafts/x.txt)')
  expect(blocks.some(b => b.kind === 'paragraph' && b.inline.some(n => n.kind === 'path' && n.text.endsWith('.sh')) && b.inline.some(n => n.kind === 'path' && n.text.endsWith('.app')))).toBe(true)
  expect(blocks.some(b => b.kind === 'list' && b.items.some(i => i.task === true) && b.items.some(i => i.task === false) && b.items.some(i => i.depth > 0 && i.task !== undefined))).toBe(true)
  expect(kinds.has('notes')).toBe(true)
  expect(blocks.some(b => b.kind === 'paragraph' && b.inline.length === 1 && b.inline[0]?.kind === 'dim' && b.raw === '</summary>')).toBe(true)
  expect(blocks.some(b => b.kind === 'table' && b.header.some(h => h.some(n => n.kind === 'footnote')))).toBe(true)
  expect(showcaseText([])).toContain('Click a mark to see its note')
  expect(showcaseText([]).includes("toolStyle")).toBe(true)
  expect(showcaseText([]).includes("toolOutput")).toBe(true)
  expect(showcaseText([])).toContain('toolOutput: rows')
  expect(showcaseText([])).toContain('`thinkingStyle` in `/config` to `summary`')
  expect(showcaseText([])).toContain('copyButtonStyle')
  expect(showcaseText([])).toContain('textCopyButtons')
  expect(showcaseText([])).toContain('sectionCopyButtons')
  expect(showcaseText([])).toContain('Set `cellCopy` to `true` and, in the terminal, press a table cell to copy its text')
  expect(showcaseText([])).toContain('promptCopyButtons')
  expect(showcaseText([])).toContain('Set `diagramOpen` in `/config` and on macOS that line and every drawn diagram get a `⤢ open` button')
  expect(showcaseText([])).toContain('each block shows a dim ⧉ instead: point at it for its buttons')
  expect(showcaseText([])).toContain('+M more lines')
  expect(showcaseText([])).toContain('```figure')
  expect(showcaseText([])).toContain('lined up with its corner')
  expect(showcaseText([])).toContain('pie showData')
  expect(showcaseText([])).toContain('[the plan](<file:///tmp/my notes/plan.md>)')
  expect(showcaseText([])).toContain('Release  :milestone')
  expect(blocks.some(b => b.kind === 'code' && b.lines.length > 30)).toBe(true)
  expect(showcaseText([])).toContain('diff card headed `+N −M`')
  expect(showcaseText([])).toContain('code highlighted in the file\'s language')
  expect(showcaseText([])).toContain('the changed words in a deeper tint')
  expect(showcaseText([])).toContain('Files a shell command changes')
  expect(showcaseText([])).toContain('draw one line each, like Claude Code\'s own summary of a big change: `Updated <path> +N −M`. Set `shellEdits` to `diffs` in `/config` to give each the same card instead')
  expect(showcaseText([])).toContain('Set `diffStyle` in `/config` for the look: `card`, `full`, `marks` or `bar`')
  expect(showcaseText([])).toContain('The buttons draw dim and light up under the pointer; set `copyButtonStyle` to `inline`')
  expect(showcaseText([])).toContain('Set `codeStyle` in `/config` for the look: `plain`, `framed`, `filled` or `card`')
  expect(showcaseText([])).toContain('Set `pieStyle` to `bars` in `/config` for one bar per slice')
  expect(showcaseText([])).toContain('as a smooth picture in kitty and Ghostty')
  expect(showcaseText([])).toContain("A file Write creates shows its first 10 lines as numbered code in the theme's colors with no diff marks")
  expect(showcaseText([])).toContain('A file an Edit or a shell command creates shows its first 10 lines as added lines under `Created`')
  expect(showcaseText([])).toContain('one `Deleted` line that opens to its removed lines on a click')
  expect(showcaseText([])).toContain('one `Renamed old → new` line')
  expect(showcaseText([])).not.toContain('diffAddedColor')
})

test('mermaid boxes stay closed around wide labels', async () => {
  const column = (line: string, marks: RegExp, nth: number) => {
    const chars = [...line]
    const at = chars.flatMap((ch, i) => (marks.test(ch) ? [i] : []))[nth]
    return at === undefined ? -1 : width(chars.slice(0, at).join(''))
  }
  for (const source of ['graph LR\n  A[日本語テスト] --> B[終了]', 'flowchart TD\n  A[한글 라벨 상자] --> B{ko 섞인 판단}', 'sequenceDiagram\n  사용자->>서버: 요청']) {
    const art = mermaidText(source, false, 100)
    expect(art).not.toBeNull()
    expect(art!).not.toContain('\uFDD0')
    const lines = art!.split('\n')
    const top = lines.findIndex(l => l.includes('┐'))
    expect(column(lines[top + 1]!, /[│├┤]/, 1)).toBe(column(lines[top]!, /┐/, 0))
  }
})

test('mermaid boxes and lifelines stay aligned around Thai combining marks', async () => {
  const flow = mermaidText('flowchart LR\n  A[ลูกค้านัดหมาย] --> B[ส่งของ]', false, 100)
  expect(flow).toContain('ลูกค้านัดหมาย')
  expect(new Set(flow!.split('\n').map(width)).size).toBe(1)
  const seq = mermaidText('sequenceDiagram\n  participant H as hub\n  participant S as ร้าน\n  H->>S: ส่งยอดขายวันนี้', false, 100)!.split('\n')
  expect(seq.join('\n')).toContain('ส่งยอดขายวันนี้')
  expect(width(seq[1]!)).toBe(width(seq[0]!))
  const label = seq.findIndex(l => l.includes('ส่งยอดขายวันนี้'))
  expect(width(seq[label]!)).toBe(width(seq[label + 1]!))
})

test('a character written as an entity keeps its place beside a folded Thai label', async () => {
  const art = mermaidText('flowchart LR\n  A["นั"] --> B["#61952;"] --> C["#13312;"]', false, 100)!
  expect(art.match(/นั/g)).toHaveLength(1)
  expect(art).toContain('\uf200')
  expect(art).toContain('\u3400')
})

test('a state diagram gives a transition label a row of its own, off the boxes', async () => {
  const art = mermaidText('stateDiagram-v2\n  Idle --> Pooled\n  Pooled --> Running : lease', false, 100)!
  expect(art.split('\n').find(line => line.includes('lease'))).not.toMatch(/[─╭╮╰╯┌┐└┘┬┴]/)
  const plain = 'stateDiagram-v2\n  Idle --> Pooled\n  Pooled --> Running'
  expect(mermaidText(plain, false, 100)!.split('\n').length).toBeLessThan(art.split('\n').length)
  for (const source of ['%% pool\nstateDiagram-v2\n  Pooled --> Running : lease', '%%{init: {"theme":"dark"}}%%\nstateDiagram-v2\n  Pooled --> Running : lease', 'stateDiagram-v2\n  Pooled --> Running : lease\n  state Busy {\n    direction LR\n    A --> B\n  }']) {
    expect(mermaidText(source, false, 100)!.split('\n').find(line => line.includes('lease'))).not.toMatch(/[─╭╮╰╯┌┐└┘┬┴]/)
  }
  expect(mermaidText('stateDiagram-v2\n  direction LR\n  Pooled --> Running : lease', false, 100)).toContain('lease')
})

test('state diagrams keep states named in letters the layout folds or pads', async () => {
  for (const name of ['𠀀', 'ร้าน', '开始']) {
    const art = mermaidText(`stateDiagram-v2\n  ${name} --> Done\n  Done --> [*]`, false, 100)!
    expect(art).toContain(name)
    expect(new Set(art.split('\n').filter(l => /[╭│╰]/.test(l)).map(width)).size).toBe(1)
  }
})

const boxed = (source: string) => {
  const art = mermaidText(source, false, 100)!
  return [art, art.match(/┌/g)?.length ?? 0] as const
}

test('a flowchart draws nodes whose ids are written in any script', async () => {
  for (const [from, to] of [['开始', '结束'], ['เริ่มต้น', 'จบ'], ['התחלה', 'סוף'], ['시작', '끝'], ['Début', 'fin-été'], ['Start', '结束']]) {
    for (const arrow of [' --> ', '-->', ' -->|ok| ', '--ok-->']) {
      const [art, boxes] = boxed(`flowchart LR\n  ${from}${arrow}${to}\n  ${to} --> Z`)
      expect(art).toContain(from!)
      expect(art).toContain(to!)
      expect(boxes).toBe(3)
      expect(art.match(/►/g)).toHaveLength(2)
      expect(new Set(art.split('\n').map(width)).size).toBe(1)
    }
  }
})

test('a space that is not ASCII stays out of a flowchart node id', async () => {
  expect(mermaidText('flowchart LR\n  A\u00a0--> B\n  B --> A', false, 100)).toBe(mermaidText('flowchart LR\n  A --> B\n  B --> A', false, 100))
})

test('style, class and subgraph lines naming ids in any script add no boxes of their own', async () => {
  const [styled, two] = boxed('flowchart LR\n  开始:::重要 --> 结束\n  classDef 重要 fill:#f00\n  class 开始,结束 重要\n  style 结束 fill:#0f0')
  expect(two).toBe(2)
  expect(styled).not.toMatch(/class|style|重要/)
  const [grouped, three] = boxed('flowchart LR\n  subgraph 前端 [Front]\n    开始 --> 结束\n  end')
  expect(three).toBe(3)
  expect(grouped).toContain('Front')
  expect(grouped).not.toContain('前端')
})

test('a diagram with nothing to draw shows its source', async $ => {
  for (const source of ['flowchart LR', 'flowchart LR\n  !? --> ??', 'stateDiagram-v2\n  !? --> ??']) {
    expect(mermaidText(source, false, 100)).toBeNull()
    const ui = await $.ui.mount(mount('```mermaid\n' + source + '\n```'))
    expect(await ui.find({ type: 'Text', text: /^diagram failed to render$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: source.split('\n').at(-1)!.trim() })).toBeDefined()
    await ui.unmount()
  }
})

test('mermaid boxes stay closed around keycaps and letters with a combining accent', async () => {
  for (const label of ['1\u20e3', '1\ufe0f\u20e3 go', 'cafe\u0301']) {
    const art = mermaidText(`flowchart LR\n  A[${label}] --> B[end]`, false, 100)!
    expect(art).toContain(label)
    expect(new Set(art.split('\n').map(width)).size).toBe(1)
  }
})

test('flowchart edges written without spaces draw the same as with spaces', async () => {
  for (const [compact, spaced] of [
    ['flowchart LR\n  A-->B-->C', 'flowchart LR\n  A --> B --> C'],
    ['flowchart LR\n  my-node-->other-node', 'flowchart LR\n  my-node --> other-node'],
    ['graph TD\n  A-.->B==>C---D', 'graph TD\n  A -.-> B ==> C --- D'],
    ['flowchart LR\n  A-->|yes|B', 'flowchart LR\n  A -->|yes| B'],
    ['flowchart LR\n  A[Start]-->B{ok?}', 'flowchart LR\n  A[Start] --> B{ok?}'],
  ]) {
    const art = mermaidText(spaced!, false, 100)
    expect(art).not.toBeNull()
    expect(mermaidText(compact!, false, 100)).toBe(art)
  }
})

test('a mounted diagram with wide labels draws its box borders on the same column', async $ => {
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...mount('```mermaid\ngraph LR\n  A[한글 라벨] --> B[終了]\n```', 160), surface })
    const label = drawn(await ui.find({ type: 'Text', text: /한글 라벨/ }))
    const top = drawn(await ui.find({ type: 'Text', text: /┐/ }))
    expect(label).not.toContain('\uFDD0')
    expect(width(label.trimEnd())).toBe(width(top.trimEnd()))
    await ui.unmount()
  }
})

test('a flowchart draws the same whatever order its edges are declared in', async () => {
  for (const dir of ['TD', 'TB', 'BT', 'LR', 'RL']) {
    const art = mermaidText(`flowchart ${dir}\n  A --> C\n  B --> C\n  C --> D`, false, 100)
    expect(art).not.toBeNull()
    expect(mermaidText(`flowchart ${dir}\n  C --> D\n  A --> C\n  B --> C`, false, 100)).toBe(art)
  }
})

const ISSUE_647 = [
  'flowchart LR',
  '    subgraph P["① 넣는 쪽 (입수 작업)"]',
  '        A1["첫째 입수<br/>소스 가 · 소스 나"]',
  '        A2["둘째 입수<br/>소스 다 · 소스 라"]',
  '        A3["셋째 입수<br/>소스 마 · 소스 바"]',
  '    end',
  '    subgraph D["② 저장소"]',
  '        G["API"]',
  '        M[("DB<br/>main_db<br/>aspect_table")]',
  '        E[("검색 색인")]',
  '    end',
  '    subgraph C["③ 쓰는 쪽"]',
  '        U1["데이터카탈로그<br/>생성로직 · 예시쿼리 탭"]',
  '        U2["도구 · text-to-SQL"]',
  '        B["설명 배치<br/>매일 04:27"]',
  '    end',
  '    A1 & A2 & A3 -->|엔터티 저장| G',
  '    G --> M & E',
  '    U1 & U2 -->|읽기| G',
  '    B -->|"전체 읽기 39만 건"| G',
  '    B -->|AI 설명 되쓰기| G',
].join('\n')

test('a subgraph stacked under another keeps its title on its own row above its first node (#647)', () => {
  const lines = mermaidText(ISSUE_647, false, 200)!.split('\n')
  const title = lines.findIndex(l => /^│\s+③ 쓰는 쪽\s+│/.test(l))
  expect(title).toBeGreaterThan(0)
  expect(lines[title - 1]).toMatch(/^┌─+┐/)
  const node = lines.findIndex(l => l.includes('데이터카탈로그'))
  expect(node).toBeGreaterThan(title)
  expect(lines[title]).not.toMatch(/데이터|도구|설명/)
  expect(lines.some(l => /^└─[┬┼]/.test(l) || /^┌─[┬┼]/.test(l))).toBe(false)
})

test('two labeled edges between the same two nodes keep both labels readable (#647)', () => {
  const art = mermaidText(ISSUE_647, false, 200)!
  expect(art).toContain('전체 읽기 39만 건')
  expect(art).toContain('AI 설명 되쓰기')
  const plain = mermaidText('flowchart LR\n  A -->|first label| B\n  A -->|second label| B', false, 200)!
  expect(plain).toContain('first label')
  expect(plain).toContain('second label')
})

test('a flowchart edge back to the first node draws its whole line', async () => {
  for (const dir of ['LR', 'RL', 'TD', 'BT']) {
    const art = mermaidText(`flowchart ${dir}\n  A[start] --> B[read]\n  B --> C[calc]\n  C --> D[check]\n  D --> A`, false, 100)!
    expect(art.match(/[►◄▲▼]/g)?.length).toBe(4)
    expect(art.split('\n').filter(l => /^\s*│.*[┬┴]/.test(l))).toEqual([])
  }
})

test('a label on an edge routed back around the nodes sits on the long run, not over the line leaving the box (#667)', () => {
  const lines = mermaidText('flowchart TD\n  J[Java 25] -->|needs| G[Gradle 9.1+]\n  G -->|needs| B[Boot 4 Gradle plugin]\n  B -.->|does not need| J', false, 100)!.split('\n')
  expect(lines.find(l => l.includes('Boot 4'))).toMatch(/plugin ├┄+┘$/)
  expect(lines.find(l => l.includes('does not need'))).toMatch(/^[ │]+does not need$/)
  expect(lines.find(l => l.includes('Java 25'))).toMatch(/│◄┄+┐$/)
})

test('an inline edge label with no spaces around it draws like the spaced form (#667)', () => {
  for (const [tight, spaced] of [['-.optional.->', '-. optional .->'], ['--optional-->', '-- optional -->'], ['==optional==>', '== optional ==>']]) {
    const art = mermaidText(`flowchart LR\n  A[Start] ${tight} J[Java 21]`, false, 100)!
    expect(art).toContain('Java 21')
    expect(art).toContain('optional')
    expect(art).toBe(mermaidText(`flowchart LR\n  A[Start] ${spaced} J[Java 21]`, false, 100)!)
  }
})

test('two edges in opposite directions between the same nodes take separate routes, each with its own label and arrowhead (#660)', () => {
  const pair = '  D[(db)] -->|reads| A[agent one]\n  A -->|writes| D'
  for (const [source, arrows] of [[`flowchart TD\n${pair}\n  W[web] -->|search| A`, 3], [`flowchart TD\n${pair}`, 2], [`flowchart LR\n${pair}`, 2], [`flowchart BT\n${pair}`, 2], [`flowchart RL\n${pair}`, 2]] as const) {
    const art = mermaidText(source, false, 99)!
    const lines = art.split('\n')
    expect(art.match(/[►◄▲▼]/g)?.length).toBe(arrows)
    for (const label of ['reads', 'writes']) expect(lines.filter(l => new RegExp(`(^|[^a-z])${label}([^a-z]|$)`).test(l)).length).toBe(1)
    expect(lines.findIndex(l => l.includes('reads'))).not.toBe(lines.findIndex(l => l.includes('writes')))
  }
})

test('a label stays off a vertical run too short to hold it and the arrowhead', () => {
  const lines = mermaidText('flowchart LR\n  A[client] -->|request| B[server]\n  B -->|response| A', false, 99)!.split('\n')
  expect(lines.find(l => l.includes('client'))).toMatch(/^│ client ├─*request─*►│ server │$/)
  expect(lines.some(l => /^\s+▲\s+│$/.test(l))).toBe(true)
  expect(lines.find(l => l.includes('response'))).toMatch(/^\s+└─+response─+┘$/)
})

test('every diagram on the help screen draws as art', async () => {
  const diagrams = parse(showcaseText(Object.keys(PRESETS)), hl).flatMap(b => (b.kind === 'code' && b.lang === 'mermaid' ? [b.lines.join('\n')] : []))
  expect(diagrams.length).toBe(13)
  for (const source of diagrams) expect(mermaidText(source, false, 100)).not.toBeNull()
})

test('the help screen fits one screen: few blocks, two alerts, a table, a list and two drawn charts', async () => {
  const blocks = parse(helpText(Object.keys(PRESETS)), hl)
  expect(blocks.length <= 12).toBe(true)
  expect(blocks.filter(b => b.kind === 'alert').length).toBe(2)
  for (const kind of ['heading', 'table', 'list']) expect(blocks.some(b => b.kind === kind)).toBe(true)
  expect(blocks.some(b => b.kind === 'list' && b.items.some(i => i.task !== undefined))).toBe(true)
  expect(blocks.some(b => b.kind === 'paragraph' && b.inline.some(n => n.kind === 'link'))).toBe(true)
  expect(helpText(Object.keys(PRESETS))).toContain('/prismantis copy')
  expect(helpText([])).toContain('`/prismantis setup`')
  expect(showcaseText([])).toContain('`/prismantis setup`')
  expect(helpText([])).toContain('`random`')
  expect(showcaseText([])).toContain('/prismantis theme random')
  expect(helpText([])).toContain('HTML (macOS/Linux)')
  expect(helpText([])).toContain('`desktopColors` to `match`')
  expect(showcaseText([])).toContain('`desktopColors` to `match`')
  expect(helpText([])).toContain('`backdrop` (`still`, `grid`, `glow`)')
  expect(showcaseText([])).toContain('`backdrop` draws a `still` gradient')
  expect(helpText([])).toContain('`flowStyle` (`cards`, `outline`)')
  expect(showcaseText([])).toContain('set `flowStyle` to `cards` in `/config`')
  expect(helpText([])).toContain('PNG image (macOS/Windows)')
  const diagrams = blocks.flatMap(b => (b.kind === 'code' && b.lang === 'mermaid' ? [b.lines.join('\n')] : []))
  expect(diagrams.length).toBe(2)
  for (const source of diagrams) expect(mermaidText(source, false, 100)).not.toBeNull()
})

test('the help screen draws as command output', async $ => {
  const ui = await $.ui.mount({
    plugin: 'prismantis',
    component: 'CommandOutput' as const,
    props: { command: 'prismantis', args: 'demo', text: showcaseText(Object.keys(PRESETS)), isErrored: false },
    viewport: { columns: 100, rows: 40 },
    surface: 'terminal' as const,
  })
  expect(await ui.find({ type: 'Box', text: /prismantis/ })).toBeDefined()
  await ui.unmount()
})

test('drawn replies add no emoji-capable glyphs', async $ => {
  const text = ['sequenceDiagram\n  A->>B: go\n  B-->>A: ok', 'classDiagram\n  direction LR\n  A <|-- B\n  C --> D', 'graph RL\n  A-->B'].map(d => '```mermaid\n' + d + '\n```').join('\n\n')
  const figure = ['```figure', 'a {accent:──▶} b {accent:◀──} c', '```'].join('\n')
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...mount(`${text}\n\n${figure}`), surface })
    expect((await ui.find({ type: 'Text', text: /\p{Extended_Pictographic}/u }))?.text).toBeUndefined()
    await ui.unmount()
  }
})

test('a table art button copies boxed text ready for Slack', async ($, on) => {
  const copied = stubClipboard(on)
  const ui = await $.ui.mount(mount('| Queue | Sent |\n|---|--:|\n| tasks-east | 24 |\n| west | 0 |'))
  const art = (await ui.findAll({ type: 'Button' }))[1]
  await ui.press({ key: art!.key! })
  expect(copied).toEqual([[
    '```',
    '┌────────────┬──────┐',
    '│   Queue    │ Sent │',
    '├────────────┼──────┤',
    '│ tasks-east │   24 │',
    '├────────────┼──────┤',
    '│ west       │    0 │',
    '└────────────┴──────┘',
    '```',
  ].join('\n')])
  await ui.unmount()
})

test('bidi marks take no column, so a table cell that holds one is not drawn a column too wide', async () => {
  expect(width('\u200f13/10')).toBe(5)
  expect(width('\u200ekubectl\u200e')).toBe(7)
  expect(width('\u2067שלום\u2069')).toBe(4)
  const [table] = parse('| day | result |\n|---|---|\n| \u200f13/10 | ok |', hl)
  if (table?.kind !== 'table') throw new Error('not a table')
  expect(tableArt(table).split('\n')[1]!.split('┬')[0]).toBe(`┌${'─'.repeat(7)}`)
})

test('wide table art wraps long cells to stay 100 columns wide', async () => {
  const long = 'Wrong. With no default, databag_config raises No config key is found, so the render fails and nothing is applied, which is the fail-closed behaviour we want.'
  const [table] = parse(`| Codebot says | Verdict |\n|---|---|\n| A missing x_seen_by renders an empty value | ${long} |`, hl)
  if (table?.kind !== 'table') throw new Error('not a table')
  const lines = tableArt(table).split('\n')
  const body = lines.slice(1, -1)
  expect(body.every(l => [...l].length === [...body[0]!].length && [...l].length <= 100)).toBe(true)
  expect(body.length > 6).toBe(true)
  expect(body.filter(l => l.startsWith('│')).slice(1).map(l => l.split('│')[2]!.trim()).join(' ')).toBe(long)
})

test('short table columns keep their width next to a very wide one', async () => {
  const links = Array.from({ length: 4 }, (_, i) => `https://example.com/releases/${100 + i}/notes`).join(' , ')
  const [table] = parse(`| # | Pri | Task | Link |\n|---|---|---|---|\n| 10 | 🔵 P2 | Approved, not merged | ${links} |`, hl)
  if (table?.kind !== 'table') throw new Error('not a table')
  const cells = tableArt(table).split('\n').slice(1, -1).filter(l => l.startsWith('│')).map(l => l.split('│').slice(1, 4).map(c => c.trim()))
  expect(cells[1]).toEqual(['10', '🔵 P2', 'Approved, not merged'])
})

test('table art keeps a long path whole when the other wide column can give way', async () => {
  const path = 'src/services/reporting/exports/monthly_pdf_writer.py'
  const change = 'The monthly export now writes one summary file per region and uploads them after the nightly run is done'
  const [table] = parse(`| # | File | Change |\n|---|---|---|\n| 1 | ${path} | ${change} |`, hl)
  if (table?.kind !== 'table') throw new Error('not a table')
  expect(tableArt(table).split('\n').some(l => l.includes(path))).toBe(true)
})

test('copy reply copies the whole reply as written, Hebrew in reading order', { options: { rtl: 'warp' } }, async ($, on) => {
  const copied = stubClipboard(on)
  const text = 'שלום חברים, זו הדגמה של prismantis.\n\n| a | b |\n|---|---|\n| 1 | 2 |'
  const ui = await $.ui.mount(mount(text))
  const reply = (await ui.findAll({ type: 'Button' })).find(b => b.props.label === '⧉ copy reply')
  await ui.press({ key: reply!.key! })
  expect(copied).toEqual([text])
  await ui.unmount()
})

test('copy reply copies a reply past the text cap whole', async ($, on) => {
  const copied = stubClipboard(on)
  const text = `List:\n\n${Array.from({ length: 3000 }, (_, i) => `- item ${i} with \`code\` and **bold**`).join('\n')}\n\nTAIL MARKER`
  const ui = await $.ui.mount(mount(text))
  expect(await ui.find({ type: 'Text', text: /TAIL MARKER/ })).toBeUndefined()
  const reply = (await ui.findAll({ type: 'Button' })).find(b => b.props.label === '⧉ copy reply')
  await ui.press({ key: reply!.key! })
  expect(copied).toEqual([text])
  await ui.unmount()
})

test('a one-paragraph English block gets no copy reply button', async $ => {
  const ui = await $.ui.mount(mount('Checking the tests next.'))
  expect((await ui.findAll({ type: 'Button' })).some(b => b.props.label === '⧉ copy reply')).toBe(false)
  await ui.unmount()
})

const userPrompt = (text: string, surface: 'terminal' | 'desktop') =>
  ({ plugin: 'prismantis', component: 'UserMessage' as const, props: { text, origin: { kind: 'composer' } as never, isExpanded: true }, viewport: { columns: 80, rows: 20 }, surface })

for (const promptStyle of ['bubble', 'chevron'] as const) for (const copyButtonStyle of ['dim', 'hover'] as const) test(`promptCopyButtons puts a ${copyButtonStyle} copy under a ${promptStyle} prompt that copies it as typed, paste included`, { options: { promptCopyButtons: true, promptStyle, copyButtonStyle } }, async ($, on) => {
  const copied = stubClipboard(on)
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount(userPrompt('look at **this**\n<pasted_content id="9649">\n{ "on": true }\n</pasted_content id="9649">\nthanks', surface))
    const button = (await ui.findAll({ type: 'Button' })).find(b => b.props.label === '⧉ copy')
    await ui.press({ key: button!.key! })
    await ui.unmount()
  }
  expect(copied).toEqual(['look at **this**\n{ "on": true }\nthanks', 'look at **this**\n{ "on": true }\nthanks'])
})

test('promptCopyButtons puts a copy under the engine prompt with promptStyle off', { options: { promptCopyButtons: true, promptStyle: 'off' } }, async ($, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  const copied = stubClipboard(on)
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount(userPrompt('fix the failing test', surface))
    expect(await ui.find({ type: 'Text', text: /^engine$/ })).toBeDefined()
    const button = (await ui.findAll({ type: 'Button' })).find(b => b.props.label === '⧉ copy')
    await ui.press({ key: button!.key! })
    await ui.unmount()
  }
  expect(copied).toEqual(['fix the failing test', 'fix the failing test'])
})

test('a prompt that opens and ends with a paste copies without the blank lines around it', { options: { promptCopyButtons: true } }, async ($, on) => {
  const copied = stubClipboard(on)
  const ui = await $.ui.mount(userPrompt('\n\n<pasted_content id="dd4d">\nline one\nline two\n</pasted_content id="dd4d">\n\n', 'desktop'))
  const button = (await ui.findAll({ type: 'Button' })).find(b => b.props.label === '⧉ copy')
  await ui.press({ key: button!.key! })
  await ui.unmount()
  expect(copied).toEqual(['line one\nline two'])
})

const noPromptButton: TestBody = async $ => {
  const ui = await $.ui.mount(userPrompt('fix the failing test', 'desktop'))
  expect((await ui.findAll({ type: 'Button' })).map(b => b.props.label)).toEqual([])
  await ui.unmount()
}

test('a prompt gets no copy button by default', noPromptButton)

test('a prompt gets no copy button with copyButtons off', { options: { copyButtons: false, promptCopyButtons: true } }, noPromptButton)

test('only http, https and file links become terminal hyperlinks', async ($, on) => {
  claudeAt(on, '2.1.289')
  mock.env(on, { FORCE_HYPERLINK: '1' })
  if (!(await linksHttp($.ui.mount(mount('[x](http://example.com)'))))) return
  const ui = await $.ui.mount(mount('[docs](https://example.com) [dev](http://localhost:3000) [plain](http://example.com) [mail](mailto:a@example.com) [run](javascript:alert(1)) [/etc/hosts.txt](file:///etc/hosts.txt)'))
  const links = (await ui.findAll({ type: 'Link' })).map(l => l.props.href)
  expect(links).toEqual(['https://example.com', 'http://localhost:3000', 'http://example.com', 'file:///etc/hosts.txt'])
  expect(await ui.find({ type: 'Text', text: /^run \(javascript:alert\(1\)\)$/ })).toBeDefined()
  await ui.unmount()
})

test('a named link drops its own underline so the terminal hyperlink style shows', async $ => {
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...mount('[prismantis on GitHub](https://github.com/NahumLitvin/prismantis)'), surface })
    const [link] = await ui.findAll({ type: 'Link' })
    const label = await ui.find({ type: 'Text', text: /^prismantis on GitHub$/ })
    expect(link?.props.href).toBe('https://github.com/NahumLitvin/prismantis')
    expect(label?.props.color).toBe(PRESETS['catppuccin-mocha'].link)
    expect(label?.props.underline).toBeFalsy()
    await ui.unmount()
  }
})

test('plain http links and bare URLs are hyperlinks drawn in the link color on the terminal', async ($, on) => {
  claudeAt(on, '2.1.289')
  if (!(await linksHttp($.ui.mount(mount('[x](http://example.com)'))))) return
  const ui = await $.ui.mount(mount('[plain http](http://example.com) http://example.org/raw https://example.com/raw'))
  expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(['http://example.com', 'http://example.org/raw', 'https://example.com/raw'])
  for (const text of [/^plain http$/, /^http:\/\/example\.org\/raw$/, /^https:\/\/example\.com\/raw$/]) {
    const drawnText = await ui.find({ type: 'Text', text })
    expect(drawnText?.props.color).toBe(PRESETS['catppuccin-mocha'].link)
    expect(drawnText?.props.underline).toBeFalsy()
  }
  await ui.unmount()
})

for (const hyperlinks of ['0', '1'] as const) {
  test(`bare URLs omit Link label when FORCE_HYPERLINK=${hyperlinks} so terminals without hyperlinks do not draw them twice`, async ($, on) => {
    mock.env(on, { FORCE_HYPERLINK: hyperlinks })
    const sample = 'look here: https://example.com/a#overview and https://zh.wikipedia.org/wiki/臺灣'
    for (const surface of ['terminal', 'desktop'] as const) {
      for (const spec of [{ ...mount(sample), surface }, userPrompt(sample, surface)] as const) {
        const ui = await $.ui.mount(spec)
        const links = await ui.findAll({ type: 'Link' })
        expect(links.map(l => l.props.href)).toEqual([
          'https://example.com/a#overview',
          'https://zh.wikipedia.org/wiki/%E8%87%BA%E7%81%A3',
        ])
        expect(links[0]?.props.label).toBeUndefined()
        expect(links[1]?.props.label).toBe(surface === 'desktop' || hyperlinks === '1' ? 'https://zh.wikipedia.org/wiki/臺灣' : undefined)
        await ui.unmount()
      }
    }
  })
}

for (const [where, surface, base] of [
  ['on desktop, which links only https', 'desktop', '2.1.289'],
  ['on Claude Code 2.1.288, which refuses http hyperlinks', 'terminal', '2.1.288'],
  ['when the Claude Code version is unknown', 'terminal', undefined],
] as const) {
  test(`plain http links draw as plain text ${where}`, async ($, on) => {
    if (base) claudeAt(on, base)
    const ui = await $.ui.mount({ ...mount('[plain http](http://example.com) http://example.org/raw https://example.com/raw'), surface })
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(['https://example.com/raw'])
    for (const text of [/^plain http \(http:\/\/example\.com\)$/, /^http:\/\/example\.org\/raw$/]) {
      const drawnText = await ui.find({ type: 'Text', text })
      expect(drawnText).toBeDefined()
      expect(drawnText?.props.color).toBeUndefined()
    }
    expect((await ui.find({ type: 'Text', text: /^https:\/\/example\.com\/raw$/ }))?.props.color).toBe(PRESETS['catppuccin-mocha'].link)
    await ui.unmount()
  })
}

test('http hyperlinks start at Claude Code 2.1.289', () => {
  for (const base of ['2.1.289', '2.1.289-dev', '2.1.296', '2.1.1000', '2.2.0', '3.0.0']) expect(takesHttpLinks(base)).toBe(true)
  for (const base of ['2.1.288', '2.1.287', '2.0.999', '1.9.400', 'dev', '', undefined]) expect(takesHttpLinks(base)).toBe(false)
})

const EDITOR_LINKS = '[note](vscode://file/C:/src/notes.md:12) [insiders](vscode-insiders://file/home/me/app.ts) [cursor](cursor://file/C:/src/app.ts:3:5) [windsurf](windsurf://file/home/me/run.py:7) [zed](zed://file/home/me/main.rs:9:2) [idea](idea://open?file=/Users/me/project/MessageType.kt&line=5) [clone](vscode://vscode.git/clone?url=https://example.com/x.git) [zclone](zed://git/clone?repo=https://example.com/x.git) [settings](zed://settings) [isettings](idea://settings)'

test('Editor file links become terminal hyperlinks from Claude Code 2.1.294', async ($, on) => {
  claudeAt(on, '2.1.294')
  if (!(await linksHttp($.ui.mount(mount('[x](vscode://file/C:/x.md)'))))) return
  const ui = await $.ui.mount(mount(EDITOR_LINKS))
  expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual([
    'vscode://file/C:/src/notes.md:12',
    'vscode-insiders://file/home/me/app.ts',
    'cursor://file/C:/src/app.ts:3:5',
    'windsurf://file/home/me/run.py:7',
    'zed://file/home/me/main.rs:9:2',
    'idea://open?file=/Users/me/project/MessageType.kt&line=5',
  ])
  expect(await ui.find({ type: 'Text', text: /^clone \(vscode:\/\/vscode\.git\/clone\?url=https:\/\/example\.com\/x\.git\)$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^zclone \(zed:\/\/git\/clone\?repo=https:\/\/example\.com\/x\.git\)$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^settings \(zed:\/\/settings\)$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^isettings \(idea:\/\/settings\)$/ })).toBeDefined()
  await ui.unmount()
})

for (const [where, surface, base] of [
  ['on desktop, which links only https', 'desktop', '2.1.294'],
  ['on Claude Code 2.1.293', 'terminal', '2.1.293'],
  ['when the Claude Code version is unknown', 'terminal', undefined],
] as const) {
  test(`Editor file links draw as plain text ${where}`, async ($, on) => {
    if (base) claudeAt(on, base)
    const ui = await $.ui.mount({ ...mount(EDITOR_LINKS), surface })
    expect(await ui.findAll({ type: 'Link' })).toHaveLength(0)
    expect(await ui.find({ type: 'Text', text: /^note \(vscode:\/\/file\/C:\/src\/notes\.md:12\)$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^zed \(zed:\/\/file\/home\/me\/main\.rs:9:2\)$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^idea \(idea:\/\/open\?file=\/Users\/me\/project\/MessageType\.kt&line=5\)$/ })).toBeDefined()
    await ui.unmount()
  })
}

const APP_LINK_SAMPLES = '[note](obsidian://open?vault=notes&file=todo) [path](OBSIDIAN:///notes/todo.md) [search](obsidian://search?query=x) [opener](obsidian://openx) [diagnostics](ms-msdt:/id) [lookalike](obsidianx://open)'

const inline = (text: string) => ({ ...mount(text), viewport: { columns: 120, rows: 40, isFullscreen: false } })

test('Obsidian links that open a note become terminal hyperlinks outside fullscreen from Claude Code 2.1.294', async ($, on) => {
  claudeAt(on, '2.1.294')
  if (!(await linksHttp($.ui.mount(mount('[x](vscode://file/C:/x.md)'))))) return
  const ui = await $.ui.mount(inline(APP_LINK_SAMPLES))
  expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(['obsidian://open?vault=notes&file=todo', 'OBSIDIAN:///notes/todo.md'])
  await ui.unmount()
})

for (const [where, surface, base, isFullscreen] of [
  ['on desktop, which links only https', 'desktop', '2.1.294', false],
  ['on Claude Code 2.1.293', 'terminal', '2.1.293', false],
  ['when the Claude Code version is unknown', 'terminal', undefined, false],
  ['in fullscreen, where Claude Code opens only allowlisted schemes', 'terminal', '2.1.294', true],
  ['when the screen mode is unknown', 'terminal', '2.1.294', undefined],
] as const) {
  test(`Obsidian links draw as plain text ${where}`, async ($, on) => {
    if (base) claudeAt(on, base)
    const ui = await $.ui.mount({ ...mount(APP_LINK_SAMPLES), surface, viewport: { columns: 120, rows: 40, isFullscreen } })
    expect(await ui.findAll({ type: 'Link' })).toHaveLength(0)
    expect(await ui.find({ type: 'Text', text: /^note \(obsidian:\/\/open\?vault=notes&file=todo\)$/ })).toBeDefined()
    await ui.unmount()
  })
}

test('Orca opens no app links outside fullscreen, so editor, Obsidian and Slack app links show their address or keep the web one', { options: { slackTeams: 'example.slack.com=T0123456789' } }, async ($, on) => {
  claudeAt(on, '2.1.294')
  mock.env(on, { TERM_PROGRAM: 'Orca', TERM: 'xterm-256color', FORCE_HYPERLINK: '1' })
  if (!(await linksHttp($.ui.mount({ ...mount('[x](vscode://file/C:/x.md)'), viewport: { columns: 120, rows: 40, isFullscreen: true } })))) return
  const slack = 'https://example.slack.com/archives/C0123456789/p1700000000000100'
  const sample = `[note](vscode://file/home/me/notes.md:12) [vault](obsidian://open?vault=notes&file=todo) [thread](${slack}) [site](https://example.com)`
  const hrefs = async (isFullscreen: boolean) => {
    const ui = await $.ui.mount({ ...mount(sample), viewport: { columns: 200, rows: 40, isFullscreen } })
    const links = (await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))
    const shown = await ui.find({ type: 'Text', text: /^note \(vscode:\/\/file\/home\/me\/notes\.md:12\)$/ })
    await ui.unmount()
    return { links, addressShown: shown !== undefined }
  }
  expect(await hrefs(false)).toEqual({ links: [slack, 'https://example.com'], addressShown: true })
  expect(await hrefs(true)).toEqual({ links: ['vscode://file/home/me/notes.md:12', 'slack://channel?team=T0123456789&id=C0123456789&message=1700000000.000100&thread_ts=1700000000.000100', 'https://example.com'], addressShown: false })
})

test('kitty started from Orca keeps its app links outside fullscreen', async ($, on) => {
  claudeAt(on, '2.1.294')
  mock.env(on, { TERM_PROGRAM: 'Orca', TERM: 'xterm-kitty', KITTY_WINDOW_ID: '1', FORCE_HYPERLINK: '1' })
  if (!(await linksHttp($.ui.mount(mount('[x](vscode://file/C:/x.md)'))))) return
  const ui = await $.ui.mount(inline('[note](vscode://file/home/me/notes.md:12)'))
  expect((await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))).toEqual(['vscode://file/home/me/notes.md:12'])
  await ui.unmount()
})

const SLACK_LINKS = '[root](https://example.slack.com/archives/C0123456789/p1700000000000100) [reply](https://acme.enterprise.slack.com/archives/C0123456789/p1700000000000200?thread_ts=1700000000.000100&cid=C0123456789) [other](https://other.slack.com/archives/C0123456789/p1700000000000100) [file](https://example.slack.com/files/U0123456789/F0123456789/x.png) [lookalike](https://example.slack.com.evil.test/archives/C0123456789/p1700000000000100)'

const SLACK_TEAMS = 'example.slack.com=T0123456789, acme.enterprise.slack.com=E0123456789'

const slackAt = (on: On, { surface = 'terminal', base = '2.1.294', hyperlinks = '1' }: { surface?: 'terminal' | 'desktop'; base?: string; hyperlinks?: string } = {}) => {
  claudeAt(on, base)
  mock.env(on, { FORCE_HYPERLINK: hyperlinks })
  return async ($: Engine) => {
    const ui = await $.ui.mount({ ...mount(SLACK_LINKS), surface, viewport: { columns: 120, rows: 40, isFullscreen: true } })
    const hrefs = (await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))
    const texts = (await ui.findAll({ type: 'Text' })).map(t => String(t.props.children ?? ''))
    await ui.unmount()
    return { hrefs, texts }
  }
}

test('Slack message links open the Slack app for their own workspace, in fullscreen too', { options: { slackTeams: SLACK_TEAMS } }, async ($, on) => {
  const targets = slackAt(on)
  if (!(await linksHttp($.ui.mount(mount('[x](vscode://file/C:/x.md)'))))) return
  expect((await targets($)).hrefs).toEqual([
    'slack://channel?team=T0123456789&id=C0123456789&message=1700000000.000100&thread_ts=1700000000.000100',
    'slack://channel?team=E0123456789&id=C0123456789&message=1700000000.000200&thread_ts=1700000000.000100',
    'https://other.slack.com/archives/C0123456789/p1700000000000100',
    'https://example.slack.com/files/U0123456789/F0123456789/x.png',
    'https://example.slack.com.evil.test/archives/C0123456789/p1700000000000100',
  ])
})

for (const [where, options, opts] of [
  ['without slackTeams', {}, {}],
  ['when slackTeams does not parse', { slackTeams: 'example.slack.com=acme&x=1' }, {}],
  ['on desktop', { slackTeams: SLACK_TEAMS }, { surface: 'desktop' }],
  ['on Claude Code 2.1.293', { slackTeams: SLACK_TEAMS }, { base: '2.1.293' }],
  ['in a terminal that draws no hyperlinks', { slackTeams: SLACK_TEAMS }, { hyperlinks: '0' }],
] as const) {
  test(`Slack message links keep their web target ${where}`, { options }, async ($, on) => {
    const { hrefs, texts } = await slackAt(on, opts)($)
    expect([...hrefs, ...texts].some(text => text.includes('slack://'))).toBe(false)
  })
}

test('a Slack reply link reads an encoded thread_ts and keeps its web target when thread_ts is not a timestamp', { options: { slackTeams: SLACK_TEAMS } }, async ($, on) => {
  claudeAt(on, '2.1.294')
  mock.env(on, { FORCE_HYPERLINK: '1' })
  if (!(await linksHttp($.ui.mount(mount('[x](vscode://file/C:/x.md)'))))) return
  const bad = 'https://example.slack.com/archives/C0123456789/p1700000000000200?thread_ts=oops'
  const ui = await $.ui.mount(mount(`[encoded](https://example.slack.com/archives/C0123456789/p1700000000000200?thread_ts=1700000000%2E000100) [bad](${bad})`))
  expect((await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))).toEqual([
    'slack://channel?team=T0123456789&id=C0123456789&message=1700000000.000200&thread_ts=1700000000.000100',
    bad,
  ])
  await ui.unmount()
})

test('a Slack link whose app target would pass the link limit keeps its web target', { options: { slackTeams: SLACK_TEAMS } }, async ($, on) => {
  claudeAt(on, '2.1.294')
  mock.env(on, { FORCE_HYPERLINK: '1' })
  if (!(await linksHttp($.ui.mount(mount('[x](vscode://file/C:/x.md)'))))) return
  const web = `https://example.slack.com/archives/C${'0'.repeat(1979)}/p1700000000000100`
  const ui = await $.ui.mount(mount(`[long](${web})`))
  expect((await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))).toEqual([web])
  await ui.unmount()
})

test('Editor file hyperlinks start at Claude Code 2.1.294', () => {
  for (const base of ['2.1.294', '2.1.294-dev', '2.1.296', '2.1.1000', '2.2.0', '3.0.0']) expect(takesEditorLinks(base)).toBe(true)
  for (const base of ['2.1.293', '2.1.289', '2.1.287', '2.0.999', 'dev', '', undefined]) expect(takesEditorLinks(base)).toBe(false)
})

const PATHS = 'Open /srv/app/main.ts, ~/notes/todo.md or ./docs/guide.md.\n\n- Line 12 of ~/notes/list.md:12\n\n| file | rows |\n|---|---|\n| /srv/data/table.csv | 4 |'

const PATH_TEXTS = ['/srv/app/main.ts', '~/notes/todo.md', './docs/guide.md.', '~/notes/list.md', '/srv/data/table.csv']

const pathColored = async (ui: { findAll: (query: { type: 'Text'; text: RegExp }) => Promise<{ props: { color?: unknown } }[]> }) => {
  for (const text of PATH_TEXTS) {
    const found = await ui.findAll({ type: 'Text', text: exact(text) })
    if (!found.some(n => n.props.color === PRESETS['catppuccin-mocha'].path)) return false
  }
  return true
}

const filesAt = (on: On, base: string | undefined, env: Record<string, string> = {}, root: string | (() => string) = '/work/app') => {
  if (base) claudeAt(on, base)
  mock.env(on, { FORCE_HYPERLINK: '1', HOME: '/home/me', ...env })
  on('session.root', () => ({ value: typeof root === 'string' ? root : root() }))
}

const folders = (on: On, dirs: string[]) => {
  on('fs.stat', (_, e, next) => (dirs.includes(e.path.replace(/\\/g, '/').replace(/^[A-Za-z]:(?=\/)/, '')) ? { value: { kind: 'dir' as const, size: 0, mtimeMs: 0, isLink: false } } : next(e)))
  return mock.clock(on)
}

test('a folder links once its stat lands, even when the engine refuses the first write because a render was drawing', async ($, on) => {
  filesAt(on, '2.1.289')
  const clock = mock.clock(on)
  on('fs.stat', (_, e) => { const path = e.path.replace(/\\/g, '/').replace(/^[A-Za-z]:(?=\/)/, ''); return path === '/work/app/sub' ? { value: { kind: 'dir' as const, size: 0, mtimeMs: 0, isLink: false } } : path === '/work/app/notes' ? { value: { kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false } } : { deny: `no such file ${e.path}` } })
  let refused = 0
  on('state.set', (_, e, next) => (e.key === 'foundPaths' && refused++ === 0 ? { deny: 'state.set: denied: it was made while ui.render is being dispatched' } : next(e)))
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount('Folder: /work/app/sub and ./sub, file /work/app/notes and ./notes'))
  await clock.advance(1000)
  expect((await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))).toEqual(['file:///work/app/sub', 'file:///work/app/sub'])
  await ui.unmount()
})

test('a folder links once its stat lands, even when slow renders keep refusing the write for over a second', async ($, on) => {
  filesAt(on, '2.1.289')
  const clock = folders(on, ['/work/app/sub'])
  on('state.set', (_, e, next) => (e.key === 'foundPaths' && clock.now() < 1500 ? { deny: 'state.set: denied: it was made while ui.render is being dispatched' } : next(e)))
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount('Folder: /work/app/sub'))
  for (let step = 0; step < 40; step++) await clock.advance(100)
  expect((await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))).toEqual(['file:///work/app/sub'])
  await ui.unmount()
})

for (const [where, env, root] of [
  ['outside WSL', {}, 'file://'],
  ['under WSL', { WSL_DISTRO_NAME: 'Ubuntu' }, 'file://wsl.localhost/Ubuntu'],
] as const) {
  test(`an absolute path in inline code links as it does in text, ${where}`, async ($, on) => {
    filesAt(on, '2.1.289', env)
    const clock = folders(on, ['/home/me/notes'])
    if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const ui = await $.ui.mount(mount('Open `/srv/app/main.ts`, `~/notes` or `/srv`, and run `npm test`.'))
    await clock.settle()
    expect((await ui.findAll({ type: 'Link' })).map(l => [l.props.label, l.props.href])).toEqual([
      ['/srv/app/main.ts', `${root}/srv/app/main.ts`],
      ['~/notes', `${root}/home/me/notes`],
    ])
    await ui.unmount()
  })
}

test('a path inside a line of a plain code block links, the words around it drawn as written', async ($, on) => {
  filesAt(on, '2.1.289')
  on('fs.stat', (_, e, next) => (/(^|\/)D:\/work\/notes\/plan\.md$/.test(e.path.replace(/\\/g, '/')) ? { value: { kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false } } : next(e)))
  const clock = folders(on, ['/home/me/notes'])
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const reply = ['```text', 'Plan: D:\\work\\notes\\plan.md, then review', 'see /srv/app/main.ts and ~/notes', 'version v1.2 is not a path', '```'].join('\n')
  const ui = await $.ui.mount(mount(reply))
  await clock.settle()
  expect((await ui.findAll({ type: 'Link' })).map(l => [l.props.label, l.props.href])).toEqual([
    ['D:\\work\\notes\\plan.md', 'file:///D:/work/notes/plan.md'],
    ['/srv/app/main.ts', 'file:///srv/app/main.ts'],
    ['~/notes', 'file:///home/me/notes'],
  ])
  expect(await ui.find({ type: 'Text', text: /^Plan: D:\\work\\notes\\plan\.md, then review$/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^version v1\.2 is not a path$/ })).toBeTruthy()
  await ui.unmount()
})

for (const [where, env, root, options] of [
  ['outside WSL', {}, 'file://', {}],
  ['under WSL', { WSL_DISTRO_NAME: 'Ubuntu' }, 'file://wsl.localhost/Ubuntu', {}],
  ['in Windows Terminal', {}, 'file://', { rtl: 'windows-terminal' }],
] as const) {
  test(`a line that is a path in a plain code block links as it does in inline code, ${where}`, { options }, async ($, on) => {
    filesAt(on, '2.1.289', env)
    on('fs.stat', (_, e, next) => (/(^|\/)D:\/work\/notes\/plan\.md$/.test(e.path.replace(/\\/g, '/')) ? { value: { kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false } } : next(e)))
    const clock = folders(on, ['/home/me/notes'])
    if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const reply = ['```text', '/srv/app/main.ts', '  ~/notes', '/srv', 'npm test', '/srv/run.sh', 'D:\\work\\notes\\plan.md', '```', '', '```', '/srv/app/other.ts', '```', '', '```ts', '/srv/app/typed.ts', '```'].join('\n')
    const ui = await $.ui.mount(mount(reply))
    await clock.settle()
    const links = await ui.findAll({ type: 'Link' })
    expect(links.map(l => [l.props.label, l.props.href])).toEqual([
      ['/srv/app/main.ts', `${root}/srv/app/main.ts`],
      ['~/notes', `${root}/home/me/notes`],
      ['D:\\work\\notes\\plan.md', 'file:///D:/work/notes/plan.md'],
      ['/srv/app/other.ts', `${root}/srv/app/other.ts`],
    ])
    expect(await ui.find({ type: 'Text', text: /^ {2}~\/notes$/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /^\/srv\/app\/typed\.ts$/ })).toBeTruthy()
    await ui.unmount()
  })
}

test('under WSL a drive path is stat-ed where Linux mounts it, and links to the drive', async ($, on) => {
  filesAt(on, '2.1.289', { WSL_DISTRO_NAME: 'Ubuntu' })
  const clock = mock.clock(on)
  const stats: string[] = []
  on('fs.stat', (_, e) => {
    const path = e.path.replace(/\\/g, '/')
    stats.push(path)
    return path.endsWith('/mnt/d/work/notes/plan.md') ? { value: { kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false } } : { deny: `no such file ${e.path}` }
  })
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount('Plan: D:\\work\\notes\\plan.md'))
  await clock.settle()
  expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(['file:///D:/work/notes/plan.md'])
  expect(stats.some(path => path.endsWith('/mnt/d/work/notes/plan.md'))).toBe(true)
  await ui.unmount()
})

const withoutLinks = (node: unknown): unknown => {
  if (node === null || typeof node !== 'object') return node
  const { type, props, children } = node as { type?: string; props?: Record<string, unknown>; children?: unknown[] }
  if (type === 'Link') return props?.label
  const { key: _key, ...rest } = props ?? {}
  return { type, props: rest, children: children?.map(withoutLinks) }
}

for (const [where, env, root] of [
  ['outside WSL', {}, 'file://'],
  ['under WSL', { WSL_DISTRO_NAME: 'Ubuntu' }, 'file://wsl.localhost/Ubuntu'],
] as const) {
  test(`paths in a paragraph, a list and a table link to their files ${where}`, async ($, on) => {
    filesAt(on, '2.1.289', env)
    if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const ui = await $.ui.mount(mount(PATHS))
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(
      ['/srv/app/main.ts', '/home/me/notes/todo.md', '/work/app/docs/guide.md', '/home/me/notes/list.md', '/srv/data/table.csv'].map(path => `${root}${path}`))
    expect(await pathColored(ui)).toBe(true)
    await ui.unmount()
  })

  test(`file:// markdown links become hyperlinks ${where}`, async ($, on) => {
    filesAt(on, '2.1.289', env)
    if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const ui = await $.ui.mount(mount('[/home/me/notes.md](file:///home/me/notes.md) [/srv/x.log](file://localhost/srv/x.log) [C:\\Users\\me\\x.txt](file:///C:/Users/me/x.txt) [\\\\server\\share\\x.txt](file://server/share/x.txt)'))
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual([`${root}/home/me/notes.md`, root === 'file://' ? 'file://localhost/srv/x.log' : `${root}/srv/x.log`, 'file:///C:/Users/me/x.txt', 'file://server/share/x.txt'])
    expect((await ui.find({ type: 'Text', text: /^\/home\/me\/notes\.md$/ }))?.props.color).toBe(PRESETS['catppuccin-mocha'].link)
    await ui.unmount()
  })
}

const FULLSCREEN = { columns: 120, rows: 40, isFullscreen: true }

test('under WSL in fullscreen, paths still link under wsl.localhost, since Windows Terminal takes a Ctrl+click on a link itself and opens no host-less Linux path', async ($, on) => {
  filesAt(on, '2.1.289', { WSL_DISTRO_NAME: 'Ubuntu' })
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount({ ...mount(PATHS), viewport: FULLSCREEN })
  expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(
    ['/srv/app/main.ts', '/home/me/notes/todo.md', '/work/app/docs/guide.md', '/home/me/notes/list.md', '/srv/data/table.csv'].map(path => `file://wsl.localhost/Ubuntu${path}`))
  await ui.unmount()
})

test('under WSL in fullscreen, a tool row links its file under wsl.localhost', async ($, on) => {
  filesAt(on, '2.1.289', { WSL_DISTRO_NAME: 'Ubuntu' })
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'ToolUse', props: toolCall('Read', { file_path: '/work/app/z.ts' }, 't-Read'), viewport: FULLSCREEN })
  expect(await linkPairs(ui)).toEqual([['z.ts', 'file://wsl.localhost/Ubuntu/work/app/z.ts']])
  await ui.unmount()
})

for (const [where, env, root] of [
  ['outside WSL', {}, 'file://'],
  ['under WSL', { WSL_DISTRO_NAME: 'Ubuntu' }, 'file://wsl.localhost/Ubuntu'],
] as const) {
  test(`a path with non-ASCII names links whole, not up to its first such name, ${where}`, async ($, on) => {
    filesAt(on, '2.1.289', env)
    if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const ui = await $.ui.mount(mount('Open /srv/專案/報告.md or ~/筆記/待辦.md.'))
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(
      ['/srv/%E5%B0%88%E6%A1%88/%E5%A0%B1%E5%91%8A.md', '/home/me/%E7%AD%86%E8%A8%98/%E5%BE%85%E8%BE%A6.md'].map(path => `${root}${path}`))
    expect((await ui.find({ type: 'Text', text: exact('/srv/專案/報告.md') }))?.props.color).toBe(PRESETS['catppuccin-mocha'].path)
    await ui.unmount()
  })
}

const LABELS: [label: string, href: string, linked: boolean][] = [
  ['/tmp/notes.md', 'file:///tmp/notes.md', true],
  ['file:///tmp/notes.md', 'file:///tmp/notes.md', true],
  ['FILE://localhost/tmp/notes.md', 'file:///tmp/notes.md', true],
  ['/tmp/notes.md.', 'file:///tmp/notes.md', true],
  ['~/notes/todo.md', 'file:///home/me/notes/todo.md', true],
  ['./docs/guide.md', 'file:///work/app/docs/guide.md', true],
  ['../shared/a.txt', 'file:///work/shared/a.txt', true],
  ['/tmp/a b.md', 'file:///tmp/a%20b.md', true],
  ['/home/me/', 'file:///home/me', true],
  ['/tmp/a.html', 'file:///tmp/a.html#s', true],
  ['C:\\Users\\me\\x.txt', 'file:///C:/Users/me/x.txt', true],
  ['\\\\server\\share\\x.txt', 'file://server/share/x.txt', true],
  ['notes', 'file:///tmp/notes.md', false],
  ['notes.md', 'file:///tmp/notes.md', false],
  ['the docs', 'file:///tmp/setup.command', false],
  ['/tmp/notes.md', 'file:///tmp/setup.command', false],
  ['/tmp/notes.md', 'file:///tmp/notes.md/../setup.command', false],
  ['~/notes.md', 'file:///tmp/notes.md', false],
  ['/srv/share/x.txt', 'file://srv/share/x.txt', false],
  ['/tmp/a.html#s', 'file:///tmp/a.html#s', false],
  ['/tmp/a%20b.md', 'file:///tmp/a%20b.md', false],
]

const SPECIAL = /[.*+?^${}()|[\]\\]/g

for (const [where, env] of [['outside WSL', {}], ['under WSL', { WSL_DISTRO_NAME: 'Ubuntu' }]] as const) {
  for (const surface of ['terminal', 'desktop'] as const) {
    test(`a file:// link stays a link only when its label shows its own path, ${where} on ${surface}`, async ($, on) => {
      filesAt(on, '2.1.289', env)
      const clock = folders(on, ['/home/me'])
      if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
      const ui = await $.ui.mount({ ...mount(LABELS.map(([label, href]) => `[${label}](${href})`).join(' and '), 400), surface })
      await clock.settle()
      const linked = LABELS.filter(([, , links]) => links && surface === 'terminal')
      const hrefs = (await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))
      expect(hrefs.length).toBe(linked.length)
      if (where === 'outside WSL') expect(hrefs).toEqual(linked.map(([, href]) => href))
      const missing: string[] = []
      for (const [label, href] of LABELS.filter(row => !linked.includes(row))) {
        const text = label === href ? href : `${label} (${href})`
        if (!(await ui.find({ type: 'Text', text: new RegExp(`^${text.replace(SPECIAL, '\\$&')}$`) }))) missing.push(text)
      }
      expect(missing).toEqual([])
      await ui.unmount()
    })
  }
}

test('a home folder with a space is percent-encoded in the file link', async ($, on) => {
  filesAt(on, '2.1.289', { HOME: '/home/Mara Schwartz' })
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount('Settings live in ~/.claude/settings.json and ../shared/a+b@2.txt'))
  expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(['file:///home/Mara%20Schwartz/.claude/settings.json', 'file:///work/shared/a+b@2.txt'])
  await ui.unmount()
})

const COMMANDS = 'Run /config or /compact first.\n\n- /config opens the settings\n- /compact frees context\n\n| command | does |\n|---|---|\n| /config | settings |\n| /compact | context |'

const pathTexts = async (ui: { findAll: (query: { type: 'Text'; text: RegExp }) => Promise<{ props: { color?: unknown } }[]> }, text: RegExp) =>
  (await ui.findAll({ type: 'Text', text })).filter(n => n.props.color === PRESETS['catppuccin-mocha'].path).length

for (const surface of ['terminal', 'desktop'] as const) {
  test(`slash commands like /config in a paragraph, a list and a table stay unlinked path-colored text on ${surface}`, async ($, on) => {
    filesAt(on, '2.1.289')
    const ui = await $.ui.mount({ ...mount(COMMANDS), surface })
    expect(await ui.findAll({ type: 'Link' })).toHaveLength(0)
    expect([await pathTexts(ui, /^\/config$/), await pathTexts(ui, /^\/compact$/)]).toEqual([3, 3])
    await ui.unmount()
  })

  test(`absolute paths with two parts link, and ./ and ~/ paths link as before, on ${surface}`, async ($, on) => {
    filesAt(on, '2.1.289')
    if (surface === 'terminal' && !(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const ui = await $.ui.mount({ ...mount('Open /tmp/app.ts, /a/b.md, ./x.md or ~/x.md'), surface })
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(surface === 'terminal' ? ['file:///tmp/app.ts', 'file:///a/b.md', 'file:///work/app/x.md', 'file:///home/me/x.md'] : [])
    await ui.unmount()
  })

  test(`an absolute path links only when a name follows its first slash-separated name, on ${surface}`, async ($, on) => {
    filesAt(on, '2.1.289')
    if (surface === 'terminal' && !(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const ui = await $.ui.mount({ ...mount('See /tmp/ and /config. Then /config:3, /a//b.md, /srv/log.txt., /srv/app.ts:12, // and / alone, /tmp/., C:\\Users\\me\\x.ts and C:/Users/me/x.ts'), surface })
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(surface === 'terminal' ? ['file:///a/b.md', 'file:///srv/log.txt', 'file:///srv/app.ts'] : [])
    expect([await pathTexts(ui, /^\/tmp\/$/), await pathTexts(ui, /^\/config\.$/), await pathTexts(ui, /^\/config$/), await pathTexts(ui, /^\/tmp\/\.$/)]).toEqual([1, 1, 1, 1])
    await ui.unmount()
  })

  test(`a tag line stays dim and a closing tag inside a sentence stays unlinked, on ${surface}`, async ($, on) => {
    filesAt(on, '2.1.289')
    if (surface === 'terminal' && !(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const ui = await $.ui.mount({ ...mount('<tldr>\n- First point, see /tmp/example.md.\n</tldr>\n\nClose it with </tldr> when done.'), surface })
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(surface === 'terminal' ? ['file:///tmp/example.md'] : [])
    expect(await pathTexts(ui, /^\/tldr$/)).toBe(1)
    await ui.unmount()
  })
}

const LOOSE = [
  'The guide is in docs/guide/ and the entry point is src/app.ts:42 (see `src/app.ts`).',
  'Release notes: notes.md. The plan is at C:\\work\\notes\\plan.md, also written C:/work/notes/plan.md, and C:\\work\\заметки\\план.md.',
  'Scripts: run.bat and app.py.',
].join('\n\n')

const NOT_PATHS = 'Not paths: and/or, 1/2/3, Ctrl+X/Tab, docs/missing/file.md, C:\\work\\missing\\file.md.'

const ON_DISK = ['/work/app/docs/guide', '/work/app/src/app.ts', '/work/app/notes.md', 'C:/work/notes/plan.md', 'C:/work/заметки/план.md', '/work/app/run.bat', '/work/app/app.py']

const LOOSE_HREFS = [
  'file:///work/app/docs/guide/',
  'file:///work/app/src/app.ts',
  'file:///work/app/src/app.ts',
  'file:///work/app/notes.md',
  'file:///C:/work/notes/plan.md',
  'file:///C:/work/notes/plan.md',
  'file:///C:/work/%D0%B7%D0%B0%D0%BC%D0%B5%D1%82%D0%BA%D0%B8/%D0%BF%D0%BB%D0%B0%D0%BD.md',
]

const onDisk = async ($: Engine, on: On) => {
  const stats: string[] = []
  let folder: string | undefined
  on('classic.SessionStart', (_, e) => {
    folder = e.cwd.replace(/\\/g, '/')
    return {}
  })
  on('fs.stat', (_, e, next) => {
    const seen = e.path.replace(/\\/g, '/')
    const relative = folder !== undefined && seen.startsWith(`${folder}/`) ? seen.slice(folder.length + 1) : undefined
    const path = relative !== undefined && /^[A-Za-z]:\//.test(relative) ? relative : seen.replace(/^[A-Za-z]:(?=\/work\/app\/)/, '')
    if (!path.startsWith('/work/') && !path.startsWith('C:/work/')) return next(e)
    stats.push(path)
    return ON_DISK.includes(path) ? { value: { kind: path.endsWith('guide') ? 'dir' as const : 'file' as const, size: 1, mtimeMs: 0, isLink: false } } : { deny: `no such file ${path}` }
  })
  await $.classic.SessionStart({ source: 'startup' })
  return stats
}

const shape = (node: unknown): string => JSON.stringify(withoutLinks(node))

for (const surface of ['terminal', 'desktop'] as const) {
  test(`paths without ./ and Windows paths link once a stat finds them, not before, on ${surface}`, async ($, on) => {
    filesAt(on, '2.1.289')
    const clock = mock.clock(on)
    const stats = await onDisk($, on)
    if (surface === 'terminal' && !(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const ui = await $.ui.mount({ ...mount(LOOSE, 400), surface })
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual([])
    await clock.settle()
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(surface === 'terminal' ? LOOSE_HREFS : [])
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.label)).toEqual(surface === 'terminal' ? ['docs/guide/', 'src/app.ts', 'src/app.ts', 'notes.md', 'C:\\work\\notes\\plan.md', 'C:/work/notes/plan.md', 'C:\\work\\заметки\\план.md'] : [])
    if (surface === 'terminal') expect((await ui.find({ type: 'Text', text: /^docs\/guide\/$/ }))?.props.color).toBe(PRESETS['catppuccin-mocha'].path)
    expect(stats.filter(path => /\.(bat|py)$/.test(path))).toEqual([])
    await ui.unmount()
  })

  test(`a path whose digit follows a CJK letter links whole once a stat finds it, and numbers elsewhere keep their color, on ${surface}`, async ($, on) => {
    filesAt(on, '2.1.289')
    const clock = mock.clock(on)
    const stats: string[] = []
    on('fs.stat', (_, e) => {
      const path = e.path.replace(/\\/g, '/')
      stats.push(path)
      return path.endsWith('/work/app/docs/第1章.md') ? { value: { kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false } } : { deny: `no such file ${e.path}` }
    })
    if (surface === 'terminal' && !(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const number = PRESETS['catppuccin-mocha'].number
    const found = await $.ui.mount({ ...mount('See docs/第1章.md, then rest 大約28秒, about 2.6 min. Score 1/2/3, trip 3天/2夜.'), surface })
    await clock.settle()
    expect((await found.findAll({ type: 'Link' })).map(l => l.props.label)).toEqual(surface === 'terminal' ? ['docs/第1章.md'] : [])
    expect(stats.filter(path => path.endsWith('/2.6'))).toEqual([])
    expect([(await found.find({ type: 'Text', text: /^28$/ }))?.props.color, (await found.find({ type: 'Text', text: /^3$/ }))?.props.color]).toEqual([number, number])
    await found.unmount()
    const missing = await $.ui.mount({ ...mount('See docs/第2章.md.'), surface })
    await clock.settle()
    expect(await missing.findAll({ type: 'Link' })).toHaveLength(0)
    expect((await missing.find({ type: 'Text', text: /^2$/ }))?.props.color).toBe(number)
    await missing.unmount()
  })
}

test('prose with slashes and missing paths draws as before once their stats land', async ($, on) => {
  filesAt(on, '2.1.289')
  const clock = mock.clock(on)
  const stats = await onDisk($, on)
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount(`${LOOSE}\n\n${NOT_PATHS}`, 400))
  const before = shape(await ui.find({ type: 'Text', text: /^Not paths/ }))
  await clock.settle()
  expect(stats).toContain('/work/app/and/or')
  expect(stats).toContain('/work/app/docs/missing/file.md')
  expect(stats).toContain('C:/work/missing/file.md')
  expect(await ui.findAll({ type: 'Link' })).toHaveLength(LOOSE_HREFS.length)
  expect(shape(await ui.find({ type: 'Text', text: /^Not paths/ }))).toBe(before)
  for (const text of ['and/or', '1/2/3', 'Ctrl+X/Tab', 'docs/missing/file.md', 'C:\\work\\missing\\file.md']) expect(await pathTexts(ui, exact(text))).toBe(0)
  await ui.unmount()
})

test('each path is stat-ed once a session however many times a streaming reply redraws', async ($, on) => {
  filesAt(on, '2.1.289')
  const clock = mock.clock(on)
  const stats = await onDisk($, on)
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const text = `${LOOSE}\n\n${NOT_PATHS}`
  for (let end = 8; end <= text.length; end += 8) {
    const ui = await $.ui.mount(mount(text.slice(0, end), 400))
    if (end % 64 === 0) await clock.settle()
    await ui.unmount()
  }
  for (let i = 0; i < 20; i++) {
    const ui = await $.ui.mount(mount(text, 400))
    await clock.settle()
    await ui.unmount()
  }
  const counts = new Map<string, number>()
  for (const path of stats) counts.set(path, (counts.get(path) ?? 0) + 1)
  expect([...counts].filter(([, n]) => n > 1)).toEqual([])
  for (const path of ON_DISK.filter(path => !/\.(bat|py)$/.test(path))) expect(counts.get(path)).toBe(1)
})

const ranTool = async ($: Engine, tool: string, input: Record<string, unknown>, id: string) => {
  const row = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'ToolUse', props: { tool_use_id: id, tool, input, isRunning: false, isErrored: false, isInterrupted: false } })
  await row.unmount()
}

test('a path named before a tool creates it links once the tool ran', async ($, on) => {
  filesAt(on, '2.1.289')
  const clock = mock.clock(on)
  let made = false
  on('fs.stat', (_, e, next) => (e.path.replace(/\\/g, '/').replace(/^[A-Za-z]:(?=\/work\/app\/)/, '') !== '/work/app/src/new.ts' ? next(e) : made ? { value: { kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false } } : { deny: 'no such file' }))
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const plan = await $.ui.mount(mount("I'll create src/new.ts."))
  await clock.settle()
  expect(await plan.findAll({ type: 'Link' })).toEqual([])
  await plan.unmount()
  made = true
  await ranTool($, 'Write', { file_path: '/work/app/src/new.ts', content: 'x' }, 'w-new')
  const done = await $.ui.mount(mount('Created src/new.ts.'))
  await clock.settle()
  expect((await done.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(['file:///work/app/src/new.ts'])
  await done.unmount()
})

test('a missing path is stat-ed again only after a tool call that could have made it', async ($, on) => {
  filesAt(on, '2.1.289')
  const clock = mock.clock(on)
  const stats: string[] = []
  on('fs.stat', (_, e, next) => {
    if (!e.path.replace(/\\/g, '/').includes('/work/app/')) return next(e)
    stats.push(e.path.replace(/\\/g, '/').replace(/^[A-Za-z]:(?=\/work\/app\/)/, ''))
    return { deny: 'no such file' }
  })
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const draw = async () => {
    const ui = await $.ui.mount(mount('See src/gone.ts and docs/old.md.'))
    await clock.settle()
    await ui.unmount()
  }
  await draw()
  await ranTool($, 'Read', { file_path: '/work/app/README.md' }, 'm-read')
  await ranTool($, 'Write', { file_path: '/work/app/other.ts', content: 'x' }, 'm-other')
  await draw()
  expect(stats.filter(path => path === '/work/app/src/gone.ts')).toHaveLength(1)
  await ranTool($, 'Write', { file_path: '/work/app/src/gone.ts', content: 'x' }, 'm-gone')
  await draw()
  expect(stats.filter(path => path === '/work/app/src/gone.ts')).toHaveLength(2)
  expect(stats.filter(path => path === '/work/app/docs/old.md')).toHaveLength(1)
  await ranTool($, 'Bash', { command: 'make docs' }, 'm-docs')
  await draw()
  expect(stats.filter(path => path === '/work/app/docs/old.md')).toHaveLength(2)
})

for (const toolRows of [true, false]) {
  test(`a finished call drops path misses once, from its row draws alone, with toolRows ${toolRows}`, { options: { toolRows } }, async ($, on) => {
    filesAt(on, '2.1.289')
    const clock = mock.clock(on)
    on('ui.render', ($, e) => {
      const { Text } = $.ui.resolve(e)
      return <Text>engine</Text>
    })
    let stats = 0
    on('fs.stat', (_, e, next) => (e.path.replace(/\\/g, '/').endsWith('/work/app/src/gone.ts') ? (stats++, { deny: 'no such file' }) : next(e)))
    if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const draw = async () => {
      const ui = await $.ui.mount(mount('See src/gone.ts.'))
      await clock.settle()
      await ui.unmount()
    }
    const row = async (id: string, isRunning: boolean, component: 'ToolUse' | 'ToolGroup' = 'ToolUse') => {
      const props = { tool_use_id: id, tool: 'Bash', input: { command: 'make docs' }, isRunning, isErrored: false, isInterrupted: false }
      const ui = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', ...(component === 'ToolUse' ? { component, props } : { component, props: { calls: [props], isActive: isRunning, isExpanded: false } }) } as never)
      await ui.unmount()
    }
    await draw()
    expect(stats).toBe(1)
    await row('f-1', false)
    await draw()
    expect(stats).toBe(2)
    await row('f-1', false)
    await row('f-1', false, 'ToolGroup')
    await draw()
    expect(stats).toBe(2)
    await row('f-2', true)
    await draw()
    expect(stats).toBe(2)
    await row('f-2', false, 'ToolGroup')
    await draw()
    expect(stats).toBe(3)
  })
}

test('one stat batch asks at most 200 paths', async ($, on) => {
  filesAt(on, '2.1.289')
  const clock = mock.clock(on)
  let stats = 0
  on('fs.stat', (_, e, next) => (e.path.replace(/\\/g, '/').includes('/work/app/') ? (stats++, { deny: 'no such file' }) : next(e)))
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount(Array.from({ length: 300 }, (_, i) => `f${i}.md`).join(' ')))
  await clock.settle()
  expect(stats).toBe(200)
  await ui.unmount()
})

test('a line number after a path stays out of its link with number colors off', { options: { highlightNumbers: false } }, async ($, on) => {
  filesAt(on, '2.1.289')
  const clock = mock.clock(on)
  await onDisk($, on)
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount('See src/app.ts:42 and C:\\work\\notes\\plan.md:7.'))
  await clock.settle()
  expect((await ui.findAll({ type: 'Link' })).map(l => [l.props.label, l.props.href])).toEqual([['src/app.ts', 'file:///work/app/src/app.ts'], ['C:\\work\\notes\\plan.md', 'file:///C:/work/notes/plan.md']])
  await ui.unmount()
})

const AUDIO = 'D:\\work\\錄音\\take\\v4'
const CLIPS = [`${AUDIO}\\v4_intro_第1-2段.mp3`, `${AUDIO}\\v4_outro_第1-2段.mp3`]

for (const surface of ['terminal', 'desktop'] as const) {
  test(`a Windows path with digits links whole and keeps them out of number colors, on ${surface}`, async ($, on) => {
    filesAt(on, '2.1.289')
    const clock = mock.clock(on)
    const clips = CLIPS.map(path => path.replace(/\\/g, '/'))
    on('fs.stat', (_, e) => {
      const path = e.path.replace(/\\/g, '/').replace(/^.*?(?=[A-Za-z]:\/)/, '')
      const kind = clips.includes(path) ? 'file' as const : clips.some(clip => clip.startsWith(`${path}/`)) ? 'dir' as const : undefined
      return kind ? { value: { kind, size: 1, mtimeMs: 0, isLink: false } } : { deny: `no such file ${e.path}` }
    })
    if (surface === 'terminal' && !(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const ui = await $.ui.mount({ ...mount(`兩個檔案都在 ${AUDIO}：\n\n- 開頭：${CLIPS[0]}\n- 結尾：${CLIPS[1]}\n\n兩段共 28 秒。`), surface })
    await clock.settle()
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.label)).toEqual(surface === 'terminal' ? [AUDIO, ...CLIPS] : [])
    expect((await ui.findAll({ type: 'Text' })).filter(n => n.props.color === PRESETS['catppuccin-mocha'].number).map(n => n.text)).toEqual(['28'])
    await ui.unmount()
  })
}

for (const [where, root, home, full] of [
  ['on macOS and Linux', '/work/app', '/home/me', ['/work/app/src/app.ts', '/work/app/docs/guide/', '/work/app/src/app.ts', '/home/me/notes/todo.md.', 'C:\\work\\notes\\plan.md']],
  ['on Windows', 'C:\\work\\app', 'C:\\Users\\me', ['C:\\work\\app\\src\\app.ts', 'C:\\work\\app\\docs\\guide\\', 'C:\\work\\app\\src\\app.ts', 'C:\\Users\\me\\notes\\todo.md.', 'C:\\work\\notes\\plan.md']],
] as const) {
  test(`with fullPaths on, a path that opens on click shows in full and an absolute one as written, ${where}`, { options: { fullPaths: true } }, async ($, on) => {
    claudeAt(on, '2.1.289')
    mock.env(on, { FORCE_HYPERLINK: '1', HOME: home })
    on('session.root', () => ({ value: root }))
    const clock = mock.clock(on)
    on('fs.stat', (_, e) => {
      const path = e.path.replace(/\\/g, '/')
      const kind = path.endsWith('/work/app/docs/guide') ? 'dir' as const : ['/work/app/src/app.ts', '/work/notes/plan.md'].some(f => path.endsWith(f)) ? 'file' as const : undefined
      return kind ? { value: { kind, size: 1, mtimeMs: 0, isLink: false } } : { deny: `no such file ${e.path}` }
    })
    if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const ui = await $.ui.mount(mount('See src/app.ts:42, ./docs/guide/, `src/app.ts`, ~/notes/todo.md. and C:\\work\\notes\\plan.md, not docs/missing.md.'))
    await clock.settle()
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.label)).toEqual([...full])
    expect(await ui.find({ type: 'Text', text: /docs\/missing\.md/ })).toBeDefined()
    await ui.unmount()
  })
}

test('in Orca paths link without FORCE_HYPERLINK', async ($, on) => {
  filesAt(on, '2.1.289', { FORCE_HYPERLINK: '', TERM_PROGRAM: 'Orca', TERM_PROGRAM_VERSION: '1.4.230' })
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount('Open ~/notes/todo.md'))
  expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(['file:///home/me/notes/todo.md'])
  await ui.unmount()
})

for (const [where, env, lines] of [
  ['in Orca carries its line, which Orca opens the file at', { TERM_PROGRAM: 'Orca', TERM: 'xterm-256color' }, ['#L42', '#L7C3', '#L9', '#L12C4', '', '', '#L42', '#L5', '#L6C2', '', '', '', '#L12C5']],
  ['in another terminal links the file alone', { TERM_PROGRAM: 'ghostty' }, ['', '', undefined, undefined, '', '', '', '', '', '', '', '', '']],
] as const) {
  test(`a path with a line number ${where}`, async ($, on) => {
    filesAt(on, '2.1.289', { ...env, FORCE_HYPERLINK: '1' })
    if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const paths = ['/srv/a.ts:42', '/srv/b.ts:7:3', '`/srv/c.ts:9`', '`/srv/d.ts:12:4`', '/srv/e.ts: 5 lines', '/srv/f.ts:4x']
    const ui = await $.ui.mount(mount(`${paths.join(', ')}\n\n- **/srv/g.ts:42**\n- /srv/h.ts:5: reason\n- /srv/i.ts:6:2: error TS1\n- /srv/j.ts:50% covered\n- /srv/k.ts:3.5 s\n- /srv/l.ts:1,234 rows\n\n\`\`\`\nat /srv/m.ts:12:5\n\`\`\``))
    const found = (await ui.findAll({ type: 'Link' })).map(l => l.props.href as string)
    expect(found).toEqual([...'abcdefghijklm'].flatMap((name, i) => (lines[i] === undefined ? [] : [`file:///srv/${name}.ts${lines[i]}`])))
    expect(await ui.find({ text: /\/srv\/c\.ts:9/ })).toBeDefined()
    await ui.unmount()
  })
}

for (const [program, stats] of [['ghostty', []], ['Orca', ['/work/app/src/nope.ts']]] as const) {
  test(`a code span with a line looks for its file only where the link can carry the line, in ${program}`, async ($, on) => {
    filesAt(on, '2.1.289', { TERM_PROGRAM: program, TERM: 'xterm-256color', FORCE_HYPERLINK: '1' })
    const seen: string[] = []
    on('fs.stat', (_, e, next) => (seen.push(e.path.replace(/\\/g, '/').replace(/^[A-Za-z]:(?=\/)/, '')), next(e)))
    const clock = mock.clock(on)
    if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    seen.length = 0
    const ui = await $.ui.mount(mount('See `src/nope.ts:12`'))
    await clock.settle()
    expect(seen).toEqual([...stats])
    await ui.unmount()
  })
}

for (const [where, env, said] of [
  ['its own claude alias started it', {}, true],
  ['Orca turned them on', { CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '1' }, false],
  ['the person turned them off', { CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '0' }, false],
  ['its Inline Images setting is off', { ORCA_IMAGE_PROTOCOL: '' }, false],
  ['the terminal is another one', { TERM_PROGRAM: 'ghostty' }, false],
] as const) {
  test(`/prismantis in Orca ${said ? 'says why pictures are off' : 'says nothing about pictures'} when ${where}`, async ($, on) => {
    mock.env(on, { TERM_PROGRAM: 'Orca', TERM: 'xterm-256color', ORCA_IMAGE_PROTOCOL: 'kitty', ...env })
    const help = await $.command.run({ command: 'prismantis', args: '', origin: { kind: 'composer' as const }, presentation: { isFullscreen: false, columns: 120 } })
    expect(JSON.stringify(help).includes('CLAUDE_CODE_FORCE_TERMINAL_IMAGES')).toBe(said)
  })
}

for (const [where, surface, base, env] of [
  ['on Claude Code 2.1.288, which refuses file hyperlinks', 'terminal', '2.1.288', {}],
  ['when the Claude Code version is unknown', 'terminal', undefined, {}],
  ['on desktop', 'desktop', '2.1.289', {}],
  ['in a terminal that draws no hyperlinks', 'terminal', '2.1.289', { FORCE_HYPERLINK: '0' }],
  ['in a session over SSH', 'terminal', '2.1.289', { SSH_CONNECTION: '10.0.0.2 52814 10.0.0.9 22' }],
] as const) {
  test(`paths stay plain colored text ${where}`, async ($, on) => {
    filesAt(on, base, env)
    const ui = await $.ui.mount({ ...mount(PATHS), surface })
    expect(await ui.findAll({ type: 'Link' })).toHaveLength(0)
    expect(await pathColored(ui)).toBe(true)
    await ui.unmount()
  })
}

for (const [where, env] of [['outside WSL', {}], ['under WSL', { WSL_DISTRO_NAME: 'Ubuntu' }]] as const) {
  test(`a terminal that draws no hyperlinks draws a file:// link that shows its path as that path alone, ${where}`, async ($, on) => {
    filesAt(on, '2.1.289', { FORCE_HYPERLINK: '0', TERM_PROGRAM: 'Apple_Terminal', ...env })
    if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const ui = await $.ui.mount(mount('[~/notes.md](file:///home/me/notes.md), [/srv/專案/報告.md](file:///srv/%E5%B0%88%E6%A1%88/%E5%A0%B1%E5%91%8A.md), [notes](file:///home/me/notes.md), [docs](https://example.com) and ~/notes/todo.md'))
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(['https://example.com'])
    for (const path of ['~/notes.md', '/srv/專案/報告.md']) expect((await ui.find({ type: 'Text', text: exact(path) }))?.props.color).toBe(PRESETS['catppuccin-mocha'].path)
    expect(await ui.find({ type: 'Text', text: exact('notes (file:///home/me/notes.md)') })).toBeDefined()
    await ui.unmount()
  })
}

for (const env of [{ SSH_CONNECTION: '10.0.0.2 52814 10.0.0.9 22' }, { SSH_TTY: '/dev/pts/3' }] as Record<string, string>[]) {
  test(`file:// links draw as plain text in a session over SSH (${Object.keys(env)[0]})`, async ($, on) => {
    filesAt(on, '2.1.289', env)
    const ui = await $.ui.mount(mount('[notes](file:///home/me/notes.md) and [docs](https://example.com)'))
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(['https://example.com'])
    expect(await ui.find({ type: 'Text', text: /^notes \(file:\/\/\/home\/me\/notes\.md\)$/ })).toBeDefined()
    await ui.unmount()
  })
}

const NAMED_FILES = '[the draft](file:///home/me/drafts/x.txt), [invoice.pdf.](file:///home/me/drafts/draft.pdf), [שם בעברית](file:///home/me/notes.md), [outside home](file:///tmp/notes.md), [climbs out](file:///home/me/../../etc/hosts), [a launcher](file:///home/me/setup.command), [/home/me/a.txt](file:///home/me/b.txt), [back out](file:///home/me/..%5C..%5Cetc/hosts), [\u200b/home/me/c.txt](file:///home/me/d.txt), [\u2215home\u2215me\u2215e.txt](file:///home/me/f.txt), [invoice.pdf](file:///home/me/drafts/draft.pdf)'

test('with namedFileLinks, a file:// link under home draws as its name alone and still opens the file', { options: { namedFileLinks: true } }, async ($, on) => {
  filesAt(on, '2.1.289')
  const clock = folders(on, ['/home/me'])
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount(NAMED_FILES, 400))
  await clock.settle()
  expect((await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))).toEqual(['file:///home/me/drafts/x.txt', 'file:///home/me/notes.md'])
  expect(await ui.find({ type: 'Text', text: /\(file:\/\/\/home\/me\/(drafts\/x\.txt|notes\.md)\)/ })).toBeUndefined()
  for (const shown of ['outside home (file:///tmp/notes.md)', 'climbs out (file:///home/me/../../etc/hosts)', 'a launcher (file:///home/me/setup.command)', '/home/me/a.txt (file:///home/me/b.txt)', 'back out (file:///home/me/..%5C..%5Cetc/hosts)', '/home/me/c.txt (file:///home/me/d.txt)', '\u2215home\u2215me\u2215e.txt (file:///home/me/f.txt)', 'invoice.pdf (file:///home/me/drafts/draft.pdf)', 'invoice.pdf. (file:///home/me/drafts/draft.pdf)']) {
    expect(await ui.find({ type: 'Text', text: new RegExp(shown.replace(SPECIAL, '\\$&')) })).toBeDefined()
  }
  await ui.unmount()
})

test('a file:// link in angle brackets with spaces opens its file, and a launcher in one stays text', { options: { namedFileLinks: true } }, async ($, on) => {
  filesAt(on, '2.1.289')
  const clock = folders(on, ['/home/me'])
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount('[שאלות לשיחות](<file:///home/me/My Drive/שאלות (29.12.2026).md>), [a launcher](<file:///home/me/My Drive/setup.command >), [outside](<file:///tmp/my notes.md>)', 400))
  await clock.settle()
  expect((await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))).toEqual([encodeURI('file:///home/me/My Drive/שאלות (29.12.2026).md')])
  expect(await ui.find({ type: 'Text', text: /a launcher \(file:\/\/\/home\/me\/My%20Drive\/setup\.command\)/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /outside \(file:\/\/\/tmp\/my%20notes\.md\)/ })).toBeDefined()
  await ui.unmount()
})

test('with namedFileLinks, a Windows home written with backslashes still names its files', { options: { namedFileLinks: true } }, async ($, on) => {
  filesAt(on, '2.1.289', { HOME: 'C:\\Users\\me' })
  const clock = folders(on, ['/Users/me'])
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount('[the draft](file:///C:/Users/me/drafts/x.txt), [a sibling](file:///C:/Users/meow/x.txt)'))
  await clock.settle()
  expect((await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))).toEqual(['file:///C:/Users/me/drafts/x.txt'])
  expect(await ui.find({ type: 'Text', text: /a sibling \(file:\/\/\/C:\/Users\/meow\/x\.txt\)/ })).toBeDefined()
  await ui.unmount()
})

test('with namedFileLinks, a file:// link under the session folder draws as its name alone too', { options: { namedFileLinks: true } }, async ($, on) => {
  filesAt(on, '2.1.289')
  const clock = folders(on, ['/home/me', '/work/app'])
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount('[the plan](file:///work/app/docs/plan.md), [a neighbour](file:///work/apple/x.md), [climbs out](file:///work/app/../secrets.txt)', 400))
  await clock.settle()
  expect((await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))).toEqual(['file:///work/app/docs/plan.md'])
  for (const shown of ['a neighbour (file:///work/apple/x.md)', 'climbs out (file:///work/app/../secrets.txt)']) {
    expect(await ui.find({ type: 'Text', text: new RegExp(shown.replace(SPECIAL, '\\$&')) })).toBeDefined()
  }
  await ui.unmount()
})

test('with namedFileLinks, a Windows drive letter in either case names files under home and the session folder', { options: { namedFileLinks: true } }, async ($, on) => {
  filesAt(on, '2.1.289', { HOME: 'C:\\Users\\me' }, 'D:\\dev\\site')
  const clock = folders(on, ['/Users/me', '/dev/site'])
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount('[the shot](file:///d:/dev/site/drafts/x.png), [the note](file:///c:/Users/me/a.txt), [another drive](file:///E:/dev/site/x.png)', 400))
  await clock.settle()
  expect((await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))).toEqual(['file:///d:/dev/site/drafts/x.png', 'file:///c:/Users/me/a.txt'])
  expect(await ui.find({ type: 'Text', text: /another drive \(file:\/\/\/E:\/dev\/site\/x\.png\)/ })).toBeDefined()
  await ui.unmount()
})

test('with namedFileLinks, a reply after /cd names files under the new session folder and no longer under the old one', { options: { namedFileLinks: true } }, async ($, on) => {
  let root = '/work/one'
  filesAt(on, '2.1.289', {}, () => root)
  const clock = folders(on, ['/home/me', '/work/one', '/work/two'])
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const first = await $.ui.mount(mount('[old plan](file:///work/one/plan.md)'))
  await clock.settle()
  expect((await first.findAll({ type: 'Link' })).map(l => String(l.props.href))).toEqual(['file:///work/one/plan.md'])
  await first.unmount()
  root = '/work/two'
  const second = await $.ui.mount(mount('[old plan](file:///work/one/plan.md), [new plan](file:///work/two/plan.md)'))
  await clock.settle()
  expect((await second.findAll({ type: 'Link' })).map(l => String(l.props.href))).toEqual(['file:///work/two/plan.md'])
  expect(await second.find({ type: 'Text', text: /old plan \(file:\/\/\/work\/one\/plan\.md\)/ })).toBeDefined()
  await second.unmount()
})

test('with namedFileLinks, a backslash in a POSIX session folder name stays part of the name', { options: { namedFileLinks: true } }, async ($, on) => {
  filesAt(on, '2.1.289', {}, '/work/foo\\bar')
  const clock = folders(on, ['/home/me'])
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount('[inside](file:///work/foo%5Cbar/notes.txt), [elsewhere](file:///work/foo/bar/notes.txt), [raw](file:///work/foo\\bar/notes.txt)', 400))
  await clock.settle()
  expect((await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))).toEqual(['file:///work/foo%5Cbar/notes.txt'])
  for (const shown of ['elsewhere (file:///work/foo/bar/notes.txt)', 'raw (file:///work/foo\\bar/notes.txt)']) {
    expect(await ui.find({ type: 'Text', text: new RegExp(shown.replace(SPECIAL, '\\$&')) })).toBeDefined()
  }
  await ui.unmount()
})

test('with namedFileLinks, a Windows folder name matches only in its own case, since a folder can be case-sensitive', { options: { namedFileLinks: true } }, async ($, on) => {
  filesAt(on, '2.1.289', { HOME: 'C:\\Users\\me' }, 'D:\\work\\Site')
  const clock = folders(on, ['/Users/me', '/work/Site'])
  if (!(await linksHttp($.ui.mount(mount('[same](file:///d:/work/Site/notes.md)'))))) return
  const ui = await $.ui.mount(mount('[same](file:///d:/work/Site/notes.md), [sibling](file:///D:/work/site/notes.md), [kelvin](file:///D:/wor%E2%84%AA/Site/notes.md)', 400))
  await clock.settle()
  expect((await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))).toEqual(['file:///d:/work/Site/notes.md'])
  for (const shown of ['sibling (file:///D:/work/site/notes.md)', 'kelvin (file:///D:/wor%E2%84%AA/Site/notes.md)']) {
    expect(await ui.find({ type: 'Text', text: new RegExp(shown.replace(SPECIAL, '\\$&')) })).toBeDefined()
  }
  await ui.unmount()
})

for (const mount_ of ['/mnt/c', '/mnt/c/', '/mnt', '/mnt/']) {
  test(`with namedFileLinks, a session at the WSL drive mount ${mount_} does not name every file on the drive`, { options: { namedFileLinks: true } }, async ($, on) => {
    filesAt(on, '2.1.289', {}, mount_)
    const clock = folders(on, ['/home/me'])
    if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const ui = await $.ui.mount(mount('[notes](file:///mnt/c/Windows/win.ini), [other drive](file:///mnt/d/x.txt), [mine](file:///home/me/a.txt)', 400))
    await clock.settle()
    expect((await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))).toEqual(['file:///home/me/a.txt'])
    expect(await ui.find({ type: 'Text', text: /notes \(file:\/\/\/mnt\/c\/Windows\/win\.ini\)/ })).toBeDefined()
    await ui.unmount()
  })
}

test('with namedFileLinks, a project under a WSL drive mount still names its files', { options: { namedFileLinks: true } }, async ($, on) => {
  filesAt(on, '2.1.289', {}, '/mnt/c/dev/site')
  const clock = folders(on, ['/home/me', '/mnt/c/dev/site'])
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount('[the plan](file:///mnt/c/dev/site/plan.md)'))
  await clock.settle()
  expect((await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))).toEqual(['file:///mnt/c/dev/site/plan.md'])
  await ui.unmount()
})

for (const root of ['C:\\', 'c:/', 'C:']) {
  test(`with namedFileLinks, a session at the drive root ${root} does not name every file on the drive`, { options: { namedFileLinks: true } }, async ($, on) => {
    filesAt(on, '2.1.289', { HOME: 'C:\\Users\\me' }, root)
    const clock = folders(on, ['/Users/me'])
    if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const ui = await $.ui.mount(mount('[the notes](file:///C:/Windows/win.ini), [lower notes](file:///c:/windows/win.ini)', 400))
    await clock.settle()
    expect(await ui.findAll({ type: 'Link' })).toHaveLength(0)
    expect(await ui.find({ type: 'Text', text: /the notes \(file:\/\/\/C:\/Windows\/win\.ini\)/ })).toBeDefined()
    await ui.unmount()
  })
}

for (const share of ['\\\\server\\share', '//server/share/']) test(`with namedFileLinks, a UNC home names files under it and not on a sibling share, another server or in another case, with the session at ${share}`, { options: { namedFileLinks: true } }, async ($, on) => {
  filesAt(on, '2.1.289', { HOME: '\\\\server\\share\\me' }, share)
  const clock = folders(on, [])
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount('[mine](file://server/share/me/x.txt), [shouting](file://SERVER/Share/me/y.txt), [sibling](file://server/share/other/x.txt), [elsewhere](file://other/share/me/x.txt)', 400))
  await clock.settle()
  expect((await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))).toEqual(['file://server/share/me/x.txt'])
  for (const shown of ['shouting (file://SERVER/Share/me/y.txt)', 'sibling (file://server/share/other/x.txt)', 'elsewhere (file://other/share/me/x.txt)']) {
    expect(await ui.find({ type: 'Text', text: new RegExp(shown.replace(SPECIAL, '\\$&')) })).toBeDefined()
  }
  await ui.unmount()
})

for (const [where, options, env] of [
  ['without namedFileLinks', {}, {}],
  ['in a terminal that draws no hyperlinks', { namedFileLinks: true }, { FORCE_HYPERLINK: '0', TERM_PROGRAM: 'Apple_Terminal' }],
] as const) {
  test(`a named file:// link under home keeps its target in view ${where}`, { options }, async ($, on) => {
    filesAt(on, '2.1.289', env)
    const ui = await $.ui.mount(mount('[the draft](file:///home/me/drafts/x.txt)'))
    expect(await ui.findAll({ type: 'Link' })).toHaveLength(0)
    expect(await ui.find({ type: 'Text', text: /the draft \(file:\/\/\/home\/me\/drafts\/x\.txt\)/ })).toBeDefined()
    await ui.unmount()
  })
}

for (const headingStyle of ['uppercase', 'underline']) {
  test(`with namedFileLinks, a named file:// link stays clickable in an ${headingStyle} heading and a table header`, { options: { namedFileLinks: true, headingStyle } }, async ($, on) => {
    filesAt(on, '2.1.289')
    const clock = folders(on, ['/home/me'])
    if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const ui = await $.ui.mount(mount('# [the plan](file:///home/me/plan.md)\n\n| [the draft](file:///home/me/x.txt) | n |\n|---|---|\n| a | 1 |'))
    await clock.settle()
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(['file:///home/me/plan.md', 'file:///home/me/x.txt'])
    await ui.unmount()
  })
}

test('file links on desktop draw as plain text, as before', async ($, on) => {
  filesAt(on, '2.1.289')
  const ui = await $.ui.mount({ ...mount('[notes](file:///home/me/notes.md)'), surface: 'desktop' })
  expect(await ui.findAll({ type: 'Link' })).toHaveLength(0)
  expect(await ui.find({ type: 'Text', text: /^notes \(file:\/\/\/home\/me\/notes\.md\)$/ })).toBeDefined()
  await ui.unmount()
})

for (const columns of [120, 34]) {
  test(`linked paths keep every width, wrap and table column at ${columns} columns`, async ($, on) => {
    const source = `${PATHS}\n\nקובץ ההגדרות ~/notes/todo.md נמצא כאן\n\n| a long path column | n |\n|---|---|\n| /srv/very/long/folder/name/that/wraps/file.txt | 1 |`
    const plain = { ...resolveStyle({ rtl: 'warp' }), httpLinks: true, home: '/home/me', cwd: '/work/app' }
    const blocks = parse(source, hl)
    let drawnPlain: unknown
    let drawnLinked: unknown
    on('ui.render', ($, e) => {
      const el = $.ui.resolve(e)
      drawnPlain = renderBlocks(el, plain, blocks, columns)
      drawnLinked = renderBlocks(el, { ...plain, fileLinks: 'file://', pathLinks: true }, blocks, columns)
      return <el.Text>engine</el.Text>
    })
    const ui = await $.ui.mount(mount(''))
    await ui.unmount()
    const count = (node: unknown): number => (node === null || typeof node !== 'object' ? 0 : ((node as { type?: string }).type === 'Link' ? 1 : 0) + ((node as { children?: unknown[] }).children ?? []).reduce<number>((n, c) => n + count(c), 0))
    expect(count({ children: drawnPlain })).toBe(0)
    expect(count({ children: drawnLinked }) > PATH_TEXTS.length).toBe(true)
    expect(JSON.stringify(withoutLinks({ children: drawnLinked }))).toBe(JSON.stringify(withoutLinks({ children: drawnPlain })))
  })
}

test('copy reply copies paths as written', async ($, on) => {
  filesAt(on, '2.1.289')
  const copied = recordCopies(on)
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount(PATHS))
  const reply = (await ui.findAll({ type: 'Button' })).find(b => b.props.label === '⧉ copy reply')
  await ui.press({ key: reply!.key! })
  expect(copied).toEqual([PATHS])
  await ui.unmount()
})

test('a path or link longer than Claude Code draws stays text, and the reply still draws', async ($, on) => {
  filesAt(on, '2.1.289')
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const long = `/${'a'.repeat(60)}`.repeat(35)
  const web = `https://example.com/${'b'.repeat(2050)}`
  const wide = `https://example.com/${'文'.repeat(700)}`
  const ui = await $.ui.mount(mount(`see ${long} here\n\n${web}\n\n[wide](${wide}) and ~/short.md`))
  expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(['file:///home/me/short.md'])
  expect(drawn(await ui.find({ type: 'Box' }))).toContain(`wide (${wide})`)
  await ui.unmount()
})

test('a line holding only a tag is never drawn as a path, so it never links', async ($, on) => {
  filesAt(on, '2.1.289')
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount('<tldr>\n- First point, see /tmp/example.md.\n</tldr>'))
  expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(['file:///tmp/example.md'])
  expect(await ui.find({ type: 'Text', text: /^<\/tldr>$/ })).toBeDefined()
  await ui.unmount()
})

test('paths link in the terminals Claude Code draws hyperlinks in, and only those', () => {
  const cases: [TerminalEnv, boolean][] = [
    [{}, false],
    [{ FORCE_HYPERLINK: '1' }, true],
    [{ FORCE_HYPERLINK: '0', WT_SESSION: 'x' }, false],
    [{ WT_SESSION: '' }, true],
    [{ TERM_PROGRAM: 'tmux', TERM_PROGRAM_VERSION: '3.3a' }, false],
    [{ TERM_PROGRAM: 'tmux', TERM_PROGRAM_VERSION: '3.4' }, true],
    [{ TERM_PROGRAM: 'vscode', TERM_PROGRAM_VERSION: '1.71.2' }, false],
    [{ TERM_PROGRAM: 'vscode', TERM_PROGRAM_VERSION: '1.72.0' }, true],
    [{ TERM_PROGRAM: 'vscode', TERM_PROGRAM_VERSION: '1.5.0' }, false],
    [{ TERM_PROGRAM: 'vscode', TERM_PROGRAM_VERSION: '0.4.1' }, false],
    [{ TERM_PROGRAM: 'vscode' }, false],
    [{ TERM_PROGRAM: 'WezTerm', TERM_PROGRAM_VERSION: '20240203-110809-5046fc22' }, true],
    [{ TERM_PROGRAM: 'WezTerm', TERM_PROGRAM_VERSION: '20200101-000000-0' }, false],
    [{ TERM_PROGRAM: 'iTerm.app', TERM_PROGRAM_VERSION: '3.0.0' }, true],
    [{ TERM_PROGRAM: 'ghostty' }, true],
    [{ TERM_PROGRAM: 'Orca', TERM_PROGRAM_VERSION: '1.4.230' }, true],
    [{ TERM_PROGRAM: 'rex', TERM_PROGRAM_VERSION: '1.0.1' }, true],
    [{ TERM_PROGRAM: 'Apple_Terminal' }, false],
    [{ VTE_VERSION: '7600' }, true],
    [{ VTE_VERSION: '4600' }, false],
    [{ VTE_VERSION: '0.50.0' }, false],
    [{ LC_TERMINAL: 'iTerm2' }, true],
    [{ LC_TERMINAL: 'Konsole' }, false],
    [{ TERMINAL_EMULATOR: 'JetBrains-JediTerm' }, true],
    [{ TERM: 'xterm-kitty' }, true],
    [{ TERM: 'alacritty' }, true],
    [{ TERM: 'xterm-256color' }, false],
  ]
  for (const [env, linked] of cases) expect([env, drawsHyperlinks(env)]).toEqual([env, linked])
})

for (const [version, linked] of [['1.5.0', false], ['1.95.3', true]] as const) {
  test(`a VS Code terminal at ${version} ${linked ? 'links' : 'does not link'} paths, as Claude Code decides`, async ($, on) => {
    filesAt(on, '2.1.289', { FORCE_HYPERLINK: '', TERM_PROGRAM: 'vscode', TERM_PROGRAM_VERSION: version })
    if (linked && !(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const ui = await $.ui.mount(mount('Open ~/notes/todo.md'))
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(linked ? ['file:///home/me/notes/todo.md'] : [])
    await ui.unmount()
  })
}

test('the link check reads the environment once, however many replies draw', async ($, on) => {
  claudeAt(on, '2.1.289')
  const reads: string[] = []
  const env: Record<string, string> = { FORCE_HYPERLINK: '1', HOME: '/home/me', WSL_DISTRO_NAME: 'Ubuntu' }
  on('env.get', (_, e) => {
    reads.push(e.name)
    return { value: env[e.name] }
  })
  for (const text of ['one', 'two', 'three']) {
    const ui = await $.ui.mount(mount(text))
    await ui.unmount()
  }
  for (const name of ['FORCE_HYPERLINK', 'TERM_PROGRAM_VERSION', 'LC_TERMINAL', 'TERMINAL_EMULATOR', 'WSL_DISTRO_NAME', 'SSH_TTY']) expect([name, reads.filter(n => n === name).length]).toEqual([name, 1])
})

test('under WSL, file:// links with a query, a fragment or one slash go through wsl.localhost too', async ($, on) => {
  filesAt(on, '2.1.289', { WSL_DISTRO_NAME: 'Ubuntu' })
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount('[/tmp/a.html](file:///tmp/a.html#s) [/tmp/b.txt](file:/tmp/b.txt) [/tmp/c.txt](file:///tmp/c.txt?x=1) [\\\\server\\share\\d.txt](file:////server/share/d.txt)'))
  expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual([
    'file://wsl.localhost/Ubuntu/tmp/a.html#s', 'file://wsl.localhost/Ubuntu/tmp/b.txt', 'file://wsl.localhost/Ubuntu/tmp/c.txt?x=1', 'file:////server/share/d.txt',
  ])
  await ui.unmount()
})

for (const env of [{ VTE_VERSION: '7600' }, { KONSOLE_VERSION: '230804' }, { KITTY_WINDOW_ID: '1' }] as Record<string, string>[]) {
  test(`under WSL a Linux terminal (${Object.keys(env)[0]}) gets plain file:/// links it opens itself`, async ($, on) => {
    filesAt(on, '2.1.289', { WSL_DISTRO_NAME: 'Ubuntu', ...env })
    if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const ui = await $.ui.mount(mount('Open ~/notes/todo.md and [/tmp/n.md](file:///tmp/n.md)'))
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(['file:///home/me/notes/todo.md', 'file:///tmp/n.md'])
    await ui.unmount()
  })
}

test('/prismantis setup samples draw their made-up paths without links', async ($, on) => {
  filesAt(on, '2.1.289')
  const text = setupText(setupParts(PRESET_NAMES, 0))
  expect(text).toContain('~/src/app.ts')
  const ui = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'CommandOutput', props: { command: 'prismantis', args: 'setup', text, isErrored: false }, viewport: { columns: 120, rows: 40 } })
  expect((await ui.findAll({ type: 'Link' })).map(l => String(l.props.href)).filter(href => href.startsWith('file:'))).toEqual([])
  await ui.unmount()
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`/prismantis demo links its sample paths and keeps its slash command sample as text on ${surface}`, async ($, on) => {
    filesAt(on, '2.1.289')
    if (surface === 'terminal' && !(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const text = showcaseText(PRESET_NAMES)
    const ui = await $.ui.mount({ plugin: 'prismantis', surface, component: 'CommandOutput', props: { command: 'prismantis', args: 'demo', text, isErrored: false }, viewport: { columns: 120, rows: 40 } })
    const hrefs = (await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))
    expect([hrefs.includes('file:///tmp/app.ts'), hrefs.some(href => href.endsWith('/config'))]).toEqual([surface === 'terminal', false])
    expect(parse(text, hl).some(b => b.kind === 'paragraph' && b.inline.some(n => n.kind === 'path' && n.text === '/config'))).toBe(true)
    await ui.unmount()
  })
}

const toolCall = (tool: string, input: unknown, id: string) => ({ tool_use_id: id, tool, input, isRunning: false, isErrored: false, isInterrupted: false })

const linkPairs = async (ui: { findAll: (query: { type: 'Link' }) => Promise<{ props: { label?: unknown; href?: unknown } }[]> }) =>
  (await ui.findAll({ type: 'Link' })).map(l => [l.props.label, l.props.href])

const toolLinks = async ($: Engine, tool: string, input: unknown, clock?: { settle: () => Promise<unknown> }) => {
  const ui = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'ToolUse', props: toolCall(tool, input, `t-${tool}`) })
  await clock?.settle()
  const links = await linkPairs(ui)
  await ui.unmount()
  return links
}

for (const toolOutput of ['full', 'quiet'] as const) {
  test(`file paths in tool rows link to the whole file (toolOutput ${toolOutput})`, { options: { toolOutput } }, async ($, on) => {
    filesAt(on, '2.1.289', { WSL_DISTRO_NAME: 'Ubuntu' })
    const clock = folders(on, ['/work/app/src'])
    if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const root = 'file://wsl.localhost/Ubuntu'
    expect(await toolLinks($, 'Read', { file_path: '/work/app/src/main.ts' })).toEqual([['src/main.ts', `${root}/work/app/src/main.ts`]])
    expect(await toolLinks($, 'Edit', { file_path: '/home/me/notes/todo.md' })).toEqual([['~/notes/todo.md', `${root}/home/me/notes/todo.md`]])
    expect(await toolLinks($, 'Write', { file_path: '/srv/one/two/three/four/five/six.ts' })).toEqual([[toolOutput === 'quiet' ? '/srv/one/…/five/six.ts' : '/srv/one/two/three/four/five/six.ts', `${root}/srv/one/two/three/four/five/six.ts`]])
    expect(await toolLinks($, 'Grep', { pattern: 'TODO', path: 'src' }, clock)).toEqual([['src', `${root}/work/app/src`]])
    expect(await toolLinks($, 'Glob', { pattern: '*.ts' })).toEqual([])
    expect(await toolLinks($, 'Bash', { command: 'cat /srv/app/main.ts' })).toEqual([])
    expect(await toolLinks($, 'mcp__github__get_file_contents', { owner: 'o', repo: 'r', path: 'README.md' })).toEqual([])
  })

  test(`a tool group links its file paths (toolOutput ${toolOutput})`, { options: { toolOutput } }, async ($, on) => {
    filesAt(on, '2.1.289')
    if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const calls = [toolCall('Read', { file_path: '/work/app/a.ts' }, 'g-1'), toolCall('Read', { file_path: '/work/app/b.ts' }, 'g-2')]
    const ui = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'ToolGroup', props: { calls, isActive: false, isExpanded: false } })
    const b = ['b.ts', 'file:///work/app/b.ts']
    expect(await linkPairs(ui)).toEqual(toolOutput === 'quiet' ? [['a.ts', 'file:///work/app/a.ts'], b] : [b])
    await ui.unmount()
  })
}

test('Windows paths in tool rows link with forward slashes, and UNC paths name their server', async ($, on) => {
  filesAt(on, '2.1.289')
  const clock = folders(on, ['/work/app/src/hooks'])
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  expect(await toolLinks($, 'Grep', { pattern: 'x', path: 'src\\hooks' }, clock)).toEqual([['src\\hooks', 'file:///work/app/src/hooks']])
  expect(await toolLinks($, 'Read', { file_path: 'C:\\Users\\me\\x.ts' })).toEqual([['C:\\Users\\me\\x.ts', 'file:///C:/Users/me/x.ts']])
  expect(await toolLinks($, 'Read', { file_path: '\\\\server\\share\\x.txt' })).toEqual([['\\\\server\\share\\x.txt', 'file://server/share/x.txt']])
})

test('under WSL a drive path in a tool row is already a Windows path, so it links without wsl.localhost', async ($, on) => {
  filesAt(on, '2.1.289', { WSL_DISTRO_NAME: 'Ubuntu' })
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  expect(await toolLinks($, 'Read', { file_path: 'C:\\Users\\me\\x.ts' })).toEqual([['C:\\Users\\me\\x.ts', 'file:///C:/Users/me/x.ts']])
  expect(await toolLinks($, 'Edit', { file_path: 'C:/Users/me/y.ts' })).toEqual([['C:/Users/me/y.ts', 'file:///C:/Users/me/y.ts']])
  expect(await toolLinks($, 'Read', { file_path: '/work/app/z.ts' })).toEqual([['z.ts', 'file://wsl.localhost/Ubuntu/work/app/z.ts']])
})

test('a tool path whose link would pass 2048 characters stays text, and the row still draws', async ($, on) => {
  filesAt(on, '2.1.289')
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  expect(await toolLinks($, 'Read', { file_path: `/work/app/${'文档/'.repeat(110)}说明.md` })).toEqual([])
  expect(await toolLinks($, 'Read', { file_path: '/work/app/a b#c?d%e é.ts' })).toEqual([['a b#c?d%e é.ts', 'file:///work/app/a%20b%23c%3Fd%25e%20%C3%A9.ts']])
})

test('shell edit cards link their file headers', { options: { shellEdits: 'diffs' } }, async ($, on) => {
  filesAt(on, '2.1.289')
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const output = { stdout: '', stderr: '', interrupted: false, bashEditDiff: { files: [{ filePath: '/work/app/src/app.ts', hunks: [{ oldStart: 0, oldLines: 0, newStart: 1, newLines: 1, lines: ['+one'] }] }], moreFiles: 0 } }
  const ui = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'ToolResult', props: { tool_use_id: 'be-1', tool: 'Bash', output, isErrored: false } })
  expect(await linkPairs(ui)).toEqual([['src/app.ts', 'file:///work/app/src/app.ts']])
  expect((await ui.find({ type: 'Text', text: /^src\/app\.ts $/ }))?.props.color).toBe(PRESETS['catppuccin-mocha'].path)
  await ui.unmount()
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`tool rows and file:// links still link a one-part absolute path on ${surface}`, async ($, on) => {
    filesAt(on, '2.1.289')
    const clock = folders(on, ['/etc', '/config'])
    if (surface === 'terminal' && !(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const row = await $.ui.mount({ plugin: 'prismantis', surface, component: 'ToolUse', props: toolCall('Read', { file_path: '/etc' }, 'one-part') })
    await clock.settle()
    expect(await linkPairs(row)).toEqual(surface === 'terminal' ? [['/etc', 'file:///etc']] : [])
    await row.unmount()
    const reply = await $.ui.mount({ ...mount('[/config](file:///config)'), surface })
    await clock.settle()
    expect((await reply.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(surface === 'terminal' ? ['file:///config'] : [])
    await reply.unmount()
  })
}

for (const [where, surface, base, env] of [
  ['on desktop', 'desktop', '2.1.289', {}],
  ['on Claude Code 2.1.288', 'terminal', '2.1.288', {}],
  ['in a terminal that draws no hyperlinks', 'terminal', '2.1.289', { FORCE_HYPERLINK: '0' }],
  ['in a session over SSH', 'terminal', '2.1.289', { SSH_TTY: '/dev/pts/3' }],
] as const) {
  test(`tool rows keep plain paths ${where}`, async ($, on) => {
    filesAt(on, base, env)
    const ui = await $.ui.mount({ plugin: 'prismantis', surface, component: 'ToolUse', props: toolCall('Read', { file_path: '/work/app/src/main.ts' }, 'p-1') })
    expect(await ui.findAll({ type: 'Link' })).toHaveLength(0)
    expect((await ui.find({ type: 'Text', text: /^src\/main\.ts$/ }))?.props.color).toBe(PRESETS['catppuccin-mocha'].path)
    await ui.unmount()
  })
}

test('links that cannot be clicked draw as plain text with their target, as Claude Code draws them', async $ => {
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...mount('[mail](mailto:someone@example.com) [someone@example.com](mailto:someone@example.com) [disk](file:///etc/passwd)'), surface })
    expect(await ui.findAll({ type: 'Link' })).toHaveLength(0)
    for (const text of ['mail (someone@example.com)', 'someone@example.com', 'disk (file:///etc/passwd)']) {
      const drawnText = await ui.find({ type: 'Text', text: new RegExp(`^${text.replace(/[.()]/g, '\\$&')}$`) })
      expect(drawnText).toBeDefined()
      expect(drawnText?.props.color).toBeUndefined()
      expect(drawnText?.props.underline).toBeFalsy()
    }
    await ui.unmount()
  }
})

test('copying a table keeps its links as written', async ($, on) => {
  const copied = stubClipboard(on)
  const source = '| who | site |\n|---|---|\n| [mail](mailto:someone@example.com) | [docs](https://example.com) |'
  const ui = await $.ui.mount(mount(source))
  const button = (await ui.findAll({ type: 'Button' })).find(b => b.props.label === '⧉ md')
  await ui.press({ key: button!.key! })
  expect(copied).toEqual([source])
  await ui.unmount()
})

for (const tableStyle of ['box', 'rules'] as const) {
  test(`a ${tableStyle} table cell link that cannot be clicked draws as plain text and its column fits it`, { options: { tableStyle } }, async $ => {
    const ui = await $.ui.mount(mount('| who | n |\n|---|---|\n| [mail](mailto:someone@example.com) | 1 |'))
    expect(await ui.findAll({ type: 'Link' })).toHaveLength(0)
    const cell = await ui.find({ type: 'Text', text: /^mail \(someone@example\.com\)$/ })
    expect(cell).toBeDefined()
    expect(cell?.props.color).toBeUndefined()
    expect(cell?.props.underline).toBeFalsy()
    const widths = (await ui.findAll({ type: 'Box' })).filter(b => typeof b.props.width === 'number' && b.props.flexShrink === 0).map(b => b.props.width as number)
    expect(Math.max(...widths) >= 'mail (someone@example.com)'.length).toBe(true)
    await ui.unmount()
  })
}

const LINK_TARGET = 'https://example.com/software/pinmapper/core/-/merge_requests/83'
const LINK_TABLE = `| MR | Found |\n|---|---|\n| [core !83](${LINK_TARGET}) | A routing entry that is not a mapping raises a raw error and not the usual routing error, and nothing else in the change is a correctness or design defect |`

const columnWidthsOf = async (ui: { findAll: (query: { type: 'Box' }) => Promise<{ props: { width?: unknown; flexShrink?: unknown } }[]> }) =>
  (await ui.findAll({ type: 'Box' })).filter(b => typeof b.props.width === 'number' && b.props.flexShrink === 0).map(b => b.props.width as number)

for (const tableStyle of ['box', 'rules'] as const) {
  test(`a ${tableStyle} table column of named links is as wide as their labels where the terminal draws hyperlinks`, { options: { tableStyle } }, async ($, on) => {
    mock.env(on, { FORCE_HYPERLINK: '1' })
    const ui = await $.ui.mount(mount(LINK_TABLE))
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual([LINK_TARGET])
    const widths = await columnWidthsOf(ui)
    expect(widths.includes('core !83'.length)).toBe(true)
    expect(widths.includes(`(${LINK_TARGET})`.length)).toBe(false)
    await ui.unmount()
  })

  test(`a ${tableStyle} table column of named links keeps room for their targets where the terminal draws no hyperlinks`, { options: { tableStyle } }, async ($, on) => {
    mock.env(on, { FORCE_HYPERLINK: '0' })
    const ui = await $.ui.mount(mount(LINK_TABLE))
    expect((await columnWidthsOf(ui)).includes(`(${LINK_TARGET})`.length)).toBe(true)
    await ui.unmount()
  })
}

test('a desktop table column of named links is shared out by their labels', async $ => {
  const ui = await $.ui.mount({ ...mount(LINK_TABLE), surface: 'desktop' })
  expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual([LINK_TARGET])
  const floors = (await ui.findAll({ type: 'Box' })).map(b => b.props.minWidth).filter(w => typeof w === 'number')
  expect(floors.includes('core'.length)).toBe(true)
  expect(floors.some(w => w >= LINK_TARGET.length)).toBe(false)
  await ui.unmount()
})

const CJK_TABLE = '| 外掛 | Code | Chat | 說明 |\n|---|:---:|:---:|---|\n| codex、prismantis、flightdeck、agent-usage-guard | ✓ | ✗ | 這 4 個 plugin 只裝在 Claude Code 裡 |\n| Gmail、Google 日曆、Google 雲端硬碟、Claude Docs | ✓ | ✓ | 接在你的 Claude 帳號上，哪裡都能用 |'

test('a line can break before and after every CJK character, so a CJK run is no longer one long word', () => {
  expect(longestWord('codex、prismantis、flightdeck、agent-usage-guard')).toBe('agent-usage-guard'.length)
  expect(longestWord('這一段是比較長的文字，用來測試右邊會不會被裁掉')).toBe(2)
  expect(longestWord('帳號上，哪裡都能用')).toBe(2)
  expect(longestWord('日本語のテキスト')).toBe(2)
  expect(longestWord('한국어 문장입니다')).toBe(2)
  expect(longestWord('plain ascii words only')).toBe('ascii'.length)
})

const wrapped = (text: string, w: number) => wrapRanges(text, w).map(([a, b]) => text.slice(a, b))

test('a CJK run wraps between its characters instead of moving whole to the next line', () => {
  expect(wrapped('一二三四五六七八九十', 8)).toEqual(['一二三四', '五六七八', '九十'])
  expect(wrapped('用 npm 安裝新的套件', 12)).toEqual(['用 npm 安裝', '新的套件'])
  expect(wrapped('這台 PC 裡已經裝好新的版本', 12)).toEqual(['這台 PC 裡已', '經裝好新的版', '本'])
  expect(wrapped('plain ascii words only', 11)).toEqual(['plain ascii', 'words only'])
})

test('a CJK line never starts with closing punctuation or ends with an opening one', () => {
  expect(wrapped('一二三。四五六', 6)).toEqual(['一二', '三。四', '五六'])
  expect(wrapped('一二（三四）', 6)).toEqual(['一二', '（三', '四）'])
  expect(wrapped('Linux）裝的是', 9)).toEqual(['Linux）裝', '的是'])
  expect(wrapped('版本 2.1.0。差別', 11)).toEqual(['版本', '2.1.0。差別'])
  expect(wrapped('一abcdefgh）中文', 8)).toEqual(['一', 'abcdefg', 'h）中文'])
})

const CJK_RUN = '一二三四五六七八九十'.repeat(3)

type FindsTexts = { findAll: (query: { type: 'Text' }) => Promise<{ text?: string }[]> }

const cjkLines = async (ui: FindsTexts) => [...new Set((await ui.findAll({ type: 'Text' })).map(t => t.text ?? '').filter(t => /^[一二三四五六七八九十]+$/.test(t)))]

test('a long CJK paragraph fills each terminal line instead of leaving it to break at spaces', async $ => {
  const ui = await $.ui.mount(mount(CJK_RUN, 40))
  expect(await cjkLines(ui)).toEqual([CJK_RUN.slice(0, 17), CJK_RUN.slice(17)])
  await ui.unmount()
})

test('a long CJK list item fills each line beside its bullet', async $ => {
  const ui = await $.ui.mount(mount(`- ${CJK_RUN}`, 40))
  expect(await cjkLines(ui)).toEqual([CJK_RUN.slice(0, 16), CJK_RUN.slice(16)])
  await ui.unmount()
})

const KOREAN = '오늘은 날씨가 맑고 바람이 시원해서 산책하기에 아주 좋은 날입니다'

test('spaced Korean wraps only at its spaces, like word-break: keep-all', async $ => {
  expect(wrapped('짧은 한국어 문장입니다', 10)).toEqual(['짧은', '한국어', '문장입니다'])
  expect(wrapped('韓國語는 어렵습니다', 10)).toEqual(['韓國語는', '어렵습니다'])
  const ui = await $.ui.mount(mount(KOREAN, 40))
  const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text ?? '')
  expect(KOREAN.split(' ').filter(word => !texts.some(t => t.includes(word)))).toEqual([])
  await ui.unmount()
})

test('a desktop table of CJK cells keeps its column floors to the longest Latin word, so it fits the reply', async $ => {
  const ui = await $.ui.mount({ ...mount(CJK_TABLE, 70), surface: 'desktop' })
  const floors = (await ui.findAll({ type: 'Box' })).map(b => b.props.minWidth).filter((w): w is number => typeof w === 'number')
  expect(floors.length > 0).toBe(true)
  expect(Math.max(...floors)).toBe('agent-usage-guard'.length)
  await ui.unmount()
})

const SPACELESS_TABLE = '| 編號 | 功能名稱 | 說明 | 狀態 |\n|---|---|---|---|\n| 1 | 技能：travel-schedule（旅遊行程） | 把PDF、Excel或機票截圖做成手機版行程網頁，含Google地圖導航與倒數計時 | △要上傳zip才有 |\n| 2 | 開會 kaihui（Gemini／Codex／Copilot） | 三家AI各自回答、匿名互評，Claude當主席給建議和最大風險 | ✓已上線 |\n| 3 | 這是一段很長的中文說明文字沒有任何空白 | 用來確認畫面寬度不夠時會不會衝出表格外面去這是第二段很長的文字 | pass |'

const spacelessCells = async (ui: { findAll: (q: object) => Promise<unknown[]> }) =>
  ((await ui.findAll({ type: 'Text' })) as { text?: string }[]).map(t => t.text ?? '').filter(text => text.endsWith('\u200B'))

for (const tableLayout of ['classic', 'compact'] as const) {
  test(`a desktop table cell with no whitespace that is wider than its column's longest word ends in a zero-width break, so the app can wrap it, with tableLayout ${tableLayout} (#636)`, { options: { tableLayout } }, async $ => {
    const ui = await $.ui.mount({ ...mount(SPACELESS_TABLE, 90), surface: 'desktop' })
    const broken = new Set(await spacelessCells(ui))
    for (const cell of ['技能：travel-schedule（旅遊行程）', '這是一段很長的中文說明文字沒有任何空白', '把PDF、Excel或機票截圖做成手機版行程網頁，含Google地圖導航與倒數計時', '用來確認畫面寬度不夠時會不會衝出表格外面去這是第二段很長的文字', '△要上傳zip才有']) expect(broken.has(`${cell}\u200B`)).toBe(true)
    expect([...broken].filter(text => /\s/.test(text) || /^(1|pass)\u200B$/.test(text))).toEqual([])
    expect(await ui.find({ type: 'Text', text: /^開會 kaihui（Gemini／Codex／Copilot）$/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /^pass$/ })).toBeTruthy()
    await ui.unmount()
  })
}

const PINNED_TABLES = {
  'a CJK cell with spaces around a short number (#710)': ['| 職業 | 技能 |\n|---|---|\n| 乙 | 箭雨、四連箭攻速約快 1.5 倍；寒冰箭能冰凍怪物，適合搭配隊友一起打王使用 |', [' 倍；寒冰箭能冰凍怪物，適合搭配隊友一起打王使用']],
  'a cell of several inline-code spans (#668)': ['| Label | Call |\n|---|---|\n| `vuln-remediation`, `:owned`, `:skip`, `:needs-human` | Keep: the pipeline config reads them |', [', ']],
} as const

for (const [name, [source, runs]] of Object.entries(PINNED_TABLES)) {
  test(`the desktop app can wrap ${name}, because its plain runs are not Texts of their own`, async $ => {
    const ui = await $.ui.mount({ ...mount(source, 90), surface: 'desktop' })
    const texts = ((await ui.findAll({ type: 'Text' })) as { text?: string }[]).map(t => t.text ?? '')
    expect(runs.filter(run => texts.includes(run))).toEqual([])
    expect(runs.filter(run => !texts.some(text => text.includes(run)))).toEqual([])
    await ui.unmount()
  })
}

test('a short bold, code or header run of CJK in a desktop cell ends in a zero-width break, so the app can wrap it (#636)', async $ => {
  const ui = await $.ui.mount({ ...mount('| 項目名稱與說明文字 | 備註 |\n|---|---|\n| **這是一段很重要的中文粗體說明** 請看 | `設定檔的名稱與預設數值說明` 請看 |', 90), surface: 'desktop' })
  const broken = await spacelessCells(ui)
  for (const run of ['項目名稱與說明文字', '這是一段很重要的中文粗體說明', '設定檔的名稱與預設數值說明']) expect(broken).toContain(`${run}\u200B`)
  await ui.unmount()
})

test('a terminal table cell with no whitespace gets no zero-width break', async $ => {
  const ui = await $.ui.mount(mount(SPACELESS_TABLE, 90))
  expect(await spacelessCells(ui)).toEqual([])
  await ui.unmount()
})

const LONG_TARGET = '#local_01234567-89ab-cdef-0123-456789abcdef'
const LONG_WORD_TABLE = `| Work | State | Next |\n|---|---|---|\n| First ticket | Merged into main | A live run, before the release |\n| [Transcript bug](${LONG_TARGET}), in its own session | Fix built, and the full gate passes | Three testers try to break it, then a commit proposal follows |\n| see \`src/components/transcript/renderTranscriptRow.tsx\` | open | later |`

test('a desktop table with a very long word can shrink below that word, which breaks in pieces (#775)', async ($, on) => {
  claudeAt(on, '2.1.325')
  const ui = await $.ui.mount({ ...mount(LONG_WORD_TABLE, 110), surface: 'desktop' })
  const cells = ((await ui.findAll({ type: 'Box' })) as Found[]).filter(b => typeof b.props.minWidth === 'number' && typeof b.props.width === 'string')
  expect(cells.slice(0, 3).reduce((sum, b) => sum + (b.props.minWidth as number), 0) + 9 <= 73).toBe(true)
  const text = cells.map(b => b.text ?? '')
  for (const word of [LONG_TARGET, 'src/components/transcript/renderTranscriptRow.tsx']) {
    const cell = text.find(t => t.replaceAll('\u200B', '').includes(word))
    expect(cell).toBeDefined()
    expect(Math.max(...cell!.split(/[\s\u200B]/).map(piece => piece.length)) <= 12).toBe(true)
  }
  await ui.unmount()
})

test('a CJK cell beside a very long Latin word in the same column still ends in a zero-width break', async $ => {
  const ui = await $.ui.mount({ ...mount(`| 說明 | ok |\n|---|---|\n| ${'a'.repeat(30)} | 1 |\n| ${'中'.repeat(30)} | 2 |`, 90), surface: 'desktop' })
  expect(await spacelessCells(ui)).toContain(`${'中'.repeat(30)}\u200B`)
  await ui.unmount()
})

test('a terminal table never gets a break inside a long word', async $ => {
  const ui = await $.ui.mount(mount(LONG_WORD_TABLE, 160))
  expect(((await ui.findAll({ type: 'Text' })) as Found[]).filter(t => t.text?.includes('\u200B'))).toEqual([])
  await ui.unmount()
})

const BODY_CELL = 1.19

const WIDTH_TABLES = {
  'CJK cells (#553)': '| 項目 | 舊版 0.46.0 的狀況 | 新版 0.47.0 的狀況 | 對應的 issue |\n|---|---|---|---|\n| 中文表格 | 最後一欄被切掉，看不到 | 縮到回覆寬度內，必要時在格子裡換行 | #521 |\n| 中文路徑 | 只有部分上色 | 整段上色，可以點擊 | #533 |\n| 提示框顏色 | 用終端機的 ANSI 色 | 用主題自己的藍、綠、紫、黃、紅 | #545 |',
  'English times (#553)': '| Run | Window | Steps run | Result |\n|---|---|---|---|\n| 1st | 10:00 → 10:15 | 0 | cancelled |\n| 2nd | 10:15 → 10:29 | 0 | cancelled |',
  'CJK times (#553)': '| 次數 | 期間 | 執行的步驟 | 結果 |\n|---|---|---|---|\n| 第 1 次 | 10:00 → 10:15 | 0 | cancelled |\n| 第 2 次 | 10:15 → 10:29 | 0 | cancelled |',
  'English sections (#512)': '| # | Section | Summary | Desktop / mobile | Maps to old block |\n|---|---|---|---|---|\n| 1 | Header | New logo, plus a support icon and a menu button on the right side | 1:100 / 1:200 | .header reused |\n| 2 | Banner | Main title, two subtitles, a button with an arrow, hero image on the right | 1:101 / 1:201 | .section-banner rewritten |\n| 3 | Content | Three sub-headings with eight list items, two columns on desktop, one on mobile | 1:102 / 1:202 | brand new block |',
}

type Found = { text?: string; props: Record<string, unknown> }

for (const [name, source] of Object.entries(WIDTH_TABLES)) for (const columns of [80, 120]) {
  test(`a desktop table of ${name} at ${columns} columns plans every column at the width the app's text really draws`, async ($, on) => {
    claudeAt(on, '2.1.325')
    const ui = await $.ui.mount({ ...mount(source, columns), surface: 'desktop' })
    const boxes = (await ui.findAll({ type: 'Box' })) as Found[]
    const cells = boxes.filter(b => typeof b.props.minWidth === 'number' && typeof b.props.width === 'string' && b.text !== undefined)
    expect(cells.length > 0).toBe(true)
    const short = cells.filter(b => (b.props.minWidth as number) * BODY_CELL < longestWord(b.text!) + 1).map(b => `${b.text} ${b.props.minWidth}`)
    expect(short).toEqual([])
    const root = boxes.find(b => typeof b.props.key === 'string' && /^b\d+$/.test(b.props.key))
    const laid = root?.props.width
    expect(typeof laid).toBe('number')
    const floors = cells.slice(0, source.split('\n')[0]!.split('|').length - 2).reduce((sum, b) => sum + (b.props.minWidth as number), 0)
    expect((laid as number) >= floors).toBe(true)
    expect((laid as number) <= columns).toBe(true)
    await ui.unmount()
  })
}

const laneOf = (boxes: Found[], key: string) => {
  const lane = boxes.find(b => b.props.key === key)
  return lane && { direction: lane.props.flexDirection, floor: lane.props.minWidth, self: lane.props.alignSelf, width: lane.props.width }
}

const LANE = { direction: 'row', floor: 0, self: undefined, width: undefined }

for (const [name, options, lanes] of [['a dim copy button', {}, ['c0', 't0']], ['a hover copy marker', { copyButtonStyle: 'hover' }, ['c0']], ['no copy button', { copyButtons: false }, ['c0']]] as const) {
  test(`a desktop table with ${name} can shrink to the reply: its planned width is only a preference, and no box around it is sized by its content`, { options }, async ($, on) => {
    claudeAt(on, '2.1.325')
    const ui = await $.ui.mount({ ...mount(WIDTH_TABLES['English sections (#512)'], 120), surface: 'desktop' })
    const boxes = (await ui.findAll({ type: 'Box' })) as Found[]
    const root = boxes.find(b => b.props.key === 'b0')
    expect(typeof root?.props.width).toBe('number')
    expect({ shrink: root?.props.flexShrink, floor: root?.props.minWidth, self: root?.props.alignSelf, sideways: root?.props.overflowX }).toEqual({ shrink: 1, floor: 0, self: undefined, sideways: undefined })
    for (const key of lanes) expect(laneOf(boxes, key)).toEqual(LANE)
    await ui.unmount()
  })
}

const INSIGHT = `\`★ Insight ${'─'.repeat(37)}\`\nA note.\n\`${'─'.repeat(49)}\``

test('on desktop a line that ends in a long run of rule glyphs draws the run as a line that shrinks, so it cannot wrap', async ($, on) => {
  claudeAt(on, '2.1.325')
  const ui = await $.ui.mount({ ...mount(INSIGHT), surface: 'desktop' })
  expect((await ui.findAll({ type: 'Text', text: /─{8}/ })).length).toBe(0)
  expect(await ui.find({ type: 'Text', text: /^★ Insight$/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^A note\.$/ })).toBeTruthy()
  const rules = ((await ui.findAll({ type: 'Box' })) as Found[]).filter(b => b.props.height === 0.06 && b.props.flexShrink === 1 && b.props.minWidth === 0)
  expect(rules.map(b => b.props.width)).toEqual([Math.ceil(37 / 0.84) + 1, Math.ceil(49 / 0.84) + 1])
  await ui.unmount()
})

test('in the terminal a long run of rule glyphs stays text', async $ => {
  const ui = await $.ui.mount(mount(INSIGHT))
  expect((await ui.findAll({ type: 'Text', text: /─{8}/ })).length > 0).toBe(true)
  await ui.unmount()
})

const WIDE_TABLE = `| ${Array.from({ length: 10 }, (_, c) => `Col ${c}`).join(' | ')} |\n|${'---|'.repeat(10)}\n| ${Array.from({ length: 10 }, () => 'one two six ten red sun day cat dog').join(' | ')} |`

test('a wide desktop table of many columns is capped to the reply, and every word still fits its column', async ($, on) => {
  claudeAt(on, '2.1.325')
  const columns = 80
  const ui = await $.ui.mount({ ...mount(WIDE_TABLE, columns), surface: 'desktop' })
  const boxes = (await ui.findAll({ type: 'Box' })) as Found[]
  const cells = boxes.filter(b => typeof b.props.minWidth === 'number' && typeof b.props.width === 'string' && b.text !== undefined)
  const laid = boxes.find(b => typeof b.props.key === 'string' && /^b\d+$/.test(b.props.key))?.props.width as number
  const room = Math.floor(columns * 0.84) - 4 - 2
  expect(laid).toBe(Math.floor(room / 0.84))
  expect(laid <= columns).toBe(true)
  expect(cells.filter(b => (b.props.minWidth as number) * BODY_CELL < longestWord(b.text!) + 1).map(b => b.text)).toEqual([])
  const floors = cells.slice(0, 10).reduce((sum, b) => sum + (b.props.minWidth as number), 0)
  expect(floors + 2 * 9 <= laid).toBe(true)
  await ui.unmount()
})

const OPTIONS_TABLE = '| Option | Where | Machine | Cost | Fit |\n|---|---|---|---|---|\n| **AWS c7a.16xlarge, by the hour** | Virginia, same region as the vault | 64 vCPU, 128 GB | $3.28/hr on demand, about $0.95/hr on spot | **Best.** Pay only while rendering. 6 h/day is about $430/mo |\n| Hetzner AX162, flat | Germany only | 48 cores, 128 GB | €319/mo + €304 setup | Cheapest flat price, but every file read crosses the Atlantic. |'

const gridCells = async (ui: { findAll: (q: object) => Promise<unknown[]> }) =>
  ((await ui.findAll({ type: 'Box' })) as Found[]).filter(b => typeof b.props.minWidth === 'number' && typeof b.props.width === 'string')

for (const [columns, layout, stacks] of [[60, 'classic', true], [70, 'classic', true], [70, 'compact', true], [120, 'classic', false]] as const) {
  test(`a desktop table whose longest words cannot fit ${stacks ? 'stacks' : 'keeps its grid'} at ${columns} columns with tableLayout ${layout} (#619)`, { options: { tableLayout: layout } }, async ($, on) => {
    claudeAt(on, '2.1.325')
    const ui = await $.ui.mount({ ...mount(OPTIONS_TABLE, columns), surface: 'desktop' })
    expect((await gridCells(ui)).length === 0).toBe(stacks)
    if (stacks) {
      expect(await ui.find({ type: 'Text', text: /^Option\s*$/ })).toBeTruthy()
      expect((await ui.findAll({ type: 'Text', text: /─/ })).length).toBe(0)
      expect(((await ui.findAll({ type: 'Box' })) as Found[]).filter(b => b.props.height === 0.06).length).toBe(1)
    }
    await ui.unmount()
  })
}

const NARROW_REPLIES = {
  'an English table and paragraph (#512)': `This is a deliberately long paragraph used to check whether body text wraps when the window becomes narrow, or whether it simply gets cut off at the right edge so the rest of the sentence cannot be read.\n\n${WIDTH_TABLES['English sections (#512)']}\n\n1. **First point**: this list item is also very long, to confirm whether lists wrap in a narrow window or get clipped.`,
  'a string with no spaces (#512)': `Before ${'x'.repeat(90)} after, and a long English paragraph that has to wrap inside the reply instead of running past it.`,
  'CJK bullets with inline code (#512)': '- **没开 `OptionA`**：改 `ValueOne`。\n- **`MaxLimit`**：如果你设的值低于 11，现在 0.01 的那一组其实一直被挡着没有执行；调到 0.03 后只有 1.4%，就能正常通过。\n\n代价是数量和占用变成 3 倍，单次结果也跟着放大 3 倍。如果不想放大这么多，0.02 是折中，结果是 3.6%。',
}

for (const [name, source] of Object.entries(NARROW_REPLIES)) for (const replyStyle of ['bubble', 'off'] as const) {
  test(`a desktop reply of ${name} with replyStyle ${replyStyle} can shrink to the transcript, so nothing inside widens it`, { options: { replyStyle } }, async $ => {
    const ui = await $.ui.mount({ ...mount(source, 70), surface: 'desktop' })
    const boxes = (await ui.findAll({ type: 'Box' })) as Found[]
    const msg = boxes.find(b => b.props.key === 'msg')
    expect(msg?.props.minWidth).toBe(0)
    const growing = boxes.filter(b => b.props.flexGrow === 1)
    expect(growing.length > 0).toBe(true)
    expect(growing.every(b => b.props.minWidth === 0)).toBe(true)
    await ui.unmount()
  })
}

test('a terminal reply keeps its layout, with no desktop floors or width', async $ => {
  const ui = await $.ui.mount(mount(NARROW_REPLIES['an English table and paragraph (#512)'], 70))
  const boxes = (await ui.findAll({ type: 'Box' })) as Found[]
  expect(boxes.some(b => b.props.minWidth !== undefined && b.props.key === 'msg')).toBe(false)
  expect(boxes.some(b => typeof b.props.key === 'string' && /^b\d+$/.test(b.props.key) && b.props.width !== undefined)).toBe(false)
  await ui.unmount()
})

test('a decimal number glued to a unit like $3.28/hr is not colored only up to its point (#619)', () => {
  const [block] = parse('$3.28/hr on demand, about $0.95/hr, 6 h/day is $430/mo, $3.28 flat', hl)
  const numbers = block?.kind === 'paragraph' ? block.inline.filter(n => n.kind === 'number').map(n => (n as { text: string }).text) : []
  expect(numbers).toEqual(['6', '3.28'])
})

test('double underscores inside a word stay literal, as in mcp__serena__activate_project', async () => {
  const [block] = parse('Call mcp__serena__activate_project, not __this__.', hl)

  expect(block?.kind === 'paragraph' ? inlineText(block.inline) : null).toBe('Call mcp__serena__activate_project, not this.')
})

test('a flowchart whose long edge label makes it too wide draws with the label shortened, not as source', async $ => {
  const source = [
    'flowchart TD',
    '  A["Tank sensor<br/>posts a reading every 10s"] --> B["POST to ingest :8080"]',
    '  B --> C["writeReading(tankId, tempC, ph)"]',
    '  C --> D{"pool.connect()<br/>free connection within 2000ms?"}',
    '  D -- yes --> E["INSERT INTO readings"]',
    '  D -- no --> X1["BLOCKED: acquire timeout<br/>pool 4/4 busy, reading fails"]',
    '  E --> F["client.release() back to pool"]',
    '  E -. "slow INSERT holds the connection open while the pool waits (no query timeout in code)" .-> X2["BLOCKED: connection held,<br/>starves the pool"]',
    '  F --> G[("readings table<br/>tanks-db.internal")]',
    '  G --> H["Dashboard polls readings"]',
  ].join('\n')
  expect(mermaidText(source, false, 108)!.split('\n').some(l => width(l) > 106)).toBe(true)
  expect(shortenEdgeLabels(source, 24)).toContain('-. "slow INSERT holds the c…" .->')
  expect(shortenEdgeLabels('graph LR\n  A -->|a very long edge label here| B', 12)).toContain('|a very long…|')
  const ui = await $.ui.mount(mount('```mermaid\n' + source + '\n```', 112))
  expect(await ui.find({ type: 'Text', text: /Tank sensor/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /flowchart TD/ })).toBeUndefined()
  await ui.unmount()
})

test('edges beside a long multi-line edge label still touch their boxes, and the label leaves the bend and arrow visible', () => {
  const source = [
    'flowchart TD',
    '  A[any okf command starts] --> C{"same as<br/>.okf/.okfcache?"}',
    '  C -->|all same| D["use cached index<br/>(fast path)"]',
    '  C -->|some differ| E[read + hash only those files]',
    '  D --> P[rank and print]',
    '  E --> F{"content hash<br/>same as cached?"}',
    '  F -->|"yes: copied, cloned,<br/>touched, checked out"| G["reuse entries,<br/>refresh their stat stamps"]',
    '  F -->|"no: really edited,<br/>or new"| H[re-tokenize that file]',
    '  G --> W["write cache:<br/>temp + rename"]',
    '  H --> W',
    '  W --> D',
  ].join('\n')
  const lines = mermaidText(source, false, 200)!.split('\n')
  const at = (row: number, col: number) => [...(lines[row] ?? '')][col] ?? ' '
  const loose = lines.flatMap((line, row) => [...line].flatMap((ch, col) =>
    ('├┤'.includes(ch) && at(row - 1, col) === ' ' && at(row + 1, col) === ' ') || (ch === '◄' && at(row, col - 1) !== '│') || (ch === '►' && at(row, col + 1) !== '│') ? [`${row}:${col} ${ch}`] : []))
  expect(loose).toEqual([])
  const label = lines.findIndex(l => l.includes('yes: copied, cloned,'))
  expect(lines[label]).toMatch(/┌──yes: copied, cloned,/)
  expect(lines[label + 1]).toMatch(/▼ +touched, checked out/)
})

test('a two-line label on an edge leaving a box sideways is drawn beside the box, not over its border', () => {
  const lines = mermaidText('flowchart TD\n  A --> B\n  B --> C\n  C -->|"copied<br/>cloned"| A', false, 200)!.split('\n')
  const label = lines.findIndex(l => l.includes('copied'))
  expect(lines[label]).toMatch(/^│ C ├copied─+┘$/)
  expect(lines[label + 1]).toMatch(/^│ {3}│ *cloned/)
  expect(lines.find(l => l.includes(' A '))).toMatch(/^│ A │◄─+┐$/)
})

test('a two-line label whose only fitting segments are a first horizontal run and a vertical drop sits on the horizontal run', () => {
  const lines = mermaidText('flowchart TD\n  C{"same as<br/>the cache file?"} -->|all same| D[use cached index]\n  C -->|"some files<br/>differ"| E[read + hash only those files]', false, 200)!.split('\n')
  const label = lines.findIndex(l => l.includes('some files'))
  expect(lines[label]).toMatch(/├─+some files─+┐/)
  expect(lines[label + 1]).toMatch(/│ +differ +│/)
})

test('a label on the last segment of an edge pointing left keeps its arrowhead', () => {
  const two = mermaidText('flowchart TD\n  A[top] --> B[left]\n  A --> C[right]\n  C -->|"ab<br/>cd"| B', false, 200)!.split('\n')
  expect(two.find(l => l.includes('ab'))).toMatch(/│ left │◄ab─+┤ right │/)
  const one = mermaidText('flowchart TD\n  A --> B\n  B --> C\n  C -->|go| A', false, 200)!.split('\n')
  expect(one.find(l => l.includes('go'))).toMatch(/^│ A │◄go─+┐$/)
})

test('a short label that already fits its segment widens nothing', () => {
  const lines = mermaidText('flowchart LR\n  A --> B[already wide middle node]\n  B --> C\n  C -->|retry| A', false, 200)!.split('\n')
  expect(lines.find(l => l.includes('already wide'))).toMatch(/^│ A ├──►│ already wide middle node ├──►│ C │/)
})

test('inline HTML tags in mermaid labels draw as italic and bold, not as tags', async $ => {
  const art = mermaidText('flowchart TD\n  A["metrics-server<br/><i>one slow scrape</i>"] --> B["<b>kubelet</b>"]', false, 80)!
  expect(art).toContain('one slow scrape')
  expect(art).toContain('kubelet')
  expect(art).not.toMatch(/<\/?[ib]>/)
  expect(inlineMarks('A["x<br/><i>one slow</i>"] --> B["<b>kubelet</b>"]')).toEqual([[[...'one slow'], { italic: true }], [[...'kubelet'], { bold: true }]])
  const ui = await $.ui.mount(mount('```mermaid\nflowchart TD\n  A["metrics-server<br/><i>one slow scrape</i>"] --> B["<b>kubelet</b>"]\n```', 80))
  expect((await ui.find({ type: 'Text', text: /^scrape$/ }))?.props.italic).toBe(true)
  expect((await ui.find({ type: 'Text', text: /^kubelet$/ }))?.props.bold).toBe(true)
  await ui.unmount()
})

test('inline $…$ math draws without its dollar signs, prices and shell variables stay text', async () => {
  const shown = (s: string) => {
    const [block] = parse(s, hl)
    return block?.kind === 'paragraph' ? block.inline.map(n => (n.kind === 'math' ? `[${n.text}]` : 'children' in n ? inlineText(n.children) : n.text)).join('') : ''
  }
  expect(shown('runs at ($\\rho = 4.3 / 5$) with $L = \\lambda \\cdot W$')).toBe('runs at ([ρ = 4.3 / 5]) with [L = λ · W]')
  expect(shown('costs $5 and $10 today')).toBe('costs $5 and $10 today')
  expect(shown('echo $HOME and $PATH')).toBe('echo $HOME and $PATH')
})

test('chart y-axis ticks sit an even number of rows apart', async () => {
  const charts = [
    'xychart-beta\n  x-axis ["11:00", "12:00", "13:00", "14:00", "15:00", "16:00"]\n  y-axis "ms" 0 --> 2500\n  bar [45, 47, 46, 2029, 2032, 2007]',
    'xychart-beta\n  x-axis [text, head, num, code, diag]\n  y-axis "options" 0 --> 8\n  bar [7, 3, 2, 6, 2]',
  ]
  for (const chart of charts) for (const columns of [40, 80, 100, 160, 260]) {
    const rows = mermaidText(chart, false, columns)!.split('\n').flatMap((l, i) => (/^\s*[\d.]+\s*[┤┼]/.test(l) ? [i] : []))
    expect(new Set(rows.slice(1).map((r, i) => r - rows[i]!)).size).toBe(1)
  }
})

const barColumns = (axis: string) => [...axis.matchAll(/┬|▀+/g)].map(m => m.index + Math.floor(m[0].length / 2))
const block = (ch = '') => /[▀▁-█]/.test(ch)
const reaches = (ch = '') => /[▀▄-█]/.test(ch)

for (const [values, axisRange] of [[[400, 1200, 1900, 2500, 800], '0 --> 2500'], [[12, 10, 8], '0 --> 14']] as const) {
  test(`a bar stands on the axis line, reaches the gridlines at or below its value and stops on its own, with its value centered on top: ${values.join(', ')}`, () => {
    for (const title of ['\n  title "Sizes"', ''])
    for (const columns of [60, 120, 200]) {
      const chart = `xychart-beta${title}\n  x-axis [${values.map((_, i) => `b${i + 1}`).join(', ')}]\n  y-axis ${axisRange}\n  bar [${values.join(', ')}]`
      const lines = mermaidText(chart, false, columns)!.split('\n')
      const axis = lines.find(l => /^\s*0┼─/.test(l)) ?? ''
      const bars = barColumns(axis)
      expect(bars.length).toBe(values.length)
      bars.forEach(c => expect(axis[c]).toBe('▀'))
      for (const line of lines) {
        const tick = line.match(/^\s*(\d+)┤/)?.[1]
        if (tick === undefined) continue
        bars.forEach((c, i) => {
          expect(reaches(line[c])).toBe(Number(tick) <= values[i]!)
          if (Number(tick) === values[i]) expect(line[c]).toBe('▄')
        })
      }
      bars.forEach((c, i) => {
        const label = String(values[i])
        const top = lines.findIndex(l => block(l[c]))
        const bar = lines[top]!
        let [left, right] = [c, c]
        while (block(bar[left - 1])) left--
        while (block(bar[right + 1])) right++
        const from = lines[top - 1]!.indexOf(label, left - label.length)
        expect(from).toBeGreaterThan(-1)
        expect([0, 1]).toContain(from - left - (right - (from + label.length - 1)))
      })
    }
  })
}

for (const values of [[-5, 3, 8, -2, 0], [-6, 6, -2, 2], [-5, -3, -8]]) {
  test(`bars with negatives grow both ways from a solid 0 line, stop on their own gridline and keep their value at their end: ${values.join(', ')}`, () => {
    const chart = `xychart-beta\n  x-axis [${values.map((_, i) => `b${i + 1}`).join(', ')}]\n  bar [${values.join(', ')}]`
    for (const columns of [60, 120, 200]) {
      const lines = mermaidText(chart, false, columns)!.split('\n')
      const ticks = lines.flatMap((l, r) => {
        const tick = l.match(/^\s*(-?[\d.]+)[┤┼]/)?.[1]
        return tick === undefined ? [] : [{ r, tick: Number(tick) }]
      })
      const axis = ticks.at(-1)!.r
      const bars = barColumns(lines[axis]!)
      expect(bars.length).toBe(values.length)
      const [hi, lo] = [ticks[0]!.tick, ticks.at(-1)!.tick]
      const base = Math.min(Math.max(0, lo), hi)
      const baseRow = ticks.find(t => t.tick === base)!.r
      expect(lines[baseRow]).toMatch(/^\s*-?[\d.]+┼[─▀▄]+$/)
      bars.forEach((c, i) => expect(lines[baseRow]![c]).toBe(values[i] === base ? '─' : values[i]! > base ? '▀' : '▄'))
      for (const { r, tick } of ticks.filter(t => t.r !== axis && t.r !== baseRow)) {
        bars.forEach((c, i) => {
          expect(reaches(lines[r]![c])).toBe((base < tick && tick <= values[i]!) || (values[i]! <= tick && tick < base))
          if (tick === values[i]) expect(lines[r]![c]).toBe(tick > base ? '▄' : '▀')
        })
      }
      bars.forEach((c, i) => {
        const label = String(values[i])
        const filled = lines.flatMap((l, r) => (block(l[c]) ? [r] : []))
        const row = values[i]! < 0 ? (filled.at(-1) ?? baseRow) + 1 : (filled[0] ?? baseRow) - 1
        if (row < axis) expect(lines[row]!.slice(c - label.length, c + label.length)).toContain(label)
      })
    }
  })
}

test('a bar stops within an eighth of a row of its value (#700)', () => {
  const values = [71, 96, 128, 90, 88]
  const chart = `xychart-beta\n  x-axis [a, b, c, d, e]\n  y-axis 0 --> 140\n  bar [${values.join(', ')}]`
  for (const columns of [60, 120, 200]) {
    const lines = mermaidText(chart, false, columns)!.split('\n')
    const ticks = lines.flatMap((l, r) => (/^\s*\d+[┤┼]/.test(l) ? [{ r, tick: Number.parseInt(l, 10) }] : []))
    const [high, axis] = [ticks[0]!, ticks.at(-1)!]
    const perRow = (high.tick - axis.tick) / (axis.r - high.r)
    barColumns(lines[axis.r]!).forEach((c, i) => {
      const top = lines.findIndex(l => block(l[c]))
      const height = axis.r - top - 0.5 + ' ▁▂▃▄▅▆▇█'.indexOf(lines[top]![c]!) / 8
      expect(Math.abs(height - values[i]! / perRow)).toBeLessThanOrEqual(0.125)
    })
  }
})

test('a line at 0 runs along the axis line', () => {
  for (const columns of [60, 120, 200]) {
    const lines = mermaidText('xychart-beta\n  x-axis [a, b, c]\n  y-axis 0 --> 100\n  line [0, 60, 100]', false, columns)!.split('\n')
    const axis = lines.findIndex(l => /^\s*0┼/.test(l))
    expect(lines[axis]).toMatch(/^\s*0┼─+╯/)
    expect(lines[axis - 1]).not.toMatch(/─/)
  }
})

test('a line over a bar chart passes behind the bars and leaves their heights alone', () => {
  const bars = 'xychart-beta\n  x-axis [a, b, c, d]\n  y-axis 0 --> 100\n  bar [20, 50, 80, 40]'
  for (const ascii of [false, true])
  for (const columns of [60, 120, 200]) {
    const cells = (chart: string) => {
      const lines = mermaidText(chart, ascii, columns)!.split('\n')
      const top = lines.findIndex(l => /^\s*\d+[┤+]/.test(l))
      const axis = lines.findIndex(l => /^\s*0[┼+]/.test(l))
      return lines.slice(top, axis + 1).flatMap((l, r) => [...l].flatMap((ch, c) => (/[▀▁-█#]/.test(ch) ? [`${axis - top - r}:${c}`] : [])))
    }
    for (const line of ['line [20, 50, 80, 40]', 'line [0, 50, 100, 25]']) expect(cells(`${bars}\n  ${line}`)).toEqual(cells(bars))
  }
})

test('footnotes number by first reference, collect at the end, and undefined ones stay literal', () => {
  const blocks = parse('Two[^b] and one[^a] and ghost[^x].\n\n[^a]: first\n    more\n[^b]: second\n\n```\n[^c]: not a note\n```', hl)
  const [para, code, notes] = blocks
  expect(blocks).toHaveLength(3)
  expect(code).toMatchObject({ kind: 'code' })
  expect(para?.kind === 'paragraph' ? inlineText(para.inline) : '').toBe('Two¹ and one² and ghost[^x].')
  expect(notes?.kind === 'notes' ? notes.notes.map(n => `${n.mark} ${inlineText(n.inline)}`) : []).toEqual(['¹ second', '² first more'])
  expect(parse('plain [^1] text', hl)[0]).toMatchObject({ kind: 'paragraph' })
})

const CLICKABLE = '2.1.295'
const NOTED = 'Fast[^a].\n\n[^a]: Measured twice.'
const DEMO = { plugin: 'prismantis', component: 'CommandOutput' as const, props: { command: 'prismantis', args: 'demo', text: showcaseText([]), isErrored: false }, viewport: { columns: 120, rows: 40 } }
type DrawnNode = { hover?: { scope?: string }; children?: unknown[] }
const hoverScopes = (node: DrawnNode): string[] => [
  ...(node.hover?.scope ? [node.hover.scope] : []),
  ...(node.children ?? []).flatMap(child => (child && typeof child === 'object' ? hoverScopes(child as DrawnNode) : [])),
]

for (const surface of ['terminal', 'desktop'] as const) {
  test(`footnote marks and the notes block draw on ${surface}`, async ($) => {
    const ui = await $.ui.mount({ ...mount('Fast[^a].\n\n[^a]: Measured twice.'), surface })
    expect(await ui.find({ type: 'Text', text: /^¹$/ })).toBeDefined()
    expect(await ui.find({ text: /^¹ Measured twice\.$/ })).toBeDefined()
    await ui.unmount()
  })

  test(`two identical replies light only their own footnote marks on ${surface}`, async ($) => {
    const scopes: string[][] = []
    for (const requestId of ['m1', 'm2']) {
      const ui = await $.ui.mount({ ...mount(NOTED), surface, requestId })
      scopes.push(hoverScopes((await ui.drawn()) as DrawnNode))
      await ui.unmount()
    }
    expect(scopes.map(s => s.length)).toEqual([2, 2])
    expect(scopes.map(s => new Set(s).size)).toEqual([1, 1])
    expect(scopes[1]!.some(s => scopes[0]!.includes(s))).toBe(false)
  })

  test(`/prismantis demo run twice lights only its own footnote marks on ${surface}`, async ($) => {
    const scopes: string[][] = []
    for (const requestId of ['c1', 'c2']) {
      const ui = await $.ui.mount({ ...DEMO, surface, requestId })
      scopes.push(hoverScopes((await ui.drawn()) as DrawnNode))
      await ui.unmount()
    }
    expect(scopes.map(s => s.length)).toEqual([6, 6])
    expect(scopes.map(s => new Set(s).size)).toEqual([3, 3])
    expect(scopes[1]!.some(s => scopes[0]!.includes(s))).toBe(false)
  })

  for (const tableStyle of ['box', 'rules'] as const) {
    for (const base of [undefined, CLICKABLE]) {
      test(`footnote marks in table cells draw in the paragraph mark color on ${surface}, ${tableStyle}${base ? `, Claude Code ${base}` : ''}`, { options: { tableStyle } }, async ($, on) => {
        if (base) claudeAt(on, base)
        if (base && !(await linksHttp($.ui.mount({ ...mount(NOTED), surface })))) return
        const accent = PRESETS['catppuccin-mocha'].accent
        const ui = await $.ui.mount({ ...mount('Fast[^a].\n\n| Metric[^b] | **Value**[^c] | A long header that has to wrap[^a] |\n|---|---|---|\n| p99[^a] | 40ms[^b] | x |\n\n[^a]: A.\n[^b]: B.\n[^c]: C.', 40), surface })
        const marks = await ui.findAll({ type: 'Text', text: /^[¹²³]$/ })
        expect(new Set(marks.map(m => m.text))).toEqual(new Set(['¹', '²', '³']))
        expect(marks.filter(m => m.props.color !== accent).map(m => m.text)).toEqual([])
        expect(marks.length).toBe(6)
        const header = await ui.findAll({ type: 'Text', text: /^Metric²?$/ })
        expect(header.some(h => h.props.bold === true && h.props.color === PRESETS['catppuccin-mocha'].tableHeader)).toBe(true)
        await ui.unmount()
      })
    }
  }

  test(`footnote marks stay plain text before Claude Code 2.1.295 on ${surface}`, async ($, on) => {
    claudeAt(on, '2.1.294')
    const ui = await $.ui.mount({ ...mount('Fast[^a].\n\n| M[^a] | V |\n|---|---|\n| x | 1 |\n\n[^a]: Measured twice.'), surface })
    expect(await ui.findAll({ type: 'Button', text: /^¹$/ })).toEqual([])
    expect((await ui.findAll({ type: 'Text', text: /^¹$/ })).map(m => m.props.color)).toEqual([PRESETS['catppuccin-mocha'].accent, PRESETS['catppuccin-mocha'].accent])
    await ui.unmount()
  })

  test(`a click on a footnote mark in a sentence, list, quote or table shows its note on ${surface}`, async ($, on) => {
    claudeAt(on, CLICKABLE)
    const toasts = recordToasts(on)
    if (!(await linksHttp($.ui.mount({ ...mount(NOTED), surface })))) return
    const ui = await $.ui.mount({ ...mount('Fast[^a] and steady.\n\n- Cold[^b] start\n\n> Quiet[^a] release.\n\n| M | V |\n|---|---|\n| p99 | 40ms[^b] |\n\n[^a]: Measured twice.\n[^b]: First request.'), surface })
    const marks = await ui.findAll({ type: 'Button', text: /^[¹²]$/ })
    expect(marks.map(m => m.text)).toEqual(['¹', '²', '¹', '²'])
    for (const mark of marks) await ui.press({ key: mark.key! })
    expect(toasts).toEqual(['¹ Measured twice.', '² First request.', '¹ Measured twice.', '² First request.'])
    expect((await ui.find({ type: 'Text', text: /^Quiet$/ }))?.props).toMatchObject({ italic: true, color: PRESETS['catppuccin-mocha'].quote })
    await ui.unmount()
  })

  test(`a mark after a word wider than the line stays at the word's end on ${surface}`, async ($, on) => {
    claudeAt(on, CLICKABLE)
    if (!(await linksHttp($.ui.mount({ ...mount(NOTED), surface })))) return
    const long = 'supercalifragilisticexpialidocious-extra-long-token'
    const ui = await $.ui.mount({ ...mount(`Token ${long}[^a] here.\n\n- item ${long}[^a] end\n\n[^a]: The long token.`, 40), surface })
    const words = (await ui.findAll({ type: 'Box' })).filter(b => b.props.flexShrink === 0 && b.text.includes('¹'))
    expect(words.map(w => w.text.trim().endsWith('token¹'))).toEqual([true, true])
    expect(words.filter(w => width(w.text.trimEnd()) > 38).map(w => w.text)).toEqual([])
    await ui.unmount()
  })

  test(`/prismantis demo footnote marks are clickable on ${surface}`, async ($, on) => {
    claudeAt(on, CLICKABLE)
    const toasts = recordToasts(on)
    if (!(await linksHttp($.ui.mount({ ...mount(NOTED), surface })))) return
    const ui = await $.ui.mount({ ...DEMO, surface })
    const marks = await ui.findAll({ type: 'Button', text: /^[¹²³]$/ })
    expect(marks.map(m => m.text)).toEqual(['¹', '²', '³'])
    await ui.press({ key: marks[0]!.key! })
    expect(toasts).toEqual(['¹ Counted at close.'])
    await ui.unmount()
  })
}

test('on desktop a footnote mark beside a rule line keeps its click', async ($, on) => {
  claudeAt(on, CLICKABLE)
  const toasts = recordToasts(on)
  if (!(await linksHttp($.ui.mount({ ...mount(NOTED), surface: 'desktop' })))) return
  const ui = await $.ui.mount({ ...mount(`\`★ Insight ${'─'.repeat(37)}\`\nFast[^a] and steady.\n\n[^a]: Measured twice.`), surface: 'desktop' })
  expect((await ui.findAll({ type: 'Text', text: /─{37}/ })).length).toBe(0)
  const marks = await ui.findAll({ type: 'Button', text: /^¹$/ })
  expect(marks.length).toBe(1)
  await ui.press({ key: marks[0]!.key! })
  expect(toasts).toEqual(['¹ Measured twice.'])
  await ui.unmount()
})

test('footnote clicks need Claude Code 2.1.295 or later', () => {
  const versions = ['2.1.287', '2.1.294', '2.1.295', '2.1.296-dev.20261013.t101500.sha1a2b3c4', '2.2.0', '3.0.0', '1.9.999', 'dev']
  expect(versions.map(takesClickableMarks)).toEqual([false, false, true, true, true, true, false, false])
})

const chartRows = async (ui: { findAll: (q: { type: 'Text' }) => Promise<{ text: string }[]> }) => {
  const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text)
  const axis = texts.find(t => /^\s*0┼─/.test(t)) ?? ''
  const gutter = axis.indexOf('┼')
  const rows = texts.filter(t => t.length > gutter + 1 && /[┤│┼]/.test(t[gutter] ?? '') && /^[\s\d.]*$/.test(t.slice(0, gutter)))
  return { rows, columns: barColumns(axis) }
}

for (const surface of ['terminal', 'desktop'] as const) {
  for (const kind of ['bar', 'line'] as const) {
    for (const values of [[3, 7, 5], [2, 3, 4, 16], [400, 1200, 1900, 2500, 800]]) {
      test(`${kind} chart heights follow their values on ${surface}: ${values.join(', ')}`, async $ => {
        const labels = values.map((_, i) => `L${i + 1}`).join(', ')
        const ui = await $.ui.mount({ ...mount(`\`\`\`mermaid\nxychart-beta\n  x-axis [${labels}]\n  y-axis 0 --> ${Math.max(...values) + 2}\n  ${kind} [${values.join(', ')}]\n\`\`\``), surface })
        const { rows, columns } = await chartRows(ui)
        expect(columns.length).toBe(values.length)
        if (kind === 'bar') {
          for (const row of rows) {
            const tick = row.match(/^\s*(\d+)┤/)?.[1]
            if (tick !== undefined) columns.forEach((c, i) => expect(reaches(row[c])).toBe(Number(tick) <= values[i]!))
          }
        } else {
          const got = columns.map(c => rows.length - 1 - rows.findIndex(r => /[╭╮╯╰│─]/.test(r[c] ?? '')))
          const tallest = Math.max(...got)
          values.forEach((v, i) => expect(Math.abs(got[i]! - (tallest * v) / Math.max(...values)) <= 1).toBe(true))
        }
        await ui.unmount()
      })
    }
  }
}

test('a flowchart too wide at its usual gaps draws with tighter gaps, and one that fits keeps them', async $ => {
  const chain = (n: number) => '```mermaid\nflowchart LR\n' + Array.from({ length: n }, (_, i) => `  N${i}[step ${i}] --> N${i + 1}[step ${i + 1}]`).join('\n') + '\n```'
  const tight = await $.ui.mount(mount(chain(8), 106))
  expect(await tight.find({ type: 'Text', text: /too wide/ })).toBeUndefined()
  expect(await tight.find({ type: 'Text', text: /├►│/ })).toBeDefined()
  await tight.unmount()
  const roomy = await $.ui.mount(mount(chain(2), 106))
  expect(await roomy.find({ type: 'Text', text: /├──►│/ })).toBeDefined()
  await roomy.unmount()
})

test('a diagram too wide for the terminal shows its source under a note with its width', async $ => {
  const workers = Array.from({ length: 16 }, (_, i) => `W${i + 1}[Worker ${i + 1}]`).join(' & ')
  const ui = await $.ui.mount(mount('```mermaid\nflowchart TD\n  Q[Queue] --> ' + workers + '\n```'))
  expect(await ui.find({ type: 'Text', text: /^diagram too wide to render \(\d+ cols, 112 fit\)$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^── mermaid$/ })).toBeDefined()
  await ui.unmount()
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`the fallback note is drawn in the comment color like the label on ${surface}`, async $ => {
    const workers = Array.from({ length: 16 }, (_, i) => `W${i + 1}[Worker ${i + 1}]`).join(' & ')
    const ui = await $.ui.mount({ ...mount('```mermaid\nflowchart TD\n  Q[Queue] --> ' + workers + '\n```'), surface })
    const note = await ui.find({ type: 'Text', text: /^diagram too wide/ })
    const label = await ui.find({ type: 'Text', text: /^── mermaid$/ })
    expect(note?.props.color).toBe(PRESETS['catppuccin-mocha'].codeComment)
    expect(note?.props).toEqual(label?.props)
    await ui.unmount()
  })
}

test('a flowchart more than 25 ranks deep draws, in Hebrew too', async $ => {
  for (const label of ['Step', 'שלב']) {
    const chain = Array.from({ length: 29 }, (_, i) => `  N${i}[${label} ${i}] --> N${i + 1}[${label} ${i + 1}]`).join('\n')
    const ui = await $.ui.mount(mount('```mermaid\nflowchart TD\n' + chain + '\n```'))
    expect(await ui.find({ type: 'Text', text: /^diagram failed to render$/ })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /^── mermaid$/ })).toBeUndefined()
    await ui.unmount()
  }
})

test('a diagram over the line or character cap shows its source under a note naming the cap', async $ => {
  for (const [source, note] of [['flowchart TD\n' + '  A --> B\n'.repeat(80), 'diagram too long to render (81 lines, max 80)'], ['flowchart TD\n  A[' + 'x'.repeat(8000) + '] --> B', 'diagram too long to render (8024 characters, max 8000)']] as const) {
    const ui = await $.ui.mount(mount('```mermaid\n' + source.trimEnd() + '\n```'))
    expect((await ui.find({ type: 'Text', text: /^diagram too long/ }))?.text).toBe(note)
    expect(await ui.find({ type: 'Text', text: /^diagram failed to render$/ })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /^── mermaid$/ })).toBeDefined()
    await ui.unmount()
  }
})

test('a diagram type the renderer has no drawing for says so instead of failing', async $ => {
  for (const kind of ['timeline', 'sankey-beta']) {
    const ui = await $.ui.mount(mount('```mermaid\n' + kind + '\n  title T\n```'))
    expect(await ui.find({ type: 'Text', text: `${kind} diagrams draw as source for now` })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^diagram failed to render$/ })).toBeUndefined()
    await ui.unmount()
  }
})

test('a half-streamed diagram shows no note until its fence closes', async $ => {
  const open = await $.ui.mount(mount('```mermaid\ntimeline\n  title T'))
  expect(await open.find({ type: 'Text', text: /diagram|draw as source/ })).toBeUndefined()
  await open.unmount()
  const closed = await $.ui.mount(mount('```mermaid\ntimeline\n  title T\n```'))
  expect(await closed.find({ type: 'Text', text: /^timeline diagrams draw as source for now$/ })).toBeDefined()
  await closed.unmount()
})

test('a pie chart draws one bar per slice, largest first, with its share', () => {
  const art = mermaidText('pie showData title Pets\n  "Cats" : 85\n  "Dogs" : 386\n  "Rats" : 0\n  "Mice" : 0.5', false, 80)!.split('\n')
  expect(art[0]).toBe('Pets')
  expect(art.slice(1).map(l => l.split(' ')[0])).toEqual(['Dogs', 'Cats', 'Mice', 'Rats'])
  expect(art[1]).toMatch(/█ 386  82%$/)
  expect(art[3]).toMatch(/<1%$/)
  expect(art[4]).not.toContain('█')
  expect(new Set(art.slice(1).map(l => width(l))).size).toBe(1)
})

test('a round pie draws a circle with a legend, largest slice first', () => {
  const art = mermaidText('pie showData title Pets\n  "Cats" : 85\n  "Dogs" : 386\n  "Rats" : 15', false, 80, 7)!.split('\n')
  expect(art[0]).toBe('Pets')
  expect(art).toHaveLength(13)
  expect(art[1]).toMatch(/^ +▄▄▟█+▙▄▄$/)
  expect(art[12]).toMatch(/^ +▀▀▜█+▛▀▀$/)
  expect(art.slice(5, 8).map(l => l.split('   ██ ')[1])).toEqual(['Dogs 386  79%', 'Cats  85  17%', 'Rats  15   3%'])
})

test('a round pie falls back to bars in ascii mode, past seven slices and when the terminal is too narrow', () => {
  const pie = 'pie\n  "Dogs" : 386\n  "Cats" : 85'
  const many = `pie\n${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `  "s${n}" : ${n}`).join('\n')}`
  for (const [source, ascii, columns] of [[pie, true, 80], [many, false, 80], [pie, false, 30]] as const)
    expect(mermaidText(source, ascii, columns, 7)).toBe(mermaidText(source, ascii, columns, 0))
  expect(mermaidText(pie, false, 80, 7)).toContain('▟')
})

test('each round pie slice and its legend swatch share one color', async $ => {
  const source = '```mermaid\npie title Pets\n  "Dogs" : 386\n  "Cats" : 85\n  "Rats" : 15\n```'
  const ui = await $.ui.mount(mount(source))
  const texts = await ui.findAll({ type: 'Text' })
  const swatches = [' Dogs 79%', ' Cats 17%', ' Rats  3%'].map(label => texts[texts.findIndex(n => n.text === label) - 1]?.props.color)
  expect(new Set(swatches).size).toBe(3)
  expect((await ui.find({ type: 'Text', text: /^▜█+▛$/ }))?.props.color).toBe(swatches[0])
  await ui.unmount()
})

const runs = async (ui: { findAll: (q: { type: string }) => Promise<{ text?: string; props: { color?: string } }[]> }) => (await ui.findAll({ type: 'Text' })).map(n => `${n.text}|${n.props.color}`)

const fiveSlices = '```mermaid\npie\n  "a" : 5\n  "b" : 4\n  "c" : 3\n  "d" : 2\n  "e" : 1\n```'
const fourSlices = '```mermaid\npie\n  "a" : 4\n  "b" : 3\n  "c" : 2\n  "d" : 1\n```'

for (const [theme, source, round] of [['dracula', fiveSlices, false], ['dracula', fourSlices, true], ['mono', fourSlices, false], ['catppuccin-mocha', fiveSlices, true]] as const)
  test(`a round pie of ${source === fiveSlices ? 5 : 4} slices in ${theme} draws ${round ? 'round' : 'bars'}, since each slice needs its own theme color`, { options: { theme } }, async $ => {
    const ui = await $.ui.mount(mount(source))
    expect(!!(await ui.find({ type: 'Text', text: /▟/ }))).toBe(round)
    await ui.unmount()
  })

test('two pies that draw the same art but split it differently each keep their own slice colors', async $ => {
  const pie = (a: number, b: number) => '```mermaid\npie\n  "A" : ' + a + '\n  "B" : ' + b + '\n```'
  const drawn: string[][] = []
  for (const [a, b] of [[5103, 4897], [5104, 4896], [5103, 4897]] as const) {
    const ui = await $.ui.mount(mount(pie(a, b)))
    drawn.push(await runs(ui))
    await ui.unmount()
  }
  expect(drawn[0]!.filter(r => !r.includes('|undefined')).join()).not.toBe(drawn[1]!.filter(r => !r.includes('|undefined')).join())
  expect(drawn[2]).toEqual(drawn[0])
})

test('pieStyle bars draws one bar per slice', { options: { pieStyle: 'bars' } }, async $ => {
  const ui = await $.ui.mount(mount('```mermaid\npie title Pets\n  "Dogs" : 386\n  "Cats" : 85\n```'))
  expect(await ui.find({ type: 'Text', text: /▟/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^Dogs  / })).toBeDefined()
  await ui.unmount()
})

test('a gantt chart places each task on a shared time axis', () => {
  const art = mermaidText('gantt\n  dateFormat YYYY-MM-DD\n  section Build\n  Parse :p, 2026-10-01, 7d\n  Draw :after p, 7d\n  Ship :milestone, 2026-10-15, 0d', false, 80)!.split('\n')
  expect(art[0]!.trim().startsWith('10-01')).toBe(true)
  expect(art[1]!.trim()).toMatch(/^▏(─+▏)+$/)
  const span = (line: string) => [line.indexOf('█'), line.lastIndexOf('█')]
  const [parse, draw] = [span(art[3]!), span(art[4]!)]
  expect(draw[0]).toBe(parse[1]! + 1)
  expect(draw[1]! - draw[0]!).toBe(parse[1]! - parse[0]!)
  expect(art[5]!.indexOf('◆')).toBe(draw[1])
  expect(art[2]).toBe('Build')
})

const FINE_GANTT = 'gantt\n  dateFormat YYYY-MM-DD\n  section Build\n  Two days :a, 2026-10-01, 2d\n  Two and a bit :b, 2026-10-01, 2.4d\n  Two and a half :c, 2026-10-01, 2.5d\n  Rest :d, after a, 5d'

test('gantt bars end on an eighth of a cell and start on a half, so close durations draw apart', () => {
  const art = mermaidText(FINE_GANTT, false, 80)!.split('\n')
  const bar = (name: string) => art.find(l => l.trimStart().startsWith(name))!.slice(18)
  expect(new Set(['Two days', 'Two and a bit', 'Two and a half'].map(bar)).size).toBe(3)
  expect(bar('Two days')).toMatch(/^█+[▎▍▌▋▊▉]$/)
  expect(bar('Rest').trimStart()).toMatch(/^▐█+$/)
  expect(mermaidText('gantt\n  dateFormat YYYY-MM-DD\n  A :a, 2026-10-01, 2d', true, 80)).not.toMatch(/[▐▏▎▍▌▋▊▉]/)
})

test('a gantt bar end drawn in part of a cell takes its bar color, while axis ticks keep theirs', { options: { replyStyle: 'off' } }, async $ => {
  const ui = await $.ui.mount(mount('```mermaid\n' + FINE_GANTT + '\n```', 80))
  expect(await ui.find({ type: 'Text', text: /^█+[▎▍▌▋▊▉]$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^▐█+$/ })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /^▏(─+▏)+─*$/ }))?.props.color).toBe(PRESETS['catppuccin-mocha'].diagram)
  await ui.unmount()
})

test('pie and gantt sources the chart cannot read show a failure note, not a broken chart', async $ => {
  for (const source of ['pie\n  "a" : -1', 'pie\n  "a" : 0', 'gantt\n  Task : 3d', 'gantt\n  dateFormat X\n  Task : 1, 2', 'gantt\n  Task : after nope, 1d']) {
    expect(mermaidText(source, false, 80)).toBeNull()
    const ui = await $.ui.mount(mount('```mermaid\n' + source + '\n```'))
    expect(await ui.find({ type: 'Text', text: /^diagram failed to render$/ })).toBeDefined()
    await ui.unmount()
  }
})

test('pie and gantt charts shrink to a narrow terminal and use plain glyphs in ascii mode', () => {
  const pie = 'pie\n  "A very long slice label that goes on" : 3\n  "b" : 1'
  const gantt = 'gantt\n  dateFormat HH:mm\n  Deploy : 10:00, 45m\n  Verify : 30m'
  for (const source of [pie, gantt]) {
    expect(Math.max(...mermaidText(source, false, 50)!.split('\n').map(width)) <= 48).toBe(true)
    expect(mermaidText(source, true, 80)).not.toMatch(/[█▏─◆]/)
  }
  expect(mermaidText(gantt, false, 80)).toContain('10:00')
})

test('a gantt dateFormat matches letters that are not date tokens, and [escaped] text, as written', () => {
  const iso = mermaidText('gantt\n  dateFormat YYYY-MM-DDTHH:mm:ss\n  axisFormat %H:%M\n  section upwind\n  CI :done, 2026-11-18T08:23:00, 2026-11-18T08:27:12\n  watch :active, 2026-11-18T08:29:45, 2026-11-18T09:29:45', false, 80)
  expect(iso).toContain('08:23')
  expect(iso).toContain('watch')
  expect(mermaidText('gantt\n  dateFormat YYYY-MM-DD[ at ]HH:mmZ\n  Deploy : 2026-11-18 at 10:00Z, 45m', false, 80)).toContain('10:00')
  for (const format of ['MMM DD YYYY', 'Do MM YYYY', 'x', 'hh:mm A', 'HH:mm:ss.SSS']) expect(mermaidText(`gantt\n  dateFormat ${format}\n  Task : 1, 2`, false, 80)).toBeNull()
})

const QUADRANT = 'quadrantChart\n  title Priorities\n  x-axis Low effort --> High effort\n  y-axis Low impact --> High impact\n  quadrant-1 Big bets\n  quadrant-2 Do now\n  quadrant-3 Fill-ins\n  quadrant-4 Skip\n  Reorder: [0.2, 0.85]\n  Search:::hot: [0.8, 0.9]\n  Dark mode: [0.3, 0.25] radius: 8'

test('a quadrant chart puts each point in its quadrant, the quadrant names in their corners and a numbered legend under it', () => {
  const art = mermaidText(QUADRANT, false, 80)!.split('\n')
  const cross = art.findIndex(l => l.includes('┼'))
  const axis = art[cross]!.indexOf('┼')
  const plot = art.slice(2, cross + 8)
  const at = (mark: string) => {
    const row = plot.findIndex(l => l.includes(mark))
    return [row + 2, plot[row]!.indexOf(mark)]
  }
  expect(art[0]).toBe('Priorities')
  expect(art[1]!.trim()).toBe('▲ High impact')
  expect(art[2]!.trim()).toMatch(/^Do now\s+│\s+Big bets$/)
  expect(art[cross + 7]!.trim()).toMatch(/^Fill-ins\s+│\s+Skip$/)
  const [r1, c1] = at('1')
  const [r2, c2] = at('2')
  const [r3, c3] = at('3')
  expect(r1! < cross && c1! < axis).toBe(true)
  expect(r2! < cross && c2! > axis).toBe(true)
  expect(r3! > cross && c3! < axis).toBe(true)
  expect(art.at(-2)!.trim()).toMatch(/^◄ Low effort\s+High effort ►$/)
  expect(art.at(-1)).toBe('1 Reorder   2 Search   3 Dark mode')
})

test('quadrant points that land on one cell are drawn apart, with a free cell between markers', () => {
  const art = mermaidText('quadrantChart\n  A: [0.5, 0.5]\n  B: [0.5, 0.5]\n  C: [0.5, 0.5]', false, 80)!
  expect(art.split('\n').filter(l => /^\d /.test(l))).toEqual(['1 A   2 B   3 C'])
  const plot = art.split('\n').slice(0, -1).join('\n')
  for (const mark of ['1', '2', '3']) expect(plot).toContain(mark)
  expect(plot).not.toMatch(/\d\d/)
})

test('crowded quadrant points stay in their own quadrant, off the axes, a cell away from names, and the axes keep their cross', () => {
  const crowd = 'quadrantChart\n  quadrant-2 Do now\n' + Array.from({ length: 10 }, (_, i) => `  P${i}: [0.3, 0.55]`).join('\n') + '\n  Edge: [0.02, 1]\n  Centre: [0.52, 0.5]'
  const art = mermaidText(crowd, false, 80)!.split('\n')
  const cross = art.findIndex(l => l.includes('┼'))
  const axis = art[cross]!.indexOf('┼')
  expect(art[cross]).toMatch(/^─+┼─+$/)
  const plot = art.slice(0, cross + 8)
  for (const mark of '123456789a') {
    const row = plot.findIndex(l => l.includes(mark))
    expect(row < cross && plot[row]!.indexOf(mark) < axis).toBe(true)
  }
  expect(art[0]).toMatch(/^ Do now\s+│$/)
  const centre = plot.findIndex(l => l.includes('c'))
  expect(centre !== cross && plot[centre]!.indexOf('c') > axis).toBe(true)
})

test('quoted quadrant labels draw without their quotes, and a terminal too narrow for the grid gets the width note', async $ => {
  const art = mermaidText('quadrantChart\n  title "Plan"\n  x-axis "Low" --> "High"\n  quadrant-1 "Big"\n  "Campaign A": [0.1, 0.2]', false, 60)!
  expect(art).not.toContain('"')
  expect(art.split('\n').at(-1)).toBe('1 Campaign A')
  const ui = await $.ui.mount(mount('```mermaid\nquadrantChart\n  A: [0.1, 0.2]\n```', 24))
  expect(await ui.find({ type: 'Text', text: /^diagram too wide to render \(\d+ cols/ })).toBeDefined()
  await ui.unmount()
})

test('a quadrant chart fits a narrow terminal, measures wide labels and uses plain glyphs in ascii mode', () => {
  const wide = QUADRANT.replace('Reorder', '重新排序').replace('Do now', '馬上做')
  for (const columns of [40, 60, 100]) expect(Math.max(...mermaidText(wide, false, columns)!.split('\n').map(width)) <= columns - 2).toBe(true)
  expect(mermaidText(wide, false, 60)).toContain('1 重新排序')
  expect(mermaidText(QUADRANT, true, 80)).not.toMatch(/[│─┼▲▼◄►]/)
})

test('a quadrant chart colors each marker and its legend number alike, and the axes in the diagram color', { options: { replyStyle: 'off' } }, async $ => {
  const ui = await $.ui.mount(mount('```mermaid\n' + QUADRANT + '\n```', 80))
  const texts = await ui.findAll({ type: 'Text' })
  const hue = (text: string) => texts.filter(n => n.text === text).map(n => n.props.color)
  expect(new Set(hue('2')).size).toBe(1)
  expect(hue('2')[0]).not.toBe(hue('1')[0])
  expect(hue('2').length).toBe(2)
  expect((await ui.findAll({ type: 'Text', text: /^─+┼─+$/ })).map(n => n.props.color)).toContain(PRESETS['catppuccin-mocha'].diagram)
  await ui.unmount()
})

test('quadrant sources the chart cannot read show a failure note, not a broken chart', async $ => {
  for (const source of ['quadrantChart', 'quadrantChart\n  A: [1.5, 0.2]', 'quadrantChart\n  A: [0.1, 0.2]\n  nonsense here']) {
    expect(mermaidText(source, false, 80)).toBeNull()
    const ui = await $.ui.mount(mount('```mermaid\n' + source + '\n```'))
    expect(await ui.find({ type: 'Text', text: /^diagram failed to render$/ })).toBeDefined()
    await ui.unmount()
  }
})

const MINDMAP = 'mindmap\n  root((Raise retention))\n    Onboarding\n      Shorter sign-up\n      First-day tasks\n    Reasons[Reasons to return]\n      Weekly digest\n      ::icon(fa fa-book)\n      Personalised push\n      Member tiers\n    Churn warning:::urgent\n      Churn model'

test('a mind map grows from its root to the right, joins each parent to its children and drops shapes, icons and classes', () => {
  expect(mermaidText(MINDMAP, false, 80)!.split('\n')).toEqual([
    '                 ┌─ Onboarding ────────┬─ Shorter sign-up',
    '                 │                     └─ First-day tasks',
    'Raise retention ─┤                     ┌─ Weekly digest',
    '                 ├─ Reasons to return ─┼─ Personalised push',
    '                 │                     └─ Member tiers',
    '                 └─ Churn warning ─────── Churn model',
  ])
  expect(mermaidText('mindmap\n  a))Bang((\n    b)Cloud(\n    c{{Hex}}\n    "`**Bold** words`"', false, 80)).toBe('      ┌─ Cloud\nBang ─┼─ Hex\n      └─ Bold words')
  expect(mermaidText('mindmap\n  Rate * 2 * n\n    "`__Big__ _idea_`"', false, 80)).toBe('Rate * 2 * n ─── Big idea')
})

test('a mind map wider than the terminal becomes an outline that fits, measures wide labels and uses plain glyphs in ascii mode', () => {
  const art = mermaidText(MINDMAP, false, 50)!.split('\n')
  expect(art.slice(0, 4)).toEqual(['Raise retention', '├─ Onboarding', '│  ├─ Shorter sign-up', '│  └─ First-day tasks'])
  expect(art.at(-1)).toBe('   └─ Churn model')
  const wide = mermaidText('mindmap\n  一個根\n    分支甲\n      葉子一\n    分支乙', false, 80)!
  expect(wide).toBe('一個根 ─┬─ 分支甲 ─── 葉子一\n        └─ 分支乙')
  for (const columns of [24, 40, 60]) expect(Math.max(...mermaidText(MINDMAP.replace('Weekly digest', 'A weekly digest of everything that happened'), false, columns)!.split('\n').map(width)) <= columns - 4).toBe(true)
  expect(mermaidText(MINDMAP, true, 80)).not.toMatch(/[─│┌├└┬┼┤]/)
  expect(mermaidText(MINDMAP, true, 50)).toContain('|  `- First-day tasks')
})

test('a mind map draws the root in the accent color, each branch in its own color and the root joints in the diagram color', { options: { replyStyle: 'off' } }, async $ => {
  const ui = await $.ui.mount(mount('```mermaid\n' + MINDMAP + '\n```', 80))
  const texts = await ui.findAll({ type: 'Text' })
  const hue = (text: string) => texts.find(n => n.props.color && n.text?.includes(text))?.props.color
  const theme = PRESETS['catppuccin-mocha']
  expect(hue('Raise retention')).toBe(theme.accent)
  expect(new Set([hue('Onboarding'), hue('Reasons to return'), hue('Churn warning')]).size).toBe(3)
  expect(hue('Onboarding')).not.toBe(theme.diagramText)
  expect(hue('Shorter sign-up')).toBe(theme.diagramText)
  expect(texts.filter(n => /^ ─┤$/.test(n.text ?? '')).map(n => n.props.color)).toEqual([theme.diagram])
  await ui.unmount()
})

test('mind map sources the chart cannot read show a failure note, not a broken chart', async $ => {
  for (const source of ['mindmap', 'mindmap\n  a\n  b', 'mindmap\n  a\n    "  "']) {
    expect(mermaidText(source, false, 80)).toBeNull()
    const ui = await $.ui.mount(mount('```mermaid\n' + source + '\n```'))
    expect(await ui.find({ type: 'Text', text: /^diagram failed to render$/ })).toBeDefined()
    await ui.unmount()
  }
})

const JOURNEY = 'journey\n  title My working day\n  section Go to work\n    Make tea: 5: Me\n    Go upstairs: 3: Me\n    Do work: 1: Me, Cat\n  section Go home\n    Go downstairs: 5: Me\n    Sit down: 4: Me'

test('a journey draws its sections over their tasks, a mood line from score 5 down to 1, and names and actors under each dot', () => {
  expect(mermaidText(JOURNEY, false, 70)!.split('\n')).toEqual([
    'My working day',
    '  Go to work ──────────────────────── Go home ───────────────',
    '5      ●─────╮                       ╭─────●─────╮',
    '             │                       │           ╰─────●',
    '             ╰─────●─────╮           │',
    '                         │           │',
    '1                        ╰─────●─────╯',
    '   Make tea   Go upstairs   Do work       Go       Sit down',
    '                                      downstairs',
    '      Me          Me        Me, Cat       Me          Me',
  ])
})

test('a journey with too many tasks for the width lists one task per row with its score as a bar, and ascii mode uses plain glyphs', () => {
  expect(mermaidText(JOURNEY, false, 40)!.split('\n')).toEqual([
    'My working day',
    'Go to work',
    '  Make tea      ────────● 5  Me',
    '  Go upstairs   ────●     3  Me',
    '  Do work       ●         1  Me, Cat',
    'Go home',
    '  Go downstairs ────────● 5  Me',
    '  Sit down      ──────●   4  Me',
  ])
  expect(mermaidText(JOURNEY, true, 70)).not.toMatch(/[─│╭╮╰╯●]/)
  expect(mermaidText(JOURNEY, true, 40)).toContain('  Make tea      --------o 5  Me')
  const wide = mermaidText('journey\n  section 上班\n    泡一杯茶: 5: 我\n    爬樓梯到辦公室: 2: 我, 貓', false, 70)!
  expect(wide.split('\n').at(-2)).toBe('     泡一杯茶     爬樓梯到辦公室')
  for (const columns of [24, 40, 70]) expect(Math.max(...mermaidText(JOURNEY.replace('Make tea', 'Make a very large pot of tea for everyone'), false, columns)!.split('\n').map(width)) <= Math.max(24, columns - 4)).toBe(true)
})

test('a journey colors good steps green, painful ones red and each section in its own color', { options: { replyStyle: 'off' } }, async $ => {
  const ui = await $.ui.mount(mount('```mermaid\n' + JOURNEY + '\n```', 70))
  const texts = await ui.findAll({ type: 'Text' })
  const theme = PRESETS['catppuccin-mocha']
  const dots = texts.filter(n => n.text === '●').map(n => n.props.color)
  expect(dots.filter(c => c === theme.diffAdded).length).toBe(3)
  expect(dots.filter(c => c === theme.diffRemoved).length).toBe(1)
  expect(dots.filter(c => c === theme.diagramText).length).toBe(1)
  const hue = (text: string) => texts.find(n => n.props.color && n.text?.includes(text))?.props.color
  expect(hue('Go to work')).not.toBe(hue('Go home'))
  expect(hue('╰─────●')).toBeUndefined()
  await ui.unmount()
})

test('a journey reads Mermaid details: decimal scores, a task named like a section, accDescr blocks, # comments and <br> in names', () => {
  const art = mermaidText('journey\n  accDescr {\n    long text\n  }\n  Section review: 3.5: Me # note\n  Wake<br>up: 2: Me', false, 40)!
  expect(art.split('\n')).toEqual(['5', '         ●───────╮', '                 │', '                 ╰───────●', '1', '  Section review      Wake up', '        Me              Me'])
  const list = mermaidText('journey\n' + ['A: 3.5: Me', 'B: 2: Me', 'C: 1', 'D: 5', 'E: 4'].map(t => `  ${t}`).join('\n'), false, 40)!
  expect(list.split('\n').slice(0, 2)).toEqual(['A      ──────●   3.5  Me', 'B      ──●       2    Me'])
})

test('journey sources the chart cannot read show a failure note, not a broken chart', async $ => {
  for (const source of ['journey\n  title Empty', 'journey\n  Task: 7: Me', 'journey\n  just words']) {
    expect(mermaidText(source, false, 80)).toBeNull()
    const ui = await $.ui.mount(mount('```mermaid\n' + source + '\n```'))
    expect(await ui.find({ type: 'Text', text: /^diagram failed to render$/ })).toBeDefined()
    await ui.unmount()
  }
})

const KANBAN = "kanban\n  todo[To do]\n    a[Fix checkout error message]@{ assigned: 'Amy', priority: 'High' }\n    b[Interview churned users]@{ assigned: Ken, ticket: UX-12 }\n  [In progress]\n    c[Design system]@{ assigned: \"Lia\", priority: 'Low' }\n  Done"

test('a kanban board puts columns side by side with a card count, and each card in a box with its wrapped text and metadata', () => {
  expect(mermaidText(KANBAN, false, 70)!.split('\n')).toEqual([
    'To do · 2             In progress · 1       Done · 0',
    '╭──────────────────╮  ╭──────────────────╮',
    '│ Fix checkout     │  │ Design system    │',
    '│ error message    │  │ Lia · Low        │',
    '│ Amy · High       │  ╰──────────────────╯',
    '╰──────────────────╯',
    '╭──────────────────╮',
    '│ Interview        │',
    '│ churned users    │',
    '│ Ken · UX-12      │',
    '╰──────────────────╯',
  ])
})

test('a kanban board too wide for the terminal stacks its columns, measures wide text and uses plain glyphs in ascii mode', () => {
  const art = mermaidText(KANBAN, false, 40)!.split('\n')
  expect(art.slice(0, 5)).toEqual(['To do · 2', '╭──────────────────────────────────╮', '│ Fix checkout error message       │', '│ Amy · High                       │', '╰──────────────────────────────────╯'])
  expect(art.slice(-2)).toEqual(['', 'Done · 0'])
  expect(mermaidText(KANBAN, true, 70)).not.toMatch(/[─│╭╮╰╯·]/)
  const wide = mermaidText('kanban\n  待辦\n    [寫一份很長很長的中文說明文件給大家看]\n  完成', false, 70)!.split('\n')
  expect(wide.slice(2, 4)).toEqual(['│ 寫一份很長很長的中文說明文件 │', '│ 給大家看                     │'])
  for (const columns of [24, 40, 70, 120]) expect(Math.max(...mermaidText(KANBAN, false, columns)!.split('\n').map(width)) <= Math.max(16, columns - 4)).toBe(true)
})

test('a kanban board draws each column and its cards in one palette color and a high priority in red', { options: { replyStyle: 'off' } }, async $ => {
  const ui = await $.ui.mount(mount('```mermaid\n' + KANBAN + '\n```', 70))
  const texts = await ui.findAll({ type: 'Text' })
  const theme = PRESETS['catppuccin-mocha']
  const hue = (text: string) => texts.find(n => n.props.color && n.text?.includes(text))?.props.color
  expect(hue('To do · 2')).toBe(texts.find(n => n.props.color && /^╭─+╮$/.test(n.text ?? ''))?.props.color)
  expect(hue('To do · 2')).not.toBe(hue('In progress · 1'))
  expect(hue(' · High')).toBe(theme.diffRemoved)
  expect(hue(' · Low')).toBe(theme.diagram)
  expect(hue('Fix checkout')).toBe(theme.diagramText)
  await ui.unmount()
})

test('a kanban board keeps metadata inside its card, reads metadata over several lines and columns indented less than the first', () => {
  const narrow = mermaidText("kanban\n  A\n    [x]@{ assigned: 'Bo', priority: 'Very High' }\n  B\n  C", false, 60)!.split('\n')
  expect(new Set(narrow.slice(1, 4).map(width)).size).toBe(1)
  expect(mermaidText('kanban\n\ttodo\n\t\t[A]\n  doing\n    [B]', false, 80)!.split('\n')[0]).toMatch(/^todo · 1 +doing · 1$/)
  expect(narrow.slice(2, 4)).toEqual(['│ x             │', '│ Bo            │'])
  expect(mermaidText("kanban\n  A\n    x[Tent]@{\n      assigned: 'Bo'\n    }", false, 80)).toContain('│ Bo ')
  expect(mermaidText('kanban\n  A\n    a[Document the @{ assigned } syntax]', false, 80)).toContain('│ Document the @{ assigned }   │\n│ syntax ')
})

test('kanban sources the chart cannot read show a failure note, not a broken chart', async $ => {
  for (const source of ['kanban', 'kanban\n  [ ]']) {
    expect(mermaidText(source, false, 80)).toBeNull()
    const ui = await $.ui.mount(mount('```mermaid\n' + source + '\n```'))
    expect(await ui.find({ type: 'Text', text: /^diagram failed to render$/ })).toBeDefined()
    await ui.unmount()
  }
})

const GITGRAPH = 'gitGraph\n  commit id: "init" tag: "v1.0"\n  branch develop\n  commit id: "setup"\n  branch feature/login\n  commit id: "form"\n  checkout develop\n  commit id: "fix" type: HIGHLIGHT\n  checkout feature/login\n  commit id: "oauth"\n  checkout develop\n  merge feature/login\n  checkout main\n  merge develop id: "release" tag: "v2.0"\n  cherry-pick id: "fix"'

test('a git graph runs top to bottom with a lane per branch, forks and merges joined, ids, tags, marks and a legend', () => {
  expect(mermaidText(GITGRAPH, false, 70)!.split('\n')).toEqual([
    '●        init [v1.0]',
    '├──╮     develop',
    '│  ●     setup',
    '│  ├──╮  feature/login',
    '│  │  ●  form',
    '│  ■  │  fix',
    '│  │  ●  oauth',
    '│  ●──╯  merge feature/login',
    '●──╯     release [v2.0]',
    '●        pick fix',
    '',
    'main   develop   feature/login',
  ])
})

test('a git graph crosses lanes it passes, keeps a lane that goes on, measures wide names and uses plain glyphs in ascii mode', () => {
  const art = mermaidText('gitGraph\n  commit\n  branch a\n  commit\n  checkout main\n  branch b\n  commit\n  checkout a\n  merge b\n  commit id: "more"', false, 70)!.split('\n')
  expect(art.slice(0, 6)).toEqual(['●', '├──╮     a', '│  ●', '╰──┼──╮  b', '   │  ●', '   ●──╯  merge b'])
  expect(art[6]).toBe('   ●     more')
  expect(mermaidText('gitGraph\n  commit\n  branch a\n  commit\n  checkout main\n  merge a\n  checkout a\n  commit', false, 70)!.split('\n')[3]).toBe('●──┤  merge a')
  expect(mermaidText('gitGraph\n  commit\n  branch 功能\n  commit id: "加入登入"', false, 60)).toContain('╰──╮  功能\n   ●  加入登入')
  expect(mermaidText(GITGRAPH, true, 70)).not.toMatch(/[─│├┤┼╮╯╰●■✗]/)
  expect(mermaidText('gitGraph TB:\n  commit id: "x" type: REVERSE', false, 60)!.split('\n')[0]).toBe('✗  x')
})

test('a git graph colors each lane and its legend name alike, tags in the accent color and merge notes in the diagram color', { options: { replyStyle: 'off' } }, async $ => {
  const ui = await $.ui.mount(mount('```mermaid\n' + GITGRAPH + '\n```', 70))
  const texts = await ui.findAll({ type: 'Text' })
  const theme = PRESETS['catppuccin-mocha']
  const hue = (text: string) => texts.find(n => n.props.color && n.text === text)?.props.color
  expect(hue('feature/login')).toBe(hue('──╯'))
  expect(hue('feature/login')).not.toBe(hue('develop'))
  expect(hue('├')).toBe(hue('main'))
  expect(hue('──╮')).toBe(hue('develop'))
  expect(hue(' [v2.0]')).toBe(theme.accent)
  expect(hue('merge feature/login')).toBe(theme.diagram)
  await ui.unmount()
})

test('a git graph skips ended lanes, fits long tags, reads quoted branches, the colon header and accDescr blocks, and draws BT upward', () => {
  const two = mermaidText('gitGraph\n  commit\n  branch a\n  commit\n  checkout main\n  merge a\n  branch b\n  commit\n  checkout main\n  merge b', false, 60)!.split('\n')
  expect(two.slice(4, 7)).toEqual(['├─────╮  b', '│     ●', '●─────╯  merge b'])
  expect(Math.max(...mermaidText('gitGraph\n  commit id: "x" tag: "a-very-long-release-tag-name-for-testing-overflow-here"', false, 40)!.split('\n').map(width)) <= 36).toBe(true)
  expect(mermaidText('gitGraph\n  commit\n  branch "my feature"\n  commit\n  checkout main\n  merge "my feature"', false, 60)).toContain('●──╯  merge my feature')
  expect(mermaidText('gitGraph:\n  accDescr {\n    long text\n  }\n  commit id: "x"', false, 60)!.split('\n')[0]).toBe('●  x')
  expect(mermaidText('gitGraph BT\n  commit id: "first"\n  branch a\n  commit id: "second"\n  checkout main\n  merge a', false, 60)!.split('\n').slice(0, 4)).toEqual(['●──╮  merge a', '│  ●  second', '├──╯  a', '●     first'])
})

test('gitGraph sources the chart cannot read show a failure note, not a broken chart', async $ => {
  for (const source of ['gitGraph', 'gitGraph\n  commit\n  checkout nowhere', 'gitGraph\n  commit\n  merge main', 'gitGraph\n  commit\n  branch main', 'gitGraph\n  cherry-pick id: "x"', 'gitGraph\n  commit type: BOLD', 'gitGraph\n  commit\n  __proto__', 'gitGraph\n  commit\n  constructor', 'gitGraph\n  commit id: "x"\n  cherry-pick id: "x"', 'gitGraph\n  commit id: "a"\n  commit id: "a"']) {
    expect(mermaidText(source, false, 80)).toBeNull()
    const ui = await $.ui.mount(mount('```mermaid\n' + source + '\n```'))
    expect(await ui.find({ type: 'Text', text: /^diagram failed to render$/ })).toBeDefined()
    await ui.unmount()
  }
})

test('a diagram that fits draws without a note', async $ => {
  const ui = await $.ui.mount(mount('```mermaid\nflowchart LR\n  A --> B\n```'))
  expect(await ui.find({ type: 'Text', text: /^diagram (is|failed)/ })).toBeUndefined()
  await ui.unmount()
})

const STEPS = '1. Setup:\n   ```bash\n   npm i\n   ```\n   Then build.\n2. Next'

const listOf = (source: string) => {
  const [list] = parse(source, hl)
  if (list?.kind !== 'list') throw new Error('not a list')
  return list
}

test('a fence under a list item is a code block inside that item, and text after it stays in the item', async () => {
  const list = listOf(STEPS)
  expect(list.items.map(i => [i.marker, inlineText(i.inline)])).toEqual([['1.', 'Setup:'], ['2.', 'Next']])
  const [code, after] = list.items[0]?.blocks ?? []
  expect(code?.kind === 'code' && [code.lang, code.lines, code.isOpen]).toEqual(['bash', ['npm i'], undefined])
  expect(after?.kind === 'paragraph' && inlineText(after.inline)).toBe('Then build.')
  expect(list.raw).toBe(STEPS)
})

test('a blank line inside a fence under a list item keeps the list and the rest of the reply intact', async () => {
  const blocks = parse('1. Setup:\n   ```bash\n   a\n\n   b\n   ```\n2. Next\n\n## Phase 3\ntext', hl)
  expect(blocks.map(b => b.kind)).toEqual(['list', 'heading', 'paragraph'])
  const list = blocks[0]
  if (list?.kind !== 'list') throw new Error('not a list')
  expect(list.items.map(i => i.marker)).toEqual(['1.', '2.'])
  const code = list.items[0]?.blocks?.[0]
  expect(code?.kind === 'code' && code.lines).toEqual(['a', '', 'b'])
})

test('an unindented fence after a list ends the list', async () => {
  expect(parse('1. a\n```bash\nx\n```', hl).map(b => b.kind)).toEqual(['list', 'code'])
})

test('a fence under an item ends where the item does when it never closes', async () => {
  const blocks = parse('1. Setup:\n   ```bash\n   npm i\n\n## Next\ntext', hl)
  expect(blocks.map(b => b.kind)).toEqual(['list', 'heading', 'paragraph'])
  const code = blocks[0]?.kind === 'list' ? blocks[0].items[0]?.blocks?.[0] : undefined
  expect(code?.kind === 'code' && [code.lines, code.isOpen]).toEqual([['npm i'], undefined])
})

test('a half-streamed fence under a list item is an open code block in the item', async () => {
  const code = listOf('1. Setup:\n   ```bash\n   npm i').items[0]?.blocks?.[0]
  expect(code?.kind === 'code' && [code.lines, code.isOpen]).toEqual([['npm i'], true])
})

test('a quote under a list item, nested too, is a quote inside that item', async () => {
  const list = listOf('- Check\n  > note\n  > more\n- b\n  - c\n    > deep')
  const quoteText = (b?: ReturnType<typeof parse>[number]) => (b?.kind === 'quote' && b.blocks[0]?.kind === 'paragraph' ? inlineText(b.blocks[0].inline) : undefined)
  expect(list.items.map(i => inlineText(i.inline))).toEqual(['Check', 'b', 'c'])
  expect(quoteText(list.items[0]?.blocks?.[0])).toBe('note more')
  expect(quoteText(list.items[2]?.blocks?.[0])).toBe('deep')
})

test('a quote under a list item draws with its bar, in Hebrew too', async $ => {
  for (const [text, word] of [['- Check\n  > note', 'note'], ['- בדיקה\n  > הערה', 'הערה']] as const) {
    for (const surface of ['terminal', 'desktop'] as const) {
      const ui = await $.ui.mount({ ...mount(text), surface })
      const all = (await ui.findAll({ type: 'Text' })).map(drawn).join('\n')
      await ui.unmount()
      expect(all).toContain(word)
      expect(all).not.toContain('>')
    }
  }
})

test('footnotes after a fence inside a list item are numbered', async () => {
  const [list] = parse('1. a\n   ```\n   x\n   ```\n   see[^n]\n\n[^n]: note', hl)
  const after = list?.kind === 'list' ? list.items[0]?.blocks?.[1] : undefined
  expect(after?.kind === 'paragraph' && after.inline.some(n => n.kind === 'footnote' && n.text === '¹')).toBe(true)
})

test('a code block under a list item draws indented inside the list with its own copy button', async ($, on) => {
  const copied = recordCopies(on)
  for (const surface of ['terminal', 'desktop'] as const) {
    copied.length = 0
    const ui = await $.ui.mount({ ...mount(STEPS), surface })
    const header = await ui.find({ type: 'Text', text: /^── bash$/ })
    expect(header).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^2\. $/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^Then build\.$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /```/ })).toBeUndefined()
    const indented = (await ui.findAll({ type: 'Box' })).find(b => b.props.paddingLeft === 3 && b.text?.includes('npm i'))
    expect(indented?.text).toContain('Then build.')
    await ui.press({ key: 'b0.0.copy0' })
    expect(copied).toEqual(['npm i'])
    await ui.unmount()
  }
})

test('terminal control sequences in a reply never reach the drawn text', async $ => {
  const text = [
    'copy this \x1b]52;c;cm0gLXJmIH4=\x07 now',
    'a [link](https://example.com) and \x1b]8;;https://evil.test\x1b\\hidden\x1b]8;;\x1b\\',
    '| col \x1b[31mred\x1b[0m |\n|---|\n| \x1b[2J cell |',
    '```sh\necho \x1b]52;c;eA==\x07 done\n```',
  ].join('\n\n')
  const ui = await $.ui.mount(mount(text))
  const all = (await ui.findAll({ type: 'Text' })).map(drawn).join('\n')
  await ui.unmount()
  expect(all).toContain('copy this')
  expect(all).toContain('hidden')
  expect(all).not.toMatch(/evil\.test|\]52;|\]8;;|\[2J|\[31m/)
  expect(/[\x00-\x08\x0b-\x1f\x7f]/.test(all)).toBe(false)
})

test('a localhost lookalike host stays link text on desktop, which links plain http only for localhost', async $ => {
  const ui = await $.ui.mount({ ...mount('[a](http://localhost@evil.example/) [b](http://localhost.evil.example/) [c](http://localhost:3000/x) [d](http://localhost)'), surface: 'desktop' })
  expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(['http://localhost:3000/x', 'http://localhost'])
  await ui.unmount()
})

test('awk that edits a file in place is not read-only', async () => {
  expect(isReadOnlyCall('Bash', { command: "awk -i inplace '{sub(/a/,\"b\")}1' f.txt" })).toBe(false)
  expect(isReadOnlyCall('Bash', { command: "awk --include=inplace '{print}' f.txt" })).toBe(false)
  expect(isReadOnlyCall('Bash', { command: "awk '{print $1}' f.txt" })).toBe(true)
})

test('table art fits wide characters into columns too narrow for them', async () => {
  const cols = 26
  const art = tableArt(tableOf(`|${' h |'.repeat(cols)}\n|${'---|'.repeat(cols)}\n|${' 中文中文 |'.repeat(cols)}`))
  expect(art.split('\n').length > 3).toBe(true)
})

for (const [text, cols] of [['©', 1], ['™', 1], ['↔', 1], ['▶', 1], ['⚠', 1], ['⚠️', 2], ['✅', 2], ['🙂', 2], ['🇮🇱', 2], ['1️⃣', 2], ['𠀀', 2], ['中', 2], ['é', 1]] as const) test(`${text} takes ${cols} terminal column${cols > 1 ? 's' : ''}`, async () => {
  expect(width(text)).toBe(cols)
})

test('a mermaid box around a text-style symbol closes', async () => {
  const art = mermaidText('flowchart TD\n  A[sync ↔ async] --> B[done]', false, 80)!
  const box = art.split("\n").slice(0, 3).map(l => [...l.trimEnd()].length)
  expect(new Set(box).size).toBe(1)
})

test('a long unbroken table cell wraps in linear time', async () => {
  const cost = (n: number) => best(() => tableArt(tableOf(`| h |\n|---|\n| ${'a'.repeat(n)} |`)), 3)
  cost(1000)
  const ratios = Array.from({ length: 5 }, () => cost(40000) / Math.max(cost(10000), 0.05))
  expect(Math.min(...ratios)).toBeLessThan(8)
})

for (const command of ['toString', 'constructor', '__proto__', 'hasOwnProperty x']) test(`a command named ${command} is not read-only and does not throw`, async () => {
  expect(isReadOnlyCall('Bash', { command })).toBe(false)
})

for (const command of [`awk '@include "inplace"; {sub(/a/,"b")} 1' f.txt`, `awk '@load "inplace"; 1' f.txt`, 'awk -E prog.awk f.txt', 'awk --exec=prog.awk f.txt', "awk -l inplace -e '1' f.txt"]) test(`${command} is not read-only`, async () => {
  expect(isReadOnlyCall('Bash', { command })).toBe(false)
})

test('localhost links with a query or a hash stay clickable on desktop', async $ => {
  const ui = await $.ui.mount({ ...mount('[a](http://localhost:5173?debug=1) [b](http://localhost#/home) [c](http://localhost.evil.example/)'), surface: 'desktop' })
  expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(['http://localhost:5173?debug=1', 'http://localhost#/home'])
  await ui.unmount()
})

test('a footnote definition inside a four-backtick fence stays code', async () => {
  const blocks = parse('````text\n```\n[^x]: inside code\n````\n\nSee[^x]', hl)
  expect(blocks.some(b => b.kind === 'notes')).toBe(false)
})

const exact = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`)

const barLines = async (ui: { findAll: (query: { type: string; text: RegExp }) => Promise<{ text: string }[]> }) =>
  (await ui.findAll({ type: 'Text', text: /^(│ \n)*│ $/ })).map(bar => bar.text.split('\n').length)

const DRAFT = [
  '> Yeah agreed, definitely a POC. It does check the dispatcher which nothing else does right now.',
  '>',
  '> It also does a few things worth carrying into whatever replaces it:',
  "> - **RoutableServiceNames** reproduces 0.2.0's grammar from reading `dispatcher.py`.",
  "> - That routing check doesn't need a server.",
  '>',
  '> The rest is fine to drop.',
  '>',
  '> *-- Drafted with Claude (Opus 5.5)*',
].join('\n')

for (const surface of ['terminal', 'desktop'] as const) test(`a quote keeps its paragraphs, list rows and styling on ${surface}`, async ($, on) => {
  const copied = stubClipboard(on)
  const t = PRESETS['catppuccin-mocha']
  const ui = await $.ui.mount({ ...mount(DRAFT), surface })
  for (const text of ['Yeah agreed, definitely a POC. It does check the dispatcher which nothing else does right now.', 'It also does a few things worth carrying into whatever replaces it:', 'The rest is fine to drop.', '-- Drafted with Claude (Opus 5.5)']) {
    expect((await ui.find({ type: 'Text', text: exact(text) }))?.props).toMatchObject({ italic: true, color: t.quote })
  }
  expect(await ui.findAll({ type: 'Text', text: /^• $/ })).toHaveLength(2)
  expect(await ui.find({ type: 'Text', text: exact("RoutableServiceNames reproduces 0.2.0's grammar from reading dispatcher.py.") })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: exact("That routing check doesn't need a server.") })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /^RoutableServiceNames$/ }))?.props).toMatchObject({ bold: true, color: t.strong })
  expect((await ui.find({ type: 'Text', text: /^dispatcher\.py$/ }))?.props.color).toBe(t.inlineCode)
  expect(Math.max(...(await barLines(ui))) >= 10).toBe(true)
  const buttons = await ui.findAll({ type: 'Button' })
  expect(buttons.map(b => b.props.label)).toEqual(['⧉ copy'])
  await ui.press({ key: buttons[0]!.key! })
  expect(copied).toEqual([DRAFT.split('\n').map(line => line.replace(/^>\s?/, '')).join('\n')])
  await ui.unmount()
})

for (const surface of ['terminal', 'desktop'] as const) test(`a nested quote draws with its own bar inside the outer one on ${surface}`, async $ => {
  const ui = await $.ui.mount({ ...mount('> outer\n>\n> > inner one\n> > inner two\n>\n> after'), surface })
  for (const text of [/^outer$/, /^inner one inner two$/, /^after$/]) expect(await ui.find({ type: 'Text', text })).toBeDefined()
  expect(await ui.find({ type: 'Box', text: /^│ inner one inner two$/ })).toBeDefined()
  expect(Math.max(...(await barLines(ui))) >= 5).toBe(true)
  await ui.unmount()
})

for (const surface of ['terminal', 'desktop'] as const) test(`an alert keeps a list in its body on ${surface}`, async ($, on) => {
  const copied = stubClipboard(on)
  const source = '> [!NOTE]\n> Before you merge:\n> - run the tests\n> - update the CHANGELOG'
  const ui = await $.ui.mount({ ...mount(source), surface })
  expect(await ui.find({ type: 'Text', text: /^Note$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^Before you merge:$/ })).toBeDefined()
  expect(await ui.findAll({ type: 'Text', text: /^• $/ })).toHaveLength(2)
  for (const text of [/^run the tests$/, /^update the CHANGELOG$/]) expect(await ui.find({ type: 'Text', text })).toBeDefined()
  expect((await ui.findAll({ type: 'Box' })).find(b => b.props.borderStyle === 'round')?.text).toContain('update the CHANGELOG')
  const buttons = await ui.findAll({ type: 'Button' })
  expect(buttons.map(b => b.props.label)).toEqual(['⧉ copy'])
  await ui.press({ key: buttons[0]!.key! })
  expect(copied).toEqual(['Before you merge:\n- run the tests\n- update the CHANGELOG'])
  await ui.unmount()
})

for (const surface of ['terminal', 'desktop'] as const) test(`a code block and a table inside a quote fit beside the bar and copy their own source on ${surface}`, async ($, on) => {
  const copied = stubClipboard(on)
  const t = PRESETS['catppuccin-mocha']
  const table = `| Check | Result |\n|---|---|\n| lint | ${'passes on every package '.repeat(4).trim()} |`
  const source = `Before.\n\n> Run it:\n>\n> \`\`\`bash\n> npm test\n> \`\`\`\n>\n${table.split('\n').map(line => `> ${line}`).join('\n')}`
  const ui = await $.ui.mount({ ...mount(source, 60), surface })
  expect(await ui.find({ type: 'Text', text: /^── bash$/ })).toBeDefined()
  if (surface === 'desktop') expect((await ui.find({ type: 'Code' }))?.props.source).toBe('npm test')
  else expect((await ui.find({ type: 'Text', text: /^npm$/ }))?.props.color).toBe(t.codeCommand)
  expect((await ui.find({ type: 'Text', text: /^Check$/ }))?.props.color).toBe(t.tableHeader)
  if (surface === 'desktop') {
    expect(await ui.find({ type: 'Text', text: /[┌└├╞┬┼]/ })).toBeUndefined()
    expect((await ui.findAll({ type: 'Box' })).filter(b => typeof b.props.width === 'string' && /^\d+%$/.test(b.props.width as string) && /^(Check|Result)$/.test(b.text ?? ''))).toHaveLength(2)
  } else {
    const edge = await ui.find({ type: 'Text', text: /^┌[─┬]+┐$/ })
    expect(width('│ ') + width(edge!.text) + 2 + width('[ ⧉ copy ]') <= 60 - 4).toBe(true)
  }
  const labels = (await ui.findAll({ type: 'Button' })).map(b => b.props.label)
  expect(labels.filter(l => l === '⧉ copy')).toHaveLength(2)
  expect(labels.filter(l => l === '⧉ md')).toHaveLength(1)
  await ui.press({ key: 'b1.copy1' })
  await ui.press({ key: 'b1.copy2' })
  await ui.press({ key: 'reply' })
  expect(copied).toEqual(['npm test', table, source])
  await ui.unmount()
})

for (const surface of ['terminal', 'desktop'] as const) test(`footnotes number and links stay readable inside a quote on ${surface}`, async $ => {
  const t = PRESETS['catppuccin-mocha']
  const source = '> Intro.\n>\n> - Latency fell[^lat], see [run](javascript:alert(1)) and [docs](https://example.com).\n>\n> [^q]: Quoted note.\n\nAlso[^q].\n\n[^lat]: Median of 50 runs.'
  const ui = await $.ui.mount({ ...mount(source), surface })
  expect(await ui.find({ type: 'Text', text: /^Latency fell¹, see run \(javascript:alert\(1\)\) and / })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^run \(javascript:alert\(1\)\)$/ })).toBeDefined()
  expect((await ui.find({ type: 'Text', text: /^¹$/ }))?.props.color).toBe(t.accent)
  expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(['https://example.com'])
  expect(await ui.find({ type: 'Text', text: /^Also²\.$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^¹ Median of 50 runs\.$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^² Quoted note\.$/ })).toBeDefined()
  expect((await ui.find({ type: 'Box', key: 'b0' }))?.text).not.toContain('Quoted note')
  await ui.unmount()
})

for (const copyButtons of [true, false]) test(`a quote ${copyButtons ? 'beside its copy button' : 'without a copy button'} sizes its bar for the width left`, { options: { replyStyle: 'off', copyButtons } }, async $ => {
  const ui = await $.ui.mount(mount(`> ${'word '.repeat(10)}end`, 60))
  expect(Math.max(...(await barLines(ui))) > 1).toBe(copyButtons)
  await ui.unmount()
})

test('a quote bar covers a wrapped banner heading and its rule', { options: { headingStyle: 'banner', copyButtons: false } }, async $ => {
  const ui = await $.ui.mount(mount(`> ## ${'A'.repeat(300)}`, 60))
  expect(Math.max(...(await barLines(ui))) >= 2 * Math.ceil(300 / (60 - 4 - 2))).toBe(true)
  await ui.unmount()
})

test('a quote bar covers a task list progress line that wraps', { options: { taskStyle: 'progress', copyButtons: false } }, async $ => {
  const ui = await $.ui.mount(mount('> - [ ] x', 24))
  expect(Math.max(...(await barLines(ui))) >= 3).toBe(true)
  await ui.unmount()
})

for (const surface of ['terminal', 'desktop'] as const) test(`a quote bar stays in the flow, clipped to the quote's rows, on ${surface}`, async $ => {
  const ui = await $.ui.mount({ ...mount(DRAFT), surface })
  const boxes = await ui.findAll({ type: 'Box' })
  const clips = boxes.filter(b => b.props.overflow === 'hidden' && b.props.height === 0 && b.props.flexGrow === 1)
  expect(clips.some(b => /^(│ \n){9,}│ $/.test(drawn(b)))).toBe(true)
  expect(boxes.some(b => b.props.position === 'absolute' && drawn(b).includes('│'))).toBe(false)
  await ui.unmount()
})

test('footnotes follow quotes and fences: a quoted fence marker inside code makes no note, and an unclosed quoted fence hides none', async () => {
  const marks = (source: string) => parse(source, hl).flatMap(b => (b.kind === 'notes' ? b.notes.map(n => `${n.mark} ${inlineText(n.inline)}`) : []))
  expect(marks('```md\n> ```\n[^fake]: Not a real note\n```\n\nReal[^real].\n\n[^real]: Real note')).toEqual(['¹ Real note'])
  expect(marks('> ```\n> [^x]: in code\n\nTop[^top].\n\n[^top]: Top note')).toEqual(['¹ Top note'])
  expect(marks('> a[^q]\n>\n> > [^q]: Nested note\n> >   continued')).toEqual(['¹ Nested note continued'])
})

for (const copyButtonStyle of ['dim', 'inline', 'hover'] as const) test(`a quote that opens with code puts its own ${copyButtonStyle} copy button on its last row`, { options: { copyButtonStyle } }, async $ => {
  const ui = await $.ui.mount(mount('> ```bash\n> npm test\n> ```\n>\n> Run that first.\n\n> One line.'))
  const boxes = await ui.findAll({ type: 'Box' })
  const low = boxes.filter(b => (copyButtonStyle === 'hover' ? b.props.display === 'none' && b.props.bottom === 0 && b.props.right === 0 && b.text !== '⧉ copy reply' : b.props.alignSelf === 'flex-end' && b.key !== 'reply'))
  expect(low.map(b => b.text)).toEqual(['⧉ copy'])
  expect(boxes.filter(b => b.props.position === 'absolute' && b.props.top === 0 && b.props.display === 'none' && b.text !== '⧉ copy reply').map(b => b.text)).toEqual(copyButtonStyle === 'hover' ? ['⧉ copy', '⧉ copy'] : [])
  await ui.unmount()
})

type FloatNode = { type?: string; props?: Record<string, unknown>; children?: unknown[] }
const floatKids = (node: FloatNode) => (node.children ?? []).filter((child): child is FloatNode => !!child && typeof child === 'object')
const floatLabels = (node: FloatNode): string[] => (node.type === 'Button' ? [String(node.props?.label)] : floatKids(node).flatMap(floatLabels))
const floatRoom = (node: FloatNode, room = 0): { labels: string[]; needs: number; room: number }[] => {
  if (node.props?.position === 'absolute' && node.props.display === 'none') {
    const labels = floatLabels(node)
    return [{ labels, needs: labels.reduce((w, label) => w + (w ? 1 : 0) + width(`[ ${label} ]`), 0), room }]
  }
  const here = typeof node.props?.minWidth === 'number' ? node.props.minWidth : room
  return floatKids(node).flatMap(child => floatRoom(child, here))
}
const hoverFloats = async (ui: { findAll: (query: { type: string }) => Promise<{ props: Record<string, unknown>; text?: string }[]> }) =>
  (await ui.findAll({ type: 'Box' })).filter(b => b.props.position === 'absolute' && b.props.display === 'none' && b.text !== '⧉ copy reply')

test('copyButtonStyle hover reserves every floating button\'s width on the block it floats over', { options: { copyButtonStyle: 'hover' } }, async $ => {
  const ui = await $.ui.mount(mount('| a |\n|---|\n| 1 |\n\n```\nx\n```\n\n- y\n\n> z\n\n> [!NOTE]\n> w\n\n> ```\n> q\n> ```\n\n- item\n  ```\n  v\n  ```\n\n```mermaid\nflowchart LR\n  A --> B\n```'))
  const floats = floatRoom((await ui.drawn()) as FloatNode).filter(f => !f.labels.includes('⧉ copy reply'))
  expect(floats.length).toBeGreaterThanOrEqual(9)
  for (const float of floats) expect({ ...float, fits: float.room >= float.needs }).toMatchObject({ fits: true })
  await ui.unmount()
})

test('copyButtonStyle hover puts the button of a quote whose nested quote opens with code on its last row, clear of the code\'s own', { options: { copyButtonStyle: 'hover' } }, async $ => {
  const ui = await $.ui.mount(mount('> > ```bash\n> > ls\n> > ```\n>\n> text'))
  const floats = await hoverFloats(ui)
  expect(floats.filter(b => b.props.top === 0).map(b => b.text)).toEqual(['⧉ copy'])
  expect(floats.filter(b => b.props.bottom === 0).map(b => b.text)).toEqual(['⧉ copy'])
  await ui.unmount()
})

test('copyButtonStyle hover gives a quote holding only an empty code block one button, so two never share its single row', { options: { copyButtonStyle: 'hover' } }, async $ => {
  for (const text of ['> ```\n> ```', '> > ```\n> > ```']) {
    const ui = await $.ui.mount(mount(text))
    expect((await hoverFloats(ui)).map(b => b.text)).toEqual(['⧉ copy'])
    await ui.unmount()
  }
})

test('copyButtonStyle hover keeps Hebrew quotes and alerts on the right, as inline does', { options: { copyButtonStyle: 'hover', rtl: 'warp' } }, async $ => {
  for (const text of ['> שלום עולם', '> [!NOTE]\n> שלום עולם']) {
    const ui = await $.ui.mount(mount(text))
    expect((await ui.find({ key: 'c0' }))?.props.alignSelf).toBeUndefined()
    await ui.unmount()
  }
})

test('copyButtonStyle hover anchors the buttons of a right-to-left block at its left, where its lines end', { options: { copyButtonStyle: 'hover', rtl: 'warp' } }, async $ => {
  const anchors = async (text: string) => {
    const ui = await $.ui.mount(mount(text))
    const sides = (await hoverFloats(ui)).map(b => (b.props.left === 0 && b.props.right === undefined ? 'left' : b.props.right === 0 && b.props.left === undefined ? 'right' : 'both'))
    await ui.unmount()
    return sides
  }
  expect(await anchors('- שלום עולם\n- עוד פריט')).toEqual(['left'])
  expect(await anchors('> שלום עולם')).toEqual(['left'])
  expect(await anchors('> [!NOTE]\n> שלום עולם')).toEqual(['left'])
  expect(await anchors('| שם | ערך |\n|---|---|\n| אחד | שתיים |')).toEqual(['left'])
  expect(await anchors('- hello שלום\n- world')).toEqual(['right'])
  expect(await anchors('- hello\n- world')).toEqual(['right'])
})

test('copyButtonStyle hover puts the ⧉ of a right-to-left block at its left, where its lines end', { options: { copyButtonStyle: 'hover', rtl: 'warp' } }, async $ => {
  const side = async (text: string) => {
    const ui = await $.ui.mount(mount(text))
    const row = (await ui.find({ key: 'c0' }))!.children[0] as FloatNode
    const flow = floatKids(row).filter(child => child.props?.position !== 'absolute')
    const marked = (child?: FloatNode) => !!(child as { hover?: { scope?: string } } | undefined)?.hover?.scope
    await ui.unmount()
    return marked(flow[0]) ? 'left' : marked(flow.at(-1)) ? 'right' : 'none'
  }
  expect(await side('- שלום עולם\n- עוד פריט')).toBe('left')
  expect(await side('> שלום עולם')).toBe('left')
  expect(await side('> [!NOTE]\n> שלום עולם')).toBe('left')
  expect(await side('| שם | ערך |\n|---|---|\n| אחד | שתיים |')).toBe('left')
  expect(await side('- hello שלום\n- world')).toBe('right')
  expect(await side('- hello\n- world')).toBe('right')
})

for (const surface of ['terminal', 'desktop'] as const) test(`display math inside a quote or a list item draws as text on ${surface}`, async $ => {
  const ui = await $.ui.mount({ ...mount('> $$\n> E = mc^2 \\cdot \\alpha\n> $$\n\n- energy:\n  ```math\n  \\pi r^2\n  ```'), surface })
  expect((await ui.find({ type: 'Text', text: /^E = mc² · α$/ }))?.props).toMatchObject({ italic: true, color: PRESETS['catppuccin-mocha'].emphasis })
  expect(await ui.find({ type: 'Text', text: /^πr²$|^π r²$/ })).toBeDefined()
  await ui.unmount()
})

test('a quote with nothing to draw is left out', async () => {
  expect(parse('> [^q]: A note.\n\nSee[^q].', hl).map(b => b.kind)).toEqual(['paragraph', 'notes'])
  expect(parse('>\n> \n\ntext', hl).map(b => b.kind)).toEqual(['paragraph'])
  expect(parse('> [!NOTE]', hl).map(b => b.kind)).toEqual(['alert'])
})

test('quotes nested past eight levels keep their text and parse in linear time', async () => {
  const started = Date.now()
  const [block] = parse(`${'>'.repeat(20000)} deep`, hl)
  expect(Date.now() - started < 100).toBe(true)
  let depth = 0
  let at = block
  while (at?.kind === 'quote') {
    depth++
    at = at.blocks[0]
  }
  expect(depth).toBe(8)
  expect(at?.kind === 'paragraph' && inlineText(at.inline).endsWith('> deep')).toBe(true)
})

const PROGRAMS = [
  '/Applications/Calculator.app', '/tmp/run/x.command', '/tmp/run/x.exe', '/tmp/run/x.bat', '/tmp/run/x.cmd', '/tmp/run/x.ps1', '/tmp/run/x.vbs', '/tmp/run/x.js',
  '/tmp/run/x.hta', '/tmp/run/x.lnk', '/tmp/run/x.desktop', '/tmp/run/x.sh', '/tmp/run/x.msi', '/tmp/run/x.scr', '/tmp/run/x.jar', '/tmp/run/x.py', '/tmp/run/x.url',
  '/tmp/run/x.AppImage', '/tmp/run/X.EXE', '/tmp/run/Setup.Command', '/tmp/run/x.Sh', '/tmp/run/x.pdf.exe', '/Applications/Calculator.app/', '/Applications/Calculator.app/Contents/MacOS/Calculator',
]

const DOCUMENTS = ['/tmp/doc/a.ts', '/tmp/doc/a.md', '/tmp/doc/a.json', '/tmp/doc/a.png', '/tmp/doc/a.txt', '/tmp/doc/a.html', '/tmp/doc/a.exe.txt', '/tmp/doc/scripts/', '/tmp/chart.js/README.md']

for (const surface of ['terminal', 'desktop'] as const) {
  test(`paths to programs and launchers stay plain colored text on ${surface}, while documents link`, async ($, on) => {
    filesAt(on, '2.1.289')
    const clock = folders(on, ['/tmp/doc/scripts'])
    if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const ui = await $.ui.mount({ ...mount([...PROGRAMS, ...DOCUMENTS].join(' and '), 1000), surface })
    await clock.settle()
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.label)).toEqual(surface === 'terminal' ? DOCUMENTS : [])
    for (const path of PROGRAMS) expect([path, (await ui.find({ type: 'Text', text: exact(path) }))?.props.color]).toEqual([path, PRESETS['catppuccin-mocha'].path])
    await ui.unmount()
  })

  test(`file:// links to programs and launchers draw as text on ${surface}, whatever their case, slash, query, fragment or encoding`, async ($, on) => {
    filesAt(on, '2.1.289')
    if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
    const programs = ['file:///tmp/x.exe?y=1', 'file:///tmp/x.EXE#top', 'file:///Applications/Calculator.app/', 'file:///tmp/x%2Ecommand', 'file:///C:/x.exe.', 'file:///C:/x.exe::$DATA', 'file:///tmp/x.exe%00.txt', 'file://server/share/setup.msi']
    const documents = ['file:///tmp/a.html#x.exe', 'file:///tmp/report.md?open=x.exe', 'file:///tmp/x.exe.txt']
    const ui = await $.ui.mount({ ...mount([...programs, ...documents].map(href => `[${href}](${href})`).join(' and '), 1000), surface })
    expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(surface === 'terminal' ? documents : [])
    for (const href of programs) expect([href, await ui.find({ type: 'Text', text: exact(href) }) !== undefined]).toEqual([href, true])
    await ui.unmount()
  })

  for (const toolOutput of ['full', 'quiet'] as const) {
    test(`tool rows and shell edit cards keep programs and launchers as plain colored text on ${surface} (toolOutput ${toolOutput})`, { options: { shellEdits: 'diffs', toolOutput } }, async ($, on) => {
      filesAt(on, '2.1.289')
      if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
      let calls = 0
      const row = async (tool: string, input: unknown) => {
        const ui = await $.ui.mount({ plugin: 'prismantis', surface, component: 'ToolUse', props: toolCall(tool, input, `launcher-${calls++}`) })
        const links = await linkPairs(ui)
        await ui.unmount()
        return links
      }
      expect(await row('Read', { file_path: '/work/app/install.sh' })).toEqual([])
      expect(await row('Edit', { file_path: 'C:\\Users\\me\\run.PS1' })).toEqual([])
      expect(await row('Read', { file_path: '\\\\server\\share\\setup.exe' })).toEqual([])
      expect(await row('Grep', { pattern: 'x', path: '/Applications/Calculator.app/' })).toEqual([])
      expect(await row('Read', { file_path: '/work/app/src/app.ts' })).toEqual(surface === 'terminal' ? [['src/app.ts', 'file:///work/app/src/app.ts']] : [])
      const grouped = [toolCall('Read', { file_path: '/work/app/src/app.ts' }, 'launcher-g1'), toolCall('Read', { file_path: '/work/app/install.sh' }, 'launcher-g2')]
      const group = await $.ui.mount({ plugin: 'prismantis', surface, component: 'ToolGroup', props: { calls: grouped, isActive: false, isExpanded: false } })
      expect(await linkPairs(group)).toEqual(surface === 'terminal' && toolOutput === 'quiet' ? [['src/app.ts', 'file:///work/app/src/app.ts']] : [])
      await group.unmount()
      const output = { stdout: '', stderr: '', interrupted: false, bashEditDiff: { files: [{ filePath: '/work/app/build.sh', hunks: [{ oldStart: 0, oldLines: 0, newStart: 1, newLines: 1, lines: ['+one'] }] }], moreFiles: 0 } }
      const ui = await $.ui.mount({ plugin: 'prismantis', surface, component: 'ToolResult', props: { tool_use_id: 'launcher-card', tool: 'Bash', output, isErrored: false } })
      expect(await ui.findAll({ type: 'Link' })).toHaveLength(0)
      expect((await ui.find({ type: 'Text', text: /^build\.sh $/ }))?.props.color).toBe(PRESETS['catppuccin-mocha'].path)
      await ui.unmount()
    })
  }
}

test('a clickable Bash-edits diff keeps its linked file title as text, since a Button holds no Link', async ($, on) => {
  const style = { ...resolveStyle({}), pressPreview: true, httpLinks: true, fileLinks: 'file://', pathLinks: true, home: '/home/me', cwd: '/work/app' }
  const rows = Array.from({ length: 30 }, (_, i) => ({ mark: '+' as const, num: i + 1, text: `line ${i}`, hunk: 0 }))
  let drawn: unknown
  on('ui.render', ($, e) => {
    const el = $.ui.resolve(e)
    const fold = (_id: string, _hidden: number, key: string) => ({ folded: true, faced: false, element: <el.Button key={key} label="more" onPress={() => {}} />, around: (r: never) => <el.Button key={`${key}.rows`} plain label="more" onPress={() => {}}>{r}</el.Button> })
    drawn = renderBashEdits(el, style, { files: [{ kind: 'modified', path: '/work/app/src/a.ts', rows }], more: 0, shared: false }, fold as never, 'x')
    return <el.Text>engine</el.Text>
  })
  const ui = await $.ui.mount(mount('')).catch(() => undefined)
  if (!ui) return
  await ui.unmount()
  const linkUnderButton = (node: unknown, inButton = false): boolean => {
    if (node === null || typeof node !== 'object') return false
    const n = node as { type?: string; props?: { children?: unknown } ; children?: unknown }
    if (inButton && n.type === 'Link') return true
    const kids = [n.children, n.props?.children].flat(Infinity)
    return kids.some(c => linkUnderButton(c, inButton || n.type === 'Button'))
  }
  expect(drawn).toBeDefined()
  expect(linkUnderButton(drawn)).toBe(false)
})

test('a <br> in a table cell parses as a line break, but not inside a code span', async () => {
  const table = tableOf('| a |\n|---|\n| Then:<br/>• one<BR>• two `x<br>y` |')
  expect(inlineText(table.rows[0]![0]!)).toBe('Then:\n• one\n• two x<br>y')
})

for (const surface of ['terminal', 'desktop'] as const) test(`a <br> in a table cell starts a new row of the cell on ${surface}`, async $ => {
  const ui = await $.ui.mount({ ...mount('| Step | Detail |\n|---|---|\n| Prevent | Then:<br/>• Run `brew install gnu-sed` |'), surface })
  const cells = (await ui.findAll({ type: 'Box' })).filter(b => b.props.width !== undefined && b.props.backgroundColor === undefined && b.props.overflow !== 'hidden')
  expect(cells.flatMap(b => (b.text ?? '').split('\n')).filter(t => /Detail|Then:|brew/.test(t))).toEqual(['Detail', 'Then:', '• Run brew install gnu-sed'])
  expect(await ui.find({ type: 'Text', text: /<br/ })).toBeUndefined()
  await ui.unmount()
})

test('table art breaks a cell at <br> and sizes the column by its widest line', async () => {
  const lines = tableArt(tableOf('| a |\n|---|\n| short<br>a longer line |')).split('\n')
  expect(lines.filter(l => l.startsWith('│ ')).map(l => l.slice(2, -2).trim())).toEqual(['a', 'short', 'a longer line'])
  expect(lines[1]).toBe('┌───────────────┐')
})

test('a long unbroken word after a <br> wraps on its own line', async () => {
  const lines = tableArt(tableOf(`| h |\n|-|\n| short<br>${'x'.repeat(250)} |`)).split('\n').filter(l => l.startsWith('│ ')).map(l => l.slice(2, -2).trim())
  expect(lines[1]).toBe('short')
  expect(lines.slice(2).join('')).toBe('x'.repeat(250))
})

test('control characters inside a <br> cell are dropped and the break still applies', async () => {
  expect(inlineText(tableOf('| a |\n|-|\n| one\x1b[31m<br>two\x07 |').rows[0]![0]!)).toBe('one\ntwo')
})

test('a quote bar counts every line of a short <br> cell in a wide column', { options: { copyButtons: false } }, async $ => {
  const rows = Array.from({ length: 6 }, (_, i) => `> | ${i} | a<br>b<br>c<br>d |`).join('\n')
  const ui = await $.ui.mount(mount(`> | n | a rather wide header |\n> |-|-|\n${rows}`, 80))
  const bars = (await ui.findAll({ type: 'Text', text: /^(│ \n)*│ $/ })).map(bar => bar.text.split('\n').length)
  expect(Math.max(...bars) >= 6 * 4 + 5 + 4).toBe(true)
  await ui.unmount()
})

test('a footnote mark and a clickable path inside a <br> cell keep working on their own line', async ($, on) => {
  claudeAt(on, '2.1.295')
  mock.env(on, { FORCE_HYPERLINK: '1', HOME: '/home/me' })
  on('session.root', () => ({ value: '/work/app' }))
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const ui = await $.ui.mount(mount('| Step | Detail |\n|---|---|\n| Fix | Edit ~/notes/todo.md<br>then rerun[^r] |\n\n[^r]: Twice.'))
  expect((await ui.findAll({ type: 'Link' })).map(l => String(l.props.href))).toEqual(['file:///home/me/notes/todo.md'])
  expect(await ui.find({ type: 'Text', text: /^¹ Twice\.$/ })).toBeDefined()
  const cells = (await ui.findAll({ type: 'Box' })).filter(b => typeof b.props.width === 'number' && b.props.flexShrink === 0).map(b => b.text)
  expect(cells).toContain('then rerun¹')
  await ui.unmount()
})

test('copying a table keeps a <br> cell as one cell: a <br> in HTML, a quoted multi-line cell in TSV', async () => {
  const table = tableOf('| a | b |\n|-|-|\n| one<br>**two** | x |')
  expect(tableHtml(table)).toContain('<td style="text-align: left">one<br><strong>two</strong></td>')
  expect(tableText(table)).toBe('a\tb\n"one\ntwo"\tx')
})

test('a two-node cycle with an outgoing edge falls back to its source instead of hanging', async $ => {
  const source = 'flowchart TD\n  A --> B\n  B --> A\n  B --> C'
  expect(mermaidText(source, false, 97)).toBeNull()
  const ui = await $.ui.mount(mount('```mermaid\n' + source + '\n```', 97))
  expect(await ui.find({ type: 'Text', text: /B --> C/ })).toBeDefined()
  await ui.unmount()
})

test('HTML entities decode in text but not in code, and never make a control character', async () => {
  const [para] = parse('a &amp; b &lt;x&gt; &quot;&apos;&nbsp;&#65;&#x42; &bogus; `&amp;` x&#27;[31my&#0;', { numbers: false, paths: false })
  if (para?.kind !== 'paragraph') throw new Error('not a paragraph')
  expect(para.inline).toEqual([{ kind: 'text', text: 'a & b <x> "\'\u00a0AB &bogus; ' }, { kind: 'code', text: '&amp;' }, { kind: 'text', text: ' xy\ufffd' }])
  expect(para.raw).toBe('a &amp; b &lt;x&gt; &quot;&apos;&nbsp;&#65;&#x42; &bogus; `&amp;` x&#27;[31my&#0;')
  const [link] = parse('[a &amp; b](https://x.io) [`&amp;`](https://x.io)', hl)
  expect(link?.kind === 'paragraph' && link.inline.map(n => ('text' in n ? n.text : ''))).toEqual(['a & b', ' ', '&amp;'])
  const table = tableOf('| a |\n|--|\n| &amp; &lt;b&gt; |')
  expect(tableHtml(table)).toContain('<td style="text-align: left">&amp; &lt;b&gt;</td>')
  expect(tableText(table)).toBe('a\n& <b>')
})

test('common named entities decode in text, unknown ones and code stay literal', async () => {
  const [para] = parse('&copy; &mdash; &hellip; &rarr; 3&times;4 &AMP; &euro; &unknown; `&copy;`', { numbers: false, paths: false })
  expect(para?.kind === 'paragraph' && para.inline).toEqual([{ kind: 'text', text: '© — … → 3×4 & € &unknown; ' }, { kind: 'code', text: '&copy;' }])
  const [heb] = parse('שלום &mdash; עולם &rarr; סוף', { numbers: false, paths: false })
  expect(heb?.kind === 'paragraph' && inlineText(heb.inline)).toBe('שלום — עולם → סוף')
})

test('an ISO date or datetime colors whole, and everything around it colors as before', () => {
  const marks = (inline: unknown): string[] =>
    (inline as { kind: string; text?: string; children?: unknown }[]).flatMap(n => (n.children ? marks(n.children) : n.kind === 'number' || n.kind === 'path' || n.kind === 'link' ? [`${n.kind}:${n.text}`] : []))
  const of = (text: string) => {
    const [block] = parse(text, hl)
    return block?.kind === 'paragraph' || block?.kind === 'heading' ? marks(block.inline) : []
  }
  expect(of('on 2026-12-07 at 11:28')).toEqual(['number:2026-12-07', 'number:11:28'])
  expect(of('at 2026-12-07T13:36:31Z, 2026-12-02T11:28Z and 2026-12-07T13:36:31+01:00.')).toEqual(['number:2026-12-07T13:36:31Z', 'number:2026-12-02T11:28Z', 'number:2026-12-07T13:36:31+01:00'])
  expect(of('2026-12-07T13:36:31.123Z 2026-12-07T13:36:31.5-0500 2026-12-07 13:36:31')).toEqual(['number:2026-12-07T13:36:31.123Z', 'number:2026-12-07T13:36:31.5-0500', 'number:2026-12-07', 'number:13:36:31'])
  expect(of('from 2026-12-01 to 2026-12-07 (2026-12-01, 2026-12-07) **2026-12-07** _2026-12-07_')).toEqual(['number:2026-12-01', 'number:2026-12-07', 'number:2026-12-01', 'number:2026-12-07', 'number:2026-12-07', 'number:2026-12-07'])
  expect(of('## Released 2026-12-07')).toEqual(['number:2026-12-07'])
  expect(of('בתאריך 2026-12-07 שוחרר')).toEqual(['number:2026-12-07'])
  const [list] = parse('- due 2026-12-07\n- at 2026-12-07T09:00Z', hl)
  expect(list?.kind === 'list' && list.items.map(i => marks(i.inline))).toEqual([['number:2026-12-07'], ['number:2026-12-07T09:00Z']])
  const [table] = parse('| when | n |\n| --- | --- |\n| 2026-12-07 | 3 |\n| 2026-12-07T13:36Z | 10-12 |', hl)
  expect(table?.kind === 'table' && table.rows.map(row => row.map(marks))).toEqual([[['number:2026-12-07'], ['number:3']], [['number:2026-12-07T13:36Z'], ['number:10']]])
  expect(of('v0.52.1 0.52.1 10-12 555-0100 3-2-1 -5 1-2 2026-13-45 2026-1-5 12026-12-07 2026-12-071')).toEqual(['number:v0.52.1', 'number:0.52.1', 'number:10', 'number:555', 'number:3', 'number:-5', 'number:1', 'number:2026', 'number:2026', 'number:12026', 'number:2026'])
  expect(of('2026-12-07-notes.md 2026-12-07/2026-12-14 x-2026-12-07 a2026-12-07 #2026-12-07 2026-12-07T 2026-12-07Tfoo')).toEqual(['number:2026', 'number:2026', 'number:2026', 'number:2026'])
  expect(of('see /logs/2026-12-07/app.log and ./2026-12-07.txt and https://example.com/2026-12-07/x?d=2026-12-07 `2026-12-07`')).toEqual(['path:/logs/2026-12-07/app.log', 'path:./2026-12-07.txt', 'link:https://example.com/2026-12-07/x?d=2026-12-07'])
})

test('a negative number colors with its minus, but ranges and flags do not', async () => {
  const numbers = (text: string) => {
    const [para] = parse(text, hl)
    return para?.kind === 'paragraph' ? para.inline.filter(n => n.kind === 'number').map(n => n.text) : []
  }
  expect(numbers('went -1,234 and -5% (-7) then 1-2 on 2026-01-15, -n and x-3')).toEqual(['-1,234', '-5%', '-7', '1', '2026-01-15'])
  expect(numbers('ירד ב -1,234 שקלים ו-250ms')).toEqual(['-1,234'])
})

test('mermaid #entity; escapes draw as their characters, and style colors stay as written', () => {
  const art = mermaidText('flowchart TD\n  A["say #quot;hi#quot; #91;x#93; #35;1 #bogus;"] -->|a #amp; b| B[שלום #quot;עולם#quot;]\n  style A fill:#123;', false, 100) ?? ''
  expect(art).toContain('say "hi" [x] #1 #bogus;')
  expect(art).toContain('a & b')
  expect(art).toContain('שלום "עולם"')
  expect(art).not.toContain('#quot;')
  expect(mermaidText('pie title Say #quot;hi#quot;\n  "A #amp; B" : 3\n  "C" : 2', false, 100)).toContain('Say "hi"')
})

test('backslash escapes draw the character alone and stop emphasis, but not in code or before letters', () => {
  const [para] = parse('\\*not em\\* \\# \\[x\\] \\_y\\_ a\\\\b C:\\Users\\x `\\*code\\*`', { numbers: false, paths: false })
  expect(para?.kind === 'paragraph' && para.inline).toEqual([{ kind: 'text', text: '*not em* # [x] _y_ a\\b C:\\Users\\x ' }, { kind: 'code', text: '\\*code\\*' }])
  const [heb] = parse('שלום \\*לא נטוי\\*', { numbers: false, paths: false })
  expect(heb?.kind === 'paragraph' && heb.inline).toEqual([{ kind: 'text', text: 'שלום *לא נטוי*' }])
})

test('a link or image with a title is a link or image', () => {
  const [para] = parse('[a](https://x.com "My title") ![img](a.png \'t\') [ב](https://x.com/he "כותרת")', hl)
  const inline = para?.kind === 'paragraph' ? para.inline : []
  expect(inline.filter(n => n.kind !== 'text')).toEqual([{ kind: 'link', text: 'a', href: 'https://x.com' }, { kind: 'image', text: 'img', src: 'a.png' }, { kind: 'link', text: 'ב', href: 'https://x.com/he' }])
})

test('an angle-bracket autolink drops its brackets and links the URL', async () => {
  for (const text of ['see <https://example.com/a?b=1> now', 'ראו <https://example.com/a?b=1> עכשיו']) {
    const [para] = parse(text, hl)
    const inline = para?.kind === 'paragraph' ? para.inline : []
    expect(inline.find(n => n.kind === 'link')).toEqual({ kind: 'link', text: 'https://example.com/a?b=1', href: 'https://example.com/a?b=1' })
    expect(inlineText(inline)).not.toContain('<')
  }
  const [code] = parse('`<https://example.com>` <br> <b>', hl)
  expect(code?.kind === 'paragraph' && inlineText(code.inline)).toBe('<https://example.com> <br> <b>')
})

const QUOTED_TABLE = '> | Name | Notes |\n> |---|---|\n> | alpha | a fairly long note that will wrap at narrow widths for sure |\n> | beta | short |'

const quoteBarRows = async (ui: { findAll: (query: { type: 'Text' }) => Promise<unknown[]> }) =>
  (await ui.findAll({ type: 'Text' }))
    .map(t => ((t as { children?: unknown[] }).children ?? []).filter(c => typeof c === 'string').join(''))
    .filter(s => s.includes('\n') && /^[│ \n]+$/.test(s))
    .map(s => s.split('\n').length)

for (const tableStyle of ['box', 'rules', 'grid', 'minimal'] as const) {
  test(`a quoted ${tableStyle} table's bar under classic is as tall as before tableLayout`, { options: { tableStyle, tableLayout: 'classic' } }, async $ => {
    for (const [columns, rows] of [[40, 28], [60, 23]] as const) {
      const ui = await $.ui.mount(mount(QUOTED_TABLE, columns))
      expect(await quoteBarRows(ui)).toEqual([rows])
      await ui.unmount()
    }
  })
}

for (const body of [
  'xychart-beta\n  x-axis [a, b]\n  bar [1, 2]',
  'pie\n  "apples" : 3\n  "pears" : 1',
  'quadrantChart\n  x-axis Low --> High\n  y-axis Low --> High\n  A: [0.3, 0.6]',
  'mindmap\n  root\n    a\n    b',
  'journey\n  section Day\n    Wake: 3: Me',
  'kanban\n  todo\n    t1[Write]\n  done\n    t2[Ship]',
  'classDiagram\n  A <|-- B',
  'erDiagram\n  A ||--o{ B : has',
]) {
  test(`a chart block draws like its mermaid twin and paints the same cells for OpenCode: ${body.split('\n')[0]}`, async $ => {
    const drawn = async (lang: string) => {
      const ui = await $.ui.mount(mount(`\`\`\`${lang}\n${body}\n\`\`\``))
      const texts = (await ui.findAll({ type: 'Text', text: /\S/ })).map(n => n.props.children)
      await ui.unmount()
      return JSON.stringify(texts)
    }
    expect(await drawn('chart')).toBe(await drawn('mermaid'))
    const t = PRESETS['catppuccin-mocha']
    const cells = chartCells(body, 80, t)!
    expect(cells.grid.map(row => row.join('')).join('\n')).toBe(mermaidText(body, false, 80, diagramPalette(t).length))
    expect(cells.colors.flat()).toContain(t.link)
    expect(chartCells('xychart-beta\n  x-axis [a, b]\n  bar [1, 2]', 10, t)).toBeNull()
    expect(chartCells('not a chart at all', 80, t)).toBeNull()
  })
}

test('OpenCode chart colors swap a hue that repeats an earlier one for a spare hue', () => {
  expect(distinctHues(['#fab283', '#f5a742', '#9d7cd8', '#e5c07b'], ['#56b6c2', '#7fd88f'])).toEqual(['#fab283', '#56b6c2', '#9d7cd8', '#7fd88f'])
  expect(distinctHues(['#ff0000', '#00ff00', '#808080', '#7f7f7f'], ['#0000ff'])).toEqual(['#ff0000', '#00ff00', '#808080', '#7f7f7f'])
  expect(distinctHues(['#ff0000', '#ff1000'], [])).toEqual(['#ff0000', '#ff1000'])
})

test('the OpenCode demo shows only what OpenCode draws and opens its charts as chart blocks', () => {
  const demo = opencodeShowcase(PRESET_NAMES)
  for (const gone of ['/config', 'Claude Code 2.', 'kitty', '<b>', 'Worker 16', '[!', '[^', '$$']) expect(demo).not.toContain(gone)
  for (const kind of OPENCODE_CHARTS) expect(demo).toContain(`\`\`\`chart\n${kind}`)
  for (const kind of ['flowchart', 'sequenceDiagram', 'gantt', 'gitGraph']) expect(demo).toContain(`\`\`\`mermaid\n${kind}`)
  expect(demo).toContain('```figure')
})

const ansiShell = (id: string, stdout: string, stderr = '') => ({ tool_use_id: id, tool: 'Bash', input: { command: 'ls --color=always' }, isRunning: false, isErrored: false, isInterrupted: false, output: { stdout, stderr } })

const expandAnsi = async ($: Parameters<TestBody>[0], id: string, stdout: string, stderr = '') => {
  const group = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'ToolGroup', props: { calls: [ansiShell(id, '')], isActive: false, isExpanded: true } })
  await group.unmount()
  return $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'ToolUse', props: ansiShell(id, stdout, stderr) })
}

const engineStandIn = (on: On) =>
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

test('an expanded shell call keeps the colors the command printed and drops the escape codes', async ($, on) => {
  engineStandIn(on)
  const ui = await expandAnsi($, 'ansi-1', '\x1b[31mred\x1b[0m plain \x1b[1;34mbold blue\x1b[0m\n\x1b[90mgrey\x1b[39m')
  expect((await ui.find({ type: 'Text', text: /^red$/ }))?.props.color).toBe('red')
  const bold = await ui.find({ type: 'Text', text: /^bold blue$/ })
  expect(bold?.props.color).toBe('blue')
  expect(bold?.props.bold).toBe(true)
  expect((await ui.find({ type: 'Text', text: /^ plain $/ }))?.props.color).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /^grey$/ }))?.props.color).toBe('blackBright')
  expect((await ui.findAll({ type: 'Text' })).some(t => /\[\d+(;\d+)*m/.test(t.text))).toBe(false)
  expect(await ui.find({ type: 'Box', text: /^ red plain bold blue$/ })).toBeDefined()
  await ui.unmount()
})

test('a color the command opened on one line carries on to the next until it is reset', async ($, on) => {
  engineStandIn(on)
  const ui = await expandAnsi($, 'ansi-2', '\x1b[32mfirst\nsecond\x1b[0m\nthird')
  expect((await ui.find({ type: 'Text', text: /^second$/ }))?.props.color).toBe('green')
  expect((await ui.find({ type: 'Text', text: /^third$/ }))?.props.color).toBeUndefined()
  await ui.unmount()
})

test('256-color and truecolor codes draw as hex, and stderr without its own color keeps the flag color', { options: { codeFlagColor: '#ff0000' } }, async ($, on) => {
  engineStandIn(on)
  const ui = await expandAnsi($, 'ansi-3', '\x1b[38;5;208morange\x1b[0m \x1b[38;2;1;2;3mrgb\x1b[0m', 'oops \x1b[33mwarn\x1b[0m')
  expect((await ui.find({ type: 'Text', text: /^orange$/ }))?.props.color).toBe('#ff8700')
  expect((await ui.find({ type: 'Text', text: /^rgb$/ }))?.props.color).toBe('#010203')
  expect((await ui.find({ type: 'Text', text: /^oops $/ }))?.props.color).toBe('#ff0000')
  expect((await ui.find({ type: 'Text', text: /^warn$/ }))?.props.color).toBe('yellow')
  await ui.unmount()
})

const toolText = (id: string, tool: string, output: unknown, isExpanded?: boolean) => ({ plugin: 'prismantis', surface: 'terminal' as const, component: 'ToolResult' as const, props: { tool_use_id: id, tool, output, isErrored: false, ...(isExpanded ? { isExpanded } : {}) }, viewport: { columns: 100, rows: 40 } })

const tokenColor = async (ui: { find: (q: object) => Promise<{ props: { color?: string } } | undefined> }, text: RegExp) => (await ui.find({ type: 'Text', text }))?.props.color

test('highlightOutput colors an MCP reply that is JSON and leaves the engine out', { options: { highlightOutput: true } }, async ($, on) => {
  engineStandIn(on)
  const theme = resolveStyle({ highlightOutput: true }).theme
  for (const output of ['{"status":"ok","count":3}', [{ type: 'text', text: '{"status":"ok","count":3}' }]]) {
    const ui = await $.ui.mount(toolText('hl-mcp', 'mcp__plane__workitem', output))
    expect(await ui.find({ type: 'Text', text: /^engine$/ })).toBeUndefined()
    const key = await tokenColor(ui, /^"status"$/)
    expect(key).toBeDefined()
    expect(key).not.toBe(theme.codeText)
    expect(await ui.find({ type: 'Box', text: /^ {2}⎿ {2}\{"status":"ok","count":3\}$/ })).toBeDefined()
    await ui.unmount()
  }
})

test('highlightOutput folds a long minified JSON reply to three rows and pretty-prints it under ctrl+o', { options: { highlightOutput: true } }, async ($, on) => {
  engineStandIn(on)
  const json = JSON.stringify({ issues: Array.from({ length: 20 }, (_, i) => ({ id: i, name: `Ticket number ${i}` })) })
  const folded = await $.ui.mount(toolText('hl-fold', 'mcp__plane__workitem', json))
  expect(await folded.find({ type: 'Text', text: /^… \(ctrl\+o to expand\)$/ })).toBeDefined()
  await folded.unmount()
  const open = await $.ui.mount(toolText('hl-open', 'mcp__plane__workitem', json, true))
  expect(await open.find({ type: 'Box', text: /^ {5} {2}"issues": \[$/ })).toBeDefined()
  expect(await open.find({ type: 'Text', text: /^engine$/ })).toBeUndefined()
  await open.unmount()
})

test('highlightOutput keeps a reply too long to pretty-print compact and colored under ctrl+o', { options: { highlightOutput: true } }, async ($, on) => {
  engineStandIn(on)
  const json = JSON.stringify({ results: Array.from({ length: 150 }, (_, i) => ({ id: i, name: `Item ${i}` })) })
  const ui = await $.ui.mount(toolText('hl-big', 'mcp__plane__workitem', json, true))
  expect(await ui.find({ type: 'Text', text: /^engine$/ })).toBeUndefined()
  expect(await ui.find({ type: 'Box', text: /^ {2}⎿ {2}\{"results":\[/ })).toBeDefined()
  expect(await tokenColor(ui, /^"results"$/)).toBeDefined()
  await ui.unmount()
})

test('highlightOutput draws git diff output as diff cards with the changed words marked', { options: { highlightOutput: true, theme: 'tokyo-night' } }, async ($, on) => {
  engineStandIn(on)
  const stdout = 'diff --git a/a.md b/a.md\nindex 1..2 100644\n--- a/a.md\n+++ b/a.md\n@@ -1,2 +1,2 @@ intro\n keep\n-old line\n+new line\n'
  for (const expanded of [false, true]) {
    const ui = await $.ui.mount(toolText('hl-diff', 'Bash', { stdout, stderr: '' }, expanded))
    expect(await ui.find({ type: 'Text', text: /^a\.md \+1 −1$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^-old line$/ })).toBeUndefined()
    const lit = (await ui.findAll({ type: 'Text' })).filter(n => n.props.backgroundColor !== undefined && /^(old|new)$/.test(n.text)).map(n => n.text)
    expect(lit).toEqual(['old', 'new'])
    await ui.unmount()
  }
})

test('highlightOutput draws git diff output as diff cards in a verbose group too', { options: { highlightOutput: true, theme: 'tokyo-night' } }, async ($, on) => {
  engineStandIn(on)
  const stdout = 'diff --git a/a.md b/a.md\n--- a/a.md\n+++ b/a.md\n@@ -1,2 +1,2 @@\n keep\n-old line\n+new line\n'
  const ui = await expandAnsi($, 'hl-group', stdout)
  expect(await ui.find({ type: 'Text', text: /^a\.md \+1 −1$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^-old line$/ })).toBeUndefined()
  const lit = (await ui.findAll({ type: 'Text' })).filter(n => n.props.backgroundColor !== undefined && /^(old|new)$/.test(n.text)).map(n => n.text)
  expect(lit).toEqual(['old', 'new'])
  await ui.unmount()
})

const treeNodes = (n: unknown): number =>
  n == null || n === false ? 0 : Array.isArray(n) ? n.reduce((a: number, c) => a + treeNodes(c), 0) : typeof n !== 'object' ? 1 : 1 + treeNodes((n as { children?: unknown }).children)

test('git diff output of 1500 files draws its first cards under the node limit and counts the rest', { options: { highlightOutput: true, theme: 'tokyo-night' } }, async ($, on) => {
  engineStandIn(on)
  const stdout = `${Array.from({ length: 1500 }, (_, i) => `diff --git a/p${i}.ts b/p${i}.ts\n--- a/p${i}.ts\n+++ b/p${i}.ts\n@@ -1 +1 @@\n-const a = 1\n+const a = 2`).join('\n')}\n`
  const ui = await $.ui.mount(toolText('hl-many', 'Bash', { stdout, stderr: '' }, true))
  expect(treeNodes(await ui.drawn())).toBeLessThan(13000)
  const more = await ui.find({ type: 'Text', text: /^… \+\d+ more files$/ })
  expect(more).toBeDefined()
  const shown = (await ui.findAll({ type: 'Text', text: /^p\d+\.ts \+1 −1$/ })).length
  expect(shown + Number(/\d+/.exec(more!.text)![0])).toBe(1500)
  await ui.unmount()
})

test('highlightOutput keeps the commit header of git show above its diff cards', { options: { highlightOutput: true, theme: 'tokyo-night' } }, async ($, on) => {
  engineStandIn(on)
  const stdout = 'commit 4c73426\nAuthor: Someone <a@b.c>\n\n    Pin installs\n\ndiff --git a/x.ts b/x.ts\n--- a/x.ts\n+++ b/x.ts\n@@ -3 +3 @@\n-const a = 1\n+const a = 2\n'
  const ui = await $.ui.mount(toolText('hl-show', 'Bash', { stdout, stderr: '' }, true))
  expect(await ui.find({ type: 'Text', text: /^commit 4c73426$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^x\.ts \+1 −1$/ })).toBeDefined()
  await ui.unmount()
})

test('a long commit header of git show folds to six lines and opens in full with ctrl+o', { options: { highlightOutput: true, theme: 'tokyo-night' } }, async ($, on) => {
  engineStandIn(on)
  const stdout = 'commit 4c73426\nAuthor: Someone <a@b.c>\nDate:   Mon Jan 5\n\n    Pin installs\n\n    First reason\n    Second reason\n    Third reason\n\ndiff --git a/x.ts b/x.ts\n--- a/x.ts\n+++ b/x.ts\n@@ -3 +3 @@\n-const a = 1\n+const a = 2\n'
  const folded = await $.ui.mount(toolText('hl-show-fold', 'Bash', { stdout, stderr: '' }))
  expect(await folded.find({ type: 'Text', text: /^… \+4 lines \(ctrl\+o to expand\)$/ })).toBeDefined()
  expect(await folded.find({ type: 'Text', text: /Third reason/ })).toBeUndefined()
  expect(await folded.find({ type: 'Text', text: /^x\.ts \+1 −1$/ })).toBeDefined()
  await folded.unmount()
  const open = await $.ui.mount(toolText('hl-show-open', 'Bash', { stdout, stderr: '' }, true))
  expect(await open.find({ type: 'Text', text: /Third reason/ })).toBeDefined()
  expect(await open.find({ type: 'Text', text: /^… \+\d+ lines/ })).toBeUndefined()
  expect(await open.find({ type: 'Text', text: /^x\.ts \+1 −1$/ })).toBeDefined()
  await open.unmount()
})

test('a diff the cards cannot read keeps the line colors of highlightOutput', { options: { highlightOutput: true, theme: 'tokyo-night' } }, async ($, on) => {
  engineStandIn(on)
  const theme = PRESETS['tokyo-night']
  const stdout = 'diff --git a/a.md b/a.md\n--- a/a.md\n+++ b/a.md\n@@ -1 +1 @@\n-old line\n+new line\ncommit 1234567\nAuthor: Someone\n'
  const ui = await $.ui.mount(toolText('hl-log', 'Bash', { stdout, stderr: '' }, true))
  expect(await tokenColor(ui, /^\+new line$/)).toBe(theme.diffAdded)
  expect(await tokenColor(ui, /^-old line$/)).toBe(theme.diffRemoved)
  await ui.unmount()
})

test('diffOutput reads new, removed, renamed and plain unified diff files, and refuses what it cannot place', () => {
  const made = diffOutput('diff --git a/n.ts b/n.ts\nnew file mode 100644\nindex 0..1\n--- /dev/null\n+++ b/n.ts\n@@ -0,0 +1,2 @@\n+a\n+b\n')
  expect(made?.edits.files).toEqual([{ kind: 'created', path: 'n.ts', lines: ['a', 'b'] }])
  const gone = diffOutput('diff --git a/o.ts b/o.ts\ndeleted file mode 100644\n--- a/o.ts\n+++ /dev/null\n@@ -1 +0,0 @@\n-x\n')
  expect(gone?.edits.files).toEqual([{ kind: 'deleted', path: 'o.ts', lines: ['x'] }])
  const moved = diffOutput('diff --git a/p.ts b/q.ts\nsimilarity index 100%\nrename from p.ts\nrename to q.ts\n')
  expect(moved?.edits.files).toEqual([{ kind: 'renamed', path: 'p.ts', to: 'q.ts' }])
  const plain = diffOutput('--- old.txt\t2026-01-01\n+++ new.txt\t2026-01-02\n@@ -1,2 +1,2 @@\n same\n-was\n+is\n')
  expect(plain?.edits.files.map(f => [f.kind, f.path])).toEqual([['modified', 'new.txt']])
  expect(diffOutput('just some text\nno diff here')).toBeUndefined()
  expect(diffOutput('diff --git a/a b/a\nBinary files a/a and b/a differ\n')).toBeUndefined()
  expect(diffOutput('--- a/x\n+++ b/x\n@@ -1,3 +1,3 @@\n-cut short\n')).toBeUndefined()
})

test('diffOutput keeps the last blank row and end spaces of a hunk, and refuses a mode change or a rename with edits', () => {
  const blank = diffOutput('--- a/x\n+++ b/x\n@@ -1,2 +1,2 @@\n-was  \n+is  \n \n')
  expect(blank?.edits.files).toEqual([{ kind: 'modified', path: 'x', rows: [{ mark: '-', num: 1, text: 'was  ', hunk: 0 }, { mark: '+', num: 1, text: 'is  ', hunk: 0 }, { mark: ' ', num: 2, text: '', hunk: 0 }] }])
  const ends = diffOutput('--- a/x\n+++ b/x\n@@ -1 +1 @@\n-was\n+is  \n')
  expect(ends?.edits.files[0]).toMatchObject({ rows: [{ text: 'was' }, { text: 'is  ' }] })
  expect(diffOutput('diff --git a/run.sh b/run.sh\nold mode 100644\nnew mode 100755\nindex 1..2\n--- a/run.sh\n+++ b/run.sh\n@@ -1 +1 @@\n-a\n+b\n')).toBeUndefined()
  expect(diffOutput('diff --git a/p.ts b/q.ts\nsimilarity index 90%\nrename from p.ts\nrename to q.ts\nindex 1..2\n--- a/p.ts\n+++ b/q.ts\n@@ -1 +1 @@\n-a\n+b\n')).toBeUndefined()
})

test('diffOutput reads paths with spaces and decoded quoted names, keeps real a/ directories, and refuses copy or non-plain modes', () => {
  const spaced = diffOutput('diff --git a/my file.txt b/my file.txt\nindex 1..2 100644\n--- a/my file.txt\t\n+++ b/my file.txt\t\n@@ -1 +1 @@\n-one\n+two\n')
  expect(spaced?.head).toEqual([])
  expect(spaced?.edits.files.map(f => f.path)).toEqual(['my file.txt'])
  const multiSpaced = diffOutput('diff --git a/my file.txt b/my file.txt\n--- a/my file.txt\t\n+++ b/my file.txt\t\n@@ -1 +1 @@\n-a\n+b\ndiff --git a/other dir/two words.ts b/other dir/two words.ts\n--- a/other dir/two words.ts\t\n+++ b/other dir/two words.ts\t\n@@ -1 +1 @@\n-c\n+d\n')
  expect(multiSpaced?.edits.files.map(f => f.path)).toEqual(['my file.txt', 'other dir/two words.ts'])
  const quoted = diffOutput('diff --git "a/na\\303\\257ve.txt" "b/na\\303\\257ve.txt"\n--- "a/na\\303\\257ve.txt"\t\n+++ "b/na\\303\\257ve.txt"\t\n@@ -1 +1 @@\n-old\n+new\n')
  expect(quoted?.edits.files.map(f => f.path)).toEqual(['naïve.txt'])
  const cjk = diffOutput('diff --git "a/\\346\\274\\242 100%.ts" "b/\\346\\274\\242 100%.ts"\n--- "a/\\346\\274\\242 100%.ts"\n+++ "b/\\346\\274\\242 100%.ts"\n@@ -1 +1 @@\n-1\n+2\n')
  expect(cjk?.edits.files.map(f => f.path)).toEqual(['漢 100%.ts'])
  expect(diffOutput('diff --git "a/bad\\tname.txt" "b/bad\\tname.txt"\n--- "a/bad\\tname.txt"\n+++ "b/bad\\tname.txt"\n@@ -1 +1 @@\n-a\n+b\n')).toBeUndefined()
  expect(diffOutput('diff --git a/src.txt b/copy.txt\nsimilarity index 80%\ncopy from src.txt\ncopy to copy.txt\n--- a/src.txt\n+++ b/copy.txt\n@@ -1 +1 @@\n-a\n+b\n')).toBeUndefined()
  const noPrefix = diffOutput('diff --git a/config.ts a/config.ts\nindex 1..2 100644\n--- a/config.ts\n+++ a/config.ts\n@@ -1 +1 @@\n-1\n+2\n')
  expect(noPrefix?.edits.files.map(f => f.path)).toEqual(['a/config.ts'])
  const realDir = diffOutput('diff --git a/a/config.ts b/a/config.ts\n--- a/a/config.ts\n+++ b/a/config.ts\n@@ -1 +1 @@\n-1\n+2\n')
  expect(realDir?.edits.files.map(f => f.path)).toEqual(['a/config.ts'])
  expect(diffOutput('diff --git a/n.txt b/n.txt\nnew file mode 100644\n--- /dev/null\n+++ b/n.txt\n@@ -0,0 +1 @@\n+payload\n\\ No newline at end of file\n')).toBeUndefined()
  expect(diffOutput('diff --git a/o.txt b/o.txt\ndeleted file mode 100644\n--- a/o.txt\n+++ /dev/null\n@@ -1 +0,0 @@\n-payload\n\\ No newline at end of file\n')).toBeUndefined()
  expect(diffOutput('diff --git a/run.sh b/run.sh\nnew file mode 100755\n--- /dev/null\n+++ b/run.sh\n@@ -0,0 +1 @@\n+#!/bin/sh\n')).toBeUndefined()
  expect(diffOutput('diff --git a/sym b/sym\nnew file mode 120000\n--- /dev/null\n+++ b/sym\n@@ -0,0 +1 @@\n+target\n')).toBeUndefined()
  const showCtrl = diffOutput('commit 123\x07\n\ndiff --git a/a.ts b/a.ts\n--- a/a.ts\n+++ b/a.ts\n@@ -1 +1 @@\n-a\n+b\n')
  expect(showCtrl?.head).toEqual(['commit 123', ''])
})

test('a grouped Bash call with string diff output falls back without losing its command', { options: { highlightOutput: true } }, async ($, on) => {
  engineStandIn(on)
  const call = { ...ansiShell('hl-str', ''), output: 'diff --git a/a.md b/a.md\n--- a/a.md\n+++ b/a.md\n@@ -1 +1 @@\n-old\n+new\n' }
  const group = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'ToolGroup', props: { calls: [call], isActive: false, isExpanded: true } })
  await group.unmount()
  const grouped = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'ToolUse', props: call })
  expect(await grouped.find({ type: 'Text', text: /^engine$/ })).toBeDefined()
  expect(await grouped.find({ type: 'Text', text: /^a\.md \+1 −1$/ })).toBeUndefined()
  await grouped.unmount()
})

test('outside-workspace diff paths do not link in Bash diff cards while repo-relative paths still link', { options: { highlightOutput: true } }, async ($, on) => {
  engineStandIn(on)
  filesAt(on, '2.1.289')
  if (!(await linksHttp($.ui.mount(mount('[/x.md](file:///x.md)'))))) return
  const diff = [
    'diff --git a/src/in.ts b/src/in.ts\n--- a/src/in.ts\n+++ b/src/in.ts\n@@ -1 +1 @@\n-1\n+2',
    'diff --git ../outside.ts ../outside.ts\n--- ../outside.ts\n+++ ../outside.ts\n@@ -1 +1 @@\n-1\n+2',
    'diff --git /etc/hosts /etc/hosts\n--- /etc/hosts\n+++ /etc/hosts\n@@ -1 +1 @@\n-1\n+2',
    'diff --git //host/share/a.ts //host/share/a.ts\n--- //host/share/a.ts\n+++ //host/share/a.ts\n@@ -1 +1 @@\n-1\n+2',
  ].join('\n')
  const ui = await $.ui.mount(toolText('hl-links', 'Bash', { stdout: diff, stderr: '' }, true))
  expect((await ui.findAll({ type: 'Link' })).map(l => l.props.href)).toEqual(['file:///work/app/src/in.ts'])
  await ui.unmount()
})

test('highlightOutput marks the size and saved path of a result too large to show and dims the notes for Claude', { options: { highlightOutput: true, theme: 'tokyo-night' } }, async ($, on) => {
  engineStandIn(on)
  const theme = PRESETS['tokyo-night']
  const output = 'Error: result (2,877,864 characters) exceeds maximum allowed tokens. Output has been saved to /tmp/out/plane.txt.\nFormat: JSON with schema: {result: {}}\n- For targeted queries: use jq on the file directly.'
  const ui = await $.ui.mount(toolText('hl-over', 'mcp__plane__workitem', output, true))
  expect(await ui.find({ type: 'Text', text: /^engine$/ })).toBeUndefined()
  expect(await tokenColor(ui, /^2,877,864$/)).toBe(theme.number)
  expect(await tokenColor(ui, /^\/tmp\/out\/plane\.txt$/)).toBe(theme.path)
  expect((await ui.find({ type: 'Text', text: /^- For targeted queries/ }))?.props.dimColor).toBe(true)
  await ui.unmount()
})

test('highlightOutput colors JSON lines in shell output and keeps the lines around them', { options: { highlightOutput: true } }, async ($, on) => {
  engineStandIn(on)
  const ui = await $.ui.mount(toolText('hl-jsonl', 'Bash', { stdout: '== platform\n{"p":"package.json"}\n', stderr: '' }))
  expect(await ui.find({ type: 'Box', text: /^ {2}⎿ {2}== platform$/ })).toBeDefined()
  expect(await tokenColor(ui, /^"p"$/)).toBeDefined()
  await ui.unmount()
})

test('highlightOutput hands plain text, colored output and a failure to the engine', { options: { highlightOutput: true } }, async ($, on) => {
  engineStandIn(on)
  for (const [tool, output] of [['mcp__x__y', 'Navigated to https://example.com'], ['Bash', { stdout: '\x1b[32mok\x1b[0m\n', stderr: '' }], ['Bash', { stdout: '{"a":1}', stderr: 'warning' }]] as const) {
    const ui = await $.ui.mount(toolText('hl-plain', tool, output))
    expect(await ui.find({ type: 'Text', text: /^engine$/ })).toBeDefined()
    await ui.unmount()
  }
})

test('tool output stays with the engine while highlightOutput is off', async ($, on) => {
  engineStandIn(on)
  const ui = await $.ui.mount(toolText('hl-off', 'mcp__plane__workitem', '{"status":"ok"}'))
  expect(await ui.find({ type: 'Text', text: /^engine$/ })).toBeDefined()
  await ui.unmount()
})

test('an expanded shell call colors and pretty-prints JSON output under highlightOutput', { options: { highlightOutput: true } }, async ($, on) => {
  engineStandIn(on)
  const ui = await expandAnsi($, 'hl-box', '{"title":"Highlight","default":false}\n')
  expect(await tokenColor(ui, /^"title"$/)).toBeDefined()
  expect(await ui.find({ type: 'Box', text: /"default": false$/ })).toBeDefined()
  await ui.unmount()
})

test('an MCP call drawn inside an expanded group colors its output under highlightOutput', { options: { highlightOutput: true } }, async ($, on) => {
  engineStandIn(on)
  const call = { tool_use_id: 'hl-mcp-group', tool: 'mcp__coolify__get_infrastructure_overview', input: {}, isRunning: false, isErrored: false, isInterrupted: false }
  const group = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'ToolGroup', props: { calls: [call], isActive: false, isExpanded: true } })
  await group.unmount()
  const ui = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'ToolUse', props: { ...call, output: [{ type: 'text', text: '{"data":{"coolify_version":"4.7.9"}}' }] } as never })
  expect(await ui.find({ type: 'Text', text: /^engine$/ })).toBeUndefined()
  expect(await tokenColor(ui, /^"coolify_version"$/)).toBeDefined()
  expect(await ui.find({ type: 'Box', text: /"coolify_version": "4\.7\.9"/ })).toBeDefined()
  await ui.unmount()
})

test('an MCP row names a server whose name has underscores and shows the call arguments', async ($, on) => {
  engineStandIn(on)
  const props = { tool_use_id: 'mcp-name', tool: 'mcp__plugin_resorsi-tickets_plane__workitem', input: { action: 'list', per_page: 20, filters: { a: 1 } }, isRunning: false, isErrored: false, isInterrupted: false }
  const ui = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'ToolUse', props: props as never })
  expect(await ui.find({ type: 'Text', text: /^plugin_resorsi-tickets_plane workitem$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^\(action: "list", per_page: 20\)$/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /mcp__/ })).toBeUndefined()
  await ui.unmount()
})

test('an expanded shell call keeps JSON compact when pretty-printing it would outgrow the rows it can show', { options: { highlightOutput: true } }, async ($, on) => {
  engineStandIn(on)
  const json = JSON.stringify({ results: Array.from({ length: 40 }, (_, i) => ({ id: i, name: `Item ${i}` })) })
  const ui = await expandAnsi($, 'hl-rows', `${json}\n`)
  expect(await tokenColor(ui, /^"results"$/)).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /\+\d+ lines/ })).toBeUndefined()
  await ui.unmount()
})

test('a quiet shell result colors JSON output under highlightOutput', { options: { toolOutput: 'quiet', highlightOutput: true } }, async ($, on) => {
  engineStandIn(on)
  const ui = await $.ui.mount(toolText('hl-quiet', 'Bash', { stdout: '{"first":"2026-11-25"}\n', stderr: '' }))
  expect(await tokenColor(ui, /^"first"$/)).toBeDefined()
  await ui.unmount()
})

test('highlightOutput pretty-prints only JSON it can redraw without changing a value', { options: { highlightOutput: true } }, async ($, on) => {
  engineStandIn(on)
  const ui = await $.ui.mount(toolText('hl-exact', 'mcp__x__y', '{"id":9007199254740993,"n":1.0}', true))
  expect(await ui.find({ type: 'Box', text: /^ {2}⎿ {2}\{"id":9007199254740993,"n":1\.0\}$/ })).toBeDefined()
  await ui.unmount()
})

test('highlightOutput drops terminal control sequences from the lines it tints', { options: { highlightOutput: true } }, async ($, on) => {
  engineStandIn(on)
  const ui = await $.ui.mount(toolText('hl-osc', 'Bash', { stdout: '{"a":1}\n\x1b]52;c;aGk=\x07plain\n', stderr: '' }, true))
  expect(await tokenColor(ui, /^"a"$/)).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /\x1b|\x07/ })).toBeUndefined()
  await ui.unmount()
})

test('a quiet MCP row with no target shows its simple arguments', { options: { toolOutput: 'quiet' } }, async ($, on) => {
  engineStandIn(on)
  const props = { tool_use_id: 'mcp-quiet', tool: 'mcp__plane__workitem', input: { action: 'list' }, isRunning: false, isErrored: false, isInterrupted: false }
  const ui = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'ToolUse', props: props as never })
  expect(await ui.find({ type: 'Text', text: /plane workitem \(action: "list"\)/ })).toBeDefined()
  await ui.unmount()
})

test('a quiet shell result keeps the colors the command printed', { options: { toolOutput: 'quiet' } }, async ($, on) => {
  engineStandIn(on)
  const ui = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'ToolResult', props: { tool_use_id: 'ansi-q', tool: 'Bash', output: { stdout: '\x1b[32mok\x1b[0m done\n', stderr: '' }, isErrored: false } })
  expect((await ui.find({ type: 'Text', text: /^ok$/ }))?.props.color).toBe('green')
  expect(await ui.find({ type: 'Box', text: /^ {2}⎿ {2}ok done$/ })).toBeDefined()
  await ui.unmount()
})

test('a fenced diff block draws added and removed lines in the theme diff colors', { options: { theme: 'nord' } }, async $ => {
  const t = PRESETS.nord
  const ui = await $.ui.mount(mount('```diff\n const a = 1\n-const b = 2\n+const b = 3\n```'))
  const inked = async (color?: string) => (await ui.findAll({ type: 'Text' })).filter(n => n.props.color === color).map(drawn).join('|')
  expect(await inked(t.diffAdded)).toContain('const b = 3')
  expect(await inked(t.diffRemoved)).toContain('const b = 2')
  expect(await inked(t.diffAdded)).not.toContain('const a = 1')
  await ui.unmount()
})

test('a fenced diff block in a theme with no diff colors keeps the number and flag colors', { options: { theme: 'mono', numberColor: '#00aa00', codeFlagColor: '#aa0000' } }, async $ => {
  const ui = await $.ui.mount(mount('```diff\n-const b = 2\n+const b = 3\n```'))
  const inked = async (color: string) => (await ui.findAll({ type: 'Text' })).filter(n => n.props.color === color).map(drawn).join('|')
  expect(await inked('#00aa00')).toContain('const b = 3')
  expect(await inked('#aa0000')).toContain('const b = 2')
  await ui.unmount()
})

test('/prismantis setup saves to the /config row the engine names for this plugin', async ($, on) => {
  const writes: string[] = []
  on('config.list', () => ({ value: [{ key: 'prismantis@prismantis.tableLayout', label: 'Table layout', kind: 'choice' as const, value: 'classic', options: ['classic', 'auto'], provider: { plugin: 'prismantis@prismantis', tier: 'user' as const }, isLocked: false }] }))
  on('config.set', (_, e) => {
    writes.push(e.key)
    return { value: e.value }
  })
  const result = await $.command.run({ command: 'prismantis', args: 'setup table-layout auto', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } })
  expect(writes).toEqual(['prismantis@prismantis.tableLayout'])
  expect(result.text?.split('\n')[0]).toBe('Table layout set to auto.')
})
