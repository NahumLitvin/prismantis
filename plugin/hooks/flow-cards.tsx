import type { ElementTable, RenderElement } from 'claude-code'

import type { FlowLink, FlowPanel, FlowPath, FlowStep } from './flow'
import { ratexColor } from './latex'
import { fillOf, onTint, tint } from './render'
import { hasRtl, opensLatin } from './rtl'
import type { Style, Theme } from './theme'

const FILL_SHARE = 0.12
const LINE_SHARE = 0.22
const EDGE_SHARE = 0.55
const HAIRLINE = 0.06
const ROW_GAP = 0.3
const DIGIT = 1.2
const PANEL_PAD = 0.3

type Look = { rtl: boolean; digits: number; fill?: string; edge?: string; line?: string; title?: string; text?: string; detail?: string }

const groundOf = (style: Style): string | undefined => fillOf(style) ?? style.background

const solid = (color: string): string => ratexColor(color, true).replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3')

const readable = (color: string | undefined, ground: string | undefined): string | undefined =>
  color && ground ? onTint(solid(color), ground) : color

const lookOf = (style: Style, hue: string | undefined, steps: readonly FlowStep[], rtl: boolean): Look => {
  const t: Theme = style.theme
  const base = groundOf(style)
  const mixed = hue && solid(hue)
  const fill = style.flowStyle === 'cards' ? tint(base, mixed, FILL_SHARE) : undefined
  const ground = fill ?? base
  return {
    rtl,
    digits: Math.max(0, ...steps.map(s => s.number?.length ?? 0)),
    ...(fill ? { fill } : {}),
    edge: tint(base, mixed, EDGE_SHARE) ?? hue ?? t.rule,
    line: tint(ground, mixed ?? t.rule, LINE_SHARE) ?? t.rule,
    title: readable(hue, ground),
    text: readable(t.diagramText, ground),
    detail: readable(t.codeComment, ground),
  }
}

const arrowText = ({ label, dotted }: FlowLink): string => `${dotted ? '⇣' : '↓'}${label ? ` ${label}` : ''}`

const arrow = ({ Box, Text }: ElementTable, link: FlowLink, color: string | undefined, key: string): RenderElement => (
  <Box key={key} flexDirection="row" justifyContent="center"><Text color={color}>{arrowText(link)}</Text></Box>
)

const row = ({ Box, Text }: ElementTable, step: FlowStep, look: Look, key: string): RenderElement => (
  <Box key={key} flexDirection={look.rtl ? 'row-reverse' : 'row'} flexWrap="nowrap" alignItems="flex-start" columnGap={1} paddingY={ROW_GAP}>
    {look.digits ? <Box width={look.digits * DIGIT} flexShrink={0} justifyContent="flex-end"><Text bold color={look.text}>{step.number ?? ' '}</Text></Box> : null}
    <Box flexShrink={1} minWidth={0}>
      <Text color={look.text}>
        {step.text}
        {step.detail ? <Text color={look.detail} dimColor={!look.detail}>{` ${step.detail}`}</Text> : null}
      </Text>
    </Box>
  </Box>
)

const divider = (el: ElementTable, link: FlowLink, look: Look, key: string): RenderElement =>
  link.label || link.dotted ? arrow(el, link, look.detail, key) : <el.Box key={key} height={HAIRLINE} flexShrink={0} backgroundColor={look.line ?? 'gray'} />

const panel = (el: ElementTable, style: Style, { title, steps, links }: FlowPanel, hue: string | undefined, rtl: boolean, key: string): RenderElement => {
  const { Box, Text } = el
  const look = lookOf(style, hue, steps, rtl)
  return (
    <Box key={key} flexDirection="column" borderStyle="round" borderColor={look.edge} paddingX={1} paddingY={PANEL_PAD} {...(look.fill ? { backgroundColor: look.fill } : {})}>
      {title ? <Box flexDirection={rtl ? 'row-reverse' : 'row'}><Text bold color={look.title}>{title}</Text></Box> : null}
      {steps.flatMap((step, i) => [...(i ? [divider(el, links[i - 1]!, look, `d${i}`)] : []), row(el, step, look, `s${i}`)])}
    </Box>
  )
}

const lone = ({ Box, Text }: ElementTable, style: Style, { number, text, detail }: FlowStep, key: string): RenderElement => (
  <Box key={key} flexDirection="row" justifyContent="center"><Text color={readable(style.theme.diagramText, groundOf(style))}>{[number && `${number}.`, text, detail].filter(Boolean).join(' ')}</Text></Box>
)

const runsRtl = ({ panels }: FlowPath): boolean => {
  const steps = panels.flatMap(p => p.steps)
  return steps.filter(s => hasRtl(s.text) && !opensLatin(s.text)).length * 2 > steps.length
}

export const flowCards = (el: ElementTable, style: Style, path: FlowPath, palette: readonly string[], key: string): RenderElement => {
  const { Box } = el
  const rtl = runsRtl(path)
  const alone = path.panels.length === 1
  const draw = (p: FlowPanel, i: number): RenderElement => {
    if (!alone && !p.title && p.steps.length === 1) return lone(el, style, p.steps[0]!, `p${i}`)
    const titled = path.panels.slice(0, i).filter(before => before.title).length
    return panel(el, style, p, p.title || alone ? palette[titled % palette.length] : undefined, rtl, `p${i}`)
  }
  return (
    <Box key={key} flexDirection="column" width="100%">
      {path.panels.flatMap((p, i) => [...(i ? [arrow(el, path.links[i - 1]!, readable(style.theme.accent, groundOf(style)), `a${i}`)] : []), draw(p, i)])}
    </Box>
  )
}
