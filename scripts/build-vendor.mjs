import { build, transformSync } from 'esbuild'
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'

const bundledPackages = new Set()
const track = result => {
  for (const input of Object.keys(result.metafile.inputs)) {
    const match = /node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(input)
    if (match) bundledPackages.add(match[1])
  }
}

const XYCHART = /beautiful-mermaid\/src\/ascii\/xychart\.ts$/
const SIZE = ['const PLOT_WIDTH = 60', 'const PLOT_HEIGHT = 20']
const BAR_SCALE = [
  [
    `  const yTicks = niceTickValues(yRange.min, yRange.max)
  const yLabels = yTicks.map(v => formatTickValue(v))
  const yGutter = Math.max(...yLabels.map(l => l.length)) + 1

  const plotW = Math.max(PLOT_WIDTH, dataCount * 6)
  const plotH = PLOT_HEIGHT
`,
    `  const rawTicks = niceTickValues(yRange.min, yRange.max)
  const step = rawTicks.length > 1 ? rawTicks[1]! - rawTicks[0]! : Math.abs(yRange.max - yRange.min) || 1
  const lo = Math.floor(yRange.min / step + 1e-9) * step
  const hi = Math.max(lo + step, Math.ceil(yRange.max / step - 1e-9) * step)
  const intervals = Math.round((hi - lo) / step)
  const yTicks = Array.from({ length: intervals + 1 }, (_, i) => Math.round((lo + i * step) * 1e10) / 1e10)
  const yLabels = yTicks.map(v => formatTickValue(v))
  const yGutter = Math.max(...yLabels.map(l => l.length)) + 1

  const plotW = Math.max(PLOT_WIDTH, dataCount * 6)
  const perTick = Math.max(1, Math.round(PLOT_HEIGHT / intervals))
  const plotH = intervals * perTick
  const unit = step / perTick
  const level = (v: number): number => (v - lo) / unit
  const base = level(Math.min(Math.max(0, lo), hi))
  const zero = Math.round(base) - 1
`,
  ],
  [
    `  const valueToRow = (v: number): number => {
    const t = (v - yRange.min) / (yRange.max - yRange.min || 1)
    return Math.round(t * (plotH - 1))
  }
`,
    `  const valueToRow = (v: number): number => Math.min(plotH - 1, Math.max(-1, Math.round(level(v)) - 1))
`,
  ],
  [
    `    const row = valueToRow(tick)
    if (row < 0 || row >= plotH) continue
    const displayRow = plotTop + (plotH - 1 - row)
    const label = formatTickValue(tick)
    // Tick mark on axis
    set(canvas, roles, displayRow, plotLeft - 1, row === 0 ? ch.origin : ch.yTick, 'border')
`,
    `    const row = Math.round(level(tick)) - 1
    if (row < -1 || row >= plotH) continue
    const displayRow = plotTop + (plotH - 1 - row)
    const label = formatTickValue(tick)
    set(canvas, roles, displayRow, plotLeft - 1, row === -1 || row === zero ? ch.origin : ch.yTick, 'border')
`,
  ],
  [
    `    const row = valueToRow(tick)
    if (row < 0 || row >= plotH) continue
    const displayRow = plotTop + (plotH - 1 - row)
    for (let c = plotLeft; c < plotLeft + bandW * dataCount; c++) {
      if (get(canvas, displayRow, c) === ' ') {
        set(canvas, roles, displayRow, c, ch.grid, 'line')
`,
    `    const row = Math.round(level(tick)) - 1
    if (row < 0 || row >= plotH) continue
    const displayRow = plotTop + (plotH - 1 - row)
    for (let c = plotLeft; c < plotLeft + bandW * dataCount; c++) {
      if (get(canvas, displayRow, c) === ' ') {
        set(canvas, roles, displayRow, c, row === zero ? ch.hLine : ch.grid, row === zero ? 'border' : 'line')
`,
  ],
  [
    `    const baseRow = valueToRow(Math.max(0, yRange.min))
`,
    '',
  ],
  [
    `        const valRow = valueToRow(entry.data[i]!)
        const fromRow = Math.min(baseRow, valRow)
        const toRow = Math.max(baseRow, valRow)

        for (let row = fromRow; row <= toRow; row++) {
          const displayRow = plotTop + (plotH - 1 - row)
          for (let c = bx; c < bx + singleBarW; c++) {
            set(canvas, roles, displayRow, c, ch.bar, 'arrow', hexColors, hexColor)
          }
        }
`,
    `        const exact = level(entry.data[i]!)
        const step = ch === ASC || exact < base ? 2 : 8
        const value = exact < base ? Math.ceil(exact * 2 - 1e-9) / 2 : Math.floor(exact * step + 1e-9) / step
        const from = Math.max(0, Math.min(base, value))
        const to = Math.min(plotH, Math.max(base, value))

        for (let row = -1; row < plotH; row++) {
          const low = from <= row + 0.5 + 1e-9 && to >= row + 1 - 1e-9
          const high = from <= row + 1 + 1e-9 && to >= row + 1.5 - 1e-9
          const glyph = ch === ASC ? (value < base ? high : low) && ch.bar : low && high ? ch.bar : low ? '▄' : high && '▀'
          const part = step === 8 && value > base ? Math.round((value - row - 0.5) * 8) : 8
          const drawn = part > 0 && part < 8 && row >= from - 0.5 - 1e-9 ? ' ▁▂▃▄▅▆▇'[part] : glyph
          if (!drawn) continue
          const displayRow = plotTop + (plotH - 1 - row)
          for (let c = bx; c < bx + singleBarW; c++) {
            set(canvas, roles, displayRow, c, drawn, 'arrow', hexColors, hexColor)
          }
        }
`,
  ],
  [
    `  const drawAt = (col: number, row: number, char: string) => {
    const displayRow = plotTop + (plotH - 1 - row)
    if (displayRow >= 0 && col >= plotLeft && col < plotLeft + plotTotalW) {
`,
    `  const drawAt = (col: number, row: number, char: string) => {
    const displayRow = plotTop + (plotH - 1 - row)
    if (displayRow >= 0 && col >= plotLeft && col < plotLeft + plotTotalW && !(ch.bar + '▀▁▂▃▄▅▆▇').includes(get(canvas, displayRow, col))) {
`,
  ],
]
const XY_PARSER = /beautiful-mermaid\/src\/xychart\/parser\.ts$/
const SERIES_NAMES = ['bar', 'line'].map(kind => [
  `const ${kind}Match = line.match(/^${kind}\\s+\\[([^\\]]+)\\]/)`,
  `series.push({ type: '${kind}', data: parseNumericArray(${kind}Match[1]!) })`,
  `const ${kind}Match = line.match(/^${kind}\\s+(?:"([^"]*)"\\s*|([^\\s"[]+)\\s+)?\\[([^\\]]+)\\]/)`,
  `series.push({ type: '${kind}', name: ${kind}Match[1] ?? ${kind}Match[2], data: parseNumericArray(${kind}Match[3]!) })`,
])
const LEGEND_NAMES = [['label: `Bar ${barIdx + 1}`', 'label: s.name || `Bar ${barIdx + 1}`'], ['label: `Line ${lineIdx + 1}`', 'label: s.name || `Line ${lineIdx + 1}`']]
const CANVAS = /beautiful-mermaid\/src\/ascii\/canvas\.ts$/
const CANVAS_ANCHOR = 'export function isJunctionChar('
const CLEAR_LABEL_GAPS = `export function clearLabelGaps(canvas: Canvas, label: Canvas): void {
  for (let y = 0; y < (label[0]?.length ?? 0); y++) {
    const xs = label.map((col, x) => (col[y] !== ' ' ? x : -1)).filter(x => x >= 0)
    if (xs.length === 0) continue
    for (let x = xs[0]!; x <= xs[xs.length - 1]!; x++) {
      if (label[x]![y] === ' ' && !isAlphanumeric(canvas[x]![y]!)) canvas[x]![y] = ' '
    }
  }
}
`
const DRAW = /beautiful-mermaid\/src\/ascii\/draw\.ts$/
const DRAW_ANCHOR = '  graph.canvas = mergeCanvases(graph.canvas, zero, useAscii, ...labelCanvases)'
const DRAW_IMPORT = 'import { mkCanvas, copyCanvas,'
const HEAP_LENGTH = '  get length(): number {'
const PATHFINDER = /beautiful-mermaid\/src\/ascii\/pathfinder\.ts$/
const PATH_LOOP = `  while (pq.length > 0) {
    const current = pq.pop()!.coord
`
const GRID = /beautiful-mermaid\/src\/ascii\/grid\.ts$/
const LEVELS = 'new Array(100).fill(0)'
const PATH_ROW = 'Math.floor(graph.config.paddingY / 2)'
const PATH_COLUMN = 'Math.floor(graph.config.paddingX / 2)'
const ROOT_SCAN = `  for (const node of graph.nodes) {
    if (!nodesFound.has(node.name)) {`
const ROOTS_FIRST = `  const targets = new Set(graph.edges.map(e => e.to))
  for (const node of [...graph.nodes].sort((a, b) => Number(targets.has(a)) - Number(targets.has(b)))) {
    if (!nodesFound.has(node.name)) {`
const SUBGRAPH_OVERHEAD = `      basePadding += subgraphOverhead
    }
`
const STACKED_GAP = `${SUBGRAPH_OVERHEAD}    basePadding = Math.max(basePadding, stackedSubgraphGap(graph, node))
`
const OUTSIDE_EDGE = 'function hasIncomingEdgeFromOutsideSubgraph('
const STACKED_GAP_FN = `function subgraphDepth(sg: AsciiSubgraph | null): number {
  let depth = 0
  for (let s = sg; s; s = s.parent) depth++
  return depth
}

const rootOf = new WeakMap<AsciiNode, AsciiSubgraph | null>()

function rootSubgraph(graph: AsciiGraph, node: AsciiNode): AsciiSubgraph | null {
  if (rootOf.has(node)) return rootOf.get(node)!
  let sg = getNodeSubgraph(graph, node)
  while (sg?.parent) sg = sg.parent
  rootOf.set(node, sg)
  return sg
}

function stackedSubgraphGap(graph: AsciiGraph, node: AsciiNode): number {
  const root = rootSubgraph(graph, node)
  const gc = node.gridCoord!
  if (!root) return 0
  const mine = graph.nodes.filter(n => n.gridCoord && rootSubgraph(graph, n) === root)
  if (mine.some(n => n.gridCoord!.y < gc.y)) return 0
  const left = Math.min(...mine.map(n => n.gridCoord!.x))
  const right = Math.max(...mine.map(n => n.gridCoord!.x)) + 2
  const above = graph.nodes.filter(n => n.gridCoord && n.gridCoord.y + 4 === gc.y && n.gridCoord.x <= right && n.gridCoord.x + 2 >= left && rootSubgraph(graph, n) !== root)
  if (above.length === 0) return 0
  const below = Math.max(...above.map(n => subgraphDepth(getNodeSubgraph(graph, n))))
  return 4 * subgraphDepth(getNodeSubgraph(graph, node)) + (below > 0 ? 2 * below + 1 : 0)
}

`
const MAPPING = 'export function createMapping(graph: AsciiGraph): void {\n'
const SHARED_LABELS = `${MAPPING}  const firstEdge = new Map<string, AsciiGraph['edges'][number]>()
  for (const edge of graph.edges) {
    const key = \`\${edge.from.name} \${edge.to.name}\`
    const first = firstEdge.get(key)
    if (!first) firstEdge.set(key, edge)
    else if (edge.text) [first.text, edge.text] = [first.text ? \`\${first.text} / \${edge.text}\` : edge.text, '']
  }
`
const EDGE_ROUTING = /beautiful-mermaid\/src\/ascii\/edge-routing\.ts$/
const LABEL_WIDTH = [
  [
    '  const lenLabel = edge.text.length\n',
    "  const lenLabel = Math.max(...edge.text.split('\\n').map(l => l.length))\n",
  ],
  [
    '  graph.columnWidth.set(middleX, Math.max(current, lenLabel + 2))\n',
    `  graph.columnWidth.set(middleX, Math.max(current, lenLabel + 2))
  const width = (x: number) => graph.columnWidth.get(x) ?? 0
  const between = (from: number, to: number) => Array.from({ length: Math.max(0, to - from - 1) }, (_, i) => width(from + 1 + i)).reduce((a, b) => a + b, 0)
  const span = () => (minX === maxX ? width(minX) : width(minX) - Math.floor(width(minX) / 2) + between(minX, maxX) + Math.floor(width(maxX) / 2))
  const [prev, last] = edge.path.slice(-2)
  const intoLabel = !!prev && !!last && last.x < prev.x && largestLine.some(p => p.x === last.x && p.y === last.y)
  const room = lenLabel + (minX !== maxX && intoLabel ? 4 : 2)
  while (span() < room) graph.columnWidth.set(middleX, width(middleX) + 1)
`,
  ],
  [
    '    const fallbackSegments = segments.filter(s => s.width >= lenLabel)\n',
    "    const fitting = segments.filter(s => s.width >= lenLabel)\n    const unstacked = fitting.filter(s => !cramped(s))\n    const fallbackSegments = unstacked.length > 0 ? unstacked : fitting\n",
  ],
  [
    '  const suitableSegments = segments.filter(s => s.width >= lenLabel && s.index > 1)\n',
    "  const stacked = edge.text.includes('\\n')\n  const rows = (s: (typeof segments)[number]) => Array.from({ length: Math.abs(s.line[0].y - s.line[1].y) + 1 }, (_, i) => graph.rowHeight.get(Math.min(s.line[0].y, s.line[1].y) + i) ?? 0).reduce((a, b) => a + b, 0)\n  const cramped = (s: (typeof segments)[number]) => s.isVertical && (stacked || rows(s) < 4)\n  const suitableSegments = segments.filter(s => s.width >= lenLabel && s.index > 1 && !cramped(s))\n",
  ],
  [
    `      segments.sort((a, b) => b.width - a.width)
      largestLine = segments[0]?.line ?? [edge.path[0]!, edge.path[1]!]
`,
    `      const inner = segments.filter(s => s.index > 1 && s.index < pathLen - 1 && !cramped(s))
      const pool = inner.length > 0 ? inner : segments
      pool.sort((a, b) => b.width - a.width)
      largestLine = pool[0]?.line ?? [edge.path[0]!, edge.path[1]!]
`,
  ],
  [
    '    if (preferredPath.length <= alternativePath.length) {\n',
    '    if (retraces(alternativePath) || (!retraces(preferredPath) && preferredPath.length <= alternativePath.length)) {\n',
  ],
  [
    '  let alternativePath = getPath(graph.grid, altFrom, altTo)\n',
    `  let alternativePath = getPath(graph.grid, altFrom, altTo)
  const twin = graph.edges.find(e => e.from === edge.to && e.to === edge.from && e.path.length > 0)?.path
  const retraces = (path: GridCoord[]) => !!twin && path.length === twin.length && path.every((p, i) => p.x === twin[twin.length - 1 - i]!.x && p.y === twin[twin.length - 1 - i]!.y)
`,
  ],
  [
    `  const middleX = minX + Math.floor((maxX - minX) / 2)

  const current = graph.columnWidth.get(middleX) ?? 0
`,
    `  const mid = minX + Math.floor((maxX - minX) / 2)
  const placed = graph.nodes.filter(n => n.gridCoord).map(n => n.gridCoord!.x)
  const end = (x: number) => minX !== maxX && (x === minX || x === maxX)
  const border = (x: number) => placed.some(p => x === p || x === p + 2)
  const cost = (x: number) => (x === mid && !border(x) ? -1 : border(x) ? 4 : placed.some(p => x === p + 1) ? 2 : end(x) ? 1 : 0) * 1000 + Math.abs(x - mid)
  const middleX = Array.from({ length: maxX - minX + 1 }, (_, i) => minX + i).sort((a, b) => cost(a) - cost(b))[0]!

  const current = graph.columnWidth.get(middleX) ?? 0
`,
  ],
]
const PARSER = /beautiful-mermaid\/src\/parser\.ts$/
const NODE_ID_START = 'const NODE_PATTERNS'
const NODE_ID_END = 'const CLASS_SHORTHAND_REGEX'
const NODE_ID = '[\\w-]+'
const BEYOND_ASCII = '[^\\x00-\\x7F\\s]'
const NODE_ID_BEFORE_ARROW = `(?:\\w|${BEYOND_ASCII}|-(?![-.>]))+`
const NAMES = [
  ['/^classDef\\s+(\\w+)\\s', `/^classDef\\s+((?:\\w|${BEYOND_ASCII})+)\\s`],
  ['/^class\\s+([\\w,-]+)\\s+(\\w+)$/', `/^class\\s+((?:[\\w,-]|${BEYOND_ASCII})+)\\s+((?:\\w|${BEYOND_ASCII})+)$/`],
  ['/^style\\s+([\\w,-]+)\\s', `/^style\\s+((?:[\\w,-]|${BEYOND_ASCII})+)\\s`],
  ['/^([\\w-]+)\\s*\\[(.+)\\]$/', `/^((?:[\\w-]|${BEYOND_ASCII})+)\\s*\\[(.+)\\]$/`],
  ['/^:::([\\w][\\w-]*)/', `/^:::((?:\\w|${BEYOND_ASCII})(?:[\\w-]|${BEYOND_ASCII})*)/`],
]
const TEXT_ARROW = '(--|-\\.|==)\\s+(.+?)\\s+('

const PRISM_SOURCE = /prismjs\/components\/prism-[\w-]+\.js$/
const PRISM_PATCHES = {
  'prism-core.js': [
    ["\t\t\t\tif (!obj['__id']) {\n\t\t\t\t\tObject.defineProperty(obj, '__id', { value: ++uniqueId });\n\t\t\t\t}\n\t\t\t\treturn obj['__id'];", "\t\t\t\tif (!ids.has(obj)) {\n\t\t\t\t\tids.set(obj, ++uniqueId);\n\t\t\t\t}\n\t\t\t\treturn ids.get(obj);"],
    ['\tvar uniqueId = 0;', '\tvar uniqueId = 0;\n\tvar ids = new WeakMap();'],
    ["if (typeof global !== 'undefined') {\n\tglobal.Prism = Prism;\n}", ''],
  ],
  'prism-diff.js': [
    ["\tObject.defineProperty(Prism.languages.diff, 'PREFIXES', {\n\t\tvalue: PREFIXES\n\t});", ''],
  ],
}

const PRISM_LANGUAGES = ['clike', 'markup', 'markup-templating', 'php', 'css', 'javascript', 'typescript', 'jsx', 'tsx', 'python', 'go', 'rust', 'java', 'kotlin', 'swift', 'c', 'cpp', 'csharp', 'ruby', 'json', 'yaml', 'toml', 'sql', 'diff', 'docker', 'hcl', 'lua']

track(await build({
  metafile: true,
  stdin: {
    contents: [
      "const Prism = require('./node_modules/prismjs/components/prism-core.js')",
      'globalThis.Prism = Prism',
      ...PRISM_LANGUAGES.map(l => `require('./node_modules/prismjs/components/prism-${l}.js')`),
      'export const languages = Prism.languages',
      'export const tokenize = (code, grammar) => Prism.tokenize(code, grammar)',
    ].join('\n'),
    resolveDir: '.',
    loader: 'js',
  },
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2023',
  minifySyntax: true,
  outfile: '../plugin/hooks/vendor/prism.js',
  legalComments: 'none',
  plugins: [{
    name: 'prism-plain',
    setup(api) {
      api.onLoad({ filter: PRISM_SOURCE }, args => {
        let src = readFileSync(args.path, 'utf8')
        for (const [from, to] of PRISM_PATCHES[basename(args.path)] ?? []) {
          if (!src.includes(from)) throw new Error(`${args.path} no longer has "${from.trim().split('\n')[0]}"`)
          src = src.replace(from, to)
        }
        return { contents: transformSync(src, { loader: 'js', minifyWhitespace: true }).code, loader: 'js' }
      })
    },
  }],
}))

track(await build({
  metafile: true,
  stdin: {
    contents: [
      "export { renderMermaidAscii } from './node_modules/beautiful-mermaid/src/ascii/index.ts'",
      "export { setChartSize } from './node_modules/beautiful-mermaid/src/ascii/xychart.ts'",
    ].join('\n'),
    resolveDir: '.',
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2023',
  minifySyntax: true,
  outfile: '../plugin/hooks/vendor/mermaid-text.js',
  legalComments: 'none',
  plugins: [{
    name: 'chart-size',
    setup(api) {
      api.onLoad({ filter: XYCHART }, args => {
        let src = readFileSync(args.path, 'utf8')
        for (const line of SIZE) {
          if (!src.includes(line)) throw new Error(`xychart.ts no longer has "${line}"`)
          src = src.replace(line, line.replace('const', 'let'))
        }
        for (const [from, to] of BAR_SCALE) {
          if (!src.includes(from)) throw new Error(`xychart.ts no longer has "${from.trim().split('\n')[0]}"`)
          src = src.replace(from, to)
        }
        for (const [from, to] of LEGEND_NAMES) {
          if (!src.includes(from)) throw new Error(`xychart.ts no longer has "${from}"`)
          src = src.replace(from, to)
        }
        src += '\nexport const setChartSize = (width: number, height: number) => { PLOT_WIDTH = width; PLOT_HEIGHT = height }\n'
        return { contents: src, loader: 'ts' }
      })
      api.onLoad({ filter: XY_PARSER }, args => {
        let src = readFileSync(args.path, 'utf8')
        for (const [match, push, named, namedPush] of SERIES_NAMES) {
          if (!src.includes(match) || !src.includes(push)) throw new Error(`xychart/parser.ts no longer has "${match}"`)
          src = src.replace(match, named).replace(push, namedPush)
        }
        return { contents: src, loader: 'ts' }
      })
      api.onLoad({ filter: CANVAS }, args => {
        const src = readFileSync(args.path, 'utf8')
        if (!src.includes(CANVAS_ANCHOR)) throw new Error('canvas.ts no longer has isJunctionChar')
        return { contents: src.replace(CANVAS_ANCHOR, `${CLEAR_LABEL_GAPS}\n${CANVAS_ANCHOR}`), loader: 'ts' }
      })
      api.onLoad({ filter: DRAW }, args => {
        const src = readFileSync(args.path, 'utf8')
        if (!src.includes(DRAW_ANCHOR)) throw new Error('draw.ts no longer merges label canvases the same way')
        if (!src.includes(DRAW_IMPORT)) throw new Error('draw.ts no longer imports from canvas.ts the same way')
        const patched = src
          .replace(DRAW_ANCHOR, `${DRAW_ANCHOR}\n  for (const label of labelCanvases) clearLabelGaps(graph.canvas, label)`)
          .replace(DRAW_IMPORT, DRAW_IMPORT.replace('{ ', '{ clearLabelGaps, '))
        return { contents: patched, loader: 'ts' }
      })
      api.onLoad({ filter: PATHFINDER }, args => {
        const src = readFileSync(args.path, 'utf8')
        if (!src.includes(PATH_LOOP)) throw new Error('pathfinder.ts getPath no longer pops the queue the same way')
        const capped = `  let steps = 0\n  while (pq.size() > 0) {\n    if (++steps > 50000) throw new Error('mermaid edge routing gave up')\n    const current = pq.pop()!.coord\n`
        if (!src.includes(HEAP_LENGTH)) throw new Error('pathfinder.ts MinHeap no longer has a length getter')
        return { contents: src.replace(PATH_LOOP, capped).replace(HEAP_LENGTH, '  size(): number {'), loader: 'ts' }
      })
      api.onLoad({ filter: GRID }, args => {
        const src = readFileSync(args.path, 'utf8')
        if (!src.includes(LEVELS)) throw new Error(`grid.ts no longer sizes its level table with ${LEVELS}`)
        if (!src.includes(ROOT_SCAN)) throw new Error('grid.ts no longer finds root nodes in declaration order')
        if (!src.includes(SUBGRAPH_OVERHEAD) || !src.includes(OUTSIDE_EDGE)) throw new Error('grid.ts no longer pads rows for subgraph borders the same way')
        if (!src.includes(MAPPING)) throw new Error('grid.ts no longer declares createMapping the same way')
        if (!src.includes(PATH_ROW) || !src.includes(PATH_COLUMN)) throw new Error('grid.ts no longer sizes edge path cells from half the padding')
        const patched = src
          .replace(LEVELS, 'new Array(10000).fill(0)')
          .replace(ROOT_SCAN, ROOTS_FIRST)
          .replace(PATH_ROW, `Math.max(2, ${PATH_ROW})`)
          .replace(PATH_COLUMN, `Math.max(2, ${PATH_COLUMN})`)
          .replace(SUBGRAPH_OVERHEAD, STACKED_GAP)
          .replace(OUTSIDE_EDGE, STACKED_GAP_FN + OUTSIDE_EDGE)
          .replace(MAPPING, SHARED_LABELS)
        return { contents: patched, loader: 'ts' }
      })
      api.onLoad({ filter: EDGE_ROUTING }, args => {
        let src = readFileSync(args.path, 'utf8')
        for (const [from, to] of LABEL_WIDTH) {
          if (!src.includes(from)) throw new Error(`edge-routing.ts no longer has "${from.trim().split('\n')[0]}"`)
          src = src.replace(from, to)
        }
        return { contents: src, loader: 'ts' }
      })
      api.onLoad({ filter: PARSER }, args => {
        const src = readFileSync(args.path, 'utf8')
        const start = src.indexOf(NODE_ID_START)
        const end = src.indexOf(NODE_ID_END, start)
        if (start < 0 || end < 0) throw new Error('parser.ts no longer declares NODE_PATTERNS before CLASS_SHORTHAND_REGEX')
        const ids = src.slice(start, end)
        if (!ids.includes(NODE_ID)) throw new Error(`parser.ts node patterns no longer use ${NODE_ID}`)
        if (!src.includes(TEXT_ARROW)) throw new Error('parser.ts no longer matches a text label between arrow halves the same way')
        let patched = src.slice(0, start) + ids.replaceAll(NODE_ID, NODE_ID_BEFORE_ARROW) + src.slice(end)
        for (const [from, to] of NAMES) {
          if (!patched.includes(from)) throw new Error(`parser.ts no longer has "${from}"`)
          patched = patched.replace(from, () => to)
        }
        return { contents: patched.replace(TEXT_ARROW, TEXT_ARROW.replaceAll('\\s+', '\\s*')), loader: 'ts' }
      })
    },
  }],
}))

for (const name of bundledPackages) {
  const { license } = JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8'))
  if (license !== 'MIT') throw new Error(`${name} is ${license}, only MIT may be bundled`)
  console.log(`bundled ${name}: ${license}`)
}
