import type { ThemeBackdrop } from 'claude-code'

import { DESKTOP_FLOORS, held } from './desktop'
import type { DesktopLook } from './desktop'
import { tint } from './render'

export type Backdrop = 'off' | 'still' | 'grid' | 'glow'

type Scene = Exclude<Backdrop, 'off' | 'still'>

export const GLASS_OPACITY = 0.6

const SCENE = /^(grid|glow)-(.+)$/

const inks = (look: DesktopLook) => {
  const inputs = look.colors.inputs[look.scheme]!
  const surface = inputs['surface-0']!
  return { surface, ground: tint(surface, look.scheme === 'dark' ? '#000000' : '#ffffff', 0.5)!, accent: inputs['fill-accent']!, second: inputs['fill-pro']! }
}

export const stillStops = (look: DesktopLook): `#${string}`[] => {
  const { surface, ground, accent } = inks(look)
  return [surface as `#${string}`, tint(ground, accent, 0.1) as `#${string}`]
}

export const backdropOf = (kind: Backdrop, name: string, look: DesktopLook): ThemeBackdrop | undefined => {
  if (kind === 'off') return undefined
  if (kind === 'still') return { gradient: { stops: stillStops(look), angle: 160 } }
  return { scene: `${kind}-${name}`, glass: { blur: kind === 'grid' ? 0 : 16, tint: inks(look).surface, opacity: GLASS_OPACITY } }
}

export const sceneOf = (scene: string): { kind: Scene; name: string } | undefined => {
  const [, kind, name] = SCENE.exec(scene) ?? []
  return kind && name ? { kind: kind as Scene, name } : undefined
}

const INK = 0.35

export const colorsBehind = (kind: Exclude<Backdrop, 'off'>, look: DesktopLook): string[] => {
  if (kind === 'still') return stillStops(look)
  const { surface, ground, accent, second } = inks(look)
  const lit = [tint(ground, accent, INK)!, tint(ground, second, INK)!]
  return [...lit, tint(lit[0], second, INK)!].map(color => tint(color, surface, GLASS_OPACITY)!)
}

export const colorsOver = (kind: Backdrop, look: DesktopLook): DesktopLook['colors'] => {
  if (kind === 'off') return look.colors
  const behind = colorsBehind(kind, look)
  const inputs = Object.fromEntries(
    Object.entries(look.colors.inputs[look.scheme]!).map(([token, color]) => [token, token.startsWith('text-') ? behind.reduce<string>((c, b) => held(c, b, DESKTOP_FLOORS[token]!), color) : color]),
  )
  return { ...look.colors, inputs: { [look.scheme]: inputs } }
}

const framed = (ground: string, css: string, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice"><style>${css}@media (prefers-reduced-motion:reduce){.m{animation:none}}</style><rect width="1600" height="1000" fill="${ground}"/>${body}</svg>`

const grid = (look: DesktopLook): string => {
  const { ground, accent, second } = inks(look)
  return framed(
    ground,
    '.m{animation:d 24s linear infinite}@keyframes d{to{transform:translate(50px,50px)}}',
    `<defs><pattern id="g" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M50 0H0V50" fill="none" stroke="${tint(ground, accent, INK)}"/></pattern><radialGradient id="h"><stop offset="0" stop-color="${tint(ground, second, 0.3)}"/><stop offset="1" stop-color="${ground}"/></radialGradient></defs><ellipse cx="800" cy="1000" rx="1100" ry="600" fill="url(#h)"/><rect class="m" x="-50" y="-50" width="1700" height="1100" fill="url(#g)"/>`,
  )
}

const glow = (look: DesktopLook): string => {
  const { ground, accent, second } = inks(look)
  const light = (id: string, ink: string) => `<radialGradient id="${id}"><stop offset="0" stop-color="${ink}" stop-opacity="${INK}"/><stop offset="1" stop-color="${ink}" stop-opacity="0"/></radialGradient>`
  return framed(
    ground,
    '.m{animation:d 40s ease-in-out infinite alternate}.n{animation-duration:56s;animation-direction:alternate-reverse}@keyframes d{to{transform:translate(260px,140px)}}',
    `<defs>${light('a', accent)}${light('b', second)}</defs><circle class="m" cx="360" cy="260" r="620" fill="url(#a)"/><circle class="m n" cx="1080" cy="700" r="680" fill="url(#b)"/>`,
  )
}

export const sceneSvg = (kind: Scene, look: DesktopLook): string => (kind === 'grid' ? grid(look) : glow(look))
