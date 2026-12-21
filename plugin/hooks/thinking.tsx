import type { ElementTable, RenderElement } from 'claude-code'

import { wrapRanges } from './layout'
import { CONTROL } from './markdown'
import type { Fold } from './render'
import type { Style } from './theme'

export type ThinkingStyle = 'off' | 'summary' | 'label' | 'open'

export type ThinkingEntry = {
  id: string
  text: string
  durationMs?: number
  redacted?: boolean
}

type PendingThinking = {
  text: string
  startedAt: number
  endedAt: number
}

type AttachedText = {
  text: string
  entries: ThinkingEntry[]
}

export type StepThinking = {
  pending: Map<number, PendingThinking>
  attachedText: Map<number, AttachedText>
}

export type ThinkingStore = {
  liveByToolId: Map<string, ThinkingEntry[]>
  liveByTextKey: Map<string, ThinkingEntry[]>
  historyByToolId: Map<string, ThinkingEntry[]>
  historyByTextKey: Map<string, ThinkingEntry[]>
  steps: Map<string, StepThinking>
}

type ApiContentLike = {
  type?: unknown
  id?: unknown
  text?: unknown
  thinking?: unknown
}

type ApiMessageLike = {
  role?: unknown
  content?: unknown
}

const MAX_CACHE = 500
const MAX_KEY_CHARS = 160
const PREFIX_CHARS = 24
const MAX_CAPTURED_TEXT = 400
const MAX_SUMMARY_CHARS = 72
const MAX_OPEN_LINES = 60

export const createThinkingStore = (): ThinkingStore => ({
  liveByToolId: new Map(),
  liveByTextKey: new Map(),
  historyByToolId: new Map(),
  historyByTextKey: new Map(),
  steps: new Map(),
})

export const resetThinkingStore = (store: ThinkingStore): void => {
  store.liveByToolId.clear()
  store.liveByTextKey.clear()
  store.historyByToolId.clear()
  store.historyByTextKey.clear()
  store.steps.clear()
}

export const startStepThinking = (store: ThinkingStore, stepKey: string): StepThinking => {
  const step: StepThinking = { pending: new Map(), attachedText: new Map() }
  store.steps.set(stepKey, step)
  return step
}

const putLimited = <K, V>(map: Map<K, V>, key: K, value: V): void => {
  map.delete(key)
  map.set(key, value)
  if (map.size > MAX_CACHE) map.delete(map.keys().next().value!)
}

export const sanitizeThinking = (text: string): string => text.replace(CONTROL, '')

export const textMatchKey = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, MAX_KEY_CHARS)

const textPrefixKey = (text: string): string => {
  const normalized = text.replace(/\s+/g, ' ').trim()
  return normalized.length >= PREFIX_CHARS ? normalized.slice(0, PREFIX_CHARS) : ''
}

const drainPending = (step: StepThinking, stepKey: string): ThinkingEntry[] => {
  if (step.pending.size === 0) return []
  const ordered = [...step.pending.entries()].sort((a, b) => a[0] - b[0])
  step.pending.clear()
  return ordered.map(([index, block]) => ({
    id: `${stepKey}:t${index}`,
    text: sanitizeThinking(block.text),
    durationMs: Math.max(0, block.endedAt - block.startedAt),
  }))
}

export const recordThinkingChunk = (step: StepThinking, index: number, text: string, now: number): void => {
  const existing = step.pending.get(index)
  if (existing) {
    existing.text += text
    existing.endedAt = Math.max(existing.endedAt, now)
    return
  }
  step.pending.set(index, { text, startedAt: now, endedAt: now })
}

export const recordToolChunk = (store: ThinkingStore, step: StepThinking, stepKey: string, id: string): void => {
  if (!id || step.pending.size === 0) return
  putLimited(store.liveByToolId, id, drainPending(step, stepKey))
}

export const recordTextChunk = (step: StepThinking, stepKey: string, index: number, text: string): void => {
  const existing = step.attachedText.get(index)
  if (existing) {
    if (existing.text.length < MAX_CAPTURED_TEXT) existing.text += text.slice(0, MAX_CAPTURED_TEXT - existing.text.length)
    return
  }
  if (step.pending.size === 0 || !text.trim()) return
  step.attachedText.set(index, {
    text: text.slice(0, MAX_CAPTURED_TEXT),
    entries: drainPending(step, stepKey),
  })
}

export const recordStepChunk = (
  store: ThinkingStore,
  step: StepThinking,
  stepKey: string,
  chunk: { kind: string; index?: number; text?: string; id?: string },
  now?: number,
): void => {
  if (chunk.kind === 'thinking' && typeof chunk.index === 'number' && typeof chunk.text === 'string') {
    recordThinkingChunk(step, chunk.index, chunk.text, now ?? 0)
  } else if (chunk.kind === 'tool' && typeof chunk.id === 'string') {
    recordToolChunk(store, step, stepKey, chunk.id)
  } else if (chunk.kind === 'text' && typeof chunk.index === 'number' && typeof chunk.text === 'string') {
    recordTextChunk(step, stepKey, chunk.index, chunk.text)
  } else if (chunk.kind === 'stop') {
    flushStepThinking(store, step, stepKey)
  }
}

export const flushStepThinking = (store: ThinkingStore, step: StepThinking, stepKey: string): void => {
  for (const attached of step.attachedText.values()) {
    const key = textMatchKey(attached.text)
    if (key) putLimited(store.liveByTextKey, key, attached.entries)
  }
  step.attachedText.clear()
  step.pending.clear()
  store.steps.delete(stepKey)
}

const sameEntries = (a: readonly ThinkingEntry[] | undefined, b: readonly ThinkingEntry[]): boolean =>
  a !== undefined &&
  a.length === b.length &&
  a.every((entry, i) => entry.id === b[i]!.id && entry.text === b[i]!.text && entry.redacted === b[i]!.redacted)

const putHistory = (map: Map<string, ThinkingEntry[]>, key: string, entries: ThinkingEntry[]): boolean => {
  if (!key || entries.length === 0 || sameEntries(map.get(key), entries)) return false
  putLimited(map, key, entries)
  return true
}

const historyThinkingEntry = (block: ApiContentLike, id: string): ThinkingEntry | undefined => {
  if (block.type === 'thinking') {
    const text = typeof block.thinking === 'string' ? sanitizeThinking(block.thinking) : ''
    return { id, text }
  }
  if (block.type === 'redacted_thinking') return { id, text: '', redacted: true }
  return undefined
}

const commitHistoryTarget = (store: ThinkingStore, block: ApiContentLike, queue: ThinkingEntry[]): { flushed: boolean; changed: boolean } => {
  if (queue.length === 0) return { flushed: false, changed: false }
  if (block.type === 'tool_use' && typeof block.id === 'string') {
    return { flushed: true, changed: putHistory(store.historyByToolId, block.id, queue) }
  }
  if (block.type === 'text' && typeof block.text === 'string') {
    const key = textMatchKey(block.text)
    if (key) return { flushed: true, changed: putHistory(store.historyByTextKey, key, queue) }
  }
  return { flushed: false, changed: false }
}

const indexAssistantContent = (store: ThinkingStore, msgIndex: number, content: readonly unknown[]): boolean => {
  let changed = false
  let queue: ThinkingEntry[] = []
  for (let b = 0; b < content.length; b++) {
    const block = content[b] as ApiContentLike | null | undefined
    if (!block || typeof block.type !== 'string') continue
    const thought = historyThinkingEntry(block, `h:${msgIndex}:${b}`)
    if (thought) {
      queue.push(thought)
      continue
    }
    const result = commitHistoryTarget(store, block, queue)
    if (result.changed) changed = true
    if (result.flushed) queue = []
  }
  return changed
}

export const indexHistoryMessages = (store: ThinkingStore, messages: readonly unknown[]): boolean => {
  let changed = false
  for (let m = 0; m < messages.length; m++) {
    const message = messages[m] as ApiMessageLike | null | undefined
    if (!message || message.role !== 'assistant' || !Array.isArray(message.content)) continue
    if (indexAssistantContent(store, m, message.content)) changed = true
  }
  return changed
}

export const thinkingForToolUse = (store: ThinkingStore, toolUseId: string): ThinkingEntry[] =>
  store.liveByToolId.get(toolUseId) ?? store.historyByToolId.get(toolUseId) ?? []

export const thinkingForToolGroup = (store: ThinkingStore, calls: readonly { tool_use_id?: string }[]): ThinkingEntry[] => {
  const seen = new Set<string>()
  const collected: ThinkingEntry[] = []
  for (const call of calls) {
    if (!call.tool_use_id) continue
    for (const entry of thinkingForToolUse(store, call.tool_use_id)) {
      if (seen.has(entry.id)) continue
      seen.add(entry.id)
      collected.push(entry)
    }
  }
  return collected
}

const attachedMatches = (attached: AttachedText, key: string, prefix: string): boolean => {
  if (textMatchKey(attached.text) === key) return true
  return prefix !== '' && textPrefixKey(attached.text) === prefix
}

const findActiveStepThinking = (store: ThinkingStore, key: string, prefix: string): ThinkingEntry[] | undefined => {
  for (const step of store.steps.values()) {
    for (const attached of step.attachedText.values()) {
      if (attachedMatches(attached, key, prefix)) return attached.entries
    }
  }
  return undefined
}

export const thinkingForText = (store: ThinkingStore, text: string): ThinkingEntry[] => {
  const key = textMatchKey(text)
  if (!key) return []
  return (
    store.liveByTextKey.get(key) ??
    findActiveStepThinking(store, key, textPrefixKey(text)) ??
    store.historyByTextKey.get(key) ??
    []
  )
}

export const formatThinkingDuration = (ms?: number): string | undefined => {
  if (ms === undefined || !Number.isFinite(ms) || ms < 0) return undefined
  if (ms < 1000) return `${(Math.max(100, Math.round(ms / 100) * 100) / 1000).toFixed(1)}s`
  if (ms < 60_000) {
    const seconds = ms / 1000
    return `${seconds.toFixed(seconds < 10 ? 1 : 0)}s`
  }
  const totalSeconds = Math.round(ms / 1000)
  return `${Math.floor(totalSeconds / 60)}m ${totalSeconds % 60}s`
}

export const thinkingSummary = (text: string, maxChars = MAX_SUMMARY_CHARS): string => {
  const first = sanitizeThinking(text).split('\n').map(line => line.trim()).find(line => line.length > 0) ?? ''
  if (!first) return ''
  const compact = first.replace(/\s+/g, ' ')
  const sentenceEnd = compact.search(/[.!?。！？](?:\s|$)/)
  const clause = sentenceEnd !== -1 && sentenceEnd + 1 <= maxChars ? compact.slice(0, sentenceEnd + 1) : compact
  if (clause.length <= maxChars) return clause
  return `${clause.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`
}

const thinkingLabel = (entry: ThinkingEntry, mode: Exclude<ThinkingStyle, 'off'>, maxChars: number): string => {
  const time = formatThinkingDuration(entry.durationMs)
  const suffix = time ? ` · ${time}` : ''
  if (entry.redacted) return `∴ Redacted thinking${suffix}`
  if (mode === 'label') return `∴ Thought${suffix}`
  const summary = thinkingSummary(entry.text, maxChars)
  return summary ? `∴ ${summary}${suffix}` : `∴ Thinking${suffix}`
}

const wrappedThinkingLines = (text: string, width: number): { lines: string[]; truncated: boolean } => {
  const target = Math.max(20, width)
  const out: string[] = []
  let truncated = false
  for (const raw of sanitizeThinking(text).trimEnd().split('\n')) {
    if (!raw) {
      out.push('')
    } else {
      for (const [start, end] of wrapRanges(raw, target)) {
        out.push(raw.slice(start, end))
        if (out.length >= MAX_OPEN_LINES) {
          truncated = true
          break
        }
      }
    }
    if (truncated || out.length >= MAX_OPEN_LINES) {
      truncated = truncated || out.length > MAX_OPEN_LINES
      break
    }
  }
  return { lines: out.slice(0, MAX_OPEN_LINES), truncated }
}

export const renderThinking = (
  el: ElementTable,
  style: Style,
  entries: readonly ThinkingEntry[],
  scopeId: string,
  columns: number,
  fold?: Fold,
): RenderElement | null => {
  if (style.thinkingStyle === 'off' || entries.length === 0) return null
  const mode = style.thinkingStyle
  const maxTitle = Math.max(24, Math.min(MAX_SUMMARY_CHARS, columns - 18))
  const rows = entries.map(entry => {
    const label = thinkingLabel(entry, mode, maxTitle)
    const body = sanitizeThinking(entry.text).trim()
    if (!body || entry.redacted) {
      return <el.Text key={`think:${entry.id}`} dimColor italic>{label}</el.Text>
    }
    const { lines, truncated } = wrappedThinkingLines(body, columns - 4)
    const toggle = fold?.(`${scopeId}:think:${entry.id}`, lines.length, `think:${entry.id}`, {
      label,
      face: folded => <el.Text dimColor italic>{`${folded ? '▸' : '▾'} ${label}`}</el.Text>,
    })
    const opened = toggle ? !toggle.folded : mode === 'open'
    return (
      <el.Box key={`think:${entry.id}`} flexDirection="column">
        {toggle ? toggle.element : <el.Text dimColor italic>{`${opened ? '▾' : '▸'} ${label}`}</el.Text>}
        {opened ? (
          <el.Box paddingLeft={2} flexDirection="column">
            {lines.map((line, i) => <el.Text key={`l${i}`} dimColor italic>{line || ' '}</el.Text>)}
            {truncated ? <el.Text dimColor italic>{'…'}</el.Text> : null}
          </el.Box>
        ) : null}
      </el.Box>
    )
  })
  return rows.length === 1 ? rows[0]! : <el.Box flexDirection="column">{rows}</el.Box>
}
