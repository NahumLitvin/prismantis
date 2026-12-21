import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import {
  createThinkingStore,
  formatThinkingDuration,
  indexHistoryMessages,
  recordTextChunk,
  recordThinkingChunk,
  recordToolChunk,
  flushStepThinking,
  startStepThinking,
  thinkingForText,
  thinkingForToolGroup,
  thinkingSummary,
} from '../hooks/thinking'

const engine = (on: On) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
}

const mockVersion = (on: On, base = '2.1.353') => {
  on('session.version', () => ({ value: { base } }) as never)
}

const call = (tool: string, input: unknown, id: string) => ({
  tool_use_id: id,
  tool,
  input,
  isRunning: false,
  isErrored: false,
  isInterrupted: false,
})

const finishStep = (e: { turnId: string; index: number }, stopReason: string, answer = '') => ({
  turnId: e.turnId,
  index: e.index,
  answer,
  toolUses: [],
  stopReason,
  usage: null,
})

test('formatThinkingDuration omits missing times and formats sub-second, second and minute durations', () => {
  expect(formatThinkingDuration(undefined)).toBeUndefined()
  expect(formatThinkingDuration(-1)).toBeUndefined()
  expect(formatThinkingDuration(0)).toBe('0.1s')
  expect(formatThinkingDuration(240)).toBe('0.2s')
  expect(formatThinkingDuration(1240)).toBe('1.2s')
  expect(formatThinkingDuration(14200)).toBe('14s')
  expect(formatThinkingDuration(65000)).toBe('1m 5s')
})

test('thinkingSummary picks the first non-empty line or sentence and truncates cleanly', () => {
  expect(thinkingSummary('\n  \nCheck the config first. Then edit the file.')).toBe('Check the config first.')
  expect(thinkingSummary('A very long sentence without punctuation that keeps going past the limit', 28)).toBe('A very long sentence withou…')
  expect(thinkingSummary('   \n  ')).toBe('')
})

test('thinking store keeps separate durations for multiple thinking blocks in one group', () => {
  const store = createThinkingStore()
  const step = startStepThinking(store, 't1:0')
  recordThinkingChunk(step, 0, 'Check the first file.', 1000)
  recordThinkingChunk(step, 0, ' Looks good.', 2200)
  recordToolChunk(store, step, 't1:0', 'tool-1')
  recordThinkingChunk(step, 2, 'Now inspect the second file.', 3000)
  recordThinkingChunk(step, 2, ' Found a bug.', 6400)
  recordToolChunk(store, step, 't1:0', 'tool-2')
  recordThinkingChunk(step, 4, 'Ready to answer.', 7000)
  recordThinkingChunk(step, 4, ' Done.', 7800)
  recordTextChunk(step, 't1:0', 5, 'Here is the final answer.')
  flushStepThinking(store, step, 't1:0')

  const groupEntries = thinkingForToolGroup(store, [{ tool_use_id: 'tool-1' }, { tool_use_id: 'tool-2' }])
  expect(groupEntries).toHaveLength(2)
  expect(groupEntries[0]?.durationMs).toBe(1200)
  expect(groupEntries[1]?.durationMs).toBe(3400)

  const replyEntries = thinkingForText(store, 'Here is the final answer.')
  expect(replyEntries).toHaveLength(1)
  expect(replyEntries[0]?.durationMs).toBe(800)
})

test('indexHistoryMessages handles thinking, empty thinking, redacted thinking and tool or text blocks', () => {
  const store = createThinkingStore()
  const changed = indexHistoryMessages(store, [
    {
      role: 'assistant',
      content: [
        { type: 'thinking', thinking: 'First thought.\nSecond line.' },
        { type: 'tool_use', id: 'u1', name: 'Read', input: {} },
        { type: 'redacted_thinking', data: 'abc' },
        { type: 'tool_use', id: 'u2', name: 'Bash', input: {} },
        { type: 'thinking', thinking: '' },
        { type: 'text', text: 'All done.' },
      ],
    },
  ])
  expect(changed).toBe(true)
  expect(indexHistoryMessages(store, [
    {
      role: 'assistant',
      content: [
        { type: 'thinking', thinking: 'First thought.\nSecond line.' },
        { type: 'tool_use', id: 'u1', name: 'Read', input: {} },
        { type: 'redacted_thinking', data: 'abc' },
        { type: 'tool_use', id: 'u2', name: 'Bash', input: {} },
        { type: 'thinking', thinking: '' },
        { type: 'text', text: 'All done.' },
      ],
    },
  ])).toBe(false)
  expect(thinkingForToolGroup(store, [{ tool_use_id: 'u1' }])[0]?.durationMs).toBeUndefined()
  expect(thinkingForToolGroup(store, [{ tool_use_id: 'u2' }])[0]?.redacted).toBe(true)
  expect(thinkingForText(store, 'All done.')).toHaveLength(1)
  expect(thinkingForText(store, 'All done.')[0]?.text).toBe('')
})

test('whitespace-only text chunks do not drop live thinking before a following tool call', () => {
  const store = createThinkingStore()
  const step = startStepThinking(store, 'ws:0')
  recordThinkingChunk(step, 0, 'Think before tool.', 1000)
  recordThinkingChunk(step, 0, ' Still thinking.', 2500)
  recordTextChunk(step, 'ws:0', 1, '\n\n')
  recordToolChunk(store, step, 'ws:0', 'ws-tool-1')
  flushStepThinking(store, step, 'ws:0')
  const entries = thinkingForToolGroup(store, [{ tool_use_id: 'ws-tool-1' }])
  expect(entries).toHaveLength(1)
  expect(entries[0]?.text).toBe('Think before tool. Still thinking.')
  expect(entries[0]?.durationMs).toBe(1500)
})

test('short active streaming replies match before stop and flushed replies do not collide on a 24-char prefix', () => {
  const store = createThinkingStore()
  const first = startStepThinking(store, 'p:0')
  recordThinkingChunk(first, 0, 'First thought.', 1000)
  recordTextChunk(first, 'p:0', 1, 'Short reply')
  expect(thinkingForText(store, 'Short reply')).toHaveLength(1)
  flushStepThinking(store, first, 'p:0')

  const shared = startStepThinking(store, 'p:1')
  recordThinkingChunk(shared, 0, 'Opening thought.', 2000)
  recordTextChunk(shared, 'p:1', 1, 'Here is the summary of the first task.')
  flushStepThinking(store, shared, 'p:1')

  expect(thinkingForText(store, 'Here is the summary of the first task.')).toHaveLength(1)
  expect(thinkingForText(store, 'Here is the summary of the second task.')).toHaveLength(0)
})

test('terminal control sequences in thinking text are stripped from summary and expanded output', { options: { thinkingStyle: 'open' } }, async ($, on) => {
  mock.clock(on)
  mockVersion(on)
  on('turn.step', async function* (_, e) {
    yield { kind: 'thinking', index: 0, text: '\u001b[31mInspect\u001b[0m \u001b]52;c;evil\u0007file.\n\u001b[32mSecond\u001b[0m line.' } as never
    yield { kind: 'tool', index: 1, id: 'esc-1', name: 'Read' } as never
    yield { kind: 'stop', stopReason: 'tool_use', usage: null } as never
    return finishStep(e as never, 'tool_use') as never
  })
  for await (const _ of $.turn.step({ turnId: 'esc', index: 0, model: 'claude-test' } as never)) {}
  const ui = await $.ui.mount({
    plugin: 'prismantis',
    surface: 'terminal',
    component: 'ToolUse',
    props: call('Read', { file_path: '/tmp/a.ts' }, 'esc-1'),
    viewport: { columns: 100, rows: 40 },
  })
  expect(await ui.find({ type: 'Text', text: /\u001b/ })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /Inspect file\./ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Second line\./ })).toBeDefined()
  await ui.unmount()
})

test('ToolGroup leaves groups with isCallsOnly false to Claude Code while drawing true and absent groups', async ($, on) => {
  engine(on)
  const calls = [call('Read', { file_path: '/tmp/a.ts' }, 'g1')]
  const mixed = await $.ui.mount({
    plugin: 'prismantis',
    surface: 'terminal',
    component: 'ToolGroup',
    props: { calls, isActive: false, isExpanded: false, isCallsOnly: false } as never,
  })
  expect(await mixed.find({ type: 'Text', text: /^engine$/ })).toBeDefined()
  await mixed.unmount()

  const pure = await $.ui.mount({
    plugin: 'prismantis',
    surface: 'terminal',
    component: 'ToolGroup',
    props: { calls, isActive: false, isExpanded: false, isCallsOnly: true } as never,
  })
  expect(await pure.find({ type: 'Text', text: /^engine$/ })).toBeUndefined()
  await pure.unmount()

  const empty = await $.ui.mount({
    plugin: 'prismantis',
    surface: 'terminal',
    component: 'ToolGroup',
    props: { calls: [], isActive: false, isExpanded: false, isCallsOnly: true } as never,
  })
  expect(await empty.find({ type: 'Text', text: /^engine$/ })).toBeDefined()
  await empty.unmount()
})

for (const surface of ['terminal', 'desktop'] as const) {
  test(`thinkingStyle off draws no thinking indicator on ${surface}`, async ($, on) => {
    const clock = mock.clock(on)
    on('turn.step', async function* (_, e) {
      yield { kind: 'thinking', index: 0, text: 'Secret step.' } as never
      await clock.advance(1200)
      yield { kind: 'tool', index: 1, id: 'off-1', name: 'Read' } as never
      yield { kind: 'stop', stopReason: 'tool_use', usage: null } as never
      return finishStep(e as never, 'tool_use') as never
    })
    for await (const _ of $.turn.step({ turnId: 'off', index: 0, model: 'claude-test' } as never)) {}
    const ui = await $.ui.mount({
      plugin: 'prismantis',
      surface,
      component: 'ToolGroup',
      props: { calls: [call('Read', { file_path: '/tmp/a.ts' }, 'off-1')], isActive: false, isExpanded: false },
    })
    expect(await ui.find({ type: 'Text', text: /∴/ })).toBeUndefined()
    await ui.unmount()
  })

  test(`thinkingStyle summary keeps separate durations for multiple thinking blocks in one ToolGroup and toggles open on ${surface}`, { options: { thinkingStyle: 'summary' } }, async ($, on) => {
    const clock = mock.clock(on)
    mockVersion(on)
    on('turn.step', async function* (_, e) {
      yield { kind: 'thinking', index: 0, text: 'Checking config.\nLine two.' } as never
      await clock.advance(1200)
      yield { kind: 'thinking', index: 0, text: ' Ready.' } as never
      yield { kind: 'tool', index: 1, id: 's-1', name: 'Read' } as never
      yield { kind: 'thinking', index: 2, text: 'Verifying output.\nDetail line.' } as never
      await clock.advance(3400)
      yield { kind: 'thinking', index: 2, text: ' Done.' } as never
      yield { kind: 'tool', index: 3, id: 's-2', name: 'Bash' } as never
      yield { kind: 'stop', stopReason: 'tool_use', usage: null } as never
      return finishStep(e as never, 'tool_use') as never
    })
    for await (const _ of $.turn.step({ turnId: 'sum', index: 0, model: 'claude-test' } as never)) {}
    const ui = await $.ui.mount({
      plugin: 'prismantis',
      surface,
      component: 'ToolGroup',
      props: { calls: [call('Read', { file_path: '/tmp/a.ts' }, 's-1'), call('Bash', { command: 'ls' }, 's-2')], isActive: false, isExpanded: false },
      viewport: { columns: 100, rows: 40 },
    })
    expect(await ui.find({ type: 'Text', text: /^▸ ∴ Checking config\. · 1\.2s$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /^▸ ∴ Verifying output\. · 3\.4s$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Line two\./ })).toBeUndefined()

    const buttons = await ui.findAll({ type: 'Button' })
    const firstButton = buttons.find(b => b.props.label === '∴ Checking config. · 1.2s')
    expect(firstButton).toBeDefined()
    await ui.press({ key: firstButton!.key! })
    expect(await ui.find({ type: 'Text', text: /Line two\./ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Detail line\./ })).toBeUndefined()
    await ui.press({ key: firstButton!.key! })
    expect(await ui.find({ type: 'Text', text: /Line two\./ })).toBeUndefined()
    await ui.unmount()
  })

  test(`thinkingStyle label hides preview text until expanded on ${surface}`, { options: { thinkingStyle: 'label' } }, async ($, on) => {
    const clock = mock.clock(on)
    mockVersion(on)
    on('turn.step', async function* (_, e) {
      yield { kind: 'thinking', index: 0, text: 'Hidden reasoning body.' } as never
      await clock.advance(2100)
      yield { kind: 'thinking', index: 0, text: ' Done.' } as never
      yield { kind: 'text', index: 1, text: 'Here is the reply.' } as never
      yield { kind: 'stop', stopReason: 'end_turn', usage: null } as never
      return finishStep(e as never, 'end_turn', 'Here is the reply.') as never
    })
    for await (const _ of $.turn.step({ turnId: 'lbl', index: 0, model: 'claude-test' } as never)) {}
    const ui = await $.ui.mount({
      plugin: 'prismantis',
      surface,
      component: 'AssistantMessage',
      props: { text: 'Here is the reply.', isFirstOfReply: true },
      viewport: { columns: 100, rows: 40 },
    })
    expect(await ui.find({ type: 'Text', text: /^▸ ∴ Thought · 2\.1s$/ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Hidden reasoning body/ })).toBeUndefined()
    const button = (await ui.findAll({ type: 'Button' })).find(b => b.props.label === '∴ Thought · 2.1s')
    expect(button).toBeDefined()
    await ui.press({ key: button!.key! })
    expect(await ui.find({ type: 'Text', text: /Hidden reasoning body\./ })).toBeDefined()
    await ui.unmount()
  })

  test(`thinkingStyle open expands thinking blocks by default on ${surface}`, { options: { thinkingStyle: 'open' } }, async ($, on) => {
    mock.clock(on)
    mockVersion(on)
    on('turn.step', async function* (_, e) {
      yield { kind: 'thinking', index: 0, text: 'Visible immediately.\nSecond detail.' } as never
      yield { kind: 'tool', index: 1, id: 'op-1', name: 'Read' } as never
      yield { kind: 'stop', stopReason: 'tool_use', usage: null } as never
      return finishStep(e as never, 'tool_use') as never
    })
    for await (const _ of $.turn.step({ turnId: 'op', index: 0, model: 'claude-test' } as never)) {}
    const ui = await $.ui.mount({
      plugin: 'prismantis',
      surface,
      component: 'ToolUse',
      props: call('Read', { file_path: '/tmp/a.ts' }, 'op-1'),
      viewport: { columns: 100, rows: 40 },
    })
    expect(await ui.find({ type: 'Text', text: /▾ ∴ Visible immediately\./ })).toBeDefined()
    expect(await ui.find({ type: 'Text', text: /Second detail\./ })).toBeDefined()
    await ui.unmount()
  })
}

test('thinkingStyle summary loads resumed thinking, empty thinking and redacted thinking from session.messages({ as: api })', { options: { thinkingStyle: 'summary' } }, async ($, on) => {
  const clock = mock.clock(on)
  mockVersion(on)
  on('session.messages', () => ({
    value: [
      {
        role: 'assistant',
        content: [
          { type: 'thinking', thinking: 'Resumed reasoning line.' },
          { type: 'tool_use', id: 'res-1', name: 'SendMessage', input: {} },
          { type: 'redacted_thinking', data: 'opaque' },
          { type: 'tool_use', id: 'res-2', name: 'Bash', input: {} },
          { type: 'thinking', thinking: '' },
          { type: 'text', text: 'Resumed final text.' },
        ],
      },
    ],
  }) as never)
  const group = await $.ui.mount({
    plugin: 'prismantis',
    surface: 'terminal',
    component: 'ToolGroup',
    props: { calls: [call('SendMessage', {}, 'res-1'), call('Bash', { command: 'ls' }, 'res-2')], isActive: false, isExpanded: false },
    viewport: { columns: 100, rows: 40 },
  })
  const reply = await $.ui.mount({
    plugin: 'prismantis',
    surface: 'terminal',
    component: 'AssistantMessage',
    props: { text: 'Resumed final text.', isFirstOfReply: true },
    viewport: { columns: 100, rows: 40 },
  })
  await clock.advance(100)
  expect(await group.find({ type: 'Text', text: /^▸ ∴ Resumed reasoning line\.$/ })).toBeDefined()
  expect(await group.find({ type: 'Text', text: /^∴ Redacted thinking$/ })).toBeDefined()
  expect(await reply.find({ type: 'Text', text: /^∴ Thinking$/ })).toBeDefined()
  await group.unmount()
  await reply.unmount()
})

test('thinkingStyle summary falls back to a plain button on older Claude Code without clickable marks', { options: { thinkingStyle: 'summary' } }, async ($, on) => {
  const clock = mock.clock(on)
  mockVersion(on, '2.1.294')
  on('turn.step', async function* (_, e) {
    yield { kind: 'thinking', index: 0, text: 'Older build thought.' } as never
    await clock.advance(1000)
    yield { kind: 'thinking', index: 0, text: ' Done.' } as never
    yield { kind: 'tool', index: 1, id: 'old-1', name: 'Read' } as never
    yield { kind: 'stop', stopReason: 'tool_use', usage: null } as never
    return finishStep(e as never, 'tool_use') as never
  })
  for await (const _ of $.turn.step({ turnId: 'old', index: 0, model: 'claude-test' } as never)) {}
  const ui = await $.ui.mount({
    plugin: 'prismantis',
    surface: 'terminal',
    component: 'ToolUse',
    props: call('Read', { file_path: '/tmp/a.ts' }, 'old-1'),
    viewport: { columns: 100, rows: 40 },
  })
  const button = (await ui.findAll({ type: 'Button' })).find(b => b.props.label === '∴ Older build thought. · 1.0s')
  expect(button).toBeDefined()
  expect(button?.props.variant).toBe('secondary')
  await ui.unmount()
})
