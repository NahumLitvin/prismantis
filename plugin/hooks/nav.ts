export type Seen = { first: number; last: number; of: number }
export type Entry = { role: 'user' | 'assistant'; text: string; toolUses: readonly { tool_use_id: string }[] }
export type Spot = { keys: string[]; stop?: string }
export type Row = { key: string; isMessage: boolean; seen: Seen | null }
export type NavWay = 'up' | 'down'
export type Nav = { rows: Map<string, Row>; spots: Spot[]; pending?: { goal: number; way: NavWay; pages: number }; anchor?: { id: string; at: number } }
export type NavStep = { to: string } | { reveal: string; block: 'start' | 'end' }
type Placed = { id: string; row: Row; at: number }
type Hint = { near: number; far: number; anchor?: { id: string; at: number } }

export const NAV_KEEP = 5000
export const NAV_PAGES = 6

const OWN_TAG = /^<[a-z]+(-[a-z]+)+[\s>]/

export const newNav = (): Nav => ({ rows: new Map(), spots: [] })

export const textKey = (text: string) => `text:${text.replace(/\s+/g, ' ').trim().slice(0, 80)}`
export const toolKey = (id: string) => `tool:${id}`

export const spotsOf = (entries: readonly Entry[]): Spot[] =>
  entries.map(entry => {
    const text = entry.text ? textKey(entry.text) : undefined
    const keys = [...entry.toolUses.map(use => toolKey(use.tool_use_id)), ...(text ? [text] : [])]
    return text && (entry.role === 'assistant' || !OWN_TAG.test(entry.text)) ? { keys, stop: text } : { keys }
  })

export const noteSeen = (nav: Nav, id: string, key: string, onScreen: Seen | null | undefined, isMessage: boolean): boolean => {
  if (onScreen === undefined) return false
  if (onScreen && onScreen.first > 1 && nav.anchor?.id !== id) nav.anchor = undefined
  const row = nav.rows.get(id)
  if (row) {
    const grew = row.key !== key
    row.key = key
    row.seen = onScreen
    return grew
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

const closest = (list: number[], near: number) => (near === Infinity ? list.at(-1)! : list.reduce((a, b) => (Math.abs(b - near) < Math.abs(a - near) ? b : a)))

const spotOf = (id: string, row: Row, list: number[], hint: Hint): number => {
  if (id === hint.anchor?.id) return hint.anchor.at
  if (list.length === 1 || !row.seen) return closest(list, hint.near)
  const low = Math.max(hint.anchor?.at ?? -Infinity, row.seen.last < row.seen.of - 1 ? hint.far : -Infinity)
  const high = row.seen.first > 1 ? hint.near : Infinity
  const fit = list.filter(at => at >= low && at <= high)
  return closest(fit.length ? fit : list, hint.near)
}

const placedOf = (nav: Nav, places: Map<string, number[]>): Placed[] => {
  const rows = [...nav.rows].filter(([, row]) => places.has(row.key))
  const fixed = rows.flatMap(([, row]) => (row.seen && places.get(row.key)!.length === 1 ? places.get(row.key)! : []))
  const anchor = nav.anchor && nav.rows.get(nav.anchor.id)?.seen ? nav.anchor : undefined
  const near = fixed.length ? Math.min(...fixed) : (anchor?.at ?? Infinity)
  const hint = { near, far: fixed.length ? Math.max(...fixed) : near, anchor }
  return rows.map(([id, row]) => ({ id, row, at: spotOf(id, row, places.get(row.key)!, hint) })).sort((a, b) => a.at - b.at)
}

const goalOf = (nav: Nav, skipped: Set<string>, from: number, way: NavWay): number | undefined => {
  const by = way === 'up' ? -1 : 1
  for (let at = from + by; at >= 0 && at < nav.spots.length; at += by) {
    const stop = nav.spots[at]!.stop
    if (stop && !skipped.has(stop)) return at
  }
  return undefined
}

const stepTo = (nav: Nav, places: Map<string, number[]>, placed: Placed[], goal: number, way: NavWay): NavStep | undefined => {
  const key = nav.spots[goal]!.stop!
  const unique = (places.get(key)?.length ?? 0) < 2
  const hit = placed.find(near => near.row.key === key && near.row.isMessage && (unique || (near.row.seen && near.at === goal)))
  if (hit) return { to: hit.id }
  const edge = way === 'up' ? placed.find(near => near.at > goal) : placed.findLast(near => near.at < goal)
  return edge && { reveal: edge.id, block: way === 'up' ? 'end' : 'start' }
}

const jumped = (nav: Nav, placed: Placed[], step: NavStep | undefined, goal: number): NavStep | undefined => {
  if (!step) return undefined
  const id = 'to' in step ? step.to : step.reveal
  const at = placed.find(near => near.id === id)?.at ?? goal
  const above = 'to' in step || step.block === 'start'
  for (const near of placed) if (above ? near.at < at : near.at > at) near.row.seen = null
  const row = nav.rows.get(id)
  if (row) row.seen = { first: 0, last: 0, of: 1 }
  nav.anchor = 'to' in step ? { id, at } : undefined
  return step
}

const heldOf = (nav: Nav, skipped: Set<string>, way: NavWay): { pending?: Nav['pending']; past?: number } => {
  const held = nav.pending?.way === way ? nav.pending : undefined
  nav.pending = undefined
  if (!held) return {}
  if (held.pages >= NAV_PAGES) return { past: held.goal }
  const stop = nav.spots[held.goal]?.stop
  return stop && !skipped.has(stop) ? { pending: held } : {}
}

const startOf = (from: number, past: number | undefined, way: NavWay) => (past === undefined ? from : way === 'up' ? Math.min(from, past) : Math.max(from, past))

const cutAtTop = (top: Placed | undefined): top is Placed => top?.row.isMessage === true && (top.row.seen?.first ?? 0) > 1

export const navPress = (nav: Nav, way: NavWay): NavStep | undefined => {
  const places = placesOf(nav.spots)
  const placed = placedOf(nav, places)
  const top = placed.find(near => near.row.seen)
  const skipped = new Set([...nav.rows.values()].filter(row => !row.isMessage).map(row => row.key))
  const { pending, past } = heldOf(nav, skipped, way)
  const from = top?.at ?? (way === 'up' ? nav.spots.length : undefined)
  if (from === undefined) return undefined
  if (!pending && way === 'up' && cutAtTop(top)) return jumped(nav, placed, { to: top.id }, top.at)
  const goal = pending?.goal ?? goalOf(nav, skipped, startOf(from, past, way), way)
  if (goal === undefined) return undefined
  const step = stepTo(nav, places, placed, goal, way)
  if (step && 'reveal' in step) nav.pending = { goal, way, pages: (pending?.pages ?? 0) + 1 }
  return jumped(nav, placed, step, goal)
}
