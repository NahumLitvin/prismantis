export type Seen = { first: number; last: number; of: number }
export type Nav = { order: string[]; messages: Set<string>; seen: Map<string, Seen | null> }
export type NavWay = 'up' | 'down'

export const NAV_KEEP = 5000

export const newNav = (): Nav => ({ order: [], messages: new Set(), seen: new Map() })

export const noteSeen = (nav: Nav, id: string, onScreen: Seen | null | undefined, isMessage: boolean): void => {
  if (onScreen === undefined) return
  if (!nav.seen.has(id)) nav.order.push(id)
  nav.seen.set(id, onScreen)
  if (isMessage) nav.messages.add(id)
  if (nav.order.length <= NAV_KEEP) return
  const dropped = nav.order.shift()!
  nav.seen.delete(dropped)
  nav.messages.delete(dropped)
}

const hidesTop = (seen: Seen | null | undefined) => (seen?.first ?? 0) > 1

export const navTargets = (nav: Nav, way: NavWay): string[] => {
  const top = nav.order.findIndex(id => nav.seen.get(id))
  const stops = (ids: string[]) => ids.filter(id => nav.messages.has(id))
  if (way === 'down') return top === -1 ? [] : stops(nav.order.slice(top + 1))
  const above = stops(nav.order.slice(0, top === -1 ? undefined : top)).reverse()
  const first = nav.order[top]
  return first !== undefined && nav.messages.has(first) && hidesTop(nav.seen.get(first)) ? [first, ...above] : above
}
