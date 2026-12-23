import type { ElementTable, RenderElement } from 'claude-code'

import type { ChartArt, Pie, Rgb } from './charts'
import { ganttText, pieRgba, pieText } from './charts'
import type { Ink } from './clipboard'
import { artColors, artPicture } from './clipboard'
import { drawFigure, isFigureLang } from './figure'
import { flowPath } from './flow'
import { flowCards } from './flow-cards'
import { ratexColor } from './latex'
import type { Block } from './markdown'
import { decodeEntities } from './markdown'
import type { Drawn } from './render'
import { cells, graphemes, width } from './layout'
import { artFace, heldLtr, mirrored, remember } from './render'
import { asIs, hasRtl, holdEngine, holdRow, labelHold, led } from './rtl'
import type { Style, Theme } from './theme'
import { gitGraphText } from './gitgraph'
import { journeyText } from './journey'
import { kanbanText } from './kanban'
import { mindmapText } from './mindmap'
import { quadrantText } from './quadrant'
import { FIGURE_PIXELS, SVG_CELL_ASPECT, artSvg, diagramPage } from './svg'
import { ARROW_HUE, BAD_HUE, GOOD_HUE, LINE_HUE, oneLine } from './textart'
import { renderMermaidAscii, setChartSize } from './vendor/mermaid-text.js'

const MAX_LINES = 80
const MAX_CHARS = 8000
const textCache = new Map<string, string | null>()

const chartSize = (columns: number, source = '') => {
  const labels = (/^\s*x-axis\b[^[\n]*\[([^\]\n]*)\]/m.exec(source)?.[1] ?? '').split(',').map(s => s.trim().replace(/^"|"$/g, ''))
  const fit = labels.length * (Math.max(...labels.map(l => l.length)) + 2)
  const width = Math.max(24, Math.min(60, Math.max(Math.floor(columns / 6), fit), columns - 12))
  return { width, height: Math.max(8, Math.min(20, Math.round(width * 0.3))) }
}

const FIRST_STAND_IN = 0x3400
const SYNTAX_START = /^[^\w\x80-\uffff]/
const ASCII_ONLY = /^[\x00-\x7F]*$/
type Padded = { text: string; restore: (art: string) => string }

const padWide = (source: string): Padded => {
  if (ASCII_ONLY.test(source)) return { text: source, restore: art => art }
  const taken = source + labelEntities(source, false)
  const held = new Map<string, string>()
  const kept = new Map<string, string>()
  let next = FIRST_STAND_IN
  const standIn = (g: string): string => {
    while (taken.includes(String.fromCharCode(next))) next++
    const c = String.fromCharCode(next++)
    held.set(g, c)
    kept.set(c, g)
    return c
  }
  const pad = standIn('')
  const cell = (g: string) => (g.length === 1 || SYNTAX_START.test(g) ? g : (held.get(g) ?? standIn(g)))
  const text = graphemes(source).map(g => {
    const unit = cell(g)
    return width(g) === 2 && unit.length === 1 ? unit + pad : unit
  }).join('')
  return { text, restore: art => [...art].map(c => kept.get(c) ?? c).join('') }
}

const unquoteCategories = (source: string) =>
  source.replace(/^(\s*x-axis\b[^[\n]*\[)([^\]\n]*)\]/m, (_, head: string, items: string) => `${head}${items.replace(/"([^"]*)"/g, (_q, s: string) => s.replaceAll(',', ' '))}]`)

const BLOCK = /[▀▁-█]/

const labelBars = (art: string, source: string): string => {
  const series = source.match(/^\s*(bar|line)\b.*$/gm) ?? []
  const values = /^\s*bar\b[^[\n]*\[([^\]\n]*)\]/m.exec(source)?.[1]?.split(',').map(v => v.trim())
  if (series.length !== 1 || !values || /^\s*xychart(-beta)?\s+horizontal/m.test(source)) return art
  const grid = ['', ...art.split('\n')].map(l => [...l])
  const gutter = (r: number) => /^\s*(-?[\d.]+)[┤┼]/.exec(grid[r]?.join('') ?? '')?.[1]
  const axis = grid.findLastIndex((_, r) => gutter(r) !== undefined)
  const ticks = [...(grid[axis]?.join('') ?? '').matchAll(/┬|▀+/g)].map(m => m.index + Math.floor(m[0].length / 2))
  if (ticks.length !== values.length) return art
  const zero = grid.findIndex((_, r) => gutter(r) === '0')
  const top = grid.findIndex((_, r) => gutter(r) !== undefined)
  const base = zero !== -1 ? zero : gutter(top)?.startsWith('-') ? top : axis
  ticks.forEach((x, k) => {
    const filled = grid.flatMap((row, r) => (BLOCK.test(row[x] ?? '') ? [r] : []))
    const y = Number(values[k]) < 0 ? (filled.at(-1) ?? base) + 1 : (filled[0] ?? base) - 1
    const text = [...values[k]!]
    const bar = grid[filled[0] ?? -1] ?? []
    let [left, right] = [x, x]
    while (BLOCK.test(bar[left - 1] ?? '')) left--
    while (BLOCK.test(bar[right + 1] ?? '')) right++
    const from = left + Math.ceil((right - left + 1 - text.length) / 2)
    const row = y < axis ? grid[y] : undefined
    if (!row) return
    while (row.length < from + text.length) row.push(' ')
    if (!text.every((_, i) => /[ ·]/.test(row[from + i] ?? ' '))) return
    text.forEach((ch, i) => (row[from + i] = ch))
  })
  return grid.map(row => row.join('').trimEnd()).join('\n').replace(/^\n/, '')
}

const SIDEWAYS = /^(\s*(?:flowchart|graph)[ \t]+)(LR|RL)\b/
const LABELED_EDGE = /\|[^|\n]+\||(?<![-.=])(?:--|==|-\.)[ \t]*[^-.=>\s]/
const LABELED_STATE = /^\s*stateDiagram[^]*-->[^\n:]*:[ \t]*\S/
const rowsBetween = (source: string) => ((LABELED_STATE.test(source) && !/^[^{]*\n\s*direction[ \t]+(LR|RL)\b/.test(source)) || (/^\s*(?:flowchart|graph)\b/.test(source) && !SIDEWAYS.test(source) && LABELED_EDGE.test(source)) ? 3 : 1)

const SUPPORTED = /^(flowchart|graph|statediagram(-v2)?|xychart(-beta)?|sequencediagram|classdiagram|erdiagram|pie|gantt|quadrantchart|mindmap|journey|kanban|gitgraph)$/i

const kindOf = (source: string) => source.replace(/^(\s*%%[^\n]*\n)+/, '').trim().split(/[\s:]/)[0] ?? ''

const unsupportedKind = (source: string): string | undefined => {
  const kind = kindOf(source)
  return kind && !SUPPORTED.test(kind) ? kind : undefined
}

const OWN: Record<string, typeof pieText> = {
  pie: pieText,
  gantt: (source, ascii, columns) => {
    const text = ganttText(source, ascii, columns)
    return text === null ? null : { text }
  },
  quadrantchart: quadrantText,
  mindmap: mindmapText,
  journey: journeyText,
  kanban: kanbanText,
  gitgraph: gitGraphText,
}

const INLINE_TAG = /<\/?(?:b|i|u|s|em|strong|del|code|small|sub|sup|span|mark)\b[^<>\n]*>/gi

type Mark = { italic?: boolean; bold?: boolean; underline?: boolean; strikethrough?: boolean }
const TAG_MARK: Record<string, keyof Mark> = { i: 'italic', em: 'italic', b: 'bold', strong: 'bold', u: 'underline', s: 'strikethrough', del: 'strikethrough' }

export const inlineMarks = (source: string): [string[], Mark][] =>
  [...source.matchAll(/<(i|em|b|strong|u|s|del)\b[^<>\n]*>([^<\n]+)<\/\1\s*>/gi)]
    .map(m => [cells(m[2]!.trim()), { [TAG_MARK[m[1]!.toLowerCase()]!]: true }] as [string[], Mark])

const fitted = new Map<string, ChartArt | null>()
const artWidths = new Map<string, number>()
const artWidth = (art: string) => remember(artWidths, art, () => Math.max(...art.split('\n').map(width)))

export const mermaidText = (source: string, ascii: boolean, columns: number, pieColors = 0): string | null => mermaidArt(source, ascii, columns, pieColors)?.text ?? null

const tooLong = (source: string): boolean => source.length > MAX_CHARS || source.split('\n').length > MAX_LINES

const mermaidArt = (source: string, ascii: boolean, columns: number, pieColors: number, aspect = 2): ChartArt | null =>
  remember(fitted, `${ascii}:${columns}:${pieColors}:${aspect}:${source}`, () => {
    source = source.replace(INLINE_TAG, '')
    if (tooLong(source)) return null
    const own = OWN[kindOf(source).toLowerCase()]
    if (own) return own(labelEntities(source, false), ascii, columns, pieColors, aspect)
    const fits = (art: string | null) => art === null || artWidth(art) <= columns - 2
    const wide = draw(source, ascii, columns)
    const art = fits(wide) ? wide : (draw(source, ascii, columns, 1) ?? wide)
    const text = fits(art) || !SIDEWAYS.test(source) ? art : (draw(source.replace(SIDEWAYS, '$1TD'), ascii, columns) ?? art)
    return text === null ? null : { text, series: chartSeries(source, ascii, columns) }
  })

const MERMAID_ENTITY = /#(\d{1,7}|[A-Za-z][A-Za-z\d]{1,31});/g
const SHIELD = '[]{}()|<>"'
const SHIELDED = /[\uf100-\uf109]/g
const STYLE_LINE = /^\s*(?:style|classDef|linkStyle)\b/
const shielded = (ch: string) => [...ch].map(c => (SHIELD.includes(c) ? String.fromCharCode(0xf100 + SHIELD.indexOf(c)) : c)).join('')
const entityChar = (m: string, e: string, shield: boolean): string => {
  const ch = decodeEntities(/^\d/.test(e) ? `&#${e};` : `&${e};`)
  if (ch === `&${e};` || ch.includes('\n')) return m
  return shield ? shielded(ch) : ch
}
const labelEntities = (source: string, shield: boolean): string =>
  !source.includes('#') ? source : source.split('\n').map(line => (STYLE_LINE.test(line) ? line : line.replace(MERMAID_ENTITY, (m, e: string) => entityChar(m, e, shield)))).join('\n')
const unshield = (text: string) => text.replace(SHIELDED, c => SHIELD[c.charCodeAt(0) - 0xf100]!)

const prepared = (padded: string) => labelEntities(unquoteCategories(padded.replace(/^(\s*%%[^\n]*\n)+/, '')).replace(/(-->|-\.->|==>|---|-\.-|===)[ \t]+\|/g, '$1|'), true)

const NEUTRAL = '#808080'
const PROBE = { fg: NEUTRAL, border: NEUTRAL, line: NEUTRAL, arrow: NEUTRAL, corner: NEUTRAL, junction: NEUTRAL, accent: '#ff0000', bg: '#000000' }
const SGR = /\x1b\[([\d;]*)m/g

const seriesOf = (colored: string): number[][] => {
  const hues = colored.split('\n').map(line => {
    const row: (string | undefined)[] = []
    let hue: string | undefined
    let at = 0
    const take = (text: string) => graphemes(text).forEach(() => row.push(hue))
    for (const m of line.matchAll(SGR)) {
      take(line.slice(at, m.index))
      hue = m[1]!.startsWith('38;2;') && m[1] !== '38;2;128;128;128' ? m[1] : undefined
      at = m.index + m[0].length
    }
    take(line.slice(at))
    return row
  })
  const legend = hues.find(row => row.some(Boolean)) ?? []
  const order = [...new Set(legend.filter((code): code is string => code !== undefined))]
  return hues.map(row => row.map(code => (code === undefined ? -1 : order.indexOf(code))))
}

const seriesCache = new Map<string, number[][] | null>()

const chartSeries = (source: string, ascii: boolean, columns: number): number[][] | undefined => {
  if (!/^\s*xychart/.test(source) || (source.match(/^\s*(bar|line)\b/gm) ?? []).length < 2) return undefined
  const padded = padWide(source).text
  const size = chartSize(columns, padded)
  return remember(seriesCache, `${ascii}:${size.width}:${source}`, () => {
    try {
      setChartSize(size.width, size.height)
      return seriesOf(renderMermaidAscii(prepared(padded), { useAscii: ascii, colorMode: 'truecolor', theme: PROBE, paddingX: 3, paddingY: 1 }))
    } catch {
      return null
    }
  }) ?? undefined
}

const draw = (source: string, ascii: boolean, columns: number, gap = 3): string | null => {
  const isChart = /^\s*xychart/.test(source)
  const { text: padded, restore } = padWide(source)
  const size = chartSize(columns, isChart ? padded : '')
  const key = `${ascii}:${isChart ? size.width : 0}:${gap}:${source}`
  return remember(textCache, key, () => {
    try {
      if (isChart) setChartSize(size.width, size.height)
      const source = prepared(padded)
      const art = renderMermaidAscii(source, { useAscii: ascii, colorMode: 'none', paddingX: gap, paddingY: rowsBetween(source) }).replace(/[ \t]+$/gm, '').trimEnd().replace(/▶/g, '►').replace(/◀/g, '◄')
      return restore(unshield(isChart ? labelBars(art, padded) : art.split('\n').filter(l => !/^[\s│|]*$/.test(l)).join('\n'))) || null
    } catch {
      return null
    }
  })
}

const LINE = /[─-╿◇▏]/
const ARROW = /[►◄▲▼]/
const PART = /[▐▏▎▍▌▋▊▉]/

const barStart = (row: string[], c: number): number => {
  const ch = row[c] ?? ''
  const solid = BLOCK.test(ch) ? ch : PART.test(ch) && row[c + 1] === '█' ? '█' : PART.test(ch) && row[c - 1] === '█' ? '█' : ''
  if (!solid) return -1
  let start = BLOCK.test(ch) ? c : row[c + 1] === '█' ? c + 1 : c - 1
  while (row[start - 1] === solid) start--
  return start
}

type Painted = { grid: string[][]; colors: (string | undefined)[][] }

const hueOf = (hex: string): number | undefined => {
  const [r, g, b] = [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
  const max = Math.max(r, g, b)
  const spread = max - Math.min(r, g, b)
  if (!max || spread / max < 0.25) return undefined
  const sector = max === r ? (g - b) / spread : max === g ? 2 + (b - r) / spread : 4 + (r - g) / spread
  return (sector * 60 + 360) % 360
}

const clashes = (color: string, kept: string[]): boolean => {
  const hue = hueOf(color)
  return hue !== undefined && kept.some(other => {
    const near = hueOf(other)
    return near !== undefined && Math.min(Math.abs(hue - near), 360 - Math.abs(hue - near)) < 25
  })
}

export const distinctHues = (colors: string[], reserve: string[]): string[] => {
  const pool = [...reserve]
  return colors.reduce<string[]>((kept, color) => {
    if (!clashes(color, kept)) return [...kept, color]
    const free = pool.findIndex(spare => !clashes(spare, kept))
    return [...kept, free < 0 ? color : pool.splice(free, 1)[0]!]
  }, [])
}

export const diagramPalette = (t: Theme): string[] => [...new Set([t.link, t.number, t.heading, t.emphasis, t.path, t.codeFlag, t.accent])].filter((c): c is string => c !== undefined)

const paint = (art: string, t: Theme, series?: number[][]): Painted => {
  const grid = art.split('\n').map(cells)
  const cell = (r: number, c: number) => grid[r]?.[c] ?? ''
  const color: (string | undefined)[][] = grid.map(row => row.map(() => undefined))
  const palette = diagramPalette(t)
  const next = (i: number) => palette[i % palette.length]
  const labels = new Map<string, string | undefined>()

  const rects: { r: number; c: number; r2: number; c2: number }[] = []
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < (grid[r]?.length ?? 0); c++) {
      if (!/[┌╭(]/.test(cell(r, c))) continue
      let c2 = c + 1
      while (/[─┬┴┼▲▼]/.test(cell(r, c2))) c2++
      if (!/[┐╮)]/.test(cell(r, c2)) || c2 === c + 1) continue
      let r2 = r + 1
      while (/[│├┤┼►◄]/.test(cell(r2, c))) r2++
      if (!/[└╰(]/.test(cell(r2, c)) || !/[┘╯)]/.test(cell(r2, c2))) continue
      rects.push({ r, c, r2, c2 })
    }
  }
  const inside = (a: (typeof rects)[number], b: (typeof rects)[number]) => a !== b && b.r > a.r && b.r2 < a.r2 && b.c > a.c && b.c2 < a.c2
  for (const box of rects.filter(a => !rects.some(b => inside(a, b)))) {
    const { r, c, r2, c2 } = box
    const label = grid.slice(r + 1, r2).map(row => row.slice(c + 1, c2).join('')).join(' ').trim()
    if (!labels.has(label)) labels.set(label, next(labels.size))
    const hue = labels.get(label)
    for (let y = r; y <= r2; y++) for (let x = c; x <= c2; x++) if (cell(y, x).trim()) color[y]![x] = hue
  }

  const bars = [...new Set(grid.flatMap(row => row.flatMap((ch, c) => (BLOCK.test(ch) && row[c - 1] !== ch ? [c] : []))))].sort((a, b) => a - b)
  const ends = bars.map(x => {
    const row = grid.find(row => BLOCK.test(row[x] ?? ''))!
    let end = x
    while (row[end + 1] === row[x]) end++
    return end
  })
  const tops = bars.map(x => {
    const r = grid.findIndex(row => BLOCK.test(row[x] ?? ''))
    return r * 8 + Math.max(0, 8 - ' ▁▂▃▄▅▆▇█'.indexOf(grid[r]![x]!)) % 8
  })
  const single = bars.length > 1 && bars.every((x, i) => i === 0 || x - ends[i - 1]! > 2)
  const barColor = (i: number) => (single ? (tops[i] === Math.min(...tops) ? t.emphasis ?? t.accent : t.quote) : next(i))
  series?.forEach((row, r) => row.forEach((owner, c) => owner >= 0 && grid[r]?.[c]?.trim() && (color[r]![c] = next(owner))))
  grid.forEach((row, r) =>
    row.forEach((ch, c) => {
      if (color[r]![c] !== undefined) return
      const start = barStart(row, c)
      if (start >= 0) color[r]![c] = barColor(bars.indexOf(start))
      else if (ch === '·') color[r]![c] = t.rule
      else if (ARROW.test(ch)) color[r]![c] = t.accent
      else if (LINE.test(ch)) color[r]![c] = t.diagram
      else if (/^\d+[┤┼]/.test(row.slice(c).join(''))) color[r]![c] = t.number
      else color[r]![c] = t.diagramText
    }),
  )
  return { grid, colors: color }
}

const paintPie = (art: string, slices: number[][], t: Theme): Painted => {
  const palette = diagramPalette(t)
  const grid = art.split('\n').map(cells)
  const named: Record<number, string | undefined> = { [LINE_HUE]: t.diagram, [ARROW_HUE]: t.accent, [GOOD_HUE]: t.diffAdded, [BAD_HUE]: t.diffRemoved }
  const hue = (slice: number) => (slice in named ? named[slice] : slice < 0 ? t.diagramText : palette[slice % palette.length])
  return { grid, colors: grid.map((row, r) => row.map((_, c) => hue(slices[r]?.[c] ?? -1))) }
}

const painted = new WeakMap<Theme, Map<string, Painted>>()

const piePainted = new WeakMap<Theme, WeakMap<number[][], Painted>>()

const painting = (theme: Theme, art: string, slices?: number[][], series?: number[][]): Painted => {
  if (!slices) {
    const cache = painted.get(theme) ?? new Map<string, Painted>()
    painted.set(theme, cache)
    return remember(cache, art, () => paint(art, theme, series))
  }
  const cache = piePainted.get(theme) ?? new WeakMap<number[][], Painted>()
  piePainted.set(theme, cache)
  const done = cache.get(slices) ?? paintPie(art, slices, theme)
  cache.set(slices, done)
  return done
}

export const boxArt = ({ Box, Text }: ElementTable, style: Style, art: string, key: string, marks: [string[], Mark][] = [], slices?: number[][], series?: number[][]): RenderElement => {
  const { grid, colors } = painting(style.theme, art, slices, series)
  const holdLabels = style.reorder && hasRtl(art) ? labelHold(style.shape) : null
  return (
    <Box key={key} flexDirection="column" paddingLeft={mirrored(style) ? 0 : 2}>
      {grid.map((row, i) => {
        const { cells: chars, from } = mirrored(style) ? led(row, holdRow(row)) : style.shape === 'engine' ? holdEngine(row) : holdLabels ? holdLabels(row) : asIs(row)
        const marked: (Mark | undefined)[] = row.map(() => undefined)
        for (const [phrase, mark] of marks)
          for (let c = 0; c + phrase.length <= row.length; c++)
            if (phrase.every((ch, k) => row[c + k] === ch)) for (let k = 0; k < phrase.length; k++) marked[c + k] = mark
        const hueAt = (p: number) => colors[i]?.[from[p]!]
        const markAt = (p: number) => marked[from[p]!]
        const parts: RenderElement[] = []
        let at = 0
        while (at < chars.length) {
          const hue = hueAt(at)
          const mark = markAt(at)
          let end = at + 1
          while (end < chars.length && hueAt(end) === hue && markAt(end) === mark) end++
          parts.push(<Text key={`t${parts.length}`} color={hue} {...mark}>{chars.slice(at, end).join('')}</Text>)
          at = end
        }
        return <Text key={`${key}.${i}`} {...heldLtr(style)} {...artFace(style)}>{parts.length ? parts : ' '}</Text>
      })}
    </Box>
  )
}

const EDGE_LABEL = /(-[-.=]+\s*)"([^"\n]+)"(\s*[-.=]+>)|\|([^|\n]+)\|/g

const cap = (label: string, max: number) => {
  const text = oneLine(label)
  const chars = graphemes(text)
  return chars.length > max ? `${chars.slice(0, max - 1).join('').trimEnd()}…` : text
}

export const shortenEdgeLabels = (source: string, max: number): string =>
  source.replace(EDGE_LABEL, (_, open, quoted, close, piped) =>
    quoted !== undefined ? `${open}"${cap(quoted, max)}"${close}` : `|${cap(piped, max)}|`)

const pieColorsOf = (style: Style) => (style.pieStyle === 'round' ? diagramPalette(style.theme).length : 0)

export const PIE_ROW_PX = 40

const exact = (color: string) => /^(#|rgb\()/i.test(color.trim()) || Number(/^ansi256\((\d+)\)$/i.exec(color.trim())?.[1]) >= 16

const rgbOf = (color: string): Rgb | null => {
  const hex = exact(color) ? /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(ratexColor(color))?.[1] : undefined
  if (!hex) return null
  const full = hex.length === 3 ? [...hex].map(c => c + c).join('') : hex
  return [0, 2, 4].map(k => Number.parseInt(full.slice(k, k + 2), 16)) as unknown as Rgb
}

const base64 = (bytes: Uint8Array) => {
  let text = ''
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(text)
}

const pictures = new Map<string, string>()

const cellAspect = (style: Style) => (style.svgArt ? SVG_CELL_ASPECT : style.gridFace ? 2.5 : 2)

const piePicture = (el: ElementTable, style: Style, pie: Pie, key: string): RenderElement | null => {
  const Image = 'Image' in el ? el.Image : null
  const palette = diagramPalette(style.theme)
  const colors = palette.map(rgbOf)
  if (!Image || colors.some(c => c === null)) return null
  const side = 2 * pie.radius * PIE_ROW_PX
  const rgba = remember(pictures, `${side}:${pie.bounds}:${colors}`, () => base64(pieRgba(pie.bounds, colors as Rgb[], side)), 8)
  const { Box, Text } = el
  return (
    <Box key={key} flexDirection="column" paddingLeft={2}>
      {pie.title ? <Text color={style.theme.diagramText}>{pie.title}</Text> : null}
      <Box flexDirection="row">
        <Image source={{ rgba, width: side, height: side }} columns={4 * pie.radius} rows={2 * pie.radius} alt="pie chart" />
        <Box flexDirection="column" paddingLeft={3} marginTop={Math.floor((2 * pie.radius - pie.legend.length) / 2)}>
          {pie.legend.map((line, i) => (
            <Text key={`l${i}`} color={style.theme.diagramText}>
              <Text color={palette[i % palette.length]}>██</Text>
              {` ${line}`}
            </Text>
          ))}
        </Box>
      </Box>
    </Box>
  )
}

export const chartCells = (source: string, columns: number, theme: Theme): Painted | null => {
  const art = mermaidArt(source, false, columns, diagramPalette(theme).length)
  return art && artWidth(art.text) <= columns ? painting(theme, art.text, art.slices, art.series) : null
}

const chartHues = ({ grid, colors }: Painted): Ink[][] => colors.map((row, r) => row.map((color, c) => color ?? (grid[r]![c] === '·' ? { dim: true } : undefined)))

const chartElement = (el: ElementTable, style: Style, art: ChartArt, block: Extract<Block, { kind: 'code' }>, key: string): RenderElement =>
  (art.pie && style.images && !block.isOpen && !mirrored(style) && !hasRtl(art.text) ? piePicture(el, style, art.pie, key) : null) ??
  boxArt(el, style, art.text, key, inlineMarks(block.lines.join('\n')), art.slices, art.series)

const capNote = (source: string) => {
  const lines = source.split('\n').length
  return lines > MAX_LINES ? `diagram too long to render (${lines} lines, max ${MAX_LINES})` : source.length > MAX_CHARS ? `diagram too long to render (${source.length} characters, max ${MAX_CHARS})` : 'diagram failed to render'
}

const OPEN_COLUMNS = 1000

const openPage = (style: Style, source: string, pieColors: number): (() => string) | undefined => tooLong(source) ? undefined : () => {
  const art = mermaidArt(source, style.mermaidAscii, OPEN_COLUMNS, pieColors, SVG_CELL_ASPECT)
  return art ? diagramPage(artPicture(art.text, artColors(style), chartHues(painting(style.theme, art.text, art.slices, art.series))), `prismantis · ${kindOf(source) || 'mermaid'}`) : ''
}

const undrawn = (style: Style, source: string, narrowest: number, columns: number, pieColors: number): { note: string; open?: () => string } => {
  const kind = unsupportedKind(source)
  if (kind) return { note: `${kind} diagrams draw as source for now` }
  if (narrowest === Infinity) return { note: capNote(source) }
  return { note: `diagram too wide to render (${narrowest} cols, ${columns - 2} fit)`, open: openPage(style, source, pieColors) }
}

const drawnArt = (el: ElementTable, style: Style, blocks: Block[], columns: number): Drawn => {
  const drawn: Drawn = new Map()
  const pieColors = pieColorsOf(style)
  if (style.mermaid) {
    for (const [i, block] of blocks.entries()) {
      if (block.kind !== 'code' || !/^(mermaid|chart)$/i.test(block.lang)) continue
      const source = block.lines.join('\n')
      let narrowest = Infinity
      for (const max of [Infinity, 24, 12]) {
        const art = mermaidArt(max === Infinity ? source : shortenEdgeLabels(source, max), style.mermaidAscii, columns, pieColors, cellAspect(style))
        const wide = art === null ? Infinity : artWidth(art.text)
        narrowest = Math.min(narrowest, wide)
        if (art === null || wide > columns - 2) continue
        drawn.set(i, { element: chartElement(el, style, art, block, `b${i}`), art: art.text, hues: () => chartHues(painting(style.theme, art.text, art.slices, art.series)), open: openPage(style, source, pieColors) })
        break
      }
      if (!drawn.has(i) && !block.isOpen) drawn.set(i, undrawn(style, source, narrowest, columns, pieColors))
    }
  }
  for (const [i, block] of blocks.entries()) {
    if (block.kind !== 'code' || !isFigureLang(block.lang)) continue
    const figure = drawFigure(el, style, block, columns, `b${i}`)
    if (figure) drawn.set(i, figure)
  }
  return drawn
}

const MAX_SVG_CHARS = 131072
const SVG_COLUMNS = 200

const pictured = (el: ElementTable, style: Style, drawn: Drawn, pixels?: number, only = (_: number) => true): Drawn => {
  if (!('Svg' in el)) return drawn
  const colors = artColors(style)
  for (const [i, entry] of drawn) {
    if (!entry.element || entry.art === undefined || !only(i)) continue
    const source = artSvg(artPicture(entry.art, colors, entry.hues?.(), true), pixels)
    if (source.length <= MAX_SVG_CHARS) drawn.set(i, { ...entry, scales: true, element: <el.Box key={`b${i}`} paddingLeft={2}><el.Svg source={source} alt={entry.art} /></el.Box> })
  }
  return drawn
}

const carded = (el: ElementTable, style: Style, blocks: Block[], drawn: Drawn): Drawn => {
  if (style.flowStyle === 'boxes' || !style.mermaid) return drawn
  const palette = diagramPalette(style.theme)
  for (const [i, block] of blocks.entries()) {
    if (block.kind !== 'code' || block.isOpen || !/^mermaid$/i.test(block.lang)) continue
    const source = block.lines.join('\n')
    const path = tooLong(source) ? null : flowPath(labelEntities(source.replace(INLINE_TAG, ''), true), text => unshield(decodeEntities(text)))
    if (path) drawn.set(i, { ...drawn.get(i), note: undefined, fills: true, element: flowCards(el, style, path, palette, `b${i}`) })
  }
  return drawn
}

export const drawDiagrams = (el: ElementTable, style: Style, blocks: Block[], columns: number): Drawn =>
  style.svgArt
    ? pictured(el, style, drawnArt(el, style, blocks, Math.max(columns, SVG_COLUMNS)))
    : style.svgFigures
      ? carded(el, style, blocks, pictured(el, style, drawnArt(el, style, blocks, columns), FIGURE_PIXELS, i => { const block = blocks[i]; return block?.kind === 'code' && isFigureLang(block.lang) }))
      : drawnArt(el, style, blocks, columns)
