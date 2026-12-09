export type Seen = { first: number; last: number; of: number }
export type Entry = { role: 'user' | 'assistant'; text: string; toolUses: readonly { tool_use_id: string }[] }
export type Spot = { keys: string[]; stop?: string }
export type Row = { key: string; isMessage: boolean; seen: Seen | null }
export type NavWay = 'up' | 'down'
export type Nav = { rows: Map<string, Row>; spots: Spot[]; pending?: { goal: number; way: NavWay; pages: number } }
export type NavStep = { to: string } | { reveal: string; block: 'start' | 'end' }
type Placed = { id: string; row: Row; at: number }

export const NAV_KEEP = 5000
export const NAV_PAGES = 6

export const newNav = (): Nav => ({ rows: new Map(), spots: [] })

export const textKey = (text: string) => `text:${text.replace(/\s+/g, ' ').trim().slice(0, 80)}`
export const toolKey = (id: string) => `tool:${id}`

export const spotsOf = (entries: readonly Entry[]): Spot[] =>
  entries.map(entry => {
    const text = entry.text ? textKey(entry.text) : undefined
    const keys = [...entry.toolUses.map(use => toolKey(use.tool_use_id)), ...(text ? [text] : [])]
    return text && (entry.role === 'assistant' || !entry.text.startsWith('<')) ? { keys, stop: text } : { keys }
  })

export const noteSeen = (nav: Nav, id: string, key: string, onScreen: Seen | null | undefined, isMessage: boolean): boolean => {
  if (onScreen === undefined) return false
  const row = nav.rows.get(id)
  if (row) {
    row.seen = onScreen
    return false
  }
  nav.rows.set(id, { key, isMessage, seen: onScreen })
  if (nav.rows.size > NAV_KEEP) nav.rows.delete(nav.rows.keys().next().value!)
  return true
}

const placesOf = (spots: Spot[]): Map<string, number[]> => {
  const places = new Map<string, number[]>()
  spots.forEach((spot, at) => {
    for (const key of spot.keys) {
      const list = places.get(key)
      if (list) list.push(at)
      else places.set(key, [at])
    }
  })
  return places
}

const onScreen = (nav: Nav, places: Map<string, number[]>): Placed[] => {
  const shown = [...nav.rows].filter(([, row]) => row.seen && places.has(row.key))
  const fixed = shown.flatMap(([, row]) => (places.get(row.key)!.length === 1 ? places.get(row.key)! : []))
  const near = fixed.length ? Math.min(...fixed) : Infinity
  const closest = (list: number[]) => (near === Infinity ? list.at(-1)! : list.reduce((a, b) => (Math.abs(b - near) < Math.abs(a - near) ? b : a)))
  return shown.map(([id, row]) => ({ id, row, at: closest(places.get(row.key)!) })).sort((a, b) => a.at - b.at)
}

const goalOf = (nav: Nav, skipped: Set<string>, top: Placed, way: NavWay): number | undefined => {
  const by = way === 'up' ? -1 : 1
  for (let at = top.at + by; at >= 0 && at < nav.spots.length; at += by) {
    const stop = nav.spots[at]!.stop
    if (stop && !skipped.has(stop)) return at
  }
  return undefined
}

const stepTo = (nav: Nav, places: Map<string, number[]>, shown: Placed[], goal: number, way: NavWay): NavStep | undefined => {
  const key = nav.spots[goal]!.stop!
  const unique = (places.get(key)?.length ?? 0) < 2
  const ids = [...nav.rows].filter(([, row]) => row.key === key && row.isMessage && (unique || row.seen)).map(([id]) => id)
  const id = way === 'up' ? ids.at(-1) : ids[0]
  if (id) return { to: id }
  const edge = way === 'up' ? shown[0] : shown.at(-1)
  return edge && { reveal: edge.id, block: way === 'up' ? 'end' : 'start' }
}

export const navPress = (nav: Nav, way: NavWay): NavStep | undefined => {
  const places = placesOf(nav.spots)
  const shown = onScreen(nav, places)
  const top = shown[0]
  const skipped = new Set([...nav.rows.values()].filter(row => !row.isMessage).map(row => row.key))
  const stop = nav.pending && nav.spots[nav.pending.goal]?.stop
  const pending = nav.pending?.way === way && nav.pending.pages < NAV_PAGES && stop && !skipped.has(stop) ? nav.pending : undefined
  nav.pending = undefined
  if (!top) return undefined
  if (!pending && way === 'up' && top.row.isMessage && (top.row.seen?.first ?? 0) > 1) return { to: top.id }
  const goal = pending?.goal ?? goalOf(nav, skipped, top, way)
  if (goal === undefined) return undefined
  const step = stepTo(nav, places, shown, goal, way)
  if (step && 'reveal' in step) nav.pending = { goal, way, pages: (pending?.pages ?? 0) + 1 }
  return step
}
