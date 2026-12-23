export type FlowStep = { number?: string; text: string; detail: string }
export type FlowLink = { label: string; dotted: boolean }
export type FlowPanel = { title?: string; steps: FlowStep[]; links: FlowLink[] }
export type FlowPath = { panels: FlowPanel[]; links: FlowLink[] }

type Edge = FlowLink & { from: string; to: string }
type Graph = { labels: Map<string, string>; homes: Map<string, string>; groups: Map<string, string>; edges: Edge[] }

const MIN_STEPS = 3
const ID = /[\p{L}\p{N}_]+(?:[-.](?=[\p{L}\p{N}_])[\p{L}\p{N}_]+)*/uy
const SHAPES = [['([', '])'], ['[[', ']]'], ['[(', ')]'], ['((', '))'], ['{{', '}}'], ['[', ']'], ['(', ')'], ['{', '}']] as const
const CLASS = /:::[\w-]+/y
const ARROW = /\s*(--+>|==+>|-\.+->)\s*(?:\|([^|]*)\|\s*)?/y
const LABELED_ARROW = /\s*(--|==|-\.)(?![ox]\s)\s*("[^"]*"\s*|[^\s"|<>=.-][^"|<>]*?)(?:--+>|==+>|\.+->)\s*/y
const IGNORED = /^(?:(?:style|classDef|class|linkStyle)\s[^;]*$|direction\s+(?:TB|TD|BT|LR|RL)$)/
const HEADER = /^(?:flowchart|graph)(?:[ \t]+(?:TB|TD|BT|LR|RL))?;?$/

const GAP_BEFORE_TITLE = / +(?=\[)/y

type Cursor = { text: string; at: number }

const take = (c: Cursor, pattern: RegExp): RegExpExecArray | null => {
  pattern.lastIndex = c.at
  const m = pattern.exec(c.text)
  if (m) c.at = pattern.lastIndex
  return m
}

const unquoted = (text: string): string => text.trim().replace(/^"(`?)([^]*)\1"$/, '$2').trim()

const takeLabel = (c: Cursor): string | null | undefined => {
  const shape = SHAPES.find(([open]) => c.text.startsWith(open, c.at))
  if (!shape) return undefined
  const [open, close] = shape
  const start = c.at + open.length
  const quoted = /^\s*"[^"]*"\s*/.exec(c.text.slice(start))?.[0]
  const end = quoted === undefined ? c.text.indexOf(close, start) : start + quoted.length
  if (end < 0 || !c.text.startsWith(close, end)) return null
  const label = c.text.slice(start, end)
  if (quoted === undefined && (/["[\]{}|]/.test(label) || /^[/\\(]/.test(label))) return null
  c.at = end + close.length
  return unquoted(label)
}

const takeNode = (c: Cursor, g: Graph, home: string | undefined): string | null => {
  const id = take(c, ID)?.[0]
  if (id === undefined) return null
  const label = takeLabel(c)
  if (label === null || (label !== undefined && g.groups.has(id))) return null
  if (label !== undefined || !g.labels.has(id)) g.labels.set(id, label ?? id)
  if (home !== undefined && !g.homes.has(id)) g.homes.set(id, home)
  take(c, CLASS)
  return id
}

const takeArrow = (c: Cursor): FlowLink | null => {
  const m = take(c, ARROW) ?? take(c, LABELED_ARROW)
  if (m?.[2] && !m[2].startsWith('"') && /--|==|-\.|\.-/.test(m[2])) return null
  return m && { label: unquoted(m[2] ?? ''), dotted: m[1]!.startsWith('-.') }
}

const readStatement = (text: string, g: Graph, home: string | undefined): boolean => {
  const c = { text, at: 0 }
  let from = takeNode(c, g, home)
  while (from !== null && c.at < text.length) {
    const link = takeArrow(c)
    const to = link && takeNode(c, g, home)
    if (!link || to === null) return false
    g.edges.push({ ...link, from, to })
    from = to
  }
  return from !== null
}

const readGroup = (text: string, g: Graph): string | null => {
  const c = { text, at: 0 }
  const id = take(c, ID)?.[0]
  take(c, GAP_BEFORE_TITLE)
  const title = id === undefined ? undefined : takeLabel(c)
  const whole = c.at < text.length || title === null || id === undefined
  const name = whole ? unquoted(text) : id
  if (!name || (whole && /[[\](){}|]/.test(text)) || g.groups.has(name)) return null
  g.groups.set(name, whole ? name : (title ?? name))
  return name
}

type Reading = { g: Graph; home?: string }

const readLine = (line: string, at: Reading): boolean => {
  const group = /^subgraph(?:\s+(.*))?$/.exec(line)
  if (group) {
    const name = at.home === undefined ? readGroup(group[1] ?? '', at.g) : null
    at.home = name ?? undefined
    return name !== null
  }
  if (line === 'end') {
    const open = at.home !== undefined
    at.home = undefined
    return open
  }
  return IGNORED.test(line) || readStatement(line, at.g, at.home)
}

const readGraph = (source: string): Graph | null => {
  const [header = '', ...lines] = source.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('%%'))
  const at: Reading = { g: { labels: new Map(), homes: new Map(), groups: new Map(), edges: [] } }
  return HEADER.test(header) && lines.every(l => readLine(l.replace(/;$/, '').trimEnd(), at)) && at.home === undefined ? at.g : null
}

const walk = (nodes: readonly string[], edges: readonly Edge[]): { order: string[]; links: FlowLink[] } | null => {
  const next = new Map(edges.map(e => [e.from, e]))
  const targets = new Set(edges.map(e => e.to))
  if (edges.length !== nodes.length - 1 || next.size !== edges.length || targets.size !== edges.length) return null
  const order = nodes.filter(n => !targets.has(n))
  const links: FlowLink[] = []
  for (let edge = next.get(order[0]!); edge; edge = next.get(edge.to)) {
    order.push(edge.to)
    links.push({ label: edge.label, dotted: edge.dotted })
  }
  return order.length === nodes.length ? { order, links } : null
}

const groupEnds = (g: Graph): Map<string, { first: string; last: string }> | null => {
  const ends = new Map<string, { first: string; last: string }>()
  for (const name of g.groups.keys()) {
    const nodes = [...g.labels.keys()].filter(n => g.homes.get(n) === name)
    const path = walk(nodes, g.edges.filter(e => g.homes.get(e.from) === name && g.homes.get(e.to) === name))
    if (!path) return null
    ends.set(name, { first: path.order[0]!, last: path.order.at(-1)! })
  }
  return ends
}

type Read = (text: string) => string

const partsOf = (label: string, read: Read): string[] => label.split(/<br\s*\/?>|\\n/i).map(part => read(part).replace(/\s+/g, ' ').trim()).filter(Boolean)

const lineOf = (label: string, read: Read): string => partsOf(label, read).join(' ')

const stepOf = (label: string, read: Read): FlowStep => {
  const [first = '', ...rest] = partsOf(label, read)
  const numbered = /^(\d{1,3})\.\s+(\S.*)$/.exec(first)
  return { ...(numbered ? { number: numbered[1]! } : {}), text: numbered?.[2] ?? first, detail: rest.join(' ') }
}

const homesNest = (g: Graph): boolean => [...g.groups.keys()].some(name => g.homes.has(name))

const straightened = (g: Graph): { order: string[]; links: FlowLink[] } | null => {
  if (homesNest(g)) return null
  for (const name of g.groups.keys()) g.labels.delete(name)
  const ends = g.labels.size < MIN_STEPS ? null : groupEnds(g)
  return ends && walk([...g.labels.keys()], g.edges.map(e => ({ ...e, from: ends.get(e.from)?.last ?? e.from, to: ends.get(e.to)?.first ?? e.to })))
}

export const flowPath = (source: string, read: Read = text => text): FlowPath | null => {
  const g = readGraph(source)
  const path = g && straightened(g)
  if (!g || !path) return null
  const homes = path.order.map(id => g.homes.get(id))
  const starts = homes.flatMap((home, i) => (i === 0 || home !== homes[i - 1] ? [i] : []))
  const grouped = starts.flatMap(i => homes[i] ?? [])
  if (new Set(grouped).size !== grouped.length) return null
  const steps = path.order.map(id => stepOf(g.labels.get(id)!, read))
  const links = path.links.map(link => ({ ...link, label: lineOf(link.label, read) }))
  const panels = starts.map((start, k) => {
    const end = starts[k + 1] ?? steps.length
    const home = homes[start]
    return { ...(home === undefined ? {} : { title: lineOf(g.groups.get(home)!, read) }), steps: steps.slice(start, end), links: links.slice(start, end - 1) }
  })
  return { panels, links: starts.slice(1).map(start => links[start - 1]!) }
}
