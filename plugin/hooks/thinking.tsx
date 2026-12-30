import type { ElementTable, RenderElement } from 'claude-code'

import { DEFAULT_COLUMNS, graphemes, width, wrapRanges } from './layout'
import { CONTROL } from './markdown'

export type ThinkingStyle = 'summary' | 'full' | 'native'

export type ThinkingItem = {
  id: string
  text: string
  durationMs?: number
}

export type NormMessage = {
  role: 'user' | 'assistant'
  text: string
  toolUses?: readonly { tool_use_id: string }[]
  uuid?: string
}

export type ApiBlock = {
  type: string
  thinking?: string
  text?: string
  id?: string
}

export type ApiMessage = {
  role: 'user' | 'assistant'
  content: string | readonly ApiBlock[]
}

export type TimelineEntry =
  | { kind: 'user' }
  | { kind: 'thinking'; uuid?: string; text: string; key: string }
  | { kind: 'tool'; uuid?: string; toolId: string }
  | { kind: 'text'; uuid?: string; text: string }
  | { kind: 'other'; uuid?: string }

export type ThinkingIndex = {
  timeline: readonly TimelineEntry[]
  byUuid: ReadonlyMap<string, number>
  byToolId: ReadonlyMap<string, number>
}

export type GroupThinking = {
  before: readonly ThinkingItem[]
  after: readonly ThinkingItem[]
}

export type ThinkingToggle = (id: string, folded: boolean, label: string, face: RenderElement) => RenderElement

export const EMPTY_THINKING_INDEX: ThinkingIndex = {
  timeline: [],
  byUuid: new Map(),
  byToolId: new Map(),
}

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const DERIVED_TAIL = '00000000'
const FIRST_BLOCK_TAIL = '000000000000'

export const rowId = (id: string): string =>
  UUID.test(id) && !id.startsWith(DERIVED_TAIL, 24) ? `${id.slice(0, 24)}${FIRST_BLOCK_TAIL}` : id

export const cleanThinking = (raw: string): string => raw.replace(CONTROL, '')

export const thinkingTextKey = (raw: string): string => cleanThinking(raw).trim().replace(/\s+/g, ' ').slice(0, 200)

export const firstSentence = (raw: string): string => {
  const cleaned = cleanThinking(raw).trim().replace(/\s+/g, ' ')
  const match = /^.*?(?:[.?!](?=\s|$)|[\u3002\uff1f\uff01])/.exec(cleaned)
  return match ? match[0] : cleaned
}

export const formatThoughtDuration = (durationMs?: number): string => {
  if (!durationMs || durationMs <= 0) return ''
  const seconds = Math.max(1, Math.round(durationMs / 1000))
  return seconds < 60 ? `Thought for ${seconds}s` : `Thought for ${Math.floor(seconds / 60)}m ${seconds % 60}s`
}

export const truncateColumns = (text: string, maxCols: number): string => {
  if (width(text) <= maxCols) return text
  const limit = Math.max(1, maxCols - 1)
  let used = 0
  let out = ''
  for (const g of graphemes(text)) {
    const w = width(g)
    if (used + w > limit) break
    out += g
    used += w
  }
  return `${out}…`
}

const apiBlockToEntry = (block: ApiBlock): TimelineEntry => {
  if (block.type === 'thinking' && typeof block.thinking === 'string') {
    const cleaned = cleanThinking(block.thinking)
    if (cleaned.trim()) return { kind: 'thinking', text: cleaned, key: thinkingTextKey(cleaned) }
  }
  if (block.type === 'tool_use' && typeof block.id === 'string') return { kind: 'tool', toolId: block.id }
  if (block.type === 'text' && typeof block.text === 'string') return { kind: 'text', text: block.text }
  return { kind: 'other' }
}

const isUserPrompt = (msg: ApiMessage): boolean =>
  typeof msg.content === 'string' || msg.content.some(block => block.type !== 'tool_result')

const flattenApi = (api: readonly ApiMessage[]): { timeline: TimelineEntry[]; assistantIndices: number[] } => {
  const timeline: TimelineEntry[] = []
  const assistantIndices: number[] = []
  for (const msg of api) {
    if (msg.role === 'user') {
      if (isUserPrompt(msg)) timeline.push({ kind: 'user' })
      continue
    }
    if (!Array.isArray(msg.content)) continue
    for (const block of msg.content) {
      assistantIndices.push(timeline.length)
      timeline.push(apiBlockToEntry(block))
    }
  }
  return { timeline, assistantIndices }
}

const findStartOffset = (normAsst: readonly NormMessage[], timeline: readonly TimelineEntry[], assistantIndices: readonly number[]): number => {
  if (normAsst.length === assistantIndices.length) return 0
  for (let ni = 0; ni < normAsst.length; ni++) {
    const toolId = normAsst[ni]?.toolUses?.[0]?.tool_use_id
    if (!toolId) continue
    const ai = assistantIndices.findIndex(ti => {
      const entry = timeline[ti]
      return entry?.kind === 'tool' && entry.toolId === toolId
    })
    if (ai >= 0) return Math.max(0, ai - ni)
  }
  return Math.max(0, assistantIndices.length - normAsst.length)
}

const findEntryIndex = (timeline: readonly TimelineEntry[], assistantIndices: readonly number[], from: number, match: (entry: TimelineEntry) => boolean): number => {
  for (let j = from; j < assistantIndices.length; j++) {
    const entry = timeline[assistantIndices[j]!]
    if (entry && match(entry)) return j
  }
  return -1
}

const findToolSpan = (timeline: readonly TimelineEntry[], assistantIndices: readonly number[], from: number, tools: readonly { tool_use_id: string }[]): { first: number; last: number } | null => {
  let first = -1
  let last = from - 1
  for (const tool of tools) {
    const found = findEntryIndex(timeline, assistantIndices, Math.max(from, last + 1), entry => entry.kind === 'tool' && entry.toolId === tool.tool_use_id)
    if (found < 0) continue
    if (first < 0) first = found
    last = found
  }
  return first >= 0 ? { first, last } : null
}

const findAnchor = (timeline: readonly TimelineEntry[], assistantIndices: readonly number[], from: number, norm: NormMessage): { first: number; last: number } | null => {
  const tools = norm.toolUses ?? []
  if (tools.length > 0) return findToolSpan(timeline, assistantIndices, from, tools)
  const idx = norm.text
    ? findEntryIndex(timeline, assistantIndices, from, entry => entry.kind === 'text' && entry.text === norm.text)
    : findEntryIndex(timeline, assistantIndices, from, entry => entry.kind === 'thinking' || entry.kind === 'other')
  return idx >= 0 ? { first: idx, last: idx } : null
}

const pairUuids = (normAsst: readonly NormMessage[], timeline: TimelineEntry[], assistantIndices: readonly number[]): void => {
  let ai = findStartOffset(normAsst, timeline, assistantIndices)
  for (const row of normAsst) {
    if (ai >= assistantIndices.length) break
    const matched = findAnchor(timeline, assistantIndices, ai, row)
    if (!matched) continue
    const entry = timeline[assistantIndices[matched.first]!]
    if (entry && entry.kind !== 'user' && row.uuid) entry.uuid = rowId(row.uuid)
    ai = matched.last + 1
  }
}

export const buildThinkingIndex = (norm: readonly NormMessage[], api: readonly ApiMessage[]): ThinkingIndex => {
  const { timeline, assistantIndices } = flattenApi(api)
  const normAsst = norm.filter(m => m.role === 'assistant')
  pairUuids(normAsst, timeline, assistantIndices)
  const byUuid = new Map<string, number>()
  const byToolId = new Map<string, number>()
  for (let i = 0; i < timeline.length; i++) {
    const entry = timeline[i]!
    if (entry.kind === 'user') continue
    if (entry.uuid) byUuid.set(entry.uuid, i)
    if (entry.kind === 'tool') byToolId.set(entry.toolId, i)
  }
  return { timeline, byUuid, byToolId }
}

export const groupUuidOf = (requestId: string): string =>
  requestId.startsWith('collapsed-') ? rowId(requestId.slice('collapsed-'.length)) : ''

const resolveGroupStart = (
  index: ThinkingIndex,
  startUuid: string,
  callIds: readonly string[],
  seenAssistants: ReadonlySet<string>,
  seenGroups: ReadonlySet<string>,
): number => {
  const direct = startUuid ? index.byUuid.get(startUuid) : undefined
  if (direct !== undefined) return direct
  const firstCall = callIds[0]
  const byCall = firstCall ? index.byToolId.get(firstCall) : undefined
  if (byCall === undefined) return -1
  let start = byCall
  while (start > 0) {
    const prev = index.timeline[start - 1]
    if (!prev || prev.kind !== 'thinking') break
    if (prev.uuid && (seenAssistants.has(prev.uuid) || seenGroups.has(prev.uuid))) break
    start--
  }
  return start
}

const lastCallPosition = (index: ThinkingIndex, startIdx: number, callIds: readonly string[]): number => {
  let last = -1
  for (const id of callIds) {
    const pos = index.byToolId.get(id)
    if (pos !== undefined && pos >= startIdx && pos > last) last = pos
  }
  return last
}

const stopsWalk = (
  entry: TimelineEntry,
  atStart: boolean,
  callSet: ReadonlySet<string>,
  seenAssistants: ReadonlySet<string>,
  seenGroups: ReadonlySet<string>,
): boolean => {
  if (entry.kind === 'user' || entry.kind === 'text') return true
  if (entry.kind === 'tool') return !callSet.has(entry.toolId)
  if (entry.uuid && seenAssistants.has(entry.uuid)) return true
  if (!atStart && entry.uuid && seenGroups.has(entry.uuid)) return true
  return false
}

export const thinkingForGroup = (
  index: ThinkingIndex,
  requestId: string,
  callIds: readonly string[],
  seenAssistants: ReadonlySet<string>,
  seenGroups: ReadonlySet<string>,
  durations: ReadonlyMap<string, number>,
): GroupThinking => {
  const startUuid = groupUuidOf(requestId)
  const startIdx = resolveGroupStart(index, startUuid, callIds, seenAssistants, seenGroups)
  if (startIdx < 0) return { before: [], after: [] }
  const callSet = new Set(callIds)
  const lastCallIdx = lastCallPosition(index, startIdx, callIds)
  const before: ThinkingItem[] = []
  const after: ThinkingItem[] = []
  for (let i = startIdx; i < index.timeline.length; i++) {
    const entry = index.timeline[i]!
    if (stopsWalk(entry, i === startIdx, callSet, seenAssistants, seenGroups)) break
    if (entry.kind !== 'thinking') continue
    const item: ThinkingItem = { id: entry.uuid ?? `${requestId}:${i}`, text: entry.text, durationMs: durations.get(entry.key) }
    if (lastCallIdx < 0 || i < lastCallIdx) before.push(item)
    else after.push(item)
  }
  return { before, after }
}

const renderCollapsedThinking = (el: ElementTable, item: ThinkingItem, columns: number): { label: string; face: RenderElement } => {
  const duration = formatThoughtDuration(item.durationMs)
  const suffix = duration ? ` · ${duration}` : ''
  const maxSummary = Math.max(12, columns - 2 - width(suffix))
  const head = truncateColumns(firstSentence(item.text), maxSummary)
  const label = `∴ ${head}${suffix}`
  const face = (
    <el.Text dimColor wrap="truncate-end">
      <el.Text dimColor italic>{`∴ ${head}`}</el.Text>
      {suffix ? <el.Text dimColor>{suffix}</el.Text> : null}
    </el.Text>
  )
  return { label, face }
}

const renderExpandedThinking = (el: ElementTable, item: ThinkingItem, columns: number): { label: string; face: RenderElement } => {
  const duration = formatThoughtDuration(item.durationMs)
  const cleaned = cleanThinking(item.text).trim()
  const rows = wrapRanges(cleaned, Math.max(12, columns - 2)).map(([from, to]) => cleaned.slice(from, to))
  const lead = firstSentence(cleaned)
  const label = duration ? `∴ ${lead} · ${duration}` : `∴ ${lead}`
  const face = (
    <el.Text dimColor>
      <el.Text dimColor italic>{`∴ ${rows.join('\n  ')}`}</el.Text>
      {duration ? <el.Text dimColor>{`\n  ${duration}`}</el.Text> : null}
    </el.Text>
  )
  return { label, face }
}

export const renderThinkingList = (
  el: ElementTable,
  items: readonly ThinkingItem[],
  style: ThinkingStyle,
  open: readonly string[],
  toggle: ThinkingToggle,
  columns = DEFAULT_COLUMNS,
): RenderElement[] =>
  items.map(item => {
    const foldId = `think:${style}:${item.id}`
    const toggled = open.includes(foldId)
    const folded = style === 'full' ? toggled : !toggled
    const drawn = folded ? renderCollapsedThinking(el, item, columns) : renderExpandedThinking(el, item, columns)
    return toggle(foldId, folded, drawn.label, drawn.face)
  })
