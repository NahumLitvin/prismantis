import { expect, test } from 'claude-code/testing'

import { contrast } from '../hooks/render'
import { flowPath } from '../hooks/flow'
import { PRESET_NAMES } from '../hooks/presets'

const STEPS = `flowchart TD
  subgraph A[Checks only]
    S1[1. AWS sign-in lasts 9h] --> S2[2. Read the files]
    S2 --> S3["3. Rehearse<br/>nothing changes"]
  end
  subgraph B[Node image, ew1 not touched]
    S4[4. Apply the image PR] -->|when green| S5[5. Build the image]
  end
  S3 --> S4
  S5 -.-> N[Next: recheck]`

const steps = (source: string) => flowPath(source)?.panels.map(p => [p.title, ...p.steps.map(s => [s.number, s.text, s.detail].filter(Boolean).join('|'))])

const reply = (source: string, surface: 'terminal' | 'desktop' | 'vscode' | 'mobile' = 'desktop', open = false) => ({
  plugin: 'prismantis',
  surface,
  component: 'AssistantMessage' as const,
  props: { text: `\`\`\`mermaid\n${source}${open ? '' : '\n```'}`, isFirstOfReply: true },
  viewport: { columns: 100, rows: 60 },
})

test('a straight flow reads as panels of steps in the order of its arrows', async () => {
  expect(steps(STEPS)).toEqual([
    ['Checks only', '1|AWS sign-in lasts 9h', '2|Read the files', '3|Rehearse|nothing changes'],
    ['Node image, ew1 not touched', '4|Apply the image PR', '5|Build the image'],
    [undefined, 'Next: recheck'],
  ])
  const path = flowPath(STEPS)!
  expect(path.links).toEqual([{ label: '', dotted: false }, { label: '', dotted: true }])
  expect(path.panels[1]!.links).toEqual([{ label: 'when green', dotted: false }])
})

test('flows written other ways read the same', async () => {
  expect(steps('graph LR\nA --> B --> C')).toEqual([[undefined, 'A', 'B', 'C']])
  expect(steps('flowchart TD\nB[Two] --> C[Three]\nA[One] --> B')).toEqual([[undefined, 'One', 'Two', 'Three']])
  expect(steps('flowchart TD;\n%% note\nA([Start]) -- go --> B{Is it?};\nB ==> C[("Store")]:::hot\nclassDef hot fill:#f00')).toEqual([[undefined, 'Start', 'Is it?', 'Store']])
  expect(steps('flowchart TD\nsubgraph First part\na1-->a2\nend\nsubgraph two ["Second"]\nb1\nend\nsubgraph three\nc1\nend\nFirst --> x')).toBeUndefined()
  expect(steps('flowchart TD\nsubgraph one [First]\na1-->a2\nend\nsubgraph two["Second"]\nb1\nend\none --> two')).toEqual([['First', 'a1', 'a2'], ['Second', 'b1']])
  expect(steps('flowchart TD\n시작[열기] --> 끝[닫기] --> 다음')).toEqual([[undefined, '열기', '닫기', '다음']])
  expect(flowPath('flowchart TD\nA -->|"yes"| B -. later .-> C')!.panels[0]!.links).toEqual([{ label: 'yes', dotted: false }, { label: 'later', dotted: true }])
})

for (const [why, source] of Object.entries({
  'a branch': 'flowchart TD\nA --> B\nA --> C\nC --> D',
  'a join': 'flowchart TD\nA --> C\nB --> C',
  'a loop': 'flowchart TD\nA --> B --> C --> A',
  'a loop beside a chain': 'flowchart TD\nA --> B\nC --> D --> C',
  'a step with no arrow': 'flowchart TD\nA --> B --> C\nD[Alone]',
  'two steps': 'flowchart TD\nA --> B',
  'a repeated arrow': 'flowchart TD\nA --> B\nA --> B\nB --> C',
  'an ampersand': 'flowchart TD\nA --> B & C',
  'a group inside a group': 'flowchart TD\nsubgraph X\nsubgraph Y\nA --> B\nend\nend\nB --> C',
  'a group entered twice': 'flowchart TD\nsubgraph X\nA\nC\nend\nA --> B --> C',
  'an empty group': 'flowchart TD\nsubgraph X\nend\nA --> B --> C',
  'a line with no head': 'flowchart TD\nA --- B --> C',
  'a two way arrow': 'flowchart TD\nA <--> B --> C',
  'a cross head': 'flowchart TD\nA --x B --> C',
  'a click line': 'flowchart TD\nA --> B --> C\nclick A "https://example.com"',
  'a slanted shape': 'flowchart TD\nA[/In/] --> B --> C',
  'a labelled line with no head': 'flowchart TD\nA --> B -- on fail --- C --> D',
  'a labelled thick line with no head': 'flowchart TD\nA == x === B == y ==> C --> D',
  'a labelled dotted line with no head': 'flowchart TD\nA -. x .- B -. y .-> C --> D',
  'a labelled cross head': 'flowchart TD\nA -- x --x B -- y --> C --> D',
  'a step after a class line': 'flowchart TD\nA --> B --> C\nclass A hot; C --> D',
  'an open group': 'flowchart TD\nsubgraph X\nA --> B --> C',
  'another diagram': 'sequenceDiagram\nA->>B: hi',
})) test(`a flowchart with ${why} is no straight flow`, async () => {
  expect(flowPath(source)).toBeNull()
})

test('only a number with a full stop is a step number, and backticks go only inside quotes', async () => {
  expect(steps('flowchart TD\nA[404: not found] --> B["2) go"] --> C[`npm ci`] --> D["`text`"] --> E[12. Stop]')).toEqual([[undefined, '404: not found', '2) go', '`npm ci`', 'text', '12|Stop']])
})

test('a long run of one character reads in linear-ish time', async () => {
  const start = performance.now()
  for (const run of ['-', ' ', '-. ', '[', '"', 'a-', '==']) expect(flowPath(`flowchart TD\nA ${run.repeat(8000 / run.length)}`)).toBeNull()
  expect(performance.now() - start).toBeLessThan(1500)
})

for (const flowStyle of ['cards', 'outline'] as const) test(`flowStyle ${flowStyle} draws a straight flow as panels on desktop`, { options: { flowStyle } }, async $ => {
  const ui = await $.ui.mount(reply(STEPS))
  const panels = (await ui.findAll({ type: 'Box' })).filter(b => b.props.borderStyle === 'round' && b.props.paddingX === 1 && b.props.borderColor !== 'claude')
  expect(panels).toHaveLength(2)
  expect(panels.map(p => p.props.backgroundColor !== undefined)).toEqual(flowStyle === 'cards' ? [true, true] : [false, false])
  expect(new Set(panels.map(p => p.props.borderColor)).size).toBe(2)
  expect((await ui.find({ type: 'Text', text: /^Checks only$/ }))?.props.bold).toBe(true)
  for (const text of [/^Read the files$/, /^Rehearse nothing changes$/, /^↓ when green$/, /^⇣$/, /^Next: recheck$/]) expect(await ui.find({ type: 'Text', text })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /┌/ })).toBeUndefined()
  expect(await ui.find({ type: 'Button', text: '⧉ source' })).toBeTruthy()
  expect(await ui.find({ type: 'Button', text: '⧉ art' })).toBeTruthy()
  await ui.unmount()
})

for (const [name, flowStyle, surface, source, open] of [
  ['the default', undefined, 'desktop', STEPS, false],
  ['a terminal', 'cards', 'terminal', STEPS, false],
  ['a branch', 'cards', 'desktop', 'flowchart TD\nA[One] --> B[Two]\nA --> C[Three]', false],
  ['a flow still being written', 'cards', 'desktop', STEPS, true],
] as const) test(`${name} keeps the boxes`, { options: flowStyle ? { flowStyle } : {} }, async $ => {
  const ui = await $.ui.mount(reply(source, surface, open))
  expect(await ui.find({ type: 'Text', text: /[┌╭]/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^Checks only$/ })).toBeUndefined()
  await ui.unmount()
})

test('a flow too wide for boxes still draws as cards', { options: { flowStyle: 'cards' } }, async $ => {
  const long = (n: number) => `S${n}[${`step ${n} `.repeat(20).trim()}]`
  const ui = await $.ui.mount(reply(`flowchart TD\n${long(1)} --> ${long(2)} --> ${long(3)}`))
  expect(await ui.find({ type: 'Text', text: /too wide/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^step 2 step 2/ })).toBeTruthy()
  await ui.unmount()
})

test('entities and tags in a step read as text', { options: { flowStyle: 'cards' } }, async $ => {
  const ui = await $.ui.mount(reply('flowchart TD\nA["a &lt;b&gt; #35;1"] --> B["<b>bold</b> x"] --> C["f#40;x#41;"]'))
  for (const text of [/^a <b> #1$/, /^bold x$/, /^f\(x\)$/]) expect(await ui.find({ type: 'Text', text })).toBeTruthy()
  await ui.unmount()
})

for (const flowStyle of ['cards', 'outline'] as const) for (const theme of PRESET_NAMES) test(`${flowStyle} stay readable in ${theme}`, { options: { theme, flowStyle } }, async $ => {
  const ui = await $.ui.mount(reply(STEPS.replace('S3 --> S4', 'S3 -->|then| S4')))
  const boxes = await ui.findAll({ type: 'Box' })
  const hex = (color: unknown) => (/^#[0-9a-f]{6}$/i.test(String(color)) ? [String(color)] : [])
  const [ground] = boxes.flatMap(b => hex(b.props.backgroundColor))
  const fill = boxes.filter(b => b.props.paddingY === 0.3 && b.props.paddingX === 1).flatMap(b => hex(b.props.backgroundColor))[0] ?? ground
  const ratios = async (texts: RegExp[], on: string | undefined) => {
    const inks = (await Promise.all(texts.map(text => ui.find({ type: 'Text', text })))).flatMap(t => hex(t?.props.color))
    return on ? inks.map(ink => contrast(ink, on)) : []
  }
  const all = [...(await ratios([/^Checks only$/, /^Read the files$/, /^1$/, /^ nothing changes$/], fill)), ...(await ratios([/^↓ then$/, /^Next: recheck$/], ground))]
  expect(all.length).toBe(theme === 'mono' ? 0 : 6)
  expect(Math.min(9, ...all)).toBeGreaterThanOrEqual(4.5)
  await ui.unmount()
})

for (const linkColor of ['blue', 'rgb(30,30,60)', 'ansi256(114)', '#abc']) test(`every card has a tint with linkColor ${linkColor}`, { options: { linkColor, flowStyle: 'cards' } }, async $ => {
  const ui = await $.ui.mount(reply(STEPS))
  const panels = (await ui.findAll({ type: 'Box' })).filter(b => b.props.paddingY === 0.3 && b.props.paddingX === 1)
  expect(panels.map(p => /^#[0-9a-f]{6}$/i.test(String(p.props.backgroundColor)))).toEqual([true, true])
  await ui.unmount()
})

test('a Hebrew flow puts its numbers and titles on the right, and one Hebrew step in an English flow does not', { options: { flowStyle: 'cards' } }, async $ => {
  const rows = async (source: string) => {
    const ui = await $.ui.mount(reply(source))
    const flipped = (await ui.findAll({ type: 'Box' })).filter(b => b.props.flexDirection === 'row-reverse').length
    await ui.unmount()
    return flipped
  }
  expect(await rows('flowchart TD\nsubgraph בדיקות\nA[1. פתיחה] --> B[2. קריאה]\nend\nB --> C[סיום]')).toBe(3)
  expect(await rows('flowchart TD\nA[1. Open] --> B[2. קריאה] --> C[3. Save]')).toBe(0)
})
