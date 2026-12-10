export type Seen = { first: number; last: number; of: number }
export type Entry = { role: 'user' | 'assistant'; text: string; toolUses: readonly { tool_use_id: string }[] }
export type Spot = { keys: string[]; text?: string; stop: boolean }
export type Row = { key: string; isMessage: boolean; seen: Seen | null; at?: number; tick: number }
export type NavWay = 'up' | 'down'
type Pending = { goal: number; way: NavWay; pages: number }
type Anchor = { id: string; at: number }
type Move = { mark: number; tick: number; seen: Map<string, Seen | null>; anchor?: Anchor; pending?: Pending; ok?: true }
export type Nav = { rows: Map<string, Row>; spots: Spot[]; places?: { spots: Spot[]; map: Map<string, number[]> }; pending?: Pending; anchor?: Anchor; presses: number; tick: number; moves: Move[] }
export type NavStep = { to: string } | { reveal: string; block: 'start' | 'end' }
type Seat = { id: string; row: Row; seen: Seen | null }
type Placed = Seat & { at: number }
type Hint = { near: number; far: number; anchor?: Anchor }

export const NAV_KEEP = 5000
export const NAV_PAGES = 6
const NAV_MOVES = 8

const ENGINE_TAGS = new Set(['bash-input', 'bash-stderr', 'bash-stdout', 'command-args', 'command-message', 'command-name', 'cross-session-message', 'fork-boilerplate', 'local-command-caveat', 'local-command-stderr', 'local-command-stdout', 'system-reminder', 'task-notification', 'teammate-message', 'user-prompt-submit-hook'])

const engineTag = (text: string) => ENGINE_TAGS.has(/^\s*<([a-z]+(?:-[a-z]+)*)[\s>]/.exec(text)?.[1] ?? '')

export const newNav = (): Nav => ({ rows: new Map(), spots: [], presses: 0, tick: 0, moves: [] })

const anchorNow = (nav: Nav) => (nav.moves.length ? nav.moves.at(-1)!.anchor : nav.anchor)
const pendingNow = (nav: Nav) => (nav.moves.length ? nav.moves.at(-1)!.pending : nav.pending)

const dropAnchor = (nav: Nav) => {
  nav.anchor = undefined
  for (const move of nav.moves) move.anchor = undefined
}

const seenNow = (nav: Nav, id: string, row: Row): Seen | null => {
  for (let i = nav.moves.length - 1; i >= 0; i--) {
    const move = nav.moves[i]!
    if (row.tick <= move.tick && move.seen.has(id)) return move.seen.get(id)!
  }
  return row.seen
}

export const textKey = (text: string) => `text:${text.replace(/\s+/g, ' ').trim().slice(0, 80)}`
export const toolKey = (id: string) => `tool:${id}`

export const spotsOf = (entries: readonly Entry[]): Spot[] =>
  entries.map(entry => {
    const text = entry.text ? textKey(entry.text) : undefined
    const keys = [...entry.toolUses.map(use => toolKey(use.tool_use_id)), ...(text ? [text] : [])]
    return text ? { keys, text, stop: entry.role === 'assistant' || !engineTag(entry.text) } : { keys, stop: false }
  })

export const noteSeen = (nav: Nav, id: string, key: string, onScreen: Seen | null | undefined, isMessage: boolean): boolean => {
  if (onScreen === undefined) return false
  nav.tick++
  if (onScreen && onScreen.first > 1 && anchorNow(nav)?.id !== id) dropAnchor(nav)
  const row = nav.rows.get(id)
  if (row) {
    const grew = row.key !== key
    if (grew) row.at = undefined
    row.key = key
    row.seen = onScreen
    row.tick = nav.tick
    row.at ??= pinOf(nav, id, row)
    return grew
  }
  const added: Row = { key, isMessage, seen: onScreen, tick: nav.tick }
  nav.rows.set(id, added)
  added.at = pinOf(nav, id, added)
  if (nav.rows.size > NAV_KEEP) nav.rows.delete(nav.rows.keys().next().value!)
  return true
}

const placesNow = (nav: Nav): Map<string, number[]> => {
  if (nav.places?.spots !== nav.spots) nav.places = { spots: nav.spots, map: placesOf(nav.spots) }
  return nav.places.map
}

const pinOf = (nav: Nav, id: string, row: Row): number | undefined => {
  const seen = row.seen
  if (!seen || (seen.first <= 1 && seen.last >= seen.of - 1)) return undefined
  const places = placesNow(nav)
  const list = places.get(row.key)
  if (!list || list.length < 2) return undefined
  const fixed = [...nav.rows].flatMap(([other, it]) => (other !== id && it.seen && places.get(it.key)?.length === 1 ? places.get(it.key)! : []))
  if (!fixed.length) return undefined
  return seen.first > 1 ? list.findLast(at => at < Math.min(...fixed)) : list.find(at => at > Math.max(...fixed))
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

const spotOf = ({ id, row, seen }: Seat, list: number[], hint: Hint): number => {
  if (id === hint.anchor?.id) return hint.anchor.at
  if (row.at !== undefined && list.includes(row.at)) return row.at
  if (list.length === 1 || !seen) return closest(list, hint.near)
  const low = Math.max(hint.anchor?.at ?? -Infinity, seen.last < seen.of - 1 ? hint.far : -Infinity)
  const high = seen.first > 1 ? hint.near : Infinity
  const fit = list.filter(at => at >= low && at <= high)
  return closest(fit.length ? fit : list, hint.near)
}

const placedOf = (nav: Nav, places: Map<string, number[]>): Placed[] => {
  const seats = [...nav.rows].filter(([, row]) => places.has(row.key)).map(([id, row]): Seat => ({ id, row, seen: seenNow(nav, id, row) }))
  const fixed = seats.flatMap(seat => (seat.seen && places.get(seat.row.key)!.length === 1 ? places.get(seat.row.key)! : []))
  const held = anchorNow(nav)
  const anchor = held && seats.find(seat => seat.id === held.id)?.seen ? held : undefined
  const near = fixed.length ? Math.min(...fixed) : (anchor?.at ?? Infinity)
  const hint = { near, far: fixed.length ? Math.max(...fixed) : near, anchor }
  return seats.map(seat => ({ ...seat, at: spotOf(seat, places.get(seat.row.key)!, hint) })).sort((a, b) => a.at - b.at)
}

type Kinds = { skipped: Set<string>; mine: Set<string> }

const isStop = (spot: Spot | undefined, kinds: Kinds) => spot?.text !== undefined && (kinds.mine.has(spot.text) || (spot.stop && !kinds.skipped.has(spot.text)))

const goalOf = (nav: Nav, kinds: Kinds, from: number, way: NavWay): number | undefined => {
  const by = way === 'up' ? -1 : 1
  for (let at = from + by; at >= 0 && at < nav.spots.length; at += by) if (isStop(nav.spots[at], kinds)) return at
  return undefined
}

const stepTo = (nav: Nav, places: Map<string, number[]>, placed: Placed[], goal: number, way: NavWay): NavStep | undefined => {
  const key = nav.spots[goal]!.text!
  const unique = (places.get(key)?.length ?? 0) < 2
  const hit = placed.find(near => near.row.key === key && near.row.isMessage && (unique || (near.seen && near.at === goal)))
  if (hit) return { to: hit.id }
  const edge = way === 'up' ? placed.find(near => near.at > goal) : placed.findLast(near => near.at < goal)
  return edge && { reveal: edge.id, block: way === 'up' ? 'end' : 'start' }
}

const moved = (nav: Nav, placed: Placed[], step: NavStep, goal: number, pending?: Pending): NavStep => {
  const id = 'to' in step ? step.to : step.reveal
  const at = placed.find(near => near.id === id)?.at ?? goal
  const above = 'to' in step || step.block === 'start'
  const gone = placed.filter(near => (near.seen || near.row.seen) && (above ? near.at < at : near.at > at))
  const seen = new Map<string, Seen | null>(gone.map(near => [near.id, null]))
  seen.set(id, { first: 0, last: 0, of: 1 })
  nav.moves.push({ mark: nav.presses, tick: nav.tick, seen, anchor: 'to' in step ? { id, at } : undefined, pending })
  if (nav.moves.length > NAV_MOVES) nav.moves[0]!.ok = true
  settle(nav)
  return step
}

const stay = (nav: Nav): undefined => {
  if (nav.moves.length) nav.moves.at(-1)!.pending = undefined
  else nav.pending = undefined
  return undefined
}

const settle = (nav: Nav) => {
  while (nav.moves[0]?.ok) {
    const move = nav.moves.shift()!
    for (const [id, seen] of move.seen) {
      const row = nav.rows.get(id)
      if (row && row.tick <= move.tick) row.seen = seen
    }
    nav.anchor = move.anchor
    nav.pending = move.pending
  }
}

const heldOf = (nav: Nav, kinds: Kinds, way: NavWay): { pending?: Pending; past?: number } => {
  const now = pendingNow(nav)
  const held = now?.way === way ? now : undefined
  if (!held) return {}
  if (held.pages >= NAV_PAGES) return { past: held.goal }
  return isStop(nav.spots[held.goal], kinds) ? { pending: held } : {}
}

const startOf = (from: number, past: number | undefined, way: NavWay) => (past === undefined ? from : way === 'up' ? Math.min(from, past) : Math.max(from, past))

const cutAtTop = (top: Placed | undefined): top is Placed => top?.row.isMessage === true && (top.seen?.first ?? 0) > 1

export const navRefused = (nav: Nav, mark: number): void => {
  nav.moves = nav.moves.filter(move => move.mark !== mark)
  settle(nav)
}

export const navConfirmed = (nav: Nav, mark: number): void => {
  const move = nav.moves.find(it => it.mark === mark)
  if (move) move.ok = true
  settle(nav)
}

export const navPress = (nav: Nav, way: NavWay): NavStep | undefined => {
  nav.presses++
  const places = placesNow(nav)
  const placed = placedOf(nav, places)
  const top = placed.find(near => near.seen)
  const rows = [...nav.rows.values()]
  const kinds = { skipped: new Set(rows.filter(row => !row.isMessage).map(row => row.key)), mine: new Set(rows.filter(row => row.isMessage).map(row => row.key)) }
  const { pending, past } = heldOf(nav, kinds, way)
  const from = top?.at ?? (way === 'up' ? nav.spots.length : undefined)
  if (from === undefined) return stay(nav)
  if (!pending && way === 'up' && cutAtTop(top)) return moved(nav, placed, { to: top.id }, top.at)
  const goal = pending?.goal ?? goalOf(nav, kinds, startOf(from, past, way), way)
  if (goal === undefined) return stay(nav)
  const step = stepTo(nav, places, placed, goal, way)
  if (!step) return stay(nav)
  return moved(nav, placed, step, goal, 'reveal' in step ? { goal, way, pages: (pending?.pages ?? 0) + 1 } : undefined)
}
