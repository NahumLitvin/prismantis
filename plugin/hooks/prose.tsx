import type { ElementTable, RenderElement } from 'claude-code'
import { textRows, width } from './layout'
import type { Inline } from './markdown'
import { displayText, DRIVE_PATH, inlineText, pathSpellings } from './markdown'
import type { Style } from './theme'

export type ProseStyle = 'off' | 'shaped' | 'clauses' | 'highlight'

export type ProseLine = { depth: number; inline: Inline[] }

export type ProseSpanKind = 'plain' | 'joiner' | 'flipper' | 'number' | 'quote' | 'name' | 'aside'
export type ProseSpan = { kind: ProseSpanKind; text: string }

type Span = readonly [number, number]
type TextLook = { italic?: boolean; color?: string; bold?: boolean; dimColor?: boolean; strikethrough?: boolean }

export const CLAUSE_WIDTH = 76
const MIN_CLAUSE = 18
const MIN_TAIL = 12
const MIN_COORD_SIDE = 24
const MIN_ASIDE_BREAK = 28

const EN_FLIPPERS = [
  'cannot', 'nothing', 'nobody', 'nowhere', 'without', 'except', 'unless', 'never', 'none', 'only', 'must', 'not', 'nor', 'no',
  "can['’]t", "won['’]t", "don['’]t", "doesn['’]t", "didn['’]t", "isn['’]t", "aren['’]t", "wasn['’]t", "weren['’]t",
  "shouldn['’]t", "wouldn['’]t", "couldn['’]t", "haven['’]t", "hasn['’]t", "hadn['’]t",
]

const VI_FLIPPERS = [
  'trừ khi', 'ngoại trừ', 'bắt buộc', 'tuyệt đối', 'không', 'chẳng', 'chưa', 'đừng', 'phải', 'chỉ',
]

const EN_JOINERS = [
  'furthermore', 'otherwise', 'meanwhile', 'therefore', 'although', 'whenever', 'moreover', 'because', 'whereas', 'however',
  'instead', 'besides', 'though', 'unless', 'before', 'while', 'until', 'since', 'which', 'whose', 'where', 'after', 'still',
  'when', 'whom', 'once', 'thus', 'also', 'then', 'who', 'and', 'but', 'yet', 'nor', 'if', 'or', 'so',
]

const VI_JOINERS = [
  'tuy nhiên', 'trước khi', 'cho nên', 'trừ khi', 'sau khi', 'bởi vì', 'mặc dù', 'nhưng', 'do đó', 'hoặc', 'nên', 'nếu', 'khi', 'dù', 'mà', 'và', 'vì',
]

const WEAK_COORD = new Set(['and', 'or', 'và', 'hoặc'])

const WB_L = "(?<![\\p{L}\\p{N}_'’])"
const WB_R = "(?![\\p{L}\\p{N}_'’])"

const JOINER_SPLIT_RE = new RegExp(`${WB_L}(${[...VI_JOINERS, ...EN_JOINERS].join('|')})${WB_R}`, 'giu')
const FLIPPER_RE = new RegExp(`${WB_L}(?:${[...VI_FLIPPERS, ...EN_FLIPPERS].join('|')})${WB_R}`, 'giu')
const QUOTE_RE = /"[^"\n]{1,120}"|“[^”\n]{1,120}”/gu
const TOKEN_RE = new RegExp(
  [
    `(?<quote>"[^"\\n]{1,120}"|“[^”\\n]{1,120}”)`,
    `(?<number>${WB_L}(?:\\d{4}-\\d{2}-\\d{2}|[$€£¥₫]\\d[\\d,]*(?:\\.\\d+)?[KMBTkmbt]?|\\d[\\d,]*(?:\\.\\d+)?(?:%|\\s?(?:ms|us|ns|min|hrs?|days?|weeks?|months?|years?|mg|kg|ml|km|cm|mm|px|rem|em|GiB|MiB|KB|MB|GB|TB|s|g|k|M|B)))${WB_R})`,
    `(?<flipper>${WB_L}(?:${[...VI_FLIPPERS, ...EN_FLIPPERS].join('|')})${WB_R})`,
    `(?<joiner>${WB_L}(?:${[...VI_JOINERS, ...EN_JOINERS].join('|')})${WB_R})`,
    `(?<acronym>${WB_L}[A-Z]{2,}[0-9]*${WB_R})`,
    `(?<proper>${WB_L}[A-Z][\\p{Ll}]{2,}${WB_R})`,
  ].join('|'),
  'gu',
)
const SENTENCE_END = /[.!?](?=\s+[\p{Lu}\p{N}"“(])/gu
const SENTENCE_STOP = /[.!?:]\s*$/

const sliceInline = (nodes: Inline[], from: number, to: number): Inline[] => {
  const out: Inline[] = []
  let at = 0
  for (const n of nodes) {
    const length = inlineText([n]).length
    const a = Math.max(from - at, 0)
    const b = Math.min(to - at, length)
    at += length
    if (a >= b) continue
    if ('children' in n) out.push({ ...n, children: sliceInline(n.children, a, b) })
    else out.push({ ...n, text: n.text.slice(a, b) })
  }
  return out
}

const insideAny = (pos: number, ranges: readonly Span[]): boolean =>
  ranges.some(([a, b]) => pos >= a && pos < b)

const collectOpaque = (nodes: Inline[], at = 0, out: Span[] = []): Span[] => {
  for (const n of nodes) {
    const length = inlineText([n]).length
    if ('children' in n) collectOpaque(n.children, at, out)
    else if (n.kind !== 'text') out.push([at, at + length])
    at += length
  }
  return out
}

const collectParens = (raw: string, locked: readonly Span[]): Span[] => {
  const out: Span[] = []
  let start = -1
  let depth = 0
  for (let i = 0; i < raw.length; i++) {
    if (insideAny(i, locked)) continue
    if (raw[i] === '(') {
      if (depth === 0) start = i
      depth++
    } else if (raw[i] === ')' && depth > 0) {
      depth--
      if (depth === 0 && start >= 0) out.push([start, i + 1])
    }
  }
  return out
}

const protectedSpans = (nodes: Inline[], raw: string): { locked: Span[]; parens: Span[] } => {
  const locked = collectOpaque(nodes)
  for (const m of raw.matchAll(QUOTE_RE)) {
    if (!insideAny(m.index, locked)) locked.push([m.index, m.index + m[0].length])
  }
  const parens = collectParens(raw, locked)
  return { locked: [...locked, ...parens], parens }
}

const sentenceSpans = (raw: string, locked: readonly Span[]): Span[] => {
  const out: Span[] = []
  let start = 0
  for (const m of raw.matchAll(SENTENCE_END)) {
    if (insideAny(m.index, locked)) continue
    out.push([start, m.index + 1])
    start = m.index + 1
  }
  if (start < raw.length) out.push([start, raw.length])
  return out
}

const trimmedSpan = (raw: string, a: number, b: number): Span | null => {
  let start = a
  let end = b
  while (start < end && /\s/.test(raw[start]!)) start++
  while (end > start && /\s/.test(raw[end - 1]!)) end--
  return start < end ? [start, end] : null
}

const weakSplitAllowed = (raw: string, last: number, pos: number, end: number): boolean => {
  const before = raw.slice(last, pos).trimEnd()
  if (/[,;]$/.test(before)) return true
  return pos - last >= MIN_COORD_SIDE && end - pos >= MIN_COORD_SIDE
}

const splitCandidates = (raw: string, start: number, end: number, locked: readonly Span[], parens: readonly Span[]): { pos: number; weak: boolean }[] => {
  const candidates: { pos: number; weak: boolean }[] = []
  for (const m of raw.slice(start, end).matchAll(JOINER_SPLIT_RE)) {
    const pos = start + m.index
    if (!insideAny(pos, locked)) candidates.push({ pos, weak: WEAK_COORD.has(m[1]!.toLowerCase()) })
  }
  for (const [pa, pb] of parens) {
    if (pa > start && pb <= end && pb - pa >= MIN_ASIDE_BREAK) candidates.push({ pos: pa, weak: false })
  }
  return candidates.sort((x, y) => x.pos - y.pos)
}

const selectCuts = (raw: string, start: number, end: number, candidates: readonly { pos: number; weak: boolean }[]): number[] => {
  const cuts: number[] = []
  let last = start
  for (const { pos, weak } of candidates) {
    if (pos - last < MIN_CLAUSE || end - pos < MIN_TAIL) continue
    if (weak && !weakSplitAllowed(raw, last, pos, end)) continue
    cuts.push(pos)
    last = pos
  }
  return cuts
}

const splitSentence = (raw: string, a: number, b: number, locked: readonly Span[], parens: readonly Span[]): { depth: number; start: number; end: number }[] => {
  const trimmed = trimmedSpan(raw, a, b)
  if (!trimmed) return []
  const [start, end] = trimmed
  if (width(raw.slice(start, end)) <= CLAUSE_WIDTH) return [{ depth: 0, start, end }]

  const cuts = selectCuts(raw, start, end, splitCandidates(raw, start, end, locked, parens))
  if (!cuts.length) return [{ depth: 0, start, end }]

  const out: { depth: number; start: number; end: number }[] = []
  const points = [start, ...cuts, end]
  for (let i = 0; i < points.length - 1; i++) {
    const piece = trimmedSpan(raw, points[i]!, points[i + 1]!)
    if (piece) out.push({ depth: i === 0 ? 0 : 1, start: piece[0], end: piece[1] })
  }
  return out
}

export const shapeClauses = (nodes: Inline[]): ProseLine[] => {
  const raw = inlineText(nodes)
  if (width(raw) <= CLAUSE_WIDTH || !raw.trim()) return [{ depth: 0, inline: nodes }]
  const { locked, parens } = protectedSpans(nodes, raw)
  const parts = sentenceSpans(raw, locked).flatMap(([a, b]) => splitSentence(raw, a, b, locked, parens))
  if (parts.length <= 1) return [{ depth: 0, inline: nodes }]
  return parts.map(part => ({ depth: part.depth, inline: sliceInline(nodes, part.start, part.end) }))
}

const pushSpan = (out: ProseSpan[], kind: ProseSpanKind, text: string) => {
  if (!text) return
  const last = out[out.length - 1]
  if (last && last.kind === kind) last.text += text
  else out.push({ kind, text })
}

const isSentenceLead = (prefix: string, startOfSentence: boolean): boolean =>
  (startOfSentence && prefix.trim() === '') || SENTENCE_STOP.test(prefix)

const matchKind = (groups: Record<string, string | undefined>, prefix: string, startOfSentence: boolean): ProseSpanKind => {
  if (groups.quote) return 'quote'
  if (groups.number) return 'number'
  if (groups.flipper) return 'flipper'
  if (groups.joiner) return 'joiner'
  if (groups.acronym) return 'name'
  if (groups.proper && !isSentenceLead(prefix, startOfSentence)) return 'name'
  return 'plain'
}

const pathSpans = (text: string) => [...text.matchAll(DRIVE_PATH), ...pathSpellings(text)].map(m => ({ start: m.index, end: m.index + m[0].length }))

const tokenizeChunk = (text: string, startOfSentence: boolean, out: ProseSpan[]) => {
  const paths = pathSpans(text)
  let at = 0
  for (const m of text.matchAll(TOKEN_RE)) {
    const idx = m.index
    if (!m.groups!.quote && paths.some(p => idx < p.end && idx + m[0].length > p.start)) continue
    const kind = matchKind(m.groups!, text.slice(0, idx), startOfSentence)
    if (kind === 'plain') continue
    if (idx > at) pushSpan(out, 'plain', text.slice(at, idx))
    pushSpan(out, kind, m[0])
    at = idx + m[0].length
  }
  if (at < text.length) pushSpan(out, 'plain', text.slice(at))
}

const emitSegment = (seg: string, colorTokens: boolean, atSentenceStart: boolean, out: ProseSpan[]) => {
  if (!seg) return
  if (colorTokens) tokenizeChunk(seg, atSentenceStart, out)
  else pushSpan(out, 'plain', seg)
}

const pushPart = (parts: { aside: boolean; text: string }[], aside: boolean, text: string) => {
  if (text) parts.push({ aside, text })
}

const splitAsides = (text: string, asideDepth: number): { parts: { aside: boolean; text: string }[]; asideDepth: number } => {
  const parts: { aside: boolean; text: string }[] = []
  let depth = asideDepth
  let segStart = 0
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '(') {
      if (depth++ === 0) {
        pushPart(parts, false, text.slice(segStart, i))
        segStart = i
      }
      continue
    }
    if (ch === ')' && depth > 0 && --depth === 0) {
      pushPart(parts, true, text.slice(segStart, i + 1))
      segStart = i + 1
    }
  }
  pushPart(parts, depth > 0, text.slice(segStart))
  return { parts, asideDepth: depth }
}

export const tokenizeProse = (
  text: string,
  mode: Exclude<ProseStyle, 'off'>,
  asideDepth = 0,
  startOfSentence = false,
): { spans: ProseSpan[]; asideDepth: number } => {
  const out: ProseSpan[] = []
  if (mode === 'highlight') {
    tokenizeChunk(text, startOfSentence, out)
    return { spans: out, asideDepth }
  }
  const colorTokens = mode !== 'clauses'
  const { parts, asideDepth: nextDepth } = splitAsides(text, asideDepth)
  parts.forEach((part, i) => {
    if (part.aside) pushSpan(out, 'aside', part.text)
    else emitSegment(part.text, colorTokens, startOfSentence && i === 0, out)
  })
  return { spans: out, asideDepth: nextDepth }
}

export const tokenizeStrongFlippers = (text: string): ProseSpan[] => {
  const out: ProseSpan[] = []
  let at = 0
  for (const m of text.matchAll(FLIPPER_RE)) {
    if (m.index > at) pushSpan(out, 'plain', text.slice(at, m.index))
    pushSpan(out, 'flipper', m[0])
    at = m.index + m[0].length
  }
  if (at < text.length) pushSpan(out, 'plain', text.slice(at))
  return out
}

const spanLook = (kind: ProseSpanKind, style: Style): TextLook => {
  const t = style.theme
  switch (kind) {
    case 'joiner':
      return { color: t.accent }
    case 'flipper':
      return { color: t.diffRemoved ?? t.alertCaution ?? t.accent }
    case 'number':
      return { color: t.number }
    case 'quote':
      return { color: t.codeString ?? t.number }
    case 'name':
      return { color: t.codeCommand ?? t.heading }
    case 'aside':
      return { dimColor: true, italic: true }
    case 'plain':
      return {}
  }
}

const renderSpans = (el: ElementTable, style: Style, spans: ProseSpan[], keyBase: string): RenderElement[] =>
  spans.map((s, i) => {
    const props = spanLook(s.kind, style)
    return <el.Text key={`${keyBase}.p${i}`} {...props}>{s.text}</el.Text>
  })

const renderStrong = (
  el: ElementTable,
  style: Style,
  nodes: Inline[],
  keyBase: string,
  fallback: (nodes: Inline[], key: string) => RenderElement[],
): RenderElement => {
  if (style.proseStyle === 'clauses') {
    return <el.Text key={keyBase} bold color={style.theme.strong}>{fallback(nodes, keyBase)}</el.Text>
  }
  if (nodes.length === 1 && nodes[0]!.kind === 'text') {
    const spans = tokenizeStrongFlippers(nodes[0]!.text)
    if (spans.length === 1) {
      const only = spans[0]!
      const look = only.kind === 'flipper' ? spanLook('flipper', style) : { color: style.theme.strong }
      return <el.Text key={keyBase} bold {...look}>{only.text}</el.Text>
    }
    return <el.Text key={keyBase} bold color={style.theme.strong}>{renderSpans(el, style, spans, keyBase)}</el.Text>
  }
  return (
    <el.Text key={keyBase} bold color={style.theme.strong}>
      {nodes.flatMap((n, i) => {
        const k = `${keyBase}.${i}`
        if (n.kind !== 'text') return fallback([n], k)
        const spans = tokenizeStrongFlippers(n.text)
        if (spans.length === 1 && spans[0]!.kind === 'plain') return [<el.Text key={k}>{n.text}</el.Text>]
        return renderSpans(el, style, spans, k)
      })}
    </el.Text>
  )
}

const asideAfter = (n: Inline, mode: Exclude<ProseStyle, 'off'>, depth: number, atStart: boolean): number => {
  if (n.kind === 'text') return tokenizeProse(n.text, mode, depth, atStart).asideDepth
  if (n.kind !== 'strong' && n.kind !== 'emphasis' && n.kind !== 'strike') return depth
  return n.children.reduce((d, c) => asideAfter(c, mode, d, atStart), depth)
}

export const renderProseInline = (
  el: ElementTable,
  style: Style,
  nodes: Inline[],
  keyBase: string,
  fallback: (nodes: Inline[], key: string) => RenderElement[],
): RenderElement[] => {
  if (style.proseStyle === 'off') return fallback(nodes, keyBase)
  const mode = style.proseStyle
  let asideDepth = 0
  let atStart = true
  const out: RenderElement[] = []
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]!
    const k = `${keyBase}.${i}`
    if (n.kind === 'text') {
      const res = tokenizeProse(n.text, mode, asideDepth, atStart)
      asideDepth = res.asideDepth
      if (n.text.trim()) atStart = SENTENCE_STOP.test(n.text)
      if (res.spans.length === 1 && res.spans[0]!.kind === 'plain') out.push(<el.Text key={k}>{n.text}</el.Text>)
      else out.push(...renderSpans(el, style, res.spans, k))
    } else if (n.kind === 'strong') {
      out.push(renderStrong(el, style, n.children, k, fallback))
      asideDepth = asideAfter(n, mode, asideDepth, atStart)
      atStart = SENTENCE_STOP.test(inlineText(n.children))
    } else {
      out.push(...fallback([n], k))
      asideDepth = asideAfter(n, mode, asideDepth, atStart)
      atStart = false
    }
  }
  return out
}

export const proseHeight = (nodes: Inline[], w: number, mode: ProseStyle): number => {
  if (mode !== 'shaped' && mode !== 'clauses') return textRows(displayText(nodes), w)
  const lines = shapeClauses(nodes)
  return lines.reduce((sum, line) => sum + textRows(displayText(line.inline), Math.max(1, w - line.depth * 2)), 0)
}

export const renderProse = (
  el: ElementTable,
  style: Style,
  nodes: Inline[],
  key: string,
  look: TextLook,
  fallback: (nodes: Inline[], key: string) => RenderElement[],
): RenderElement | null => {
  if (style.proseStyle === 'off') return null
  const mode = style.proseStyle
  if (mode === 'highlight') {
    return <el.Text key={key} {...look}>{renderProseInline(el, style, nodes, key, fallback)}</el.Text>
  }
  const lines = shapeClauses(nodes)
  if (lines.length === 1) {
    return <el.Text key={key} {...look}>{renderProseInline(el, style, lines[0]!.inline, key, fallback)}</el.Text>
  }
  const guideColor = style.theme.rule ?? style.theme.tableRule
  const guideProps = guideColor ? { color: guideColor } : { dimColor: true }
  return (
    <el.Box key={key} flexDirection="column">
      {lines.map((line, i) => {
        const k = `${key}.c${i}`
        const body = <el.Text {...look}>{renderProseInline(el, style, line.inline, k, fallback)}</el.Text>
        if (line.depth === 0) return <el.Box key={k}>{body}</el.Box>
        return (
          <el.Box key={k} flexDirection="row">
            <el.Box flexShrink={0}><el.Text {...guideProps}>{'│ '.repeat(line.depth)}</el.Text></el.Box>
            {body}
          </el.Box>
        )
      })}
    </el.Box>
  )
}
