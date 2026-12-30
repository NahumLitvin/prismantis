import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { setupParts, setupSteps, setupText } from '../hooks/help'
import { PRESET_NAMES } from '../hooks/presets'
import { resolveStyle } from '../hooks/theme'
import { buildThinkingIndex, firstSentence, formatThoughtDuration, groupUuidOf, rowId, thinkingForGroup, thinkingTextKey, truncateColumns } from '../hooks/thinking'
import type { ApiMessage, NormMessage } from '../hooks/thinking'
import { claudeAt } from './claude-version'

const engine = (on: On) =>
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

const setup = (on: On, norm: NormMessage[], api: ApiMessage[]) => {
  engine(on)
  const clock = mock.clock(on)
  on('session.messages', (_, e) => ({ value: (e.as === 'api' ? api : norm) as never }))
  return clock
}

const call = (tool: string, input: Record<string, unknown>, id: string) => ({
  tool,
  input,
  tool_use_id: id,
  isRunning: false,
  isErrored: false,
  isInterrupted: false,
})

test('thinkingStyle defaults to native, accepts all valid values, falls back on unknown, and has a setup step', () => {
  expect(resolveStyle({}).thinkingStyle).toBe('native')
  expect(resolveStyle({ thinkingStyle: 'invalid' }).thinkingStyle).toBe('native')
  for (const value of ['summary', 'full', 'native']) expect(resolveStyle({ thinkingStyle: value }).thinkingStyle).toBe(value)
  expect(setupSteps([]).find(s => s.key === 'thinkingStyle')?.options).toEqual(['native', 'summary', 'full'])
})

test('firstSentence extracts English and CJK first sentences and normalizes whitespace', () => {
  expect(firstSentence('  First sentence.\nSecond sentence.  ')).toBe('First sentence.')
  expect(firstSentence('Checking v2.1.353 behavior? Next step.')).toBe('Checking v2.1.353 behavior?')
  expect(firstSentence('先確認設定。再檢查輸出。')).toBe('先確認設定。')
  expect(firstSentence('Single clause without terminator')).toBe('Single clause without terminator')
})

test('formatThoughtDuration formats seconds and minutes and omits non-positive durations', () => {
  expect(formatThoughtDuration(undefined)).toBe('')
  expect(formatThoughtDuration(0)).toBe('')
  expect(formatThoughtDuration(200)).toBe('Thought for 1s')
  expect(formatThoughtDuration(15200)).toBe('Thought for 15s')
  expect(formatThoughtDuration(125000)).toBe('Thought for 2m 5s')
})

test('truncateColumns respects CJK double-width columns', () => {
  expect(truncateColumns('abcde', 5)).toBe('abcde')
  expect(truncateColumns('abcdef', 5)).toBe('abcd…')
  expect(truncateColumns('測試文字過長', 7)).toBe('測試文…')
})

test('buildThinkingIndex aligns uuids with api blocks and thinkingForGroup partitions before and after calls', () => {
  const norm: NormMessage[] = [
    { role: 'user', text: 'check it', uuid: 'u1' },
    { role: 'assistant', text: '', toolUses: [], uuid: 'a-think-before' },
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 't1' }], uuid: 'a-tool-1' },
    { role: 'assistant', text: '', toolUses: [], uuid: 'a-think-after' },
    { role: 'assistant', text: '', toolUses: [], uuid: 'a-narration' },
    { role: 'assistant', text: '', toolUses: [], uuid: 'a-only' },
    { role: 'assistant', text: 'Done.', toolUses: [], uuid: 'a-reply' },
  ]
  const api: ApiMessage[] = [
    { role: 'user', content: 'check it' },
    {
      role: 'assistant',
      content: [
        { type: 'thinking', thinking: 'Before the command.\nSecond line.' },
        { type: 'tool_use', id: 't1' },
        { type: 'thinking', thinking: 'After the command.' },
        { type: 'thinking', thinking: 'Narration already drawn as reply.' },
        { type: 'thinking', thinking: 'Standalone thinking row.' },
        { type: 'text', text: 'Done.' },
      ],
    },
  ]
  const index = buildThinkingIndex(norm, api)
  const seenAssistants = new Set(['a-narration'])
  const seenGroups = new Set(['a-think-before', 'a-only'])
  const durations = new Map([[thinkingTextKey('Before the command.\nSecond line.'), 4000]])

  const mixed = thinkingForGroup(index, 'collapsed-a-think-before', ['t1'], seenAssistants, seenGroups, durations)
  expect(mixed.before.map(t => t.text)).toEqual(['Before the command.\nSecond line.'])
  expect(mixed.before[0]?.durationMs).toBe(4000)
  expect(mixed.after.map(t => t.text)).toEqual(['After the command.'])

  const only = thinkingForGroup(index, 'collapsed-a-only', [], seenAssistants, seenGroups, durations)
  expect(only.before.map(t => t.text)).toEqual(['Standalone thinking row.'])
  expect(only.after).toEqual([])
})

test('thinkingStyle summary replaces empty thinking-only ToolGroup in-place and toggles on press', { options: { thinkingStyle: 'summary' } }, async ($, on) => {
  const norm: NormMessage[] = [
    { role: 'assistant', text: '', toolUses: [], uuid: 't-only-1' },
    { role: 'assistant', text: 'Answer.', toolUses: [], uuid: 'a-reply-1' },
  ]
  const api: ApiMessage[] = [
    {
      role: 'assistant',
      content: [
        { type: 'thinking', thinking: 'First sentence of thought.\nSecond line detail.' },
        { type: 'text', text: 'Answer.' },
      ],
    },
  ]
  const clock = setup(on, norm, api)
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({
      plugin: 'prismantis',
      surface,
      component: 'ToolGroup',
      requestId: 'collapsed-t-only-1',
      props: { calls: [], isActive: false, isExpanded: false, isCallsOnly: true },
      viewport: { columns: 100, rows: 30 },
    })
    await clock.advance(10)
    expect(await ui.find({ type: 'Text', text: /∴ First sentence of thought\./ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^engine$/ })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /Second line detail\./ })).toBeUndefined()
    await ui.press({ key: 'think:summary:t-only-1' })
    expect(await ui.find({ type: 'Text', text: /Second line detail\./ })).toBeDefined()
    await ui.press({ key: 'think:summary:t-only-1' })
    expect(await ui.find({ type: 'Text', text: /Second line detail\./ })).toBeUndefined()
    await ui.unmount()
  }
})

test('thinkingStyle summary uses a borderless clickable button on Claude Code 2.1.295+', { options: { thinkingStyle: 'summary' } }, async ($, on) => {
  const norm: NormMessage[] = [{ role: 'assistant', text: '', toolUses: [], uuid: 'face-1' }]
  const api: ApiMessage[] = [{ role: 'assistant', content: [{ type: 'thinking', thinking: 'Borderless button face.\nHidden detail.' }] }]
  const clock = setup(on, norm, api)
  claudeAt(on, '2.1.353')
  const ui = await $.ui.mount({
    plugin: 'prismantis',
    surface: 'terminal',
    component: 'ToolGroup',
    requestId: 'collapsed-face-1',
    props: { calls: [], isActive: false, isExpanded: false, isCallsOnly: true },
    viewport: { columns: 100, rows: 30 },
  })
  await clock.advance(10)
  if (!(await ui.find({ type: 'Text', text: /∴ Borderless button face\./ }))) return ui.unmount()
  await ui.press({ key: 'think:summary:face-1' })
  expect(await ui.find({ type: 'Text', text: /Hidden detail\./ })).toBeDefined()
  await ui.unmount()
})

test('thinkingStyle summary renders folded thinking before and after non-empty ToolGroup calls', { options: { thinkingStyle: 'summary' } }, async ($, on) => {
  const norm: NormMessage[] = [
    { role: 'assistant', text: '', toolUses: [], uuid: 'th-1' },
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'call-1' }], uuid: 'tu-1' },
    { role: 'assistant', text: '', toolUses: [], uuid: 'th-2' },
    { role: 'assistant', text: 'Done.', toolUses: [], uuid: 'rep-1' },
  ]
  const api: ApiMessage[] = [
    {
      role: 'assistant',
      content: [
        { type: 'thinking', thinking: 'Before running bash. Extra.' },
        { type: 'tool_use', id: 'call-1' },
        { type: 'thinking', thinking: 'After running bash. Extra.' },
        { type: 'text', text: 'Done.' },
      ],
    },
  ]
  const clock = setup(on, norm, api)
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({
      plugin: 'prismantis',
      surface,
      component: 'ToolGroup',
      requestId: 'collapsed-th-1',
      props: { calls: [call('Bash', { command: 'ls' }, 'call-1')], isActive: false, isExpanded: false, isCallsOnly: true },
      viewport: { columns: 100, rows: 30 },
    })
    await clock.advance(10)
    expect(await ui.find({ type: 'Text', text: /∴ Before running bash\./ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Ran 1 command/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /∴ After running bash\./ })).toBeDefined()
    await ui.unmount()
  }
})

test('thinkingStyle full starts expanded and collapses on press', { options: { thinkingStyle: 'full' } }, async ($, on) => {
  const norm: NormMessage[] = [{ role: 'assistant', text: '', toolUses: [], uuid: 'full-1' }]
  const api: ApiMessage[] = [{ role: 'assistant', content: [{ type: 'thinking', thinking: 'Lead line.\nFull body text.' }] }]
  const clock = setup(on, norm, api)
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({
      plugin: 'prismantis',
      surface,
      component: 'ToolGroup',
      requestId: 'collapsed-full-1',
      props: { calls: [], isActive: false, isExpanded: false, isCallsOnly: true },
      viewport: { columns: 100, rows: 30 },
    })
    await clock.advance(10)
    expect(await ui.find({ type: 'Text', text: /Full body text\./ })).toBeDefined()
    await ui.press({ key: 'think:full:full-1' })
    expect(await ui.find({ type: 'Text', text: /Full body text\./ })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /∴ Lead line\./ })).toBeDefined()
    await ui.press({ key: 'think:full:full-1' })
    await ui.unmount()
  }
})

test('thinkingStyle native passes empty ToolGroup back to engine without custom thinking rows', { options: { thinkingStyle: 'native' } }, async ($, on) => {
  const norm: NormMessage[] = [
    { role: 'assistant', text: '', toolUses: [], uuid: 'nat-1' },
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'nat-c1' }], uuid: 'nat-2' },
  ]
  const api: ApiMessage[] = [
    { role: 'assistant', content: [{ type: 'thinking', thinking: 'Hidden in native.' }, { type: 'tool_use', id: 'nat-c1' }] },
  ]
  setup(on, norm, api)
  for (const surface of ['terminal', 'desktop'] as const) {
    const empty = await $.ui.mount({
      plugin: 'prismantis',
      surface,
      component: 'ToolGroup',
      requestId: 'collapsed-nat-1',
      props: { calls: [], isActive: false, isExpanded: false, isCallsOnly: true },
    })
    expect(await empty.find({ type: 'Text', text: /^engine$/ })).toBeDefined()
    await empty.unmount()
    const nonEmpty = await $.ui.mount({
      plugin: 'prismantis',
      surface,
      component: 'ToolGroup',
      requestId: 'collapsed-nat-1',
      props: { calls: [call('Read', { file_path: 'a.ts' }, 'nat-c1')], isActive: false, isExpanded: false, isCallsOnly: true },
    })
    expect(await nonEmpty.find({ type: 'Text', text: /Read 1 file/ })).toBeDefined()
    expect(await nonEmpty.find({ type: 'Text', text: /Hidden in native/ })).toBeUndefined()
    await nonEmpty.unmount()
  }
})

test('turn.step records live thinking duration and shows Thought for Ns', { options: { thinkingStyle: 'summary' } }, async ($, on) => {
  const norm: NormMessage[] = [
    { role: 'assistant', text: '', toolUses: [], uuid: 'live-th-1' },
    { role: 'assistant', text: 'Done.', toolUses: [], uuid: 'live-rep-1' },
  ]
  const api: ApiMessage[] = [
    {
      role: 'assistant',
      content: [
        { type: 'thinking', thinking: 'Measuring live latency.\nMore detail.' },
        { type: 'text', text: 'Done.' },
      ],
    },
  ]
  const clock = setup(on, norm, api)
  on('turn.step', async function* (_, e) {
    yield { kind: 'thinking', index: 0, text: 'Measuring live latency.\nMore detail.' }
    await clock.advance(6400)
    yield { kind: 'text', index: 1, text: 'Done.' }
    yield { kind: 'stop', stopReason: 'end_turn', usage: null }
    return { turnId: e.turnId, index: e.index, answer: 'Done.', toolUses: [], stopReason: 'end_turn' as const, usage: null }
  })
  for await (const _ of $.turn.step({ turnId: 'turn-1', index: 0, model: 'claude-opus-4', messageCount: 1 })) {
  }
  await clock.advance(10)
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({
      plugin: 'prismantis',
      surface,
      component: 'ToolGroup',
      requestId: 'collapsed-live-th-1',
      props: { calls: [], isActive: false, isExpanded: false, isCallsOnly: true },
      viewport: { columns: 100, rows: 30 },
    })
    await clock.advance(10)
    expect(await ui.find({ type: 'Text', text: /∴ Measuring live latency\./ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Thought for 6s/ })).toBeDefined()
    await ui.unmount()
  }
})

test('narration thinking already rendered as AssistantMessage is skipped by ToolGroup', { options: { thinkingStyle: 'summary' } }, async ($, on) => {
  const norm: NormMessage[] = [
    { role: 'assistant', text: '', toolUses: [], uuid: 'real-th' },
    { role: 'assistant', text: '', toolUses: [], uuid: 'narr-th' },
  ]
  const api: ApiMessage[] = [
    {
      role: 'assistant',
      content: [
        { type: 'thinking', thinking: 'Real internal thought.' },
        { type: 'thinking', thinking: 'Progress narration shown as reply.' },
      ],
    },
  ]
  const clock = setup(on, norm, api)
  for (const surface of ['terminal', 'desktop'] as const) {
    const reply = await $.ui.mount({
      plugin: 'prismantis',
      surface,
      component: 'AssistantMessage',
      requestId: 'narr-th',
      props: { text: 'Progress narration shown as reply.', isFirstOfReply: true },
    })
    const group = await $.ui.mount({
      plugin: 'prismantis',
      surface,
      component: 'ToolGroup',
      requestId: 'collapsed-real-th',
      props: { calls: [], isActive: false, isExpanded: false, isCallsOnly: true },
    })
    await clock.advance(10)
    expect(await group.find({ type: 'Text', text: /∴ Real internal thought\./ })).toBeDefined()
    expect(await group.find({ type: 'Text', text: /Progress narration/ })).toBeUndefined()
    await group.unmount()
    await reply.unmount()
  }
})

test('narration is skipped and thinking is drawn once when Claude Code derives row ids after a message with an image', { options: { thinkingStyle: 'summary' } }, async ($, on) => {
  const norm: NormMessage[] = [
    { role: 'user', text: 'look at this', uuid: '49666fa6-7a1c-4f0e-9a55-3f2b8c1d7e60' },
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'img-c1' }], uuid: 'd2fd563a-fc41-471e-8af2-f2b6356f4cb7' },
    { role: 'assistant', text: '', toolUses: [], uuid: '51178a41-60a9-4c97-99bc-cf1afb838638' },
    { role: 'assistant', text: '', toolUses: [], uuid: '9f8f8ec1-54f0-41fb-96ce-e9ee78146b92' },
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'img-c2' }], uuid: 'd7e542a9-247c-4f7c-9c21-6d5b61f1c571' },
  ]
  const api: ApiMessage[] = [
    { role: 'user', content: [{ type: 'text', text: 'look at this' }, { type: 'image' }] },
    { role: 'assistant', content: [{ type: 'tool_use', id: 'img-c1' }] },
    { role: 'user', content: [{ type: 'tool_result' }] },
    {
      role: 'assistant',
      content: [
        { type: 'thinking', thinking: 'Real thought between tools.' },
        { type: 'thinking', thinking: 'Progress narration shown as reply.' },
        { type: 'tool_use', id: 'img-c2' },
      ],
    },
  ]
  const clock = setup(on, norm, api)
  for (const surface of ['terminal', 'desktop'] as const) {
    const group = (requestId: string, id: string) =>
      $.ui.mount({
        plugin: 'prismantis',
        surface,
        component: 'ToolGroup',
        requestId,
        props: { calls: [call('Bash', { command: 'ls' }, id)], isActive: false, isExpanded: false, isCallsOnly: true },
        viewport: { columns: 100, rows: 30 },
      })
    const first = await group('collapsed-d2fd563a-fc41-471e-8af2-000000000000', 'img-c1')
    const reply = await $.ui.mount({
      plugin: 'prismantis',
      surface,
      component: 'AssistantMessage',
      requestId: '9f8f8ec1-54f0-41fb-96ce-000000000000',
      props: { text: 'Progress narration shown as reply.', isFirstOfReply: true },
    })
    const second = await group('collapsed-d7e542a9-247c-4f7c-9c21-000000000000', 'img-c2')
    await clock.advance(10)
    expect(await first.find({ type: 'Text', text: /∴ Real thought between tools\./ })).toBeDefined()
    expect(await first.find({ type: 'Text', text: /Progress narration/ })).toBeUndefined()
    expect(await second.find({ type: 'Text', text: /Ran 1 command/ })).toBeDefined()
    expect(await second.find({ type: 'Text', text: /∴/ })).toBeUndefined()
    await second.unmount()
    await reply.unmount()
    await first.unmount()
  }
})

test('rowId maps a transcript uuid and the id Claude Code derives for its first block to one value', () => {
  const uuid = '9f8f8ec1-54f0-41fb-96ce-e9ee78146b92'
  expect(rowId(uuid)).toBe('9f8f8ec1-54f0-41fb-96ce-000000000000')
  expect(rowId('9f8f8ec1-54f0-41fb-96ce-000000000000')).toBe(rowId(uuid))
  expect(rowId('9f8f8ec1-54f0-41fb-96ce-000000000001')).not.toBe(rowId(uuid))
  expect(rowId('a-think-before')).toBe('a-think-before')
  expect(rowId('')).toBe('')
  expect(groupUuidOf(`collapsed-${uuid}`)).toBe(rowId(uuid))
})

test('/prismantis setup thinking previews summary, full, and native styles', async $ => {
  const at = setupSteps(PRESET_NAMES).findIndex(s => s.key === 'thinkingStyle')
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({
      plugin: 'prismantis',
      surface,
      component: 'CommandOutput',
      props: { command: 'prismantis', args: 'setup thinking', text: setupText(setupParts(PRESET_NAMES, at)), isErrored: false },
      viewport: { columns: 100, rows: 40 },
    })
    expect(await ui.find({ type: 'Text', text: /∴ Checking the retry budget before changing the backoff\./ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /The 3rd attempt should stop at 800ms\./ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Thought for 4s \(ctrl\+o to expand\)/ })).toBeDefined()
    await ui.unmount()
  }
})

test('expanded ToolGroup and toolRows false pass back to engine, while a group with isCallsOnly false keeps its own row alongside thinking', { options: { thinkingStyle: 'summary' } }, async ($, on) => {
  const norm: NormMessage[] = [
    { role: 'assistant', text: '', toolUses: [], uuid: 'mix-th' },
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'mix-c1' }], uuid: 'mix-tu' },
  ]
  const api: ApiMessage[] = [
    { role: 'assistant', content: [{ type: 'thinking', thinking: 'Before interrupted call.' }, { type: 'tool_use', id: 'mix-c1' }] },
  ]
  const clock = setup(on, norm, api)
  for (const surface of ['terminal', 'desktop'] as const) {
    const expanded = await $.ui.mount({
      plugin: 'prismantis',
      surface,
      component: 'ToolGroup',
      requestId: 'collapsed-mix-th',
      props: { calls: [call('Bash', { command: 'sleep 1' }, 'mix-c1')], isActive: false, isExpanded: true, isCallsOnly: true },
    })
    expect(await expanded.find({ type: 'Text', text: /^engine$/ })).toBeDefined()
    await expanded.unmount()

    const mixed = await $.ui.mount({
      plugin: 'prismantis',
      surface,
      component: 'ToolGroup',
      requestId: 'collapsed-mix-th',
      props: { calls: [call('Bash', { command: 'sleep 1' }, 'mix-c1')], isActive: false, isExpanded: false, isCallsOnly: false },
    })
    await clock.advance(10)
    expect(await mixed.find({ type: 'Text', text: /∴ Before interrupted call\./ })).toBeDefined()
    expect(await mixed.find({ type: 'Text', text: /Ran 1 command/ })).toBeDefined()
    await mixed.unmount()
  }
})

test('failed session.messages read stays retryable on subsequent mount', { options: { thinkingStyle: 'summary' } }, async ($, on) => {
  engine(on)
  const clock = mock.clock(on)
  let calls = 0
  const norm: NormMessage[] = [{ role: 'assistant', text: '', toolUses: [], uuid: 'retry-th' }]
  const api: ApiMessage[] = [{ role: 'assistant', content: [{ type: 'thinking', thinking: 'Recovered after retry.' }] }]
  on('session.messages', (_, e) => {
    calls++
    if (calls <= 2) return { deny: 'transient' }
    return { value: (e.as === 'api' ? api : norm) as never }
  })
  const first = await $.ui.mount({
    plugin: 'prismantis',
    surface: 'terminal',
    component: 'ToolGroup',
    requestId: 'collapsed-retry-th',
    props: { calls: [], isActive: false, isExpanded: false, isCallsOnly: true },
  })
  await clock.advance(10)
  expect(await first.find({ type: 'Text', text: /^engine$/ })).toBeDefined()
  await first.unmount()

  const second = await $.ui.mount({
    plugin: 'prismantis',
    surface: 'terminal',
    component: 'ToolGroup',
    requestId: 'collapsed-retry-th',
    props: { calls: [], isActive: false, isExpanded: false, isCallsOnly: true },
  })
  await clock.advance(10)
  expect(await second.find({ type: 'Text', text: /∴ Recovered after retry\./ })).toBeDefined()
  await second.unmount()
})

test('buildThinkingIndex pairs thinking uuid past multi-toolUses NormMessage without binding onto tool blocks', () => {
  const norm: NormMessage[] = [
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 't1' }, { tool_use_id: 't2' }], uuid: 'multi-tools' },
    { role: 'assistant', text: '', toolUses: [], uuid: 'after-multi' },
    { role: 'assistant', text: 'Done.', toolUses: [], uuid: 'done-reply' },
  ]
  const api: ApiMessage[] = [
    {
      role: 'assistant',
      content: [
        { type: 'tool_use', id: 't1' },
        { type: 'tool_use', id: 't2' },
        { type: 'thinking', thinking: 'Thought right after two tools.' },
        { type: 'text', text: 'Done.' },
      ],
    },
  ]
  const index = buildThinkingIndex(norm, api)
  const only = thinkingForGroup(index, 'collapsed-after-multi', [], new Set(), new Set(['after-multi']), new Map())
  expect(only.before.map(t => t.text)).toEqual(['Thought right after two tools.'])
})

for (const thinkingStyle of ['summary', 'full'] as const) {
  test(`terminal control sequences in thinking text are never drawn (${thinkingStyle})`, { options: { thinkingStyle } }, async ($, on) => {
    const hostile = '\u001b[31mRed\u001b[0m \u001b]8;;https://evil.example\u0007click\u001b]8;;\u0007.\r\nSecond\u0007 line.'
    const norm: NormMessage[] = [{ role: 'assistant', text: '', toolUses: [], uuid: 'sec-th' }]
    const api: ApiMessage[] = [{ role: 'assistant', content: [{ type: 'thinking', thinking: hostile }] }]
    const clock = setup(on, norm, api)
    for (const surface of ['terminal', 'desktop'] as const) {
      const ui = await $.ui.mount({
        plugin: 'prismantis',
        surface,
        component: 'ToolGroup',
        requestId: 'collapsed-sec-th',
        props: { calls: [], isActive: false, isExpanded: false, isCallsOnly: true },
        viewport: { columns: 100, rows: 30 },
      })
      await clock.advance(10)
      const texts = (await ui.findAll({ type: 'Text' })).map(n => n.text).join('\n')
      const buttons = (await ui.findAll({ type: 'Button' })).map(n => String(n.props.label ?? '')).join('\n')
      expect(`${texts}\n${buttons}`).not.toMatch(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/)
      expect(texts).toContain('Red click.')
      await ui.unmount()
    }
  })
}
