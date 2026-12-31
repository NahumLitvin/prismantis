import { atom, read, update } from 'claude-code'
import type { EngineInterface, PluginOptions, PromptOrigin, Register, RenderElement, RenderInput, RenderPropsOf, RenderSurface, ThemeSetArgs } from 'claude-code'

import { clockText, endedAt, promptKey, sentAt, withRecord } from './clock'
import type { Formula } from './latex'
import { LATEX_DPR, LATEX_FONT_PX, MAX_IMAGE_BYTES, fitImage, fitsImage, imageFile, imageOf, keepFormulas, mathOf, oldestOver, padFor, pickFormula, pngSize, ratexColor, renderedOf } from './latex'
import type { Block } from './markdown'
import { nestedBlocks, parse } from './markdown'
import type { ClipboardBackend, HelperCommand } from './clipboard'
import { CLIPBOARD_COUNT, artColors, clipboardCommand, drawsImages, imageCommand, opensPages } from './clipboard'
import { FIGURE_HINT } from './figure'
import { drawDiagrams } from './mermaid'
import type { Gate } from './gate'
import { drawTogether } from './gate'
import type { Nav, NavWay } from './nav'
import { navConfirmed, navPress, navRefused, newNav, noteSeen, spotsOf, textKey, toolKey } from './nav'
import type { CallWatch, CopyButton, DrawPaste, Drawn, Fold, Hues, Script, TerminalEnv } from './render'
import { MARK, SCRIPT_SHOW, SCRIPT_TOOL, atLeast, bashEdits, chipLabel, createsFreshFiles, drawScript, dropRunning, scriptChip, lineCount, drawMath, drawsHyperlinks, drawsToolPictures, editNotes, fileRoot, hasShellOutput, holdsEngineRow, holdsImage, instanceKey, isPlan, isReadOnlyCall, isUnfinished, leftToEngine, markerRoom, mirrored, noteTip, pasteLang, pathsToProbe, planBlock, drawsOwnFill, planRoom, toolPathsToProbe, remember, rememberCall, renderBashEdits, renderBlocks, renderDiffCard, renderDiffOutput, diffOutput, resultText, renderExpandedCall, renderFailure, renderPlan, renderPlanHead, renderReply, renderShellResult, renderToolGroup, renderToolText, renderToolRow, renderTurnDuration, swapEngineRow, renderUserPrompt, promptSource, replyRoom, replyStyleFor, scriptLines, selectionInCell, takesClickableMarks, takesEditorLinks, takesHttpLinks, takesMonoText, watchCalls, withoutBashEdits } from './render'
import type { SetupStep } from './help'
import { ESSENTIAL_STEPS, HINT, ISSUE_HINT, KEY_POINT_HINT, NARROW_PANE, PROSE_STYLE_HINT, narrowHint, SETUP_DONE, SETUP_ESSENTIALS_DONE, SETUP_MORE, SETUP_PANE_KEYS, SETUP_PANE_OPENED, ORCA_IMAGES_OFF, THEME_PREVIEW, findSetup, helpText, languageShowcase, rtlShowcaseText, setupParts, setupSteps, setupText, showcaseText } from './help'
import { PRESET_NAMES } from './presets'
import { backdropOf, colorsOver, sceneOf, sceneSvg } from './backdrop'
import { desktopLook } from './desktop'
import { textRows } from './layout'
import type { Style } from './theme'
import { isDarkLook, isLookFile, lookFile } from './system-look'
import { RANDOM_THEMES, pickLightTheme, pickTheme, resolveStyle } from './theme'
import type { ApiMessage, GroupThinking, NormMessage, ThinkingIndex, ThinkingStyle, ThinkingToggle } from './thinking'
import { EMPTY_THINKING_INDEX, buildThinkingIndex, groupUuidOf, renderThinkingList, rowId, thinkingForGroup, thinkingTextKey } from './thinking'
import { DEFAULT_COLUMNS, DESKTOP_ROOM, MIN_COLUMNS } from './layout'
import type { Terminal } from './rtl'
import { ROW_MARK_TEXT, TERMINALS, hasRtl, opensLatin } from './rtl'

const HINTED_ORIGINS = ['composer', 'bridge', 'plugin'] as const satisfies readonly PromptOrigin['kind'][]

const takesHint = (origin: PromptOrigin): boolean => HINTED_ORIGINS.some(kind => kind === origin.kind)

const drawsWhereAsked = async ($: EngineInterface, origin: PromptOrigin, drawn: RenderSurface[]): Promise<boolean> => {
  const all = await $.session.surfaces()
  if (!all.length) return drawn.some(s => s !== 'terminal')
  const asked = all.filter(s => (s === 'terminal') === (origin.kind === 'composer'))
  return (asked.length ? asked : all).some(s => drawn.includes(s))
}

const LATEX_HINT = 'This terminal typesets LaTeX math: a formula in $$…$$ on lines of its own, or in a ```math block, renders as an image (KaTeX syntax). Inline $…$ does not render, so write inline math as plain text or Unicode.'

const runsInOrca = (program?: string | null, term?: string | null): boolean => program === 'Orca' && !/kitty|alacritty/.test(term ?? '')

const inOrcaTeam = async ($: EngineInterface, program?: string): Promise<boolean> => !program && ((await $.env.get('TMUX')) ?? '').includes('orca-claude-agent-teams')

const detectTerminal = async ($: EngineInterface): Promise<Terminal | null> => {
  const program = await $.env.get('TERM_PROGRAM')
  const term = await $.env.get('TERM')
  if (runsInOrca(program, term) || (await inOrcaTeam($, program))) return 'orca'
  if ((await $.env.get('KITTY_WINDOW_ID')) || term === 'xterm-kitty') return 'kitty'
  if (program === 'Apple_Terminal') return 'apple-terminal'
  if (program === 'WarpTerminal') return 'warp'
  if (program === 'ghostty') return 'ghostty'
  if (program === 'WezTerm') return 'wezterm'
  if (program === 'vscode') return 'vscode'
  if (program === 'iTerm.app') return 'iterm'
  if (term === 'alacritty' || (await $.env.get('ALACRITTY_WINDOW_ID'))) return 'alacritty'
  if (await $.env.get('WT_SESSION')) return 'windows-terminal'
  if (await $.env.get('VTE_VERSION')) return 'gnome'
  if (await $.env.get('KONSOLE_VERSION')) return 'konsole'
  return null
}

const applyRtl = async ($: EngineInterface, style: Style): Promise<Terminal | null> => {
  if (style.rtl === 'off') return null
  const terminal = style.rtl === 'auto' ? await detectTerminal($) : style.rtl
  if (style.rtl === 'auto') style.reorder = terminal !== null
  if (terminal) style.shape = TERMINALS[terminal === 'warp' && (await $.env.get('OS')) === 'Windows_NT' ? 'windows-terminal' : terminal]
  return terminal
}

const expandedCalls = new Set<string>()
const readOnlyCalls = new Set<string>()

const columnsOf = (viewport: { columns?: number } | undefined, style: Pick<Style, 'monoFace'>) => {
  const reported = viewport?.columns ?? DEFAULT_COLUMNS
  return Math.max(MIN_COLUMNS, (style.monoFace ? Math.floor(reported * DESKTOP_ROOM) : reported) - 4)
}

const formulas = atom({ plugin: 'prismantis', key: 'formulas' } as const, {})
const latexDir = atom({ plugin: 'prismantis', key: 'dir' } as const, '')
const unfolded = atom({ plugin: 'prismantis', key: 'unfolded' } as const, [] as string[])
const sent = atom({ plugin: 'prismantis', key: 'sent' } as const, [])
const turnEnds = atom({ plugin: 'prismantis', key: 'turnEnds' } as const, [])
const setupAt = atom({ plugin: 'prismantis', key: 'setupAt' } as const, 0)
const setupFocus = atom({ plugin: 'prismantis', key: 'setupFocus' } as const, '')
const setupLand = atom({ plugin: 'prismantis', key: 'setupLand' } as const, '')
const foundPaths = atom({ plugin: 'prismantis', key: 'foundPaths' } as const, [])
const awaiting = atom({ plugin: 'prismantis', key: 'awaiting' } as const, [] as { key: string; at: number }[])
const blink = atom({ plugin: 'prismantis', key: 'blink' } as const, false)
const thinkingRev = atom({ plugin: 'prismantis', key: 'thinkingRev' } as const, 0)
const BLINK_MS = 500
const HELD_TURNS = 2
const MAX_THINKING_DURATIONS = 500
const THINKING_MESSAGES_LIMIT = 2000

type ThinkingStore = {
  index: ThinkingIndex
  loaded: boolean
  busy: boolean
  queued: boolean
  epoch: number
  seenGroups: Set<string>
  seenAssistants: Set<string>
  checkedIds: Set<string>
  durations: Map<string, number>
}

const newThinkingStore = (): ThinkingStore => ({
  index: EMPTY_THINKING_INDEX,
  loaded: false,
  busy: false,
  queued: false,
  epoch: 0,
  seenGroups: new Set(),
  seenAssistants: new Set(),
  checkedIds: new Set(),
  durations: new Map(),
})

const resetThinkingStore = (store: ThinkingStore, clearDurations = false) => {
  store.epoch++
  store.index = EMPTY_THINKING_INDEX
  store.loaded = false
  store.seenGroups.clear()
  store.seenAssistants.clear()
  store.checkedIds.clear()
  if (clearDurations) store.durations.clear()
}

const recordThinkingDuration = (store: ThinkingStore, text: string, durationMs: number) => {
  const key = thinkingTextKey(text)
  if (!key || durationMs <= 0) return
  store.durations.delete(key)
  store.durations.set(key, durationMs)
  if (store.durations.size > MAX_THINKING_DURATIONS) store.durations.delete(store.durations.keys().next().value!)
}

const bumpThinking = ($: EngineInterface) => {
  $.clock.after(0, () => void persist($, () => update($, thinkingRev, n => n + 1)).catch(() => undefined))
}

const scheduleThinkingRefresh = ($: EngineInterface, store: ThinkingStore) => {
  if (store.busy) {
    store.queued = true
    return
  }
  store.busy = true
  store.queued = false
  $.clock.after(0, () => void refreshThinking($, store).catch(() => { store.busy = false }))
}

const readNormMessages = ($: EngineInterface): Promise<NormMessage[] | null> =>
  ($.session.messages as (args?: Record<string, unknown>) => Promise<unknown>)({ last: THINKING_MESSAGES_LIMIT })
    .catch(() => $.session.messages())
    .then(rows => (Array.isArray(rows) ? (rows as NormMessage[]) : null), () => null)

const readApiMessages = ($: EngineInterface): Promise<ApiMessage[] | null> =>
  $.session.messages({ as: 'api' }).then(rows => (Array.isArray(rows) ? (rows as ApiMessage[]) : null), () => null)

const refreshThinking = async ($: EngineInterface, store: ThinkingStore) => {
  const epoch = store.epoch
  const [normList, apiList] = await Promise.all([readNormMessages($), readApiMessages($)])
  if (epoch !== store.epoch) {
    store.busy = false
    if (store.queued) scheduleThinkingRefresh($, store)
    return
  }
  if (!normList || !apiList) {
    store.busy = false
    store.checkedIds.clear()
    if (store.queued) scheduleThinkingRefresh($, store)
    return
  }
  store.index = buildThinkingIndex(normList, apiList)
  store.loaded = true
  store.busy = false
  await persist($, () => update($, thinkingRev, n => n + 1)).catch(() => undefined)
  if (store.queued) scheduleThinkingRefresh($, store)
}

const thinkingToggle = ($: EngineInterface, el: ReturnType<EngineInterface['ui']['resolve']>, open: readonly string[], faces: boolean): ThinkingToggle => (id, folded, label, face) => {
  const toggled = open.includes(id)
  const onPress = () => update($, unfolded, ids => (toggled ? ids.filter(x => x !== id) : [...ids, id].slice(-500)))
  if (!faces) {
    return (
      <el.Box key={`${id}.box`} flexDirection="column">
        {face}
        <el.Button key={id} plain label={folded ? 'expand' : 'collapse'} onPress={onPress} />
      </el.Box>
    )
  }
  return <el.Button key={id} plain label={label} onPress={onPress}>{face}</el.Button>
}

const noteSeenUuid = ($: EngineInterface, seen: Set<string>, store: ThinkingStore, uuid: string) => {
  if (!uuid || seen.has(uuid)) return
  seen.add(uuid)
  if (seen.size > 2000) seen.delete(seen.keys().next().value!)
  if (store.loaded && store.index.byUuid.has(uuid)) bumpThinking($)
}

const groupThinking = async ($: EngineInterface, e: RenderInput<'ToolGroup'>, style: Style, store: ThinkingStore): Promise<GroupThinking> => {
  if (style.thinkingStyle === 'native') return { before: [], after: [] }
  await read($, thinkingRev)
  const startUuid = groupUuidOf(e.requestId)
  const callIds = e.props.calls.map(call => call.tool_use_id).filter((id): id is string => typeof id === 'string')
  noteSeenUuid($, store.seenGroups, store, startUuid)
  const missing = !store.loaded || (startUuid ? !store.index.byUuid.has(startUuid) : callIds.some(id => !store.index.byToolId.has(id)))
  const checkKey = `${e.requestId}:${callIds.length}`
  if (missing && !store.checkedIds.has(checkKey)) {
    store.checkedIds.add(checkKey)
    if (store.checkedIds.size > 500) store.checkedIds.delete(store.checkedIds.keys().next().value!)
    scheduleThinkingRefresh($, store)
  }
  return thinkingForGroup(store.index, e.requestId, callIds, store.seenAssistants, store.seenGroups, store.durations)
}

type LiveThinkingBlock = { start: number; text: string }

const flushLiveThinking = async ($: EngineInterface, live: Map<number, LiveThinkingBlock>, store: ThinkingStore): Promise<number> => {
  const now = await $.clock.now()
  for (const block of live.values()) recordThinkingDuration(store, block.text, now - block.start)
  live.clear()
  return now
}

type ThinkingStepTracker = { live: Map<number, LiveThinkingBlock>; stepStart: number; activeIndex: number | null; hadThinking: boolean }

const trackThinkingChunk = async ($: EngineInterface, tracker: ThinkingStepTracker, chunk: { kind: string; index?: number; text?: string }, store: ThinkingStore) => {
  if (chunk.kind === 'thinking' && typeof chunk.index === 'number' && typeof chunk.text === 'string') {
    if (tracker.activeIndex !== null && tracker.activeIndex !== chunk.index && tracker.live.size > 0) {
      tracker.stepStart = await flushLiveThinking($, tracker.live, store)
    }
    const existing = tracker.live.get(chunk.index)
    if (existing) existing.text += chunk.text
    else tracker.live.set(chunk.index, { start: tracker.stepStart, text: chunk.text })
    tracker.activeIndex = chunk.index
    tracker.hadThinking = true
    return
  }
  if (tracker.live.size > 0 && chunk.kind !== 'engine') {
    tracker.stepStart = await flushLiveThinking($, tracker.live, store)
    tracker.activeIndex = null
  }
}

const finishThinkingStep = async ($: EngineInterface, tracker: ThinkingStepTracker, store: ThinkingStore) => {
  if (tracker.live.size > 0) await flushLiveThinking($, tracker.live, store)
  if (!tracker.hadThinking) return
  store.checkedIds.clear()
  scheduleThinkingRefresh($, store)
}

const wrapGroupThinking = async (
  $: EngineInterface,
  el: ReturnType<EngineInterface['ui']['resolve']>,
  style: Style,
  thoughts: GroupThinking,
  marks: boolean,
  columns: number,
  inner?: RenderElement,
): Promise<RenderElement> => {
  const open = await read($, unfolded)
  const toggle = thinkingToggle($, el, open, marks)
  const before = renderThinkingList(el, thoughts.before, style.thinkingStyle, open, toggle, columns)
  if (!inner) return before.length === 1 ? before[0]! : <el.Box flexDirection="column">{before}</el.Box>
  const after = renderThinkingList(el, thoughts.after, style.thinkingStyle, open, toggle, columns)
  return (
    <el.Box flexDirection="column">
      {before}
      {inner}
      {after}
    </el.Box>
  )
}

const noteGroupCalls = (calls: RenderInput<'ToolGroup'>['props']['calls'], quiet: boolean, noteCommand: (id: string | undefined, tool: string, input: unknown) => void) => {
  for (const call of calls) {
    noteCommand(call.tool_use_id, call.tool, call.input)
    if (quiet && call.tool_use_id && isReadOnlyCall(call.tool, call.input)) rememberCall(readOnlyCalls, call.tool_use_id)
  }
}
type Blinker = { timer?: ReturnType<EngineInterface['clock']['every']>; tools: number; ready: Set<string>; held: Map<string, number> }
const stopBlink = (blinker: Blinker) => {
  blinker.timer?.cancel()
  blinker.timer = undefined
}
const darkDot = async ($: EngineInterface, style: Style, running: boolean): Promise<boolean> =>
  style.runningDot === 'blink' && running && (await read($, blink))

const unreadLook = async ($: EngineInterface, style: Style, shown: Style, text: string, requestId: string): Promise<Style> => {
  if (!style.unreadPrompts) return shown
  const drawnAt = await firstDrawn($, requestId)
  const entry = (await read($, awaiting)).find(a => a.key === promptKey(text))
  if (!entry || drawnAt < entry.at) return shown
  const ink = (await read($, blink)) ? shown.theme.rule : shown.theme.codeComment
  return { ...shown, theme: { ...shown.theme, heading: ink, accent: ink, promptText: ink } }
}

const markUnread = async ($: EngineInterface, style: Style, e: { text: string; command?: unknown; wait?: boolean; turnId?: string; origin: { kind: string } }, blinker: Blinker) => {
  if (!style.unreadPrompts || style.promptStyle === 'off' || e.command || (e.origin.kind !== 'composer' && e.origin.kind !== 'bridge')) return
  const key = promptKey(e.text)
  if (e.wait && e.turnId !== undefined) blinker.held.set(key, 0)
  else blinker.ready.add(key)
  const at = await $.clock.now()
  await persist($, () => update($, awaiting, list => [...list.filter(a => a.key !== key), { key, at }].slice(-20)))
  await keepBlinking($, blinker)
}

const startTurn = (blinker: Blinker, key: string) => {
  for (const [k, turns] of blinker.held) {
    if (k === key) blinker.ready.add(k)
    if (k === key || turns + 1 >= HELD_TURNS) blinker.held.delete(k)
    else blinker.held.set(k, turns + 1)
  }
}

const markRead = async ($: EngineInterface, asked: string[], blinker: Blinker) => {
  for (const key of asked) blinker.ready.delete(key)
  const list = await read($, awaiting)
  const left = list.filter(a => blinker.ready.has(a.key) || blinker.held.has(a.key))
  if (left.length !== list.length) await persist($, () => update($, awaiting, () => left))
  await keepBlinking($, blinker)
}

const groupRunning = (props: { isActive: boolean; calls: readonly Parameters<typeof isUnfinished>[0][] }): boolean => props.isActive && props.calls.some(isUnfinished)

const keepBlinking = async ($: EngineInterface, blinker: Blinker) => {
  const waiting = (await read($, awaiting)).length > 0 || blinker.tools > 0
  if (waiting && !blinker.timer) blinker.timer = $.clock.every(BLINK_MS, () => void update($, blink, lit => !lit).catch(() => undefined))
  if (!waiting && blinker.timer) {
    stopBlink(blinker)
    await persist($, () => update($, blink, () => false))
  }
}

const WRITE_TRIES = 20
const WRITE_RETRY_MS = 50
const WRITE_RETRY_MAX_MS = 1000

const persist = ($: EngineInterface, write: () => Promise<unknown>): Promise<void> =>
  new Promise((resolve, reject) => {
    const attempt = (tries: number, wait: number) =>
      void write().then(() => resolve(), error => {
        if (tries <= 1) reject(error)
        else $.clock.after(wait, () => attempt(tries - 1, Math.min(wait * 2, WRITE_RETRY_MAX_MS)))
      })
    attempt(WRITE_TRIES, WRITE_RETRY_MS)
  })

const DRAW_TOGETHER_MS = 1000

const firstDrawn = async ($: EngineInterface, id: string): Promise<number> => {
  const ref = { plugin: 'prismantis', key: 'drawn', id } as const
  const { value } = await $.state.get(ref)
  if (value !== undefined) return value
  const now = await $.clock.now()
  $.clock.after(0, () => void persist($, () => $.state.set(ref, now, { ifVersion: 0 })).catch(() => undefined))
  return now
}

type Typeset = Exclude<Formula, { error: true }> & { tex: string }

type ImageSupport = boolean | 'fullscreen'

const showsImages = async ($: EngineInterface): Promise<ImageSupport> => {
  const forced = await $.env.get('CLAUDE_CODE_FORCE_TERMINAL_IMAGES')
  if (forced && !/^(0|false|no|off)$/i.test(forced)) return true
  if (await $.env.get('TMUX')) return false
  const terminal = await detectTerminal($)
  if (terminal === 'iterm') return atLeast(await $.env.get('TERM_PROGRAM_VERSION'), 3, 5) && 'fullscreen'
  return terminal === 'kitty' || terminal === 'ghostty'
}

const orcaNote = async ($: EngineInterface): Promise<string> =>
  (await detectTerminal($)) === 'orca' && (await $.env.get('ORCA_IMAGE_PROTOCOL')) === 'kitty' && (await $.env.get('CLAUDE_CODE_FORCE_TERMINAL_IMAGES')) == null ? ORCA_IMAGES_OFF : ''

type Latex = { command: string; dir: string }
type LatexSession = { style: Style; color: string; pending: Set<string>; wanted: Set<string>; batch: string[]; engine?: Promise<Latex | null>; ready?: Latex | null; stopped?: boolean; queue: Promise<void> }

const formulaKey = (color: string, tex: string) => `${color}\0${tex}`

const typeset = async ($: EngineInterface, color: string, engine: Latex, texs: string[], fontSize = LATEX_FONT_PX, dpr = LATEX_DPR): Promise<Formula[]> => {
  const { stdout } = await $.process.run(
    [engine.command, '--output-dir', engine.dir, '--color', color, '--background-color', 'transparent', '--font-size', String(fontSize), '--dpr', String(dpr)],
    { stdin: `${texs.join('\n')}\n`, timeoutMs: 2000 },
  )
  const rendered = renderedOf(stdout)
  return fewAtOnce(texs.map((_, i) => () => (rendered.has(i + 1) ? readFormula($, `${engine.dir}/${String(i + 1).padStart(4, '0')}.png`) : Promise.resolve<Formula>({ error: true }))))
}

const fewAtOnce = async <T,>(jobs: (() => Promise<T>)[], width = 4): Promise<T[]> => {
  const done: T[] = []
  let next = 0
  const worker = async () => {
    while (next < jobs.length) {
      const i = next++
      done[i] = await jobs[i]!()
    }
  }
  await Promise.all(Array.from({ length: Math.min(width, jobs.length) }, worker))
  return done
}

const readFormula = async ($: EngineInterface, path: string): Promise<Formula> => {
  const stat = await $.fs.stat(path).catch(() => null)
  if (stat?.kind !== 'file' || stat.size > MAX_IMAGE_BYTES) return { error: true }
  const png = await $.fs.read(path, { as: 'bytes' }).then(r => r.base64, () => '')
  const size = png ? pngSize(png) : null
  return size && fitsImage(png) ? { png, ...size } : { error: true }
}

const withPadding = async ($: EngineInterface, color: string, engine: Latex, texs: string[], results: Formula[]): Promise<Formula[]> => {
  const padded: Formula[] = []
  for (const [i, result] of results.entries()) {
    const pad = 'png' in result ? padFor(result) : null
    const [again] = pad ? await typeset($, color, engine, [texs[i]!], pad.fontSize, pad.dpr).catch((): Formula[] => []) : []
    padded.push(again && 'png' in again && 'png' in result ? { ...result, padded: again } : result)
  }
  return padded
}

const startLatex = async ($: EngineInterface, latex: LatexSession): Promise<Latex | null> => {
  if (!latex.style.latex || !(await $.session.surfaces()).includes('terminal') || !(await showsImages($))) return null
  const tmp = (await $.env.get('TMPDIR')) ?? (await $.env.get('TEMP')) ?? '/tmp'
  const suffix = (await read($, latexDir)) || crypto.randomUUID()
  await persist($, () => update($, latexDir, () => suffix))
  const engine = { command: 'ratex-render', dir: `${tmp.replace(/[\\/]+$/, '')}/prismantis-latex-${await $.session.id()}-${suffix}` }
  const [check] = await typeset($, latex.color, engine, ['x^2'])
  return check && 'png' in check ? engine : null
}

const latexEngine = ($: EngineInterface, latex: LatexSession): Promise<Latex | null> =>
  (latex.engine ??= startLatex($, latex)
    .catch(() => null)
    .then(engine => {
      latex.ready = engine
      if (engine) $.ui.invalidate('ui.render')
      return engine
    }))

const stopLatex = (latex: LatexSession) => {
  latex.stopped = true
  latex.pending.clear()
  latex.batch = []
}

const typesetLater = async ($: EngineInterface, latex: LatexSession, texs: string[]): Promise<void> => {
  const color = latex.color
  const engine = await latexEngine($, latex)
  if (!engine || latex.stopped) return
  const results = await typeset($, color, engine, texs).then(
    done => withPadding($, color, engine, texs, done),
    () => null,
  )
  if (!results) return stopLatex(latex)
  const fresh = texs.map((tex, i) => [formulaKey(color, tex), results[i]!] as const)
  await persist($, () => update($, formulas, store => keepFormulas(store, fresh, latex.wanted)))
  latex.wanted.clear()
  for (const tex of texs) latex.pending.delete(formulaKey(color, tex))
}

const mathOfBlocks = async ($: EngineInterface, latex: LatexSession, probes: Probes, drawing: Drawing, blocks: Block[]): Promise<Map<number, Typeset>> => {
  const maths = [...blocks.entries()].flatMap(([i, block]) => {
    const tex = mathOf(block)
    return tex === null ? [] : [{ i, tex, key: formulaKey(latex.color, tex) }]
  })
  if (maths.length === 0 || !(await imagesOn($, probes, drawing))) return new Map()
  void latexEngine($, latex)
  if (!latex.ready) return new Map()
  for (const { key } of maths) latex.wanted.add(key)
  const store = (await read($, formulas)) as Record<string, Formula>
  const missing = latex.stopped ? [] : [...new Map(maths.map(({ key, tex }) => [key, tex]))].filter(([key]) => !store[key] && !latex.pending.has(key))
  if (missing.length) {
    if (latex.batch.length === 0) {
      $.clock.after(0, () => {
        const texs = latex.batch
        latex.batch = []
        latex.queue = latex.queue.then(() => typesetLater($, latex, texs)).catch(() => stopLatex(latex))
      })
    }
    for (const [key, tex] of missing) {
      latex.pending.add(key)
      latex.batch.push(tex)
    }
  }
  return new Map(maths.flatMap(({ i, tex, key }) => {
    const formula = store[key]
    return formula && 'png' in formula ? [[i, { tex, ...formula }] as const] : []
  }))
}

type Picture = { png: string; width: number; height: number; alt: string }

const pictureOf = async ($: EngineInterface, src: string, home: string): Promise<Omit<Picture, 'alt'> | null> => {
  const file = imageFile(src, home)
  if (!file) return null
  const png = 'png' in file ? file.png : (await $.fs.read(file.path, { as: 'bytes' })).base64
  const size = png ? pngSize(png) : null
  return size && size.width > 0 && size.height > 0 && fitsImage(png) ? { png, ...size } : null
}

const loaded = new Map<string, { picture: Promise<Omit<Picture, 'alt'> | null>; bytes: number }>()

const pictureKey = async ($: EngineInterface, src: string, home: string): Promise<string | null> => {
  const file = imageFile(src, home)
  if (!file || !('path' in file)) return file ? src : null
  const stat = await $.fs.stat(file.path).catch(() => null)
  return stat?.kind === 'file' && stat.size <= MAX_IMAGE_BYTES ? `${src}\n${stat.mtimeMs}:${stat.size}` : null
}

const loadPicture = async ($: EngineInterface, src: string, home: string) => {
  const key = await pictureKey($, src, home)
  if (!key) return null
  return remember(loaded, key, () => {
    const entry = {
      picture: pictureOf($, src, home).catch(() => {
        loaded.delete(key)
        return null
      }),
      bytes: 0,
    }
    void entry.picture.then(picture => {
      entry.bytes = key.length + (picture ? (picture.png.length * 3) / 4 : 0)
      for (const old of oldestOver(loaded, (_, e) => e.bytes)) loaded.delete(old)
    })
    return entry
  }, Infinity).picture
}

type Drawing = { surface: RenderSurface; viewport?: { isFullscreen?: boolean } }

const imagesOn = async ($: EngineInterface, probes: Probes, { surface, viewport }: Drawing): Promise<boolean> => {
  if (surface !== 'terminal') return false
  const support = await (probes.images ??= showsImages($).catch(() => false))
  return support === 'fullscreen' ? viewport?.isFullscreen !== false : support
}

const hostPictures = async ($: EngineInterface, probes: Probes, reach: LinkReach, e: RenderInput<'ToolGroup'>, next: () => Promise<RenderElement>): Promise<RenderElement | undefined> => {
  if (!reach.pictures || e.props.isActive || e.viewport?.isFullscreen !== true || !e.props.calls.some(call => holdsImage(call.output)) || !(await imagesOn($, probes, e))) return undefined
  const drawn = await next()
  return drawn.type === 'engine' ? drawn : undefined
}

const picturesOf = async ($: EngineInterface, style: Style, probes: Probes, drawing: Drawing, blocks: Block[]): Promise<Map<number, Picture>> => {
  const images = [...blocks.entries()].flatMap(([i, block]) => {
    const image = imageOf(block)
    return image ? [{ i, ...image }] : []
  })
  if (images.length === 0 || !(await imagesOn($, probes, drawing))) return new Map()
  await locate($, style)
  const found = await Promise.all(images.map(async ({ i, alt, src }) => {
    const picture = await loadPicture($, src, style.home)
    return picture ? [[i, { ...picture, alt }] as const] : []
  }))
  return new Map(found.flat())
}

const locate = async ($: EngineInterface, style: Style) => {
  style.cwd = await $.session.root().catch(() => style.cwd)
  style.home ||= (await $.env.get('HOME').catch(() => undefined)) ?? (await $.env.get('USERPROFILE').catch(() => undefined)) ?? ''
}

const WEZTERM_SERVER = /wezterm-mux-server(\.exe)?$/i

const htmlBackend = async ($: EngineInterface): Promise<ClipboardBackend | null> => {
  if (await overSsh($) || WEZTERM_SERVER.test(await $.env.get('WEZTERM_EXECUTABLE') ?? '')) return null
  if (await $.env.get('OS') === 'Windows_NT') return 'windows'
  const helper = await $.fs.stat('/usr/bin/osascript').catch(() => null)
  if (helper?.kind === 'file') return 'macos'
  return await $.env.get('WAYLAND_DISPLAY') || await $.env.get('DISPLAY') ? 'linux' : null
}

const inDesktopApp = async ($: EngineInterface): Promise<boolean> =>
  await $.env.get('CLAUDE_CODE_ENTRYPOINT') === 'claude-desktop' && await $.env.get('__CFBundleIdentifier') === 'com.anthropic.claudefordesktop'

type LinkReach = { pictures: boolean; http: boolean; editor: boolean; opensApps: boolean; marks: boolean; monoText: boolean; files: string | null; paths: boolean; hyperlinks: boolean; root?: string }

type Probes = { terminal?: Promise<Terminal | null>; multiplexed?: Promise<boolean>; freshFiles?: Promise<boolean>; htmlCopy?: Promise<ClipboardBackend | null>; inDesktopApp?: Promise<boolean>; links?: Promise<LinkReach>; images?: Promise<ImageSupport> }

const terminalEnv = async ($: EngineInterface): Promise<TerminalEnv> => ({
  FORCE_HYPERLINK: await $.env.get('FORCE_HYPERLINK'),
  TERM_PROGRAM: await $.env.get('TERM_PROGRAM'),
  TERM_PROGRAM_VERSION: await $.env.get('TERM_PROGRAM_VERSION'),
  TERM: await $.env.get('TERM'),
  WT_SESSION: await $.env.get('WT_SESSION'),
  LC_TERMINAL: await $.env.get('LC_TERMINAL'),
  VTE_VERSION: await $.env.get('VTE_VERSION'),
  TERMINAL_EMULATOR: await $.env.get('TERMINAL_EMULATOR'),
})

const overSsh = async ($: EngineInterface): Promise<boolean> => Boolean(await $.env.get('SSH_CONNECTION') || await $.env.get('SSH_TTY'))

const fileRootOf = async ($: EngineInterface): Promise<string> => {
  const distro = await $.env.get('WSL_DISTRO_NAME')
  const linuxTerminal = distro !== undefined && Boolean(await $.env.get('VTE_VERSION') || await $.env.get('KONSOLE_VERSION') || await $.env.get('KITTY_WINDOW_ID'))
  return fileRoot(linuxTerminal ? undefined : distro)
}

const appLinks = ({ editor, opensApps }: LinkReach, isFullscreen?: boolean): Pick<Style, 'editorLinks' | 'obsidianLinks'> => ({ editorLinks: editor && (opensApps || isFullscreen === true), obsidianLinks: editor && opensApps && isFullscreen === false })

const readLinkReach = async ($: EngineInterface, style: Style): Promise<LinkReach> => {
  const base = await $.session.version().then(v => v.base, () => undefined)
  const http = takesHttpLinks(base)
  if (http) await locate($, style)
  const files = http && !(await overSsh($).catch(() => true)) ? await fileRootOf($).catch(() => 'file://') : null
  const hyperlinks = drawsHyperlinks(await terminalEnv($).catch(() => ({})))
  const opensApps = (await detectTerminal($).catch(() => null)) !== 'orca'
  return { pictures: drawsToolPictures(base), http, editor: takesEditorLinks(base), opensApps, marks: takesClickableMarks(base), monoText: takesMonoText(base), files, paths: files !== null && hyperlinks, hyperlinks }
}

const linkReach = async ($: EngineInterface, probes: Probes, style: Style): Promise<LinkReach> => {
  const reach = await (probes.links ??= readLinkReach($, style))
  return style.namedFileLinks ? { ...reach, root: await $.session.root().catch(() => '') } : reach
}

type PathChecks = { asked: Set<string>; batch: string[]; list?: readonly string[]; found: ReadonlySet<string> }

const MAX_FOUND = 2000

const MAX_BATCH = 200

const MAX_ASKED = 5000

const WRITE_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit'])

const writtenPath = (call: Record<string, unknown>): string | undefined => {
  const path = call.file_path ?? call.notebook_path
  return WRITE_TOOLS.has(String(call.tool)) && typeof path === 'string' ? path.replace(/\\/g, '/') : undefined
}

const forgetMisses = (checks: PathChecks, call: Record<string, unknown>) => {
  if (checks.asked.size < MAX_ASKED && isReadOnlyCall(String(call.tool), call)) return
  const path = checks.asked.size < MAX_ASKED ? writtenPath(call) : undefined
  if (path === undefined) checks.asked = new Set(checks.found)
  else for (let at = path; at.includes('/'); at = at.slice(0, at.lastIndexOf('/'))) checks.asked.delete(at)
}

const statTarget = (path: string, isWsl: boolean): string => {
  const drive = isWsl ? /^([a-z]):\/(.*)$/i.exec(path) : null
  return drive ? `/mnt/${drive[1]!.toLowerCase()}/${drive[2]}` : path
}

const statPaths = async ($: EngineInterface, paths: string[]): Promise<void> => {
  const isWsl = (await $.env.get('WSL_DISTRO_NAME')) !== undefined
  const kinds = await Promise.all(paths.map(path => $.fs.stat(statTarget(path, isWsl)).then(stat => stat.kind, () => 'other')))
  const hits = paths.flatMap((path, i) => (kinds[i] === 'dir' ? [path, `${path}/`] : kinds[i] === 'file' ? [path] : []))
  if (hits.length) await persist($, () => update($, foundPaths, list => [...list, ...hits].slice(-MAX_FOUND)))
}

const askPaths = ($: EngineInterface, checks: PathChecks, paths: string[]) => {
  for (const path of paths) {
    if (checks.asked.has(path)) continue
    if (checks.batch.length >= MAX_BATCH) return
    if (checks.batch.length === 0) {
      $.clock.after(0, () => {
        const batch = checks.batch
        checks.batch = []
        void statPaths($, batch).catch(() => undefined)
      })
    }
    checks.asked.add(path)
    checks.batch.push(path)
  }
}

const withFoundPaths = async ($: EngineInterface, checks: PathChecks, style: Style, blocks: Block[]): Promise<Style> => withFound($, checks, style, pathsToProbe(blocks, style))

const withFound = async ($: EngineInterface, checks: PathChecks, style: Style, paths: string[]): Promise<Style> => {
  if (paths.length === 0) return style
  askPaths($, checks, paths)
  const list = await read($, foundPaths)
  if (list !== checks.list) {
    checks.list = list
    checks.found = new Set(list)
  }
  return { ...style, found: checks.found }
}

type Runs = { watch: CallWatch; blinker: Blinker; checks: PathChecks; style: Style }

const watchRuns = ($: EngineInterface, runs: Runs, calls: Parameters<typeof watchCalls>[1]) => {
  const { moved, finished } = watchCalls(runs.watch, calls)
  for (const call of finished) forgetMisses(runs.checks, call)
  if (!moved || runs.style.runningDot !== 'blink') return
  runs.blinker.tools = runs.watch.running.size
  $.clock.after(0, () => void keepBlinking($, runs.blinker).catch(() => undefined))
}

const settleRuns = async ($: EngineInterface, runs: Runs) => {
  dropRunning(runs.watch)
  if (runs.style.runningDot !== 'blink' || runs.blinker.tools === 0) return
  runs.blinker.tools = 0
  await keepBlinking($, runs.blinker)
}

const fileCard = async ($: EngineInterface, el: ReturnType<EngineInterface['ui']['resolve']>, output: unknown, id: string, style: Style, probes: Probes, drawn: () => Style, columns?: number): Promise<RenderElement | undefined> => {
  const press = (await linkReach($, probes, style)).marks
  if (leftToEngine(output, press)) return undefined
  await locate($, style)
  return renderDiffCard(el, drawn(), output, folder($, el, await read($, unfolded), press, style.folds === 'open'), id, columns)
}

const multiplexed = async ($: EngineInterface): Promise<boolean> => Boolean(await $.env.get('TMUX') || await $.env.get('STY') || await $.env.get('ZELLIJ'))

const probe = async ($: EngineInterface, style: Style, probes: Probes): Promise<Terminal | null> => {
  probes.terminal ??= applyRtl($, style)
  const terminal = await probes.terminal
  probes.htmlCopy ??= htmlBackend($)
  probes.inDesktopApp ??= inDesktopApp($).catch(() => false)
  probes.multiplexed ??= multiplexed($).catch(() => false)
  if (style.diagramOpen) style.diagramOpen = await (probes.freshFiles ??= $.session.version().then(v => createsFreshFiles(v.base), () => false))
  const { htmlCopy, smallDot } = style
  style.htmlCopy = await probes.htmlCopy
  style.desktopCopy = style.htmlCopy === 'macos' && await probes.inDesktopApp ? 'macos' : null
  style.smallDot = await probes.multiplexed
  if (style.htmlCopy !== htmlCopy || style.smallDot !== smallDot) $.ui.invalidate('ui.render')
  return terminal
}

const runHelper = async ($: EngineInterface, backend: ClipboardBackend, build: (systemRoot?: string) => HelperCommand): Promise<string | null> => {
  const systemRoot = backend === 'windows' ? await $.env.get('SystemRoot') : undefined
  const command = build(systemRoot)
  if (backend === 'windows' && !systemRoot) return command.failure
  const result = await $.process.run(command.argv, { stdin: command.stdin, timeoutMs: Math.min(30000, (backend === 'windows' ? 15000 : 5000) + Math.ceil(command.stdin.length / 100)) }).catch(() => null)
  if (!result) return command.failure
  return result.exitCode === 0 ? null : result.stderr.trim() || command.failure
}

const richCommand = (style: Style, backend: ClipboardBackend, content: string, rich: (() => string) | 'png', hues?: Hues) => (systemRoot?: string): HelperCommand => rich === 'png'
  ? imageCommand(backend, content, artColors(style), systemRoot, hues)
  : clipboardCommand(backend, rich(), content, systemRoot)

const offers = (style: Style, rich?: (() => string) | 'png' | 'open'): boolean => !rich || (rich === 'png' ? drawsImages(style.htmlCopy) : rich === 'open' ? style.diagramOpen && opensPages(style.htmlCopy) : !!style.htmlCopy)

const folder = ($: EngineInterface, el: ReturnType<EngineInterface['ui']['resolve']>, open?: string[], faces = false, startOpen = false): Fold => (id, hidden, key, look) => {
  if (!open) return null
  const toggled = open.includes(id)
  const folded = startOpen ? toggled : !toggled
  const label = folded ? look?.label ?? `+${hidden} more lines` : 'show less'
  const toggle = () => update($, unfolded, ids => (toggled ? ids.filter(x => x !== id) : [...ids, id].slice(-500)))
  if (!faces) return { folded, faced: false, element: <el.Button key={key} variant="secondary" label={label} onPress={toggle} /> }
  const element = look?.face ? <el.Button key={key} plain label={label} onPress={toggle}>{look.face(folded)}</el.Button> : <el.Button key={key} variant="secondary" label={label} onPress={toggle} />
  return { folded, faced: look?.face !== undefined, element, around: (rows, hover) => <el.Button key={`${key}.rows`} plain label={label} hover={hover} onPress={toggle}>{rows}</el.Button> }
}

const NO_COPY = { copyButtons: false, cellCopy: false }

const copies = { last: 0, pending: 0, queue: Promise.resolve() as Promise<unknown> }

const usedSelection = { last: '' }

const lastSelection = async ($: EngineInterface) => {
  try {
    return await $.ui.selection()
  } catch {
    return undefined
  }
}

const copyCellNow = async ($: EngineInterface, style: Style, cell: string, surface: RenderSurface, id: string | undefined): Promise<string> => {
  const selected = id === undefined ? undefined : await lastSelection($)
  const seen = selected ? `${selected.requestId}\n${selected.text}` : ''
  if (seen !== usedSelection.last) usedSelection.last = ''
  const part = selected?.requestId === id && selected && !usedSelection.last ? selectionInCell(selected.text, cell) : undefined
  const said = await copyNow($, style, part ?? cell, surface)
  if (!part || said !== 'Copied') return said
  usedSelection.last = seen
  return 'Copied selection'
}

const lastCopy = (run: () => Promise<string>): Promise<string | null> => {
  const turn = ++copies.last
  const done = copies.pending ? copies.queue.then(() => (turn === copies.last ? run() : null)) : run()
  copies.pending++
  copies.queue = done.catch(() => null).finally(() => copies.pending--)
  return done
}

const appCopy = (style: Style, surface: RenderSurface): ClipboardBackend | null => (surface === 'desktop' ? style.desktopCopy : null)

const readClipboardCount = async ($: EngineInterface): Promise<string | null> => {
  const result = await $.process.run(CLIPBOARD_COUNT.argv, { stdin: CLIPBOARD_COUNT.stdin, timeoutMs: 5000 }).catch(() => null)
  return result?.exitCode === 0 ? result.stdout.trim() || null : null
}

const clipboardMismatch = async ($: EngineInterface, text: string, surface: RenderSurface): Promise<string | null> => {
  const before = await readClipboardCount($)
  const isCopied = before !== null && (await $.ui.copy({ text, surface })).isCopied
  const after = isCopied ? await readClipboardCount($) : null
  if (after === null) return 'macOS clipboard helper failed'
  return after === before ? 'this window uses another clipboard' : null
}

const copyRich = async ($: EngineInterface, backend: ClipboardBackend, content: string, surface: RenderSurface, build: (systemRoot?: string) => HelperCommand): Promise<string | null> =>
  (surface === 'terminal' ? null : await clipboardMismatch($, content, surface)) ?? runHelper($, backend, build)

const copyNow = async ($: EngineInterface, style: Style, content: string, surface: RenderSurface, rich?: (() => string) | 'png', hues?: Hues): Promise<string> => {
  const backend = style.htmlCopy
  const failure = rich && backend ? await copyRich($, backend, content, surface, richCommand(style, backend, content, rich, hues)) : undefined
  if (failure === null) return rich === 'png' ? 'Copied as image' : 'Copied formatted table'
  const result = await $.ui.copy({ text: content, surface })
  if (!result.isCopied) return `Copy failed: ${result.reason}`
  return failure ? `Copied as plain text (${failure})` : 'Copied'
}

const runOpener = async ($: EngineInterface, path: string): Promise<string | null> => {
  const { exitCode, stderr } = await $.process.run(['/usr/bin/open', path])
  return exitCode === 0 ? null : stderr.trim() || `open exited ${exitCode}`
}

const opens = { queue: Promise.resolve() as Promise<unknown> }

const openInTurn = (run: () => Promise<string>): Promise<string> => {
  const done = opens.queue.then(run)
  opens.queue = done.catch(() => null)
  return done
}

const openNow = async ($: EngineInterface, page: string): Promise<string> => {
  if (!page) return 'Diagram failed to render'
  const tmp = ((await $.env.get('TMPDIR')) ?? '/tmp').replace(/[\\/]+$/, '')
  const path = `${tmp}/prismantis-diagram-${instanceKey(page)}.html`
  await $.fs.remove(path).catch(() => undefined)
  const { isSet } = await $.fs.write(path, page, { ifVersion: 0 })
  if (!isSet) return `Open failed: ${path} is in use`
  const failure = await runOpener($, path)
  return failure === null ? 'Opened diagram' : `Open failed: ${failure}`
}

const copyButton = ($: EngineInterface, el: ReturnType<EngineInterface['ui']['resolve']>, style: Style) => (text: string | (() => string), key: string, label = '⧉ copy', rich?: (() => string) | 'png' | 'open', hues?: () => Hues) => {
  const content = () => (typeof text === 'function' ? text() : text)
  const copied = (surface: RenderSurface) => (rich === 'open' ? openInTurn(() => openNow($, content())) : lastCopy(() => copyNow($, style, content(), surface, rich, hues?.())))
  if (!style.copyButtons || !offers(style, rich)) return null
  const onPress = async (press: { surface: RenderSurface }) => {
    const said = await copied(press.surface).catch((error: Error) => (rich === 'open' ? `Open failed: ${error.message}` : 'Copy failed'))
    if (said) $.ui.toast(said)
  }
  const look = style.copyButtonStyle === 'dim' && !drawsOwnFill(style) ? { plain: true as const, dimColor: true } : { variant: 'primary' as const }
  return <el.Button key={key} {...look} label={label} onPress={onPress} />
}

const drawMarkdown = ($: EngineInterface, el: ReturnType<EngineInterface['ui']['resolve']>, style: Style, blocks: ReturnType<typeof parse>, columns: number, math: Map<number, Typeset> = new Map(), pictures: Map<number, Picture> = new Map(), reply?: string, open?: string[], notes?: { id: string; press: boolean }, planMath?: Map<number, Typeset>): RenderElement[] => {
  const copy = copyButton($, el, style)
  const drawn = drawPlans($, el, style, blocks, columns, drawDiagrams(el, style, blocks, columns - markerRoom(style)), open, planMath, notes?.id)
  const Image = 'Image' in el ? el.Image : null
  if (Image) {
    for (const [i, formula] of math) {
      const picked = pickFormula(formula, columns)
      if (picked) drawn.set(i, { element: <Image key={`b${i}`} source={{ png: picked.picture.png }} columns={picked.fit.columns} rows={picked.fit.rows} alt={formula.tex} /> })
    }
    for (const [i, picture] of pictures) {
      const fit = fitImage(picture, columns, style.imageRows)
      drawn.set(i, { element: <Image key={`b${i}`} source={{ png: picture.png }} columns={fit.columns} rows={fit.rows} alt={picture.alt} /> })
    }
  }
  const tip = notes?.press ? noteTip(blocks, text => void $.ui.toast(text)) : undefined
  const copyCell = async (text: string, surface: RenderSurface) => {
    const said = await lastCopy(() => copyCellNow($, style, text, surface, notes?.id)).catch(() => 'Copy failed')
    if (said) $.ui.toast(said)
  }
  const noted = notes ? { ...style, noteKey: instanceKey(notes.id) } : style
  const drawnStyle = style.cellCopy ? { ...noted, copyCell } : noted
  const elements = renderBlocks(el, drawnStyle, blocks, columns, drawMath(el, style, blocks, drawn), copy, folder($, el, open, false, style.folds === 'open'), tip)
  const button = reply === undefined ? null : copy(reply, 'reply', '⧉ copy reply')
  if (!button) return elements
  return [...elements, style.copyButtonStyle === 'hover' ? replyMarker(el, button, notes?.id) : <el.Box key="reply" alignSelf="flex-end">{button}</el.Box>]
}

const SCRIPT_SAMPLE: Script = { id: 'setup', code: "const files = await $`git ls-files src`.lines()\nconst tests = files.filter(f => f.endsWith('.test.ts'))\nreturn { files: files.length, tests: tests.length }", status: 'done' }

const scriptCard = ($: EngineInterface, el: ReturnType<EngineInterface['ui']['resolve']>, style: Style, script: Script, open: string[], columns: number, press: boolean): RenderElement | null => {
  const lines = scriptLines(script.code)
  if (!lines) return null
  const fold = style.scriptStyle === 'chip'
    ? folder($, el, open, press)(`${script.id}:chip`, lines.length, 'chip', { label: chipLabel(lines, columns - 2), face: folded => scriptChip(el, style, lines, folded, columns - 2) })
    : lines.length > SCRIPT_SHOW ? folder($, el, open, false, style.folds === 'open')(`${script.id}:script`, lines.length - SCRIPT_SHOW, 'fold') : null
  const copy = copyButton($, el, style)(script.code, 'copy')
  return drawScript(el, style, { lines, copy, fold, status: script.status, columns }, `script:${script.id}`)
}

const withScript = async ($: EngineInterface, el: ReturnType<EngineInterface['ui']['resolve']>, viewport: { columns?: number } | undefined, style: Style, script: Script, row: RenderElement, press: boolean): Promise<RenderElement> => {
  const open = await read($, unfolded)
  return (
    <el.Box flexDirection="column">
      {scriptCard($, el, style, script, open, columnsOf(viewport, style), press)}
      {row}
    </el.Box>
  )
}

const scriptRow = async ($: EngineInterface, el: ReturnType<EngineInterface['ui']['resolve']>, viewport: { columns?: number } | undefined, style: Style, props: Parameters<typeof ownScript>[0], press: boolean, row: () => Promise<RenderElement>): Promise<RenderElement> => {
  const own = ownScript(props)
  return own ? withScript($, el, viewport, style, own, await row(), press) : row()
}

const ownScript = (props: { tool_use_id: string; input: unknown; isRunning: boolean; isErrored: boolean; isInterrupted: boolean }): Script | undefined => {
  const code = props.input !== null && typeof props.input === 'object' ? (props.input as { code?: unknown }).code : undefined
  if (typeof code !== 'string' || !code.trim()) return undefined
  return { id: props.tool_use_id, code, status: props.isErrored || props.isInterrupted ? 'failed' : props.isRunning ? 'running' : 'done' }
}

const replyMarker = (el: ReturnType<EngineInterface['ui']['resolve']>, button: RenderElement, id?: string, name = 'reply') => {
  const scope = `copy:${id === undefined ? '' : instanceKey(id)}:${name}`
  const place = name === 'reply' ? { position: 'absolute' as const, bottom: 0, right: -MARK } : { alignSelf: 'flex-end' as const }
  return (
    <el.Box key={name} {...place} hover={{ scope }}>
      <el.Text dimColor>⧉</el.Text>
      <el.Box position="absolute" top={0} right={0} display="none" hover={{ scope, display: 'flex' }}>{button}</el.Box>
    </el.Box>
  )
}

const withPromptCopy = ($: EngineInterface, el: ReturnType<EngineInterface['ui']['resolve']>, style: Style, typed: string, id: string, prompt: RenderElement): RenderElement => {
  const button = style.promptCopyButtons ? copyButton($, el, style)(promptSource(typed), 'copyprompt') : null
  if (!button) return prompt
  const placed = style.copyButtonStyle === 'hover' ? replyMarker(el, button, id, 'prompt') : <el.Box key="prompt" alignSelf="flex-end">{button}</el.Box>
  return <el.Box flexDirection="column">{prompt}{placed}</el.Box>
}

const THEME_ARGS = [...PRESET_NAMES, 'random']

type Picked = { theme: string; light?: string; isLight: boolean; look?: Promise<string | undefined>; reads: number; options: PluginOptions; latex: LatexSession }

const drawnTheme = (picked: Picked): string => (picked.isLight && picked.light) || picked.theme

const lightNote = (picked: Picked): string => (picked.isLight ? ` It draws while macOS is dark. Now macOS is light and themeLight draws ${picked.light}.` : '')

const currentTheme = (picked: Picked): string => {
  const dark = picked.options.theme === 'random' ? `${picked.theme} (random)` : picked.theme
  const keep = picked.options.theme === 'random' ? `\nkeep it: /prismantis theme ${picked.theme}` : ''
  return picked.light ? `current: ${drawnTheme(picked)} (dark: ${dark}, light: ${picked.light})${keep}` : `current: ${dark}${keep}`
}

const expandedRow = (props: object): boolean => 'isExpanded' in props && props.isExpanded === true

const ownRow = (name: string, row: string, key: string): boolean => row.endsWith(`.${key}`) && /^[^.]+$/.test(row.slice(0, -key.length - 1)) && (row.startsWith(`${name}.`) || row.startsWith(`${name}@`))

const rowKey = async ($: EngineInterface, key: string): Promise<string> =>
  (await $.config.list().catch(() => [])).find(row => ownRow($.plugin.name, row.key, key))?.key ?? `${$.plugin.name}.${key}`

const setOption = async ($: EngineInterface, key: SetupStep['key'], value: string) => $.config.set({ key: await rowKey($, key), value })

const saveOption = ($: EngineInterface, key: SetupStep['key'], value: string): Promise<string | undefined> =>
  setOption($, key, value).then(
    r => r.deny,
    (e: unknown) => `${e instanceof Error ? e.message : String(e)}. Set "${key}": "${value}" by hand in the ${$.plugin.name} options under pluginConfigs in ~/.claude/settings.json, then restart.`,
  )

const paintsDesktop = (options: PluginOptions): boolean => {
  const { desktopColors, backdrop } = resolveStyle(options)
  return desktopColors === 'match' || backdrop !== 'off'
}

const DESKTOP_KEYS = ['desktopColors', 'backdrop'] as const

const paintDesktop = async ($: EngineInterface, options: PluginOptions, name: string): Promise<boolean> => {
  if (!paintsDesktop(options)) return false
  const style = resolveStyle({ ...options, theme: name })
  const look = desktopLook(name, style.theme)
  const matches = style.desktopColors === 'match'
  const backdrop = backdropOf(style.backdrop, name, look)
  const set = async (args: ThemeSetArgs) => {
    try {
      return (await $.theme.set({ ...args, overrideColorScheme: look.scheme })).isDrawn
    } catch {
      return undefined
    }
  }
  const drawn = backdrop && (await set({ backdrop, ...(matches ? { colors: colorsOver(style.backdrop, look) } : {}) }))
  if (drawn !== undefined) return drawn
  return matches ? ((await set({ colors: look.colors })) ?? false) : false
}

const clearDesktop = async ($: EngineInterface): Promise<void> => {
  try {
    await $.theme.clear()
  } catch {}
}

const redrawTheme = async ($: EngineInterface, picked: Picked): Promise<void> => {
  const style = picked.latex.style
  const { theme, background } = resolveStyle({ ...picked.options, theme: drawnTheme(picked) })
  style.theme = theme
  style.background = background
  picked.latex.color = ratexColor(theme.diagramText ?? theme.codeText ?? '#808080')
  $.ui.invalidate('ui.render')
  await paintDesktop($, picked.options, drawnTheme(picked))
}

const readLook = async ($: EngineInterface, picked: Picked): Promise<string | undefined> => {
  const home = await $.env.get('HOME').catch(() => undefined)
  const file = home ? lookFile(home) : undefined
  const read = ++picked.reads
  const isDark = file ? await $.fs.read(file).then(isDarkLook, () => undefined) : undefined
  const isLight = isDark === false
  if (read === picked.reads && isLight !== picked.isLight) {
    picked.isLight = isLight
    await redrawTheme($, picked)
  }
  return isDark === undefined ? undefined : file
}

const firstLook = ($: EngineInterface, picked: Picked): Promise<string | undefined> => picked.look ??= readLook($, picked).catch(() => undefined)

const lookAgain = async ($: EngineInterface, picked: Picked): Promise<void> => {
  if (picked.light && await firstLook($, picked)) await readLook($, picked).catch(() => undefined)
}

const setTheme = async ($: EngineInterface, picked: Picked, name: string): Promise<string> => {
  const deny = await saveOption($, 'theme', name)
  if (deny) return `Could not switch theme: ${deny}`
  if (name !== 'random' && !picked.isLight) await paintDesktop($, picked.options, name)
  if (name !== 'random' || picked.options.theme !== 'random') return `Theme set to ${name}.${lightNote(picked)}`
  const others = RANDOM_THEMES.filter(t => t !== picked.theme)
  picked.theme = others[Math.floor(Math.random() * others.length)]!
  await redrawTheme($, picked)
  return `Theme set to random: ${picked.theme} for now.${lightNote(picked)}\nkeep it: /prismantis theme ${picked.theme}`
}

const saveSetupPick = async ($: EngineInterface, picked: Picked, step: SetupStep, value: string): Promise<string> =>
  step.key === 'theme' ? setTheme($, picked, value) : saveOption($, step.key, value).then(deny => (deny ? `Could not save ${step.key}: ${deny}` : `${step.title} set to ${value}.`))

const SETUP_PANE = 'prismantis-setup'

const SETUP_PICK = 'pick:'
const SETUP_LIST_COLUMNS = 30
const SETUP_HEAD_ROWS = 5

const openPane = ($: EngineInterface) => $.ui.open({ id: SETUP_PANE, title: 'prismantis setup', focus: true, closeOnEscape: true, rows: 40, columns: 90 })

const openSetupPane = async ($: EngineInterface, at: number): Promise<string | undefined> => {
  await update($, setupAt, () => at)
  await update($, setupFocus, () => '')
  await update($, setupLand, () => '')
  const opened = await openPane($)
  if (opened.isPlaced) return SETUP_PANE_OPENED
  await $.ui.close({ id: SETUP_PANE })
  return undefined
}

const pickKey = (step: SetupStep, value: string) => `${SETUP_PICK}${step.name}:${value}`

const showSetupStep = async ($: EngineInterface, at: number, step: SetupStep, value: string): Promise<void> => {
  await update($, setupFocus, () => value)
  await update($, setupLand, () => pickKey(step, value))
  await update($, setupAt, () => at)
}

const pickInPane = async ($: EngineInterface, picked: Picked, at: number, value: string, currentOf: (step: SetupStep) => string): Promise<void> => {
  const steps = setupSteps(PRESET_NAMES)
  const step = steps[at]!
  const nextStep = at + 1 === ESSENTIAL_STEPS ? undefined : steps[at + 1]
  const done = `${step.title} set to ${value}.`
  if (nextStep) await showSetupStep($, at + 1, nextStep, currentOf(nextStep))
  else await $.ui.close({ id: SETUP_PANE })
  $.ui.toast(nextStep ? done : `${done} ${at + 1 === ESSENTIAL_STEPS ? SETUP_ESSENTIALS_DONE : 'Setup done.'}`)
  const saved = await saveSetupPick($, picked, step, value)
  if (saved === done) return
  $.ui.toast(saved)
  if (!saved.startsWith('Could not')) return
  await showSetupStep($, at, step, value)
  if (!nextStep) await openPane($)
}

const landSetupFocus = ($: EngineInterface, key: string): void => {
  $.clock.after(0, async () => {
    await $.ui.focus({ requestId: SETUP_PANE, key }).catch(() => undefined)
    await update($, setupLand, land => (land === key ? '' : land))
  })
}

const setupStart = (steps: SetupStep[], stepName?: string): number => (stepName === SETUP_MORE ? ESSENTIAL_STEPS : stepName ? steps.findIndex(s => s.name === stepName) : 0)

const afterSetupPick = (steps: SetupStep[], at: number): string => {
  if (at + 1 === ESSENTIAL_STEPS) return SETUP_ESSENTIALS_DONE
  return at + 1 < steps.length ? setupText(setupParts(PRESET_NAMES, at + 1)) : SETUP_DONE
}

const setup = async ($: EngineInterface, picked: Picked, origin: PromptOrigin, stepName?: string, pick?: string): Promise<string> => {
  const steps = setupSteps(PRESET_NAMES)
  const at = setupStart(steps, stepName)
  const paneable = (!stepName || stepName === SETUP_MORE) && !pick && origin.kind === 'composer'
  const opened = paneable && (await $.session.surfaces()).includes('terminal') ? await openSetupPane($, at) : undefined
  if (opened) return opened
  const step = steps[at]
  if (!step) return `Unknown setup step "${stepName}". Steps: ${steps.map(s => s.name).join(', ')}`
  if (!pick) return setupText(setupParts(PRESET_NAMES, at))
  const choices = step.key === 'theme' ? THEME_ARGS : step.options
  const value = /^\d+$/.test(pick) ? step.options[Number(pick) - 1] : pick
  if (!value || !choices.includes(value)) return `Unknown ${step.name} pick "${pick}". Pick 1-${step.options.length} or one of: ${choices.join(', ')}`
  const saved = await saveSetupPick($, picked, step, value)
  if (saved.startsWith('Could not')) return saved
  return `${saved}\n\n${afterSetupPick(steps, at)}`
}

const SETUP_GIT_STATUS = [
  'On branch main',
  'Changes not staged for commit:',
  '  (use "git add <file>..." to update what will be committed)',
  '        modified:   src/app.ts',
  '',
  'no changes added to commit (use "git add" and/or "git commit -a")',
]
const SETUP_BUILD_ERROR = [
  '> app@1.4.0 build',
  '> tsc',
  ...[3, 7, 12, 18, 25, 31, 40, 44, 52, 60].map(line => `src/app.ts(${line},5): error TS2322: Type 'string' is not assignable to type 'number'.`),
  'Found 10 errors in the same file, starting at: src/app.ts:3',
]

const SETUP_NPM_TEST = [
  '> app@1.4.0 test',
  '> vitest run',
  ' ✓ src/app.test.ts (12 tests) 48ms',
  ' Test Files  1 passed (1)',
  '      Tests  12 passed (12)',
]

const toolOutputSample = (el: ReturnType<EngineInterface['ui']['resolve']>, style: Style, value: string, id: string, columns: number): RenderElement[] => {
  const row = (key: string, input: Record<string, string>, isErrored: boolean) => <el.Box key={`${id}${key}`}>{renderToolRow(el, style, { tool: 'Bash', input, isRunning: false, isErrored, isInterrupted: false }, columns)}</el.Box>
  const statusRow = row('s', { command: 'git status' }, false)
  const testRow = row('t', { command: 'npm test', description: 'Run the tests' }, false)
  const buildRow = row('r', { command: 'npm run build', description: 'Build the app' }, true)
  const failure = renderFailure(el, style, SETUP_BUILD_ERROR.join('\n'), `${id}e`) ?? <el.Box key={`${id}e`} />
  if (value === 'rows') return [statusRow, testRow, buildRow, failure]
  if (value === 'quiet') return [statusRow, testRow, <el.Box key={`${id}to`}>{renderShellResult(el, style, { stdout: SETUP_NPM_TEST.join('\n'), stderr: '' })}</el.Box>, buildRow, failure]
  const folded = (lines: readonly string[], keep: number, color?: string) => [
    ...lines.slice(0, keep).map((line, i) => <el.Text key={`l${i}`} color={color}>{`${i === 0 ? '  ⎿  ' : '     '}${line}`}</el.Text>),
    <el.Text key="more" dimColor>{`     … +${lines.length - keep} lines (ctrl+o to expand)`}</el.Text>,
  ]
  return [
    statusRow,
    <el.Box key={`${id}so`} flexDirection="column">
      {folded(SETUP_GIT_STATUS, 3)}
      <el.Text key="allowed" dimColor>{'  ⎿  Allowed by auto mode classifier'}</el.Text>
    </el.Box>,
    testRow,
    <el.Box key={`${id}to`} flexDirection="column">{folded(SETUP_NPM_TEST, 3)}</el.Box>,
    buildRow,
    <el.Box key={`${id}e`} flexDirection="column">{folded(['Error: Exit code 2', ...SETUP_BUILD_ERROR], 10, style.theme.codeFlag)}</el.Box>,
  ]
}

const SETUP_TABLE = '| Item | Qty |\n|:-----|----:|\n| Apples | 3 |\n| Pears | 5 |'
const SETUP_SENT = new Date(2026, 0, 15, 14, 32).getTime()

const copySample = (el: ReturnType<EngineInterface['ui']['resolve']>, style: Style, value: string, id: string, columns: number): RenderElement[] => {
  const label: CopyButton = (_text, key, name = '⧉ copy', rich) => (offers(style, rich) ? (style.copyButtonStyle === 'dim' ? <el.Text key={key} dimColor>{name}</el.Text> : <el.Text key={key} bold>{`[ ${name} ]`}</el.Text>) : null)
  const table = renderBlocks(el, style, parse(SETUP_TABLE, { numbers: style.highlightNumbers, paths: style.highlightPaths }), columns, new Map(), label)
  return [
    <el.Box key={`${id}t`} flexDirection="column">{table}</el.Box>,
    ...(value === 'hover' ? [<el.Text key={`${id}h`} dimColor>{'Its buttons show only while the pointer is on its ⧉.'}</el.Text>] : []),
  ]
}

const clockSample = (el: ReturnType<EngineInterface['ui']['resolve']>, style: Style, value: string, id: string, columns: number): RenderElement[] => {
  const time = value === '24h' || value === '12h' ? clockText(SETUP_SENT, SETUP_SENT, value) : undefined
  const prompt = style.promptStyle === 'off' ? <el.Text dimColor>{`> ${time === undefined ? '' : `[${time}] `}fix the failing test`}</el.Text> : renderUserPrompt(el, style, 'fix the failing test', columns, time)
  return [<el.Box key={`${id}p`}>{prompt}</el.Box>, <el.Box key={`${id}d`}>{renderTurnDuration(el, style, 'Baked', 115000, time)}</el.Box>]
}

const promptSample = (el: ReturnType<EngineInterface['ui']['resolve']>, style: Style, value: string, id: string, columns: number): RenderElement[] =>
  [value === 'off' ? <el.Text key={id} dimColor>{'> fix the failing test'}</el.Text> : <el.Box key={id}>{renderUserPrompt(el, style, 'fix the failing test', columns)}</el.Box>]

const promptLinesSample = (el: ReturnType<EngineInterface['ui']['resolve']>, style: Style, id: string, columns: number): RenderElement[] =>
  [<el.Box key={id}>{renderUserPrompt(el, style.promptStyle === 'framed' ? style : { ...style, promptStyle: 'bubble' }, 'fix the failing test in parse.ts\nthen push', columns)}</el.Box>]

const promptTimeSample = (el: ReturnType<EngineInterface['ui']['resolve']>, style: Style, id: string, columns: number): RenderElement[] =>
  [<el.Box key={id}>{renderUserPrompt(el, style.promptStyle === 'framed' ? style : { ...style, promptStyle: 'bubble' }, 'fix the failing test', columns, clockText(SETUP_SENT, SETUP_SENT, style.clock === '12h' ? '12h' : '24h'))}</el.Box>]

const SETUP_REPLY = 'The failing test passes now: `retries` was read before the config loaded.'

const replySample = ($: EngineInterface, el: ReturnType<EngineInterface['ui']['resolve']>, style: Style, id: string, columns: number): RenderElement[] => {
  const framed = replyStyleFor(style, SETUP_REPLY)
  const drawn = drawMarkdown($, el, framed, parse(SETUP_REPLY, { numbers: style.highlightNumbers, paths: style.highlightPaths }), columns - replyRoom(framed))
  return [<el.Box key={id} flexDirection="column">{renderReply(el, framed, drawn, true, columns, false)}</el.Box>]
}

const SETUP_EDIT = {
  filePath: 'src/config.ts',
  structuredPatch: [{ oldStart: 12, newStart: 12, lines: [' export const config = {', '-  retries: 3,', '-  timeout: 5000,', '+  retries: 5,', '+  timeout: 10_000,', '   verbose: false,', ' }'] }],
}

const diffSample = (el: ReturnType<EngineInterface['ui']['resolve']>, style: Style, id: string, columns: number): RenderElement[] => [
  <el.Box key={`${id}r`}>{renderToolRow(el, style, { tool: 'Edit', input: { file_path: 'src/config.ts' }, isRunning: false, isErrored: false, isInterrupted: false }, columns)}</el.Box>,
  <el.Box key={`${id}d`} flexDirection="column">{renderDiffCard(el, style, SETUP_EDIT, () => null, id, columns)}</el.Box>,
]

const SETUP_SHELL_EDITS = {
  files: [
    { filePath: 'src/config.ts', hunks: [{ oldStart: 12, oldLines: 4, newStart: 12, newLines: 4, lines: [' export const config = {', '-  retries: 3,', '+  retries: 5,', '   verbose: false,'] }] },
    { filePath: 'src/client.ts', hunks: [{ oldStart: 40, oldLines: 2, newStart: 40, newLines: 2, lines: ['-  const retries = 3', '+  const retries = config.retries'] }] },
  ],
  moreFiles: 1,
  changedFiles: ['src/config.ts', 'src/client.ts', 'tests/config.test.ts'],
}

const shellEditsSample = (el: ReturnType<EngineInterface['ui']['resolve']>, style: Style, id: string, columns: number): RenderElement[] => {
  const edits = bashEdits({ bashEditDiff: SETUP_SHELL_EDITS })
  return [
    <el.Box key={`${id}r`}>{renderToolRow(el, style, { tool: 'Bash', input: { command: 'git merge --ff-only origin/main' }, isRunning: false, isErrored: false, isInterrupted: false }, columns)}</el.Box>,
    ...(edits ? [<el.Box key={`${id}d`} flexDirection="column">{renderBashEdits(el, style, edits, () => null, id, false, [], columns)}</el.Box>] : []),
  ]
}

type SetupView = { el: ReturnType<EngineInterface['ui']['resolve']>; base: Style; options: PluginOptions; at: number; step: SetupStep; current: string; columns: number; rows: number; pick: (value: string) => void }

const shownRows = (text: string, columns: number) => textRows(text.replace(/`/g, ''), columns)

const previewColumns = (v: SetupView, choices: readonly string[]): number =>
  Math.max(MIN_COLUMNS, Math.min(Math.max(40, v.columns - SETUP_LIST_COLUMNS), v.columns - 8 - Math.max(...choices.map(value => (value === v.current ? `${value} (now)` : value).length))))

const paneFits = (v: SetupView, choices: number, preview: string, columns: number): boolean =>
  SETUP_HEAD_ROWS + shownRows(v.step.note, v.columns) + shownRows(SETUP_PANE_KEYS, v.columns) + Math.max(choices, 1 + shownRows(preview, columns)) <= v.rows

const setupKeyboardPane = ($: EngineInterface, v: SetupView, focused: string, randomTheme: string): RenderElement => {
  const { el, step } = v
  const choices = step.key === 'theme' ? THEME_ARGS : step.options
  const shown = choices.includes(focused) ? focused : v.current
  const sampled = shown === 'random' ? randomTheme : shown
  const parts = setupParts(PRESET_NAMES, v.at)
  const options = parts.options.filter(o => o.value === sampled).map(o => (step.key === 'theme' ? { ...o, text: `${o.text.split('\n\n')[0]}\n\n${THEME_PREVIEW}` } : o))
  const columns = previewColumns(v, choices)
  const drawn = drawSetup($, el, v.base, v.options, { at: v.at, before: '', parts: { ...parts, options, tail: '' } }, columns)
  const buttons = choices.map(value => <el.Button key={pickKey(step, value)} label={value === v.current ? `${value} (now)` : value} variant={value === shown ? 'primary' : 'secondary'} autoFocus={value === v.current ? true : undefined} onPress={() => v.pick(value)} />)
  const fits = paneFits(v, choices.length, options[0]?.text ?? '', columns)
  return (
    <el.Box flexDirection="column" rowGap={1} {...(fits ? { height: v.rows, overflow: 'hidden' as const } : {})}>
      <el.Box flexDirection="column" flexShrink={0}>{drawn[0]}</el.Box>
      <el.Box flexShrink={0}><el.Text dimColor>{SETUP_PANE_KEYS}</el.Text></el.Box>
      <el.Box flexDirection="row" columnGap={4} flexShrink={1} overflow="hidden">
        <el.Box flexDirection="column" flexShrink={0}>{buttons}</el.Box>
        <el.Box flexDirection="column" flexGrow={1} overflow="hidden">
          <el.Box flexDirection="column" flexShrink={0}>{drawn.slice(1, -1)}</el.Box>
        </el.Box>
      </el.Box>
    </el.Box>
  )
}

const thinkingSample = (el: ReturnType<EngineInterface['ui']['resolve']>, style: Style, value: string, id: string, columns: number): RenderElement[] => {
  const pick = (value === 'summary' || value === 'full' || value === 'native' ? value : style.thinkingStyle) as ThinkingStyle
  if (pick === 'native') return [<el.Box key={id}><el.Text dimColor>Thought for 4s (ctrl+o to expand)</el.Text></el.Box>]
  const sample = { id: `${id}-sample`, text: 'Checking the retry budget before changing the backoff.\nThe 3rd attempt should stop at 800ms.', durationMs: 4000 }
  return renderThinkingList(el, [sample], pick, [], (key, _folded, _label, face) => <el.Box key={key}>{face}</el.Box>, columns)
}

const drawSetup = ($: EngineInterface, el: ReturnType<EngineInterface['ui']['resolve']>, base: Style, options: PluginOptions, found: NonNullable<ReturnType<typeof findSetup>>, columns: number): RenderElement[] => {
  const key = setupSteps(PRESET_NAMES)[found.at]!.key
  const md = (style: Style, text: string, id: string) => <el.Box key={id} flexDirection="column" rowGap={1}>{drawMarkdown($, el, style, parse(text, { numbers: style.highlightNumbers, paths: style.highlightPaths }), columns)}</el.Box>
  const chatSample = (style: Style, _: string, id: string) => [...promptSample(el, style, style.promptStyle, `${id}p`, columns), ...replySample($, el, style, id, columns)]
  const samples: Partial<Record<SetupStep['key'], (style: Style, value: string, id: string) => RenderElement[]>> = {
    promptStyle: (style, value, id) => promptSample(el, style, value, id, columns),
    toolStyle: (style, _, id) => [md({ ...style, narration: style.toolStyle === 'tree-bold' }, 'Reading the config.', `${id}s`), <el.Box key={id}>{renderToolRow(el, style, { tool: 'Read', input: { file_path: 'src/config.ts' }, isRunning: false, isErrored: false, isInterrupted: false }, columns)}</el.Box>],
    thinkingStyle: (style, value, id) => thinkingSample(el, style, value, id, columns),
    toolOutput: (style, value, id) => toolOutputSample(el, style, value, id, columns),
    diffStyle: (style, _, id) => diffSample(el, style, id, columns),
    shellEdits: (style, _, id) => shellEditsSample(el, style, id, columns),
    copyButtonStyle: (style, value, id) => copySample(el, style, value, id, columns),
    clock: (style, value, id) => clockSample(el, style, value, id, columns),
    clockPosition: (style, _, id) => promptTimeSample(el, style, id, columns),
    replyStyle: (style, _, id) => replySample($, el, style, id, columns),
    bubbleLabels: chatSample,
    promptAlign: (style, value, id) => chatSample(style.promptStyle === 'framed' ? style : { ...style, promptStyle: 'bubble' }, value, id),
    promptWidth: (style, value, id) => chatSample(style.promptStyle === 'framed' ? style : { ...style, promptStyle: 'bubble' }, value, id),
    promptTextAlign: (style, _, id) => promptLinesSample(el, style, id, columns),
    scriptStyle: (style, _, id) => [<el.Box key={id}>{scriptCard($, el, style, SCRIPT_SAMPLE, [], columns, false)}</el.Box>],
  }
  const sample = (style: Style, value: string, id: string): RenderElement[] => samples[key]?.(style, value, id) ?? []
  const picks = found.parts.options.map(({ value, text }, i) => {
    const style = key === 'theme' ? { ...base, theme: resolveStyle({ ...options, theme: value }).theme } : { ...base, [key]: value }
    return <el.Box key={`o${i}`} flexDirection="column">{md(style, text, 'm')}{sample(style, value, 'x')}</el.Box>
  })
  return [...(found.before ? [md(base, found.before, 'before')] : []), md(base, found.parts.head, 'head'), ...picks, md(base, found.parts.tail, 'tail')]
}

type DiagramState = { width: string | undefined; math: string | undefined }

const diagramState = (latex: LatexSession, pane?: number): DiagramState => ({
  width: pane !== undefined && pane < NARROW_PANE ? narrowHint(pane) : undefined,
  math: latex.ready && !latex.stopped ? LATEX_HINT : undefined,
})

const changedHint = (previous: string | undefined, current: string | undefined, cleared: string): string[] =>
  previous === current ? [] : [current ?? cleared]

const diagramNotes = (previous: DiagramState | undefined, current: DiagramState): string[] => [
  ...(previous ? [] : [HINT, FIGURE_HINT]),
  ...changedHint(previous?.width, current.width, 'The terminal pane is wide again. The earlier narrow-pane guidance no longer applies.'),
  ...changedHint(previous?.math, current.math, 'LaTeX image rendering is unavailable now. Write math as plain text or Unicode.'),
]

const hintsFor = (style: Style, session: { sent?: DiagramState; keyPoint?: boolean }, current: DiagramState, nth: number): string[] => [
  ...(style.diagramHints ? diagramNotes(style.diagramHintsWhen === 'once' ? session.sent : undefined, current) : []),
  ...(style.keyPointHint && !(style.keyPointHintWhen === 'once' && session.keyPoint) ? [KEY_POINT_HINT] : []),
  ...(style.proseStyle === 'shaped' || style.proseStyle === 'clauses' ? [PROSE_STYLE_HINT] : []),
  ...(style.issueHint && nth % 10 === 0 ? [ISSUE_HINT] : []),
]

const planOf = (tool: string, output: unknown): { plan: string; filePath?: string } | undefined => {
  if (tool !== 'ExitPlanMode' || output === null || typeof output !== 'object') return undefined
  const { plan, filePath, awaitingLeaderApproval } = output as { plan?: unknown; filePath?: unknown; awaitingLeaderApproval?: unknown }
  if (awaitingLeaderApproval || typeof plan !== 'string' || !plan.trim()) return undefined
  return typeof filePath === 'string' ? { plan, filePath } : { plan }
}

const drawPlans = ($: EngineInterface, el: ReturnType<EngineInterface['ui']['resolve']>, style: Style, blocks: ReturnType<typeof parse>, columns: number, drawn: Drawn, open?: string[], math?: Map<number, Typeset>, id?: string): Drawn => {
  for (const [i, block] of blocks.entries()) if (isPlan(style, block)) drawn.set(i, { element: renderPlan(el, style, drawMarkdown($, el, { ...style, within: `${style.within ?? ''}b${i}.plan.` }, parse(block.lines.join('\n'), { numbers: style.highlightNumbers, paths: style.highlightPaths }), columns - planRoom(style), math, undefined, undefined, open, id === undefined ? undefined : { id, press: false }), `b${i}`) })
  return drawn
}

const planRow = async ($: EngineInterface, e: RenderInput<'ToolResult'>, style: Style, ctx: { probes: Probes; latex: LatexSession; pathChecks: PathChecks; surfaced: (base: Style, e: RenderInput<'ToolResult'>, links: LinkReach) => Style }): Promise<RenderElement | undefined> => {
  const found = e.props.isErrored ? undefined : planOf(e.props.tool, e.props.output)
  if (!found) return undefined
  await locate($, style)
  const el = $.ui.resolve(e)
  const reach = await linkReach($, ctx.probes, style)
  const inner = parse(found.plan, { numbers: style.highlightNumbers, paths: style.highlightPaths })
  const drawn = await withFoundPaths($, ctx.pathChecks, ctx.surfaced(style, e, reach), inner)
  const math = await mathOfBlocks($, ctx.latex, ctx.probes, e, inner)
  const body = drawMarkdown($, el, drawn, [planBlock(found.plan)], columnsOf(e.viewport, drawn), undefined, undefined, undefined, await read($, unfolded), { id: e.props.tool_use_id, press: reach.marks }, math)
  return <el.Box flexDirection="column" rowGap={1}>{renderPlanHead(el, drawn, found.filePath)}{body}</el.Box>
}

const tintedResult = async <T,>($: EngineInterface, e: RenderInput<'ToolResult'>, style: Style, engine: () => T | Promise<T>): Promise<RenderElement | T> => {
  if (!style.highlightOutput || e.props.isErrored) return engine()
  await locate($, style)
  return renderToolText($.ui.resolve(e), style, e.props.tool, e.props.output, expandedRow(e.props), e.viewport?.columns) ?? engine()
}

const diffOf = (output: unknown) => {
  const text = resultText('Bash', output)
  return text === undefined ? undefined : diffOutput(text)
}

const shellDiff = (style: Style, props: { tool: string; isErrored?: boolean; isRunning?: boolean; output?: unknown }) =>
  style.highlightOutput && props.tool === 'Bash' && !props.isErrored && !props.isRunning && typeof props.output !== 'string' ? diffOf(props.output) : undefined

type CardCtx = { style: Style; probes: Probes; surfaced: (base: Style, e: { surface: RenderSurface; viewport?: { isFullscreen?: boolean } }, links: LinkReach) => Style }

const drawShellDiff = async ($: EngineInterface, e: RenderInput<'ToolUse'> | RenderInput<'ToolResult'>, diff: NonNullable<ReturnType<typeof shellDiff>>, open: boolean, ctx: CardCtx) => {
  const el = $.ui.resolve(e)
  const reach = await linkReach($, ctx.probes, ctx.style)
  return renderDiffOutput(el, ctx.surfaced({ ...ctx.style, pressPreview: e.surface === 'terminal' }, e, reach), diff, folder($, el, await read($, unfolded), reach.marks, ctx.style.folds === 'open'), e.props.tool_use_id, e.viewport?.columns, open)
}

const groupedDiff = async ($: EngineInterface, e: RenderInput<'ToolUse'>, grouped: boolean, dotDark: boolean, ctx: CardCtx) => {
  const diff = grouped ? shellDiff(ctx.style, e.props) : undefined
  if (!diff) return undefined
  const el = $.ui.resolve(e)
  const cmd = renderExpandedCall(el, { ...ctx.style, dotDark }, e.props, false, e.viewport?.columns)
  return cmd ? <el.Box flexDirection="column">{cmd}{await drawShellDiff($, e, diff, true, ctx)}</el.Box> : undefined
}

const resultDiff = async ($: EngineInterface, e: RenderInput<'ToolResult'>, skip: boolean, ctx: CardCtx) => {
  const diff = skip ? undefined : shellDiff(ctx.style, e.props)
  if (!diff) return undefined
  await locate($, ctx.style)
  return drawShellDiff($, e, diff, expandedRow(e.props), ctx)
}

type EditsCtx = CardCtx & { above: (output: unknown) => Promise<RenderElement | null>; notes: (edits: NonNullable<ReturnType<typeof bashEdits>>) => string[] }

const shellEditsCard = async ($: EngineInterface, e: RenderInput<'ToolResult'>, ctx: EditsCtx) => {
  const edits = e.props.tool === 'Bash' && !e.props.isErrored ? bashEdits(e.props.output) : undefined
  if (!edits) return undefined
  await locate($, ctx.style)
  const el = $.ui.resolve(e)
  const above = await ctx.above(withoutBashEdits(e.props.output))
  const reach = await linkReach($, ctx.probes, ctx.style)
  const drawn = renderBashEdits(el, ctx.surfaced({ ...ctx.style, pressPreview: e.surface === 'terminal' }, e, reach), edits, folder($, el, await read($, unfolded), reach.marks, ctx.style.folds === 'open'), e.props.tool_use_id, above !== null, ctx.notes(edits), e.viewport?.columns)
  return above === null ? drawn : <el.Box flexDirection="column">{above}{drawn}</el.Box>
}

const localeOf = async ($: EngineInterface, asked?: string): Promise<string> => asked ?? (await $.env.get('LC_ALL').catch(() => undefined)) ?? (await $.env.get('LANG').catch(() => undefined)) ?? ''

const ownPrompt = (props: RenderPropsOf['UserMessage']): boolean => {
  const kind = props.origin.kind
  return kind === 'composer' || kind === 'bridge' || ((kind === 'unclassified' || kind === 'sdk') && !props.from && !props.task)
}

const NAV_READ_MS = 100

const readSession = ($: EngineInterface, nav: Nav, read: { busy: boolean }) => {
  if (read.busy) return
  read.busy = true
  $.clock.after(NAV_READ_MS, () => void $.session.messages().then(entries => void (nav.spots = spotsOf(entries)), () => undefined).finally(() => (read.busy = false)))
}

const scrollNav = ($: EngineInterface, nav: Nav, read: { busy: boolean }, way: NavWay) => {
  const step = navPress(nav, way)
  if (!step) return readSession($, nav, read)
  const mark = nav.presses
  void $.ui.scroll('to' in step ? { to: { requestId: step.to }, block: 'start' } : { to: { requestId: step.reveal }, block: step.block }).then(
    moved => (moved.deny ? navRefused(nav, mark) : navConfirmed(nav, mark)),
    () => navRefused(nav, mark),
  )
}

const navBand = ($: EngineInterface, e: RenderInput<'AbovePrompt', 'terminal'>, nav: Nav, read: { busy: boolean }, below: RenderElement): RenderElement => {
  const { Box, Button } = $.ui.resolve(e)
  return (
    <Box flexDirection="column">
      {below.type === 'engine' ? null : below}
      <Box justifyContent="flex-end" columnGap={1}>
        <Button key="nav-up" label="▲" hotkey="k" onPress={() => scrollNav($, nav, read, 'up')} />
        <Button key="nav-down" label="▼" hotkey="j" onPress={() => scrollNav($, nav, read, 'down')} />
      </Box>
    </Box>
  )
}

const rememberGroupExpanded = (calls: readonly { tool_use_id?: string }[], expandedCalls: Set<string>) => {
  for (const call of calls) if (call.tool_use_id) rememberCall(expandedCalls, call.tool_use_id, 500)
}

export const register: Register = (on, options) => {
  on('engine.create', async (_$, e, next) => ({ ...(await next(e)), prismantis: { markdown: async () => undefined } }))
  if (options.enabled === false) return
  const firstTheme = pickTheme(options.theme)
  const style = resolveStyle({ ...options, theme: firstTheme })
  const here: { surface?: RenderSurface[] } = style.surfaces ? { surface: style.surfaces } : {}
  const blinker: Blinker = { tools: 0, ready: new Set(), held: new Map() }
  const parsed = new Map<string, ReturnType<typeof parse>>()
  const parseCached = (text: string, cache = parsed, limit?: number) => remember(cache, text, () => parse(text, { numbers: style.highlightNumbers, paths: style.highlightPaths }), limit)
  const shared = new Map<string, ReturnType<typeof parse>>()
  let prompts = 0
  let hintSession: { sent?: DiagramState; keyPoint?: boolean } = {}
  let pane: number | undefined
  const latex: LatexSession = { style, color: ratexColor(style.theme.diagramText ?? style.theme.codeText ?? '#808080'), pending: new Set(), wanted: new Set(), batch: [], queue: Promise.resolve() }
  const light = pickLightTheme(options.themeLight)
  const picked: Picked = { theme: firstTheme, ...(light ? { light } : {}), isLight: false, reads: 0, options, latex }
  const probes: Probes = {}
  const pathChecks: PathChecks = { asked: new Set(), batch: [], found: new Set() }
  const gate: Gate = { drawing: 0 }
  if (light) {
    on('ui.render', here, async ($, e, next) => {
      await firstLook($, picked)
      return next(e)
    })
    on('classic.SessionStart', async ($, e, next) => {
      const started = await next(e)
      const file = await firstLook($, picked)
      return file ? { ...started, watchPaths: [...(started.watchPaths ?? []), file] } : started
    })
    on('classic.FileChanged', async ($, e, next) => {
      if (isLookFile(e.file_path)) await lookAgain($, picked)
      return next(e)
    })
  }
  on('ui.render', { component: ['UserMessage', 'AssistantMessage', 'ToolGroup'], surface: 'terminal' }, ($, e, next) =>
    e.viewport?.isFullscreen === false ? drawTogether(gate, open => void $.clock.after(DRAW_TOGETHER_MS, open), async () => next(e)) : next(e))
  const forSurface = (base: Style, { surface, viewport }: { surface: RenderSurface; viewport?: { isFullscreen?: boolean } }, links: LinkReach): Style => {
    const drawn = surface === 'terminal' ? { ...base, cellCopy: base.cellCopy && links.marks, hyperlinks: links.hyperlinks, ...(links.http || links.editor ? { httpLinks: links.http, ...appLinks(links, viewport?.isFullscreen), fileLinks: links.files, pathLinks: links.paths, lineLinks: !links.opensApps } : {}) } : { ...base, hyperlinks: true, htmlCopy: appCopy(base, surface), diagramOpen: false, cellCopy: false, nativeCode: true, gridFace: surface === 'desktop' || surface === 'vscode', monoFace: surface === 'desktop' && links.monoText, svgArt: surface === 'vscode', svgFigures: surface === 'desktop' }
    const rooted = links.root === undefined ? drawn : { ...drawn, cwd: links.root }
    return (surface === 'mobile' || surface === 'vscode') && rooted.copyButtonStyle === 'hover' ? { ...rooted, copyButtonStyle: 'inline' } : rooted
  }
  const fullWidth = (text: string) => (style.reorder && hasRtl(text) ? { width: '100%' as const } : {})

  const quiet = style.toolOutput !== 'full'
  const rows = style.toolOutput === 'rows'
  const quietRow = (expanded: boolean | undefined) => quiet && !expanded
  const rowOnly = (id: string) => rows || readOnlyCalls.has(id)
  const showsAbove = (props: object, output: unknown) => hasShellOutput(output) && !(rows && !expandedRow(props))
  const shellCommands = new Map<string, string>()
  const noteCommand = (id: string | undefined, tool: string, input: unknown) => {
    const command = tool === 'Bash' && input !== null && typeof input === 'object' ? (input as { command?: unknown }).command : undefined
    if (!id || typeof command !== 'string') return
    shellCommands.delete(id)
    shellCommands.set(id, command)
    if (shellCommands.size > 500) shellCommands.delete(shellCommands.keys().next().value!)
  }
  const nav = newNav()
  if (style.messageNav && (!style.surfaces || style.surfaces.includes('terminal'))) {
    const read = { busy: false }
    on('ui.render', { component: ['UserMessage', 'AssistantMessage', 'ToolUse', 'ToolGroup', 'ToolResult'], surface: 'terminal' }, async ($, e, next) => {
      const key = e.component === 'UserMessage' || e.component === 'AssistantMessage' ? textKey(e.props.text) : toolKey(e.component === 'ToolGroup' ? (e.props.calls[0]?.tool_use_id ?? e.requestId) : e.props.tool_use_id)
      if (noteSeen(nav, e.requestId, key, e.props.onScreen, e.component === 'AssistantMessage' || (e.component === 'UserMessage' && ownPrompt(e.props)))) readSession($, nav, read)
      return next(e)
    })
    on('ui.render', { component: 'AbovePrompt', surface: 'terminal' }, async ($, e, next) =>
      e.props.hasSurvey || e.viewport?.isFullscreen !== true || e.props.view.agentId !== undefined ? next(e) : navBand($, e, nav, read, await next(e)))
  }
  if (style.planStyle !== 'off') on('ui.render', { component: 'ToolResult', ...here }, async ($, e, next) => (await planRow($, e, style, { probes, latex, pathChecks, surfaced: forSurface })) ?? next(e))
  let firstEdit: string | undefined
  const runs: Runs = { watch: { running: new Set(), done: new Set(), dropped: new Set() }, blinker, checks: pathChecks, style }
  const thinking = newThinkingStore()
  const toolRowsOn = options.toolRows !== false
  on('ui.render', { component: 'ToolGroup', ...here }, async ($, e, next) => {
    if (e.props.calls.length > 0) watchRuns($, runs, e.props.calls.map(call => ({ ...call, isRunning: e.props.isActive && isUnfinished(call) })))
    if (!toolRowsOn) return next(e)
    if (e.props.isExpanded) {
      rememberGroupExpanded(e.props.calls, expandedCalls)
      return next(e)
    }
    const reach = await linkReach($, probes, style)
    const thoughts = await groupThinking($, e, style, thinking)
    const el = $.ui.resolve(e)
    const drawn = forSurface(style, e, reach)
    const columns = columnsOf(e.viewport, drawn)
    const hasThoughts = thoughts.before.length > 0 || thoughts.after.length > 0
    if (e.props.calls.length === 0) return hasThoughts ? wrapGroupThinking($, el, style, thoughts, reach.marks, columns) : next(e)
    await locate($, style)
    noteGroupCalls(e.props.calls, quiet, noteCommand)
    const inner = renderToolGroup(el, { ...(await withFound($, pathChecks, drawn, toolPathsToProbe(drawn, e.props.calls.map(call => call.input)))), dotDark: await darkDot($, style, groupRunning(e.props)) }, e.props.calls, e.props.isActive, e.viewport?.columns, await hostPictures($, probes, reach, e, () => next(e)))
    return hasThoughts ? wrapGroupThinking($, el, style, thoughts, reach.marks, columns, inner) : inner
  })
  on('ui.render', { component: 'ToolUse', ...here }, async ($, e, next) => {
    watchRuns($, runs, [e.props])
    if (!toolRowsOn) return next(e)
    if (e.props.tool === SCRIPT_TOOL) {
      const reach = await linkReach($, probes, style)
      return scriptRow($, $.ui.resolve(e), e.viewport, forSurface(style, e, reach), e.props, reach.marks, () => next(e))
    }
    await locate($, style)
    noteCommand(e.props.tool_use_id, e.props.tool, e.props.input)
    if (quiet && isReadOnlyCall(e.props.tool, e.props.input)) rememberCall(readOnlyCalls, e.props.tool_use_id)
    const dotDark = await darkDot($, style, e.props.isRunning)
    const drawn = forSurface(style, e, await linkReach($, probes, style))
    const grouped = expandedCalls.has(e.props.tool_use_id)
    if (!grouped && !expandedRow(e.props)) return renderToolRow($.ui.resolve(e), { ...(await withFound($, pathChecks, drawn, toolPathsToProbe(drawn, [e.props.input]))), dotDark }, e.props, e.viewport?.columns)
    return (await groupedDiff($, e, grouped, dotDark, { style, probes, surfaced: forSurface })) ?? renderExpandedCall($.ui.resolve(e), { ...style, dotDark }, e.props, grouped, e.viewport?.columns) ?? next(e)
  })
  if (toolRowsOn) {
    on('ui.render', { component: 'ToolResult', ...here }, async ($, e, next) => {
      const cards = (): Style => ({ ...style, pressPreview: e.surface === 'terminal' })
      if ((e.props.tool === 'Edit' || e.props.tool === 'Write') && !e.props.isErrored) return (await fileCard($, $.ui.resolve(e), e.props.output, e.props.tool_use_id, style, probes, cards, e.viewport?.columns)) ?? next(e)
      const ctx: EditsCtx = {
        style,
        probes,
        surfaced: forSurface,
        above: async output => (!showsAbove(e.props, output) ? null : quiet ? renderShellResult($.ui.resolve(e), style, output) : await next({ ...e, props: { ...e.props, output } })),
        notes: edits => {
          firstEdit ??= e.props.tool_use_id
          return editNotes(edits, firstEdit === e.props.tool_use_id, shellCommands.get(e.props.tool_use_id))
        },
      }
      const card = (await shellEditsCard($, e, ctx)) ?? (await resultDiff($, e, quietRow(expandedRow(e.props)) && rowOnly(e.props.tool_use_id), ctx))
      if (card) return card
      if (!quietRow(expandedRow(e.props))) return tintedResult($, e, style, () => next(e))
      await locate($, style)
      const el = $.ui.resolve(e)
      const shell = e.props.tool === 'Bash' || e.props.tool === 'PowerShell'
      const out = (e.props.output ?? {}) as Record<string, unknown>
      if (shell && (out.backgroundTaskId || out.isImage || out.interrupted)) return next(e)
      if (e.props.isErrored) return renderFailure(el, style, e.props.output) ?? next(e)
      if (rowOnly(e.props.tool_use_id)) return <el.Box />
      return shell ? renderShellResult(el, style, e.props.output) : tintedResult($, e, style, () => next(e))
    })
  }

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    const scene = e.props.plugin === $.plugin.name ? sceneOf(e.props.scene) : undefined
    if (!scene || (e.surface !== 'desktop' && e.surface !== 'mobile')) return next(e)
    const { Svg } = $.ui.resolve(e)
    const look = desktopLook(scene.name, resolveStyle({ ...options, theme: scene.name }).theme)
    return <Svg source={sceneSvg(scene.kind, look)} alt="" />
  })

  on('session.start', async ($, e, next) => {
    await probe($, style, probes)
    void latexEngine($, latex)
    const started = await next(e)
    if (light) await firstLook($, picked)
    await paintDesktop($, options, drawnTheme(picked))
    await $.command
      .register({ name: 'prismantis', description: 'Switch the prismantis theme, pick styles from samples, copy the last reply, or show the demo', argumentHint: '[theme [<name> | random] | setup [<step> [<pick>]] | copy [code] | demo]' })
      .catch(() => undefined)
    return started
  })

  on('config.set', async ($, e, next) => {
    const key = DESKTOP_KEYS.find(k => ownRow($.plugin.name, e.key, k))
    if (!key) return next(e)
    const written = await next(e)
    if (!('value' in written)) return written
    const after = { ...options, [key]: written.value } as PluginOptions
    if (paintsDesktop(options) && !paintsDesktop(after)) await clearDesktop($)
    return written
  })

  on('command.run', { command: 'prismantis' }, async ($, e) => {
    const [first, second, third] = e.args.trim().split(/\s+/)
    const [sub, name] = THEME_ARGS.includes(first ?? '') ? ['theme', first] : [first, second]
    if (sub === 'demo') return { text: showcaseText(PRESET_NAMES) + languageShowcase(await localeOf($, name)) }
    if (sub === 'setup') return { text: await setup($, picked, e.origin, name, third) }
    if (sub === 'copy') {
      if (name && name !== 'code') return { text: `Unknown copy target "${name}". Use /prismantis copy, or /prismantis copy code for the last code block.` }
      const reply = (await $.session.messages()).findLast(m => m.role === 'assistant' && m.text.trim())
      if (!reply) return { text: 'Nothing to copy yet.' }
      const code = name === 'code' ? nestedBlocks(parseCached(reply.text)).findLast(b => b.kind === 'code' && !/^(mermaid|figure)$/i.test(b.lang)) : undefined
      if (name === 'code' && code?.kind !== 'code') return { text: 'The last reply has no code block.' }
      const text = code?.kind === 'code' ? code.lines.join('\n') : reply.text
      const said = await lastCopy(async () => {
        const result = await $.ui.copy({ text })
        return result.isCopied ? `Copied the last ${code ? 'code block' : 'reply'}.` : `Copy failed: ${result.reason}`
      })
      return { text: said ?? 'A newer copy replaced this one.' }
    }
    if (sub === 'demo-rtl') {
      await probe($, style, probes)
      return { text: rtlShowcaseText() }
    }
    if (sub !== 'theme') return { text: `${helpText(PRESET_NAMES)}${await orcaNote($).catch(() => '')}` }
    if (!name) return { text: currentTheme(picked) }
    if (!THEME_ARGS.includes(name)) return { text: `Unknown theme "${name}". Themes: ${PRESET_NAMES.join(', ')}, random` }
    return { text: await setTheme($, picked, name) }
  })

  on('ui.render', { component: 'TurnDuration', ...here }, async ($, e, next) => {
    const row = await next(e)
    if (e.props.waitingFor) return row
    const at = style.clock === 'off' ? undefined : endedAt(await read($, turnEnds), e.props.durationMs, await firstDrawn($, e.requestId))
    const time = at === undefined ? undefined : clockText(at, await $.clock.now(), style.clock)
    return swapEngineRow(row, renderTurnDuration($.ui.resolve(e), style, e.props.word, e.props.durationMs, time))
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) await settleRuns($, runs)
    if (style.clock !== 'off' && e.agentId === undefined) {
      const at = await $.clock.now()
      await persist($, () => update($, turnEnds, list => withRecord(list, { durationMs: e.durationMs, at })))
    }
    return next(e)
  })

  on('turn.start', async (_$, e, next) => {
    if ((e as { agentId?: string }).agentId === undefined) startTurn(blinker, promptKey(e.text))
    return next(e)
  })
  on('turn.step', async function* ($, e, next) {
    let asked = style.unreadPrompts && e.agentId === undefined ? [...blinker.ready] : undefined
    const tracker: ThinkingStepTracker | null = toolRowsOn && style.thinkingStyle !== 'native' && e.agentId === undefined
      ? { live: new Map<number, LiveThinkingBlock>(), stepStart: await $.clock.now(), activeIndex: null, hadThinking: false }
      : null
    for await (const chunk of next(e)) {
      if (asked) await markRead($, asked, blinker)
      asked = undefined
      if (tracker) await trackThinkingChunk($, tracker, chunk, thinking)
      yield chunk
    }
    if (tracker) await finishThinkingStep($, tracker, thinking)
  })

  on('session.compact', async (_, e, next) => {
    const result = await next(e)
    if (e.agentId === undefined && e.trigger !== 'precompute' && !('skip' in (result ?? {}))) {
      hintSession = {}
      resetThinkingStore(thinking)
    }
    return result
  })

  on('session.end', async (_, e, next) => {
    hintSession = {}
    resetThinkingStore(thinking, true)
    Object.assign(nav, { places: undefined, pending: undefined, anchor: undefined }, newNav())
    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    await markUnread($, style, e, blinker)
    if (style.clock !== 'off' && (e.origin.kind === 'composer' || e.origin.kind === 'bridge')) {
      const at = await $.clock.now()
      await persist($, () => update($, sent, list => withRecord(list, { text: promptKey(e.text), at })))
    }
    await lookAgain($, picked)
    await probe($, style, probes)
    if (!takesHint(e.origin) || (style.surfaces && !(await drawsWhereAsked($, e.origin, style.surfaces)))) return next(e)
    if (style.diagramHints) void latexEngine($, latex)
    const session = hintSession
    const current = diagramState(latex, pane)
    const hints = hintsFor(style, session, current, prompts++)
    const result = await next(hints.length ? { ...e, context: [...(e.context ?? []), ...hints] } : e)
    if (result.drop === undefined) {
      session.sent = current
      session.keyPoint = style.keyPointHint
    }
    return result
  })

  let landing = ''
  const currentOf = (step: SetupStep): string => (step.key === 'theme' ? (options.theme === 'random' ? 'random' : picked.theme) : String(style[step.key]))

  on('ui.focus', async ($, e, next) => {
    if (e.component === 'Pane' && e.requestId === SETUP_PANE && e.element?.startsWith(SETUP_PICK)) await update($, setupFocus, () => e.element!.slice(e.element!.indexOf(':', SETUP_PICK.length) + 1))
    return next(e)
  })

  on('ui.scroll', { component: 'Pane', requestId: SETUP_PANE }, async ($, e, next) => {
    if (e.origin.kind !== 'person' || e.pointer || e.by === 0 || Math.abs(e.by) >= e.bodyRows) return next(e)
    const steps = setupSteps(PRESET_NAMES)
    const step = steps[Math.min(await read($, setupAt), steps.length - 1)]!
    const choices = step.key === 'theme' ? THEME_ARGS : step.options
    const focused = await read($, setupFocus)
    const at = choices.indexOf(choices.includes(focused) ? focused : currentOf(step))
    const target = choices[Math.max(0, Math.min(choices.length - 1, at + e.by))]!
    if (target === choices[at]) return next(e)
    await $.ui.focus({ requestId: SETUP_PANE, key: pickKey(step, target) }).catch(() => undefined)
    return {}
  })

  on('ui.render', { component: 'Pane', requestId: SETUP_PANE, ...here }, async ($, e) => {
    const steps = setupSteps(PRESET_NAMES)
    const at = Math.min(await read($, setupAt), steps.length - 1)
    const step = steps[at]!
    const land = await read($, setupLand)
    if (land !== landing) {
      landing = land
      if (land) landSetupFocus($, land)
    }
    const base = { ...forSurface(style, e, await linkReach($, probes, style)), ...NO_COPY, pathLinks: false, images: await imagesOn($, probes, e) }
    const view: SetupView = { el: $.ui.resolve(e), base, options, at, step, current: currentOf(step), columns: e.props.bodyColumns, rows: e.props.scroll.bodyRows, pick: value => void pickInPane($, picked, at, value, currentOf).catch(() => undefined) }
    return setupKeyboardPane($, view, await read($, setupFocus), picked.theme)
  })

  on('ui.render', { component: 'InfoNotice', ...here }, async (_$, e, next) =>
    mirrored(style) && hasRtl(e.props.text) && opensLatin(e.props.text) ? next({ ...e, props: { ...e.props, text: ROW_MARK_TEXT + e.props.text } }) : next(e))

  on('ui.render', { component: 'CommandOutput', ...here }, async ($, e, next) => {
    if (e.props.isErrored) return next(e)
    if (e.props.text.includes('\u001b')) return next(e)
    const found = e.props.command === 'prismantis' ? findSetup(PRESET_NAMES, e.props.text) : undefined
    if (found) {
      const el = $.ui.resolve(e)
      const base = { ...forSurface(style, e, await linkReach($, probes, style)), ...NO_COPY, pathLinks: false, images: await imagesOn($, probes, e) }
      return <el.Box flexDirection="column" rowGap={1}>{drawSetup($, el, base, options, found, columnsOf(e.viewport, base))}</el.Box>
    }
    const blocks = parseCached(e.props.text)
    const row = e.props.command === 'prismantis' && blocks.length ? undefined : await next(e)
    if (row && (blocks.length === 0 || !holdsEngineRow(row))) return row
    const el = $.ui.resolve(e)
    const { Box } = el
    const reach = await linkReach($, probes, style)
    const math = await mathOfBlocks($, latex, probes, e, blocks)
    const pictures = await picturesOf($, style, probes, e, blocks)
    const open = await read($, unfolded)
    const surfaceStyle = { ...(await withFoundPaths($, pathChecks, forSurface(style, e, reach), blocks)), images: await imagesOn($, probes, e) }
    const drawn = <Box flexDirection="column" rowGap={1} {...fullWidth(e.props.text)}>{drawMarkdown($, el, surfaceStyle, blocks, columnsOf(e.viewport, surfaceStyle), math, pictures, undefined, open, { id: e.requestId, press: reach.marks })}</Box>
    return swapEngineRow(row, drawn)
  })

  on('ui.render', { component: 'UserMessage', ...here }, async ($, e, next) => {
    if (!ownPrompt(e.props)) return next(e)
    const at = style.clock === 'off' ? undefined : sentAt(await read($, sent), e.props.text, await firstDrawn($, e.requestId))
    const time = at === undefined ? undefined : clockText(at, await $.clock.now(), style.clock)
    if (style.promptStyle === 'off') return withPromptCopy($, $.ui.resolve(e), style, e.props.text, e.requestId, await (time === undefined ? next(e) : next({ ...e, props: { ...e.props, text: `[${time}] ${e.props.text}` } })))
    const el = $.ui.resolve(e)
    const drawn = await unreadLook($, style, forSurface(style, e, await linkReach($, probes, style)), e.props.text, e.requestId)
    const columns = columnsOf(e.viewport, drawn)
    const open = await read($, unfolded)
    const paste: DrawPaste = (body, key) => {
      const lines = body.split('\n')
      const title = `pasted text · ${lineCount(lines.length)}`
      const toggle = folder($, el, open, false, style.folds === 'open')(`${e.requestId}:${key}`, lines.length, key, { label: title })
      const opened = toggle?.folded === false
      return (
        <el.Box key={key} borderStyle="double" borderColor={drawn.theme.codeComment} paddingX={1} flexDirection="column" alignSelf="flex-start">
          {opened ? <el.Box key="head" flexDirection="row" justifyContent="space-between" columnGap={4}><el.Text color={drawn.theme.codeComment}>{title}</el.Text>{toggle.element}</el.Box> : toggle?.element ?? null}
          {opened ? drawMarkdown($, el, drawn, [{ kind: 'code', lang: pasteLang(body), lines, raw: body }], columns - 8, undefined, undefined, undefined, open) : null}
        </el.Box>
      )
    }
    return withPromptCopy($, el, drawn, e.props.text, e.requestId, renderUserPrompt(el, drawn, e.props.text, columns, time, paste))
  })

  on('ui.render', { component: 'AssistantMessage', ...here }, async ($, e, next) => {
    if (toolRowsOn && style.thinkingStyle !== 'native') noteSeenUuid($, thinking.seenAssistants, thinking, rowId(e.requestId))
    if (e.surface === 'terminal' && e.viewport?.columns) pane = e.viewport.columns
    const blocks = parseCached(e.props.text)
    if (blocks.length === 0) return next(e)
    const el = $.ui.resolve(e)
    const narration = style.toolStyle === 'tree-bold' && blocks.length === 1 && blocks[0]!.kind === 'paragraph'
    const reach = await linkReach($, probes, style)
    const math = await mathOfBlocks($, latex, probes, e, blocks)
    const pictures = await picturesOf($, style, probes, e, blocks)
    const surfaceStyle = { ...(await withFoundPaths($, pathChecks, forSurface(style, e, reach), blocks)), images: await imagesOn($, probes, e) }
    const open = await read($, unfolded)
    const reply = blocks.length > 1 || hasRtl(e.props.text) ? e.props.text : undefined
    const corner = reply !== undefined && markerRoom(surfaceStyle) > 0
    const columns = columnsOf(e.viewport, surfaceStyle)
    const framed = replyStyleFor(surfaceStyle, e.props.text)
    const drawn = drawMarkdown($, el, narration ? { ...framed, narration } : framed, blocks, columns - replyRoom(framed), math, pictures, reply, open, { id: e.requestId, press: reach.marks })
    return renderReply(el, framed, drawn, e.props.isFirstOfReply === true, columns, corner)
  })

  on('prismantis.markdown', here, async ($, e, next) => {
    const blocks = parseCached(e.text, shared, 20)
    if (blocks.length === 0) return next(e)
    const el = $.ui.resolve({ surface: e.surface, component: 'AssistantMessage' })
    const { Box } = el
    const surfaceStyle = forSurface(style, e, await linkReach($, probes, style))
    return { value: <Box flexDirection="column" rowGap={1} {...fullWidth(e.text)}>{drawMarkdown($, el, { ...surfaceStyle, ...NO_COPY }, blocks, Math.max(MIN_COLUMNS, e.columns || 0))}</Box> }
  })
}
