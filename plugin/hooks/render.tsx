import type { ElementTable, RenderElement, RenderNode, TextHoverProps } from 'claude-code'

import type { Ink } from './clipboard'
import { figureText, isFigureLang } from './figure'
import { tableHtml, tableText } from './html'
import type { Block, CodeLink, Inline, TableAlign, TableCell, TableBlock } from './markdown'
import { mathOf } from './latex'
import type { AnsiRun } from './ansi'
import { ansiLines, hasAnsi, hasLook } from './ansi'
import { CONTROL, displayText, DRIVE_PATH, inlineText, isPathSpelling, isWebLink, NAME, nestedBlocks, parseInline, PART, pathSpellings, texParses, texText } from './markdown'
import type { Flow } from './rtl'
import { LTR_BLANK, ROW_MARK, ROW_MARK_TEXT, WALL, codeVisual, commentTail, commentVisual, containsRtl, dropsMarks, engineProse, flow, hasRtl, heldCell, listMarker, opensLatin, terminalLine, undirected } from './rtl'
import type { Style, Theme } from './theme'
import { statusEdge, statusFooter, statusHeavy, statusLook, statusOf, statusRows } from './status'
import type { Bucket } from './status'
import { benchLook, benchOf, benchSpark } from './bench-table'
import { schemaLook, schemaOf } from './schema-table'
import { compareLook, compareOf } from './compare-table'
import { apiLook, apiOf } from './api-table'
import { kvLook, kvOf } from './kv-table'
import { groupEdge, groupHeavy, groupLook, groupOf, groupRows } from './group-table'
import type { Group, GroupTable } from './group-table'
import { heatLook, heatOf, heatRows } from './heat-table'
import type { Heat } from './heat-table'
import { treeLook, treeOf, treeRows } from './tree-table'
import type { Tree } from './tree-table'
import { pivotOf } from './pivot-table'
import { proseHeight, renderProse } from './prose'
import { testReport } from './test-report'
import type { PrismToken } from './vendor/prism.js'
import { languages, tokenize } from './vendor/prism.js'
import { DEFAULT_COLUMNS, DESKTOP_ROOM, breaksBetweenLetters, cells, clusters, columnWidths, graphemeJoins, graphemes, longestWord, mostLines, textRows, widestLine, width, wrapRanges } from './layout'

const sliceInline = (nodes: Inline[], from: number, to: number): Inline[] => {
  const out: Inline[] = []
  let at = 0
  for (const n of nodes) {
    const length = inlineText([n]).length
    const a = Math.max(from - at, 0)
    const b = Math.min(to - at, length)
    at += length
    if (a >= b) continue
    if (a === 0 && b === length) out.push(n)
    else if ('children' in n) out.push({ ...n, children: sliceInline(n.children, a, b) })
    else out.push({ ...n, text: n.text.slice(a, b) })
  }
  return out
}

const hasLink = (nodes: Inline[]): boolean => nodes.some(n => n.kind === 'link' || ('children' in n && hasLink(n.children)))

const headerRuns = (nodes: Inline[]): Inline[] =>
  nodes.flatMap(n => (n.kind === 'footnote' || n.kind === 'link' ? [n] : 'children' in n ? headerRuns(n.children) : [{ kind: 'text' as const, text: n.text }]))
    .reduce<Inline[]>((out, n) => {
      const last = out[out.length - 1]
      return n.kind === 'text' && last?.kind === 'text' ? [...out.slice(0, -1), { kind: 'text', text: last.text + n.text }] : [...out, n]
    }, [])

const flatRuns = (el: ElementTable, style: Style, runs: Inline[], key: string) => (hasLink(runs) ? renderInline(el, style, headerRuns(runs), key) : inlineText(runs))

const HTTP_LINKS_FROM = [2, 1, 289]
const EDITOR_LINKS_FROM = [2, 1, 294]
const CLICKABLE_MARKS_FROM = [2, 1, 295]
const MONO_TEXT_FROM = [2, 1, 299]
const TOOL_PICTURES_FROM = [2, 1, 353]
const FRESH_FILES_FROM = [2, 1, 333]

const releaseFrom = (from: readonly number[]) => (base?: string): boolean => {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(base ?? '')
  if (!m) return false
  const version = [Number(m[1]), Number(m[2]), Number(m[3])]
  const at = version.findIndex((n, i) => n !== from[i])
  return at === -1 || version[at]! > from[at]!
}

export const takesHttpLinks = releaseFrom(HTTP_LINKS_FROM)

export const takesEditorLinks = releaseFrom(EDITOR_LINKS_FROM)

export const takesClickableMarks = releaseFrom(CLICKABLE_MARKS_FROM)

export const takesMonoText = releaseFrom(MONO_TEXT_FROM)

export const drawsToolPictures = releaseFrom(TOOL_PICTURES_FROM)

export const createsFreshFiles = releaseFrom(FRESH_FILES_FROM)

export const asciiHref = (href: string): string => {
  if (!/[^\x20-\x7e]/.test(href)) return href
  try {
    return new URL(href).href
  } catch {
    return encodeURI(href)
  }
}

export const fileRoot = (distro?: string): string => (distro ? `file://wsl.localhost/${encodeURIComponent(distro)}` : 'file://')

export type TerminalEnv = Partial<Record<'FORCE_HYPERLINK' | 'TERM_PROGRAM' | 'TERM_PROGRAM_VERSION' | 'TERM' | 'WT_SESSION' | 'LC_TERMINAL' | 'VTE_VERSION' | 'TERMINAL_EMULATOR', string>>

const HYPERLINK_TERMINALS = ['ghostty', 'Hyper', 'kitty', 'alacritty', 'iTerm.app', 'iTerm2', 'WarpTerminal', 'Orca', 'rex']

const versionOf = (value = ''): number[] => {
  const short = /^(\d{1,2})(\d{2})$/.exec(value)
  return short ? [0, Number(short[1])] : value.split('.').map(n => Number.parseInt(n, 10))
}

export const atLeast = (value: string | undefined, major: number, minor: number): boolean => {
  const [a = Number.NaN, b = Number.NaN] = versionOf(value)
  return a > major || (a === major && b >= minor)
}

const programLinks = (program: string, version: string | undefined): boolean =>
  HYPERLINK_TERMINALS.includes(program)
  || (program === 'WezTerm' && atLeast(version, 20200620, 0))
  || (program === 'vscode' && atLeast(version, 1, 72))
  || (program === 'tmux' && atLeast(version, 3, 4))

export const drawsHyperlinks = (env: TerminalEnv): boolean => {
  if (env.FORCE_HYPERLINK) return Number.parseInt(env.FORCE_HYPERLINK, 10) !== 0
  const term = env.TERM ?? ''
  const vte = env.VTE_VERSION
  return env.WT_SESSION !== undefined
    || programLinks(env.TERM_PROGRAM ?? '', env.TERM_PROGRAM_VERSION)
    || HYPERLINK_TERMINALS.includes(env.LC_TERMINAL ?? '')
    || (vte !== undefined && vte !== '0.50.0' && atLeast(vte, 0, 50))
    || term === 'alacritty' || term.includes('kitty')
    || env.TERMINAL_EMULATOR === 'JetBrains-JediTerm'
}

type Reach = Pick<Style, 'shape' | 'httpLinks' | 'editorLinks' | 'obsidianLinks' | 'slackTeams' | 'namedFileLinks' | 'fileLinks' | 'pathLinks' | 'fullPaths' | 'hyperlinks' | 'cwd' | 'home' | 'found' | 'lineLinks'>

const LAUNCHERS = new Set([
  'app', 'command', 'tool', 'terminal', 'pkg', 'mpkg', 'mobileconfig', 'prefpane', 'workflow', 'action', 'fileloc', 'inetloc', 'webloc',
  'exe', 'com', 'scr', 'pif', 'cpl', 'msi', 'msp', 'msu', 'msix', 'msixbundle', 'appx', 'appxbundle', 'appinstaller', 'application', 'appref-ms', 'vsix',
  'bat', 'cmd', 'ps1', 'psc1', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'wsh', 'wsc', 'hta', 'chm', 'msc', 'reg', 'xll', 'wsb', 'diagcab', 'ahk', 'au3',
  'lnk', 'url', 'scf', 'settingcontent-ms',
  'desktop', 'sh', 'bash', 'zsh', 'csh', 'ksh', 'run', 'appimage', 'deb', 'rpm', 'snap', 'flatpak', 'flatpakref',
  'jar', 'jnlp', 'py', 'pyw', 'pyz', 'pyzw', 'pyc', 'pl', 'rb', 'rbw',
])

const unescaped = (text: string): string => text.replace(/%([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)))

const extensionOf = (name: string): string => /\.([^.]*)$/.exec(name.replace(/[. ]+$/, ''))?.[1] ?? ''

const launches = (href: string): boolean => {
  const path = unescaped(href.replace(/[?#].*$/, '')).toLowerCase().replace(/[/\\]+$/, '')
  const name = path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1)
  return /\.app[/\\]/.test(path) || name.split(/[:\u0000-\u001f]/).some(part => LAUNCHERS.has(extensionOf(part)))
}

const obsidianTargets = (href: string): string[] => [
  href,
  ...(/\?([^#]*)/.exec(href)?.[1] ?? '').split('&').filter(pair => /^(file|path)=/i.test(unescaped(pair))).map(pair => pair.slice(pair.indexOf('=') + 1).replaceAll('?', '%3F')),
]

const opensObsidianNote = (href: string): boolean =>
  /^obsidian:\/\/(open([?#]|$)|\/)/i.test(href)
  && !/[?&](append|prepend)([=&]|$)/i.test(unescaped(href))
  && !obsidianTargets(href).some(launches)

const isHyperlink = (href: string, reach: Reach): boolean =>
  (reach.httpLinks ? /^https?:/i : /^(https:|http:\/\/localhost(:\d+)?([/?#]|$))/i).test(href)
  || (reach.editorLinks && (/^(vscode(-insiders)?|cursor|windsurf|zed):\/\/file\//i.test(href) || /^idea:\/\/open\?(?:[^#]*&)?file=/i.test(href)))
  || (reach.obsidianLinks && opensObsidianNote(href))
  || (reach.fileLinks !== null && /^file:/i.test(href) && !launches(href) && opens(reach, href))

const bare = (path: string): boolean => /^\d*$/.test(extensionOf(path.replace(/[/\\]+$/, '').replace(/^.*[/\\]/, '')))

const hrefPath = (reach: Reach, href: string): string =>
  (linkPath(reach.fileLinks ?? 'file://', href) ?? href).replace(/^\/(?=[a-z]:)/i, '').replace(/(?<=.)\/+$/, '')

const opens = (reach: Reach, href: string): boolean => {
  const path = hrefPath(reach, href)
  return !bare(path) || reach.found?.has(`${path}/`) === true
}

const bareKey = (reach: Reach, href: string | undefined): string[] => (href === undefined || !bare(hrefPath(reach, href)) ? [] : [hrefPath(reach, href)])

const plainLink = (text: string, href: string): string => {
  const target = href.replace(/^mailto:/i, '')
  return text === target || `http://${text}` === target ? target : `${text} (${target})`
}

const LINK_MAX = 2048

const utf8Bytes = (cp: number): number => (cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4)

const encodedLength = (href: string): number =>
  [...href].reduce((length, ch) => {
    const cp = ch.codePointAt(0)!
    return length + (cp > 0x20 && cp < 0x7f ? 1 : 3 * utf8Bytes(cp))
  }, 0)

const fileHref = (root: string, href: string): string => {
  const local = /^file:(?:\/\/(?:localhost)?)?(\/(?![a-z]:|\/)[^?#]*)(.*)$/i.exec(href)
  return local && root !== 'file://' ? `${root}${local[1]}${local[2]}` : href
}

const absolutePath = (reach: Reach, path: string): string | undefined => {
  const base = path.startsWith('~') ? reach.home : path.startsWith('.') ? reach.cwd : '/'
  if (!base) return undefined
  const parts: string[] = []
  for (const part of `${slashes(base)}/${path.replace(/^~/, '').replace(/(?<=[^/.])\.+$/, '')}`.split('/')) {
    if (part === '..') parts.pop()
    else if (part !== '.' && part !== '') parts.push(part)
  }
  return `/${parts.join('/')}${path.endsWith('/') ? '/' : ''}`
}

const pathHref = (reach: Reach, path: string): string | undefined => {
  const target = absolutePath(reach, path)
  if (target === undefined || reach.fileLinks === null) return undefined
  const href = `${reach.fileLinks}${encodeURI(target).replace(/[?#]/g, encodeURIComponent)}`
  return href.length <= LINK_MAX && !launches(href) ? href : undefined
}

const toolHref = (reach: Reach, path: string): string | undefined => {
  if (!reach.pathLinks || reach.fileLinks === null) return undefined
  const forward = path.replace(/\\/g, '/')
  if (/^[a-z]:\//i.test(forward)) return pathHref({ ...reach, fileLinks: 'file://' }, forward)
  if (!forward.startsWith('//')) return pathHref(reach, /^[/~.]/.test(forward) ? forward : `./${forward}`)
  const href = `file:${encodeURI(forward).replace(/[?#]/g, encodeURIComponent)}`
  return href.length <= LINK_MAX && !launches(href) ? href : undefined
}

type LinkPiece = { text: string; path?: string }

const pieceText = (pieces: LinkPiece[]): string => pieces.map(p => p.text).join('')

const drawPieces = (el: ElementTable, style: Style, pieces: LinkPiece[]): string | (string | RenderElement)[] => {
  const hrefs = pieces.map(p => (p.path === undefined ? undefined : toolHref(style, p.path))).map(href => (href && opens(style, href) ? href : undefined))
  return hrefs.some(Boolean) ? pieces.map((p, i) => { const href = hrefs[i]; return href ? <el.Link key={`p${i}`} href={href} label={p.text} /> : p.text }) : pieceText(pieces)
}

const decoded = (text: string): string | undefined => {
  try {
    return decodeURIComponent(text)
  } catch {
    return undefined
  }
}

const linkPath = (root: string, href: string): string | undefined => {
  const local = root !== 'file://' && href.startsWith(`${root}/`) ? href.slice(root.length) : href.replace(/^file:(\/\/(localhost)?(?=\/))?/i, '')
  return decoded(local.replace(/[?#].*$/, ''))
}

const labelPath = (reach: Reach, root: string, label: string): string | undefined => {
  if (/^file:/i.test(label)) return linkPath(root, fileHref(root, label))
  if (/^([a-z]:[\\/]|\\\\)/i.test(label)) return label.replace(/\\/g, '/').replace(/^(?=[a-z]:)/i, '/')
  if (label.startsWith('/')) return label
  return /^(~|\.{1,2})\//.test(label) ? absolutePath(reach, label) : undefined
}

const withoutSlash = (path: string | undefined): string | undefined => path?.replace(/(?<=.)\/+$/, '')

const hidesFile = (reach: Reach, n: Extract<Inline, { kind: 'link' }>, href: string): boolean => {
  const label = n.text.trim().replace(/[.,;:!?]+$/, '')
  if (!/^file:/i.test(n.href) || label === n.href) return false
  const root = reach.fileLinks ?? 'file://'
  const shown = withoutSlash(labelPath(reach, root, label))
  return shown === undefined || shown !== withoutSlash(linkPath(root, href))
}

const FILE_NAMED = /\.[a-z0-9]{1,10}$/i
const PATH_SHAPED = /[/\\\u2044\u2215\u2571\u29f8\ufe68\uff0f\uff3c]|^(~|file:)/i

const WINDOWS_TOP = /^(?:[a-z]:|[\\/]{2}[^\\/]+[\\/][^\\/]+)(?=[\\/]|$)/i

const windowsPath = (path: string): string => `${/^[a-z]:/i.test(path) ? '/' : ''}${path.replace(/\\/g, '/')}`

const ownFolder = (folder: string): string | undefined => {
  const top = WINDOWS_TOP.exec(folder)?.[0]
  const path = withoutSlash(top === undefined ? folder : windowsPath(folder))
  const root = top === undefined ? '/' : windowsPath(top)
  return path && path.startsWith('/') && path !== root && !/^\/mnt(\/[a-z])?$/i.test(path) ? path : undefined
}

const driveLower = (path: string): string => path.replace(/^\/[A-Z]:/, drive => drive.toLowerCase())

const isUnder = (path: string, folder: string): boolean => driveLower(path).startsWith(`${driveLower(folder)}/`)

const namesOwnFile = (reach: Reach, n: Extract<Inline, { kind: 'link' }>, href: string): boolean => {
  const root = reach.fileLinks ?? 'file://'
  const owned = [reach.home, reach.cwd].flatMap(folder => ownFolder(folder) ?? [])
  const path = withoutSlash(linkPath(root, href))
  if (!reach.namedFileLinks || !reach.hyperlinks || owned.length === 0 || path === undefined || n.href.includes('\\')) return false
  const label = n.text.trim()
  if (label.replace(ZERO_WIDTH, '') !== label || PATH_SHAPED.test(label) || labelPath(reach, root, label) !== undefined) return false
  const name = label.replace(/[.,;:!?]+$/, '')
  if (FILE_NAMED.test(name) && label !== path.slice(path.lastIndexOf('/') + 1)) return false
  return !path.split(/[\\/]/).some(part => part === '..' || part === '.') && owned.some(folder => isUnder(path, folder))
}

const ZERO_WIDTH = /[\p{Cf}\u034f\u180e]/gu

const WEB_TLDS = new Set(['com', 'org', 'net', 'io', 'dev', 'app', 'ai', 'co', 'gov', 'edu', 'info', 'biz', 'me', 'xyz', 'example', 'test', 'uk', 'de', 'fr', 'eu', 'ie', 'il', 'ca', 'au', 'jp', 'cn', 'ru', 'br', 'in'])

const hostOf = (href: string): string | undefined => /^[a-z][\w+.-]*:\/\/(?:[^@/?#]*@)?([^/?#:]+)/i.exec(href)?.[1]?.toLowerCase().replace(/^www\./, '')

const shownHost = (label: string): string =>
  label.replace(/[*_~`]/g, '').replace(/[\u3002\uff0e\uff61]/gu, '.').trim().replace(/\.$/, '').replace(/^\/\//, '').replace(/^([a-z][\w+.-]*:\/\/)?[^@/?#\s]*@/i, '$1')

const labelHost = (label: string): string | undefined => {
  const m = /^([a-z][\w+.-]*:\/\/)?((?:www\.)?[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+)(?::\d+)?(?:[/?#]\S*)?$/iu.exec(shownHost(label))
  const host = m?.[2]?.toLowerCase().replace(/^www\./, '')
  return host && (m![1] || host !== m![2]!.toLowerCase() || WEB_TLDS.has(host.slice(host.lastIndexOf('.') + 1))) ? host : undefined
}

const labelHosts = (label: string): string[] =>
  [label, ...label.split(/\s+/).map(word => word.replace(/^[(\[<"']+|[)\]>"'.,;:!?]+$/g, ''))].flatMap(part => labelHost(part) ?? [])

const spoofs = (label: string, href: string): boolean => {
  const clean = label.replace(ZERO_WIDTH, '')
  const shown = labelHosts(clean)
  if (shown.length === 0) return false
  const real = hostOf(href) ?? ''
  return clean !== label || shown.some(host => real !== host && !real.endsWith(`.${host}`))
}

const drawnLink = (n: Extract<Inline, { kind: 'link' }>, reach: Reach): Inline => {
  const href = reach.fileLinks !== null && /^file:/i.test(n.href) ? fileHref(reach.fileLinks, n.href) : n.href
  if (!isHyperlink(n.href, reach) || encodedLength(href) > LINK_MAX || (hidesFile(reach, n, href) && !namesOwnFile(reach, n, href)) || spoofs(n.text, n.href)) return { kind: 'text', text: plainLink(n.text.replace(ZERO_WIDTH, ''), n.href) }
  if (!reach.hyperlinks && /^file:/i.test(n.href)) return { kind: 'path', text: n.text }
  const slack = slackHref(reach, href)
  const target = slack !== undefined && encodedLength(slack) <= LINK_MAX ? slack : href
  return target === n.href ? n : { ...n, href: target }
}

const SLACK_MESSAGE = /^https:\/\/([a-z0-9-]+(?:\.enterprise)?\.slack\.com)\/archives\/([CGD][A-Z0-9]{8,})\/p(\d{10})(\d{6})(?:\?([^#]*))?(?:#.*)?$/

const slackHref = (reach: Reach, href: string): string | undefined => {
  const m = reach.slackTeams.size > 0 && reach.editorLinks && reach.hyperlinks ? SLACK_MESSAGE.exec(href) : null
  const team = m ? reach.slackTeams.get(m[1]!) : undefined
  if (!m || !team) return undefined
  const message = `${m[3]}.${m[4]}`
  const query = new URLSearchParams(m[5] ?? '')
  const written = query.get('thread_ts')
  if (written !== null && !/^\d{10}\.\d{6}$/.test(written)) return undefined
  const thread = written ?? message
  return `slack://channel?team=${team}&id=${m[2]}&message=${message}&thread_ts=${thread}`
}

const linksAsPath = (path: string): boolean => !path.startsWith('/') || /^\/[^/]+\/+[^/]/.test(path.replace(/\.+$/, ''))

const shownPath = (reach: Reach, written: string, href: string): string => {
  if (!reach.fullPaths || /^([a-z]:)?[\\/]/i.test(written)) return written
  const tail = /[\\/]$/.test(written) ? '/' : (/(?<=[^/.])\.+$/.exec(written)?.[0] ?? '')
  const full = `${hrefPath(reach, href)}${tail}`
  return /^[a-z]:/i.test(reach.cwd) ? full.replace(/\//g, '\\') : full
}

const drawnPath = (n: Extract<Inline, { kind: 'path' }>, reach: Reach): Inline => {
  const href = reach.pathLinks && linksAsPath(n.text) ? pathHref(reach, n.text) : undefined
  return href === undefined || !opens(reach, href) ? n : { ...n, text: shownPath(reach, n.text, href), href }
}

const LINE_END = /(:\d+){1,2}$/

const lineOf = (text: string): string => {
  const m = /^:(\d+)(?::(\d+))?(?![\w%]|[.,:]\d)/.exec(text)
  return m ? `#L${m[1]}${m[2] ? `C${m[2]}` : ''}` : ''
}

const withLines = (nodes: Inline[], reach: Reach): Inline[] =>
  reach.lineLinks ? nodes.map((n, i) => (n.kind === 'path' && n.href !== undefined ? { ...n, href: `${n.href}${lineOf(nodes.slice(i + 1, i + 5).map(x => ('text' in x ? x.text : '')).join(''))}` } : n)) : nodes

const lineCode = (n: Extract<Inline, { kind: 'code' }>, reach: Reach, draw: (code: Extract<Inline, { kind: 'code' }>) => Inline): Inline => {
  const at = reach.lineLinks ? LINE_END.exec(n.text)?.index : undefined
  if (at === undefined) return draw(n)
  const path = draw({ ...n, text: n.text.slice(0, at) })
  return path.kind === 'code' && path.href !== undefined ? { ...path, text: `${path.text}${n.text.slice(at)}`, href: `${path.href}${lineOf(n.text.slice(at))}` } : n
}

const drawnCode = (n: Extract<Inline, { kind: 'code' }>, reach: Reach): Inline => {
  const drawn = isPathSpelling(n.text) ? drawnPath({ kind: 'path', text: n.text }, reach) : undefined
  return drawn?.kind === 'path' && drawn.href !== undefined ? { ...n, text: drawn.text, href: drawn.href } : n
}

const LOOSE_PATH = new RegExp(String.raw`(?<![\p{L}\p{N}_/\\.:~@+-])(?:${DRIVE_PATH.source}|${NAME}(?:\/${NAME})*\/(?:${NAME})?|${PART}(?:\.${PART})+)(?![\p{L}\p{N}_/\\@+-]|\.[\p{L}\p{N}])`, 'gu')

type Probe = { key: string; href: string }

const looseProbe = (reach: Reach, spelling: string): Probe | undefined => {
  const drive = /^[a-z]:[\\/]/i.test(spelling)
  if (!drive && !reach.cwd) return undefined
  const href = toolHref(reach, spelling)
  const key = drive ? spelling.replace(/\\/g, '/') : `${slashes(reach.cwd)}/${spelling}`
  return href === undefined ? undefined : { key: key.replace(/(?<=[^/:])\/+$/, ''), href }
}

const looseSpellings = (text: string): RegExpExecArray[] => [...text.matchAll(LOOSE_PATH)]

const foundProbe = (reach: Reach, spelling: string): Probe | undefined => {
  const probe = looseProbe(reach, spelling)
  return probe && reach.found?.has(probe.key) && opens(reach, probe.href) ? probe : undefined
}

type Loose = Extract<Inline, { kind: 'text' | 'number' }>

const runsOf = (nodes: Inline[]): (Inline | Loose[])[] => {
  const out: (Inline | Loose[])[] = []
  for (const n of nodes) {
    const last = out.at(-1)
    if (n.kind !== 'text' && n.kind !== 'number') out.push(n)
    else if (Array.isArray(last)) last.push(n)
    else out.push([n])
  }
  return out
}

const spans = (run: Loose[]): { n: Loose; start: number; end: number }[] => {
  let at = 0
  return run.map(n => ({ n, start: at, end: (at += n.text.length) }))
}

const runSpellings = (run: Loose[]): RegExpExecArray[] => {
  const numbers = spans(run).filter(s => s.n.kind === 'number')
  return looseSpellings(run.map(n => n.text).join('')).filter(m => !numbers.some(s => s.start <= m.index && m.index + m[0].length <= s.end))
}

const cut = (run: Loose[], from: number, to: number): Inline[] =>
  spans(run).flatMap(({ n, start }) => {
    const text = n.text.slice(Math.max(from - start, 0), Math.max(to - start, 0))
    return text ? [{ ...n, text }] : []
  })

const loosePaths = (run: Loose[], reach: Reach): Inline[] => {
  const out: Inline[] = []
  let at = 0
  for (const m of runSpellings(run)) {
    const probe = foundProbe(reach, m[0])
    if (!probe) continue
    out.push(...cut(run, at, m.index), { kind: 'path', text: shownPath(reach, m[0], probe.href), href: probe.href })
    at = m.index + m[0].length
  }
  return at === 0 ? run : [...out, ...cut(run, at, Infinity)]
}

const looseCode = (n: Extract<Inline, { kind: 'code' }>, reach: Reach): Inline => {
  const probe = isWholePath(n.text) ? foundProbe(reach, n.text) : undefined
  return probe ? { ...n, text: shownPath(reach, n.text, probe.href), href: probe.href } : n
}

const isWholePath = (text: string): boolean => looseSpellings(text).some(m => m[0] === text)

const looseNode = (node: Inline, reach: Reach): Inline | Inline[] => {
  const n = linked(node, reach)
  if (n.kind === 'text') return loosePaths([n], reach)
  return n.kind === 'code' && n.href === undefined ? lineCode(n, reach, code => looseCode(code, reach)) : n
}

const linked = (node: Inline, reach: Reach): Inline => {
  const n: Inline = node.kind === 'image' && isWebLink(node.src) ? { kind: 'link', text: node.text, href: node.src } : node
  if (n.kind === 'link') return drawnLink(n, reach)
  if (n.kind === 'path') return drawnPath(n, reach)
  if (n.kind === 'code') return lineCode(n, reach, code => drawnCode(code, reach))
  return 'children' in n ? { ...n, children: hyperlinks(n.children, reach) } : n
}

const hyperlinks = (nodes: Inline[], reach: Reach): Inline[] =>
  withLines(reach.found?.size ? runsOf(nodes).flatMap(n => (Array.isArray(n) ? loosePaths(n, reach) : looseNode(n, reach))) : nodes.map(node => linked(node, reach)), reach)

const spellingsIn = (nodes: Inline[]): string[] =>
  runsOf(nodes).flatMap(n => {
    if (Array.isArray(n)) return runSpellings(n).map(m => m[0])
    if ('children' in n) return spellingsIn(n.children)
    return n.kind === 'code' && isWholePath(n.text.replace(LINE_END, '')) ? [n.text] : []
  })

const isPlainText = (lang: string): boolean => ['', 'text', 'txt', 'plain', 'plaintext'].includes(lang.toLowerCase())

const codeSpans = (line: string): { start: number; end: number }[] => {
  const spellings = [...pathSpellings(line), ...looseSpellings(line)]
    .map(m => ({ start: m.index, end: m.index + m[0].length }))
    .sort((a, b) => a.start - b.start || b.end - a.end)
  let edge = 0
  return spellings.filter(s => s.start >= edge && ((edge = s.end), true))
}

const spanNode = (line: string, span: { start: number; end: number }): Inline => ({ kind: 'code', text: line.slice(span.start, span.end) })

const inlinesOf = (block: Block): Inline[][] => {
  switch (block.kind) {
    case 'code':
      return isPlainText(block.lang) ? block.lines.map(line => codeSpans(line).map(span => spanNode(line, span))).filter(nodes => nodes.length) : []
    case 'heading':
    case 'paragraph':
      return [block.inline]
    case 'list':
      return block.items.map(item => item.inline)
    case 'table':
      return [...block.header, ...block.rows.flat()]
    case 'notes':
      return block.notes.map(note => note.inline)
    default:
      return []
  }
}

const spelled = new WeakMap<Block, string[]>()

const pathKey = (reach: Reach, path: string): string[] => (reach.pathLinks && linksAsPath(path) ? bareKey(reach, pathHref(reach, path)) : [])

const bareKeysIn = (nodes: Inline[], reach: Reach): string[] =>
  nodes.flatMap(n => {
    if (n.kind === 'path') return pathKey(reach, n.text)
    if (n.kind === 'code') return isPathSpelling(n.text) ? pathKey(reach, n.text) : []
    if (n.kind === 'link') return /^file:/i.test(n.href) ? bareKey(reach, n.href) : []
    return 'children' in n ? bareKeysIn(n.children, reach) : []
  })

export const pathsToProbe = (blocks: Block[], reach: Reach): string[] => {
  if (reach.fileLinks === null) return []
  return nestedBlocks(blocks).flatMap(block => {
    const spellings = spelled.get(block) ?? inlinesOf(block).flatMap(spellingsIn)
    spelled.set(block, spellings)
    const loose = reach.pathLinks ? spellings.filter(spelling => reach.lineLinks || !LINE_END.test(spelling)).flatMap(spelling => looseProbe(reach, spelling.replace(LINE_END, ''))?.key ?? []) : []
    return [...loose, ...inlinesOf(block).flatMap(nodes => bareKeysIn(nodes, reach))]
  })
}

export const toolPathsToProbe = (reach: Reach, inputs: unknown[]): string[] =>
  reach.pathLinks && reach.fileLinks !== null ? inputs.flatMap(input => PATH_FIELDS.flatMap(k => { const path = field(input, k); return path === undefined ? [] : bareKey(reach, toolHref(reach, path)) })) : []

const hyperlinkBlock = (block: Block, reach: Reach): Block => {
  const drawn = (nodes: Inline[]) => (dropsMarks(reach.shape) ? undirected(hyperlinks(nodes, reach)) : hyperlinks(nodes, reach))
  switch (block.kind) {
    case 'heading':
    case 'paragraph':
      return { ...block, inline: drawn(block.inline) }
    case 'list':
      return { ...block, items: block.items.map(item => ({ ...item, inline: drawn(item.inline) })) }
    case 'table':
      return { ...block, header: block.header.map(drawn), rows: block.rows.map(r => r.map(drawn)) }
    case 'notes':
      return { ...block, notes: block.notes.map(note => ({ ...note, inline: drawn(note.inline) })) }
    case 'code': {
      if (!isPlainText(block.lang)) return block
      const links = block.lines.map(line => {
        const found = codeSpans(line).flatMap((span): CodeLink[] => {
          const node = drawn([spanNode(line, span)])[0]
          return node?.kind === 'code' && node.href ? [{ ...span, href: `${node.href}${reach.lineLinks ? lineOf(line.slice(span.end)) : ''}` }] : []
        })
        return found.length ? found : undefined
      })
      return links.some(Boolean) ? { ...block, links } : block
    }
    default:
      return block
  }
}

const hyperlinked = new WeakMap<Block, Record<string, Block>>()

const drawable = (block: Block, reach: Reach): Block => {
  const cached = hyperlinked.get(block) ?? {}
  hyperlinked.set(block, cached)
  const key = `${reach.lineLinks ? 'L' : ''}${reach.shape}${+reach.httpLinks}${+reach.editorLinks}${+reach.obsidianLinks}${[...reach.slackTeams].join()}${reach.namedFileLinks ? `1${reach.home}\0${reach.cwd}\0` : '0'}${+reach.hyperlinks}${+reach.fullPaths}${reach.fileLinks ?? ''}\0${reach.found?.size ?? 0}${reach.pathLinks ? `\0${reach.home}\0${reach.cwd}` : ''}`
  return (cached[key] ??= hyperlinkBlock(block, reach))
}

const heightOf = (blocks: Block[], w: number, style: Style): number => blocks.reduce((sum, block, b) => sum + (b ? 1 : 0) + blockHeight(block, w, style), 0)

const tableShape = (block: TableBlock, style: Style): { base: TableBlock; block: TableBlock; tree: Tree | undefined; heat: Heat | undefined } => {
  const base = pivotOf(block, style.pivotTable) ?? block
  const tree = treeOf(base, style.treeTable, statusOf(base, style.statusMatrix, false) !== undefined)
  const heat = heatOf(base, style.heatTable)
  if (!tree && !heat) return { base, block: base, tree, heat }
  const rows = heatRows({ ...base, rows: treeRows(base, tree) }, heat, style.heatTable)
  return { base, block: { ...base, rows }, tree, heat }
}

const blockHeight = (block: Block, w: number, style: Style): number => {
  switch (block.kind) {
    case 'heading':
      return 2 * textRows(displayText(block.inline), w - 4) + 2
    case 'paragraph':
      return style.proseStyle === 'off' ? textRows(displayText(block.inline), w) : proseHeight(block.inline, w, style.proseStyle)
    case 'list':
      return block.items.reduce((sum, item) => {
        const pad = item.depth * 2 + item.marker.length + 4
        return sum + textRows(displayText(item.inline), w - pad) + (item.blocks ? heightOf(item.blocks, w - pad, style) + 1 : 0)
      }, textRows(`${'━'.repeat(20)} ${block.items.length}/${block.items.length} done`, w))
    case 'code':
      return block.lines.reduce((sum, line) => sum + textRows(line, w - 8), 3)
    case 'table': {
      const base = pivotOf(block, style.pivotTable) ?? block
      if (tablePlan(base, style, w, textsOf(style, base)).stack) return stackedHeight(base, w)
      const shaped = tableShape(block, style).block
      const plan = tablePlan(shaped, style, w, textsOf(style, shaped))
      if (plan.stack) return stackedHeight(base, w)
      const classic = style.tableLayout === 'classic' && tableSize(shaped)
      const widths = classic ? columnWidths(classic.natural, w - 4, 3, classic.words) : plan.widths
      const tallest = (cells: TableCell[]) => Math.max(1, ...widths.map((cw, c) => textRows(displayText(cells[c]!), cw)))
      return shaped.rows.reduce((sum, row) => sum + 1 + tallest(row), 4 + tallest(shaped.header))
    }
    case 'quote':
      return Math.max(1, heightOf(block.blocks, w - 2, style))
    case 'alert':
      return 3 + heightOf(block.blocks, w - 4, style)
    case 'rule':
      return 1
    case 'notes':
      return block.notes.reduce((sum, note) => sum + textRows(`${note.mark} ${displayText(note.inline)}`, w), 1)
  }
}

const tintLook = (tint: string | undefined): { italic?: true; color?: string; dimColor?: true } =>
  tint === 'italic' ? { italic: true } : tint && tint !== 'dim' ? { color: tint } : { dimColor: true }

const wrapInline = (nodes: Inline[], w: number): Inline[][] => {
  const text = inlineText(nodes)
  return width(text) <= w && !text.includes('\n') ? [nodes] : wrapRanges(text, w).map(([a, b]) => sliceInline(nodes, a, b))
}

const cjkFlow = (el: ElementTable, style: Style, nodes: Inline[], columns: number, key: string, look: TextLook): RenderElement | null => {
  const text = inlineText(nodes)
  if (style.gridFace || !breaksBetweenLetters(text) || width(text) <= columns || containsRtl(nodes)) return null
  return <el.Box key={key} flexDirection="column">{renderFlow(el, style, wrapInline(nodes, columns), key, look)}</el.Box>
}

export const mirrored = (style: Style) => style.shape === 'mirror'

export const heldLtr = (style: Style) => (style.shape === 'engine' ? { dir: 'ltr' as const } : {})

export const artFace = (style: Style): { mono?: true } => (style.monoFace ? { mono: true } : {})

const heldLabel = (style: Style, label: string, text: string): string => (mirrored(style) && hasRtl(text) ? label.replace(/ $/, LTR_BLANK) : label)

const heldRow = (el: ElementTable, style: Style, key: string, label: string, text: string, cell: RenderNode): RenderElement => (
  <el.Box key={key} flexDirection="row">
    <el.Text dimColor>{heldLabel(style, label, text)}</el.Text>
    {cell}
  </el.Box>
)

const flows = new Map<string, Flow | null>()
const flowOf = (style: Style, nodes: Inline[], columns: number, mark = !(style.inside && mirrored(style))) =>
  style.reorder && containsRtl(nodes) ? remember(flows, `${style.shape}\0${mark}\0${columns}\0${JSON.stringify(nodes)}`, () => flow(nodes, columns, width, style.shape, mark), 2000) : null

const cellFlow = (style: Style, nodes: Inline[], whole: Inline[], held: boolean, mark: boolean) =>
  held && style.reorder && containsRtl(whole) ? remember(flows, `held\0${whole === nodes ? '' : JSON.stringify(whole)}\0${JSON.stringify(nodes)}`, () => heldCell(nodes, whole), 2000) : flowOf(style, nodes, Infinity, mark)

const noteHover = (style: Style, note: number | undefined) =>
  note === undefined || style.noteKey === undefined ? {} : { hover: { scope: `fn:${style.noteKey}:${note}`, inverse: true } }

const SOFT_BREAK = { kind: 'text' as const, text: '\u200B' }

const pinnedOnDesktop = (style: Style, text: string): boolean =>
  style.gridFace === true && !/\s/.test(text.trim()) && (text !== text.trim() || longestWord(text) < width(text))

const plainRun = ({ Text }: ElementTable, style: Style, text: string, key: string): RenderNode =>
  pinnedOnDesktop(style, text) ? text : <Text key={key}>{text}</Text>

const softBreak = ({ Text }: ElementTable, style: Style, text: string, key: string) =>
  pinnedOnDesktop(style, text) ? <Text key={`${key}.b`}>{SOFT_BREAK.text}</Text> : null

const renderLink = (el: ElementTable, style: Style, n: Extract<Inline, { kind: 'link' }>, key: string): RenderElement => {
  const href = asciiHref(n.href)
  if (n.text !== n.href) return <el.Link key={key} href={href}><el.Text color={style.theme.link}>{n.text}{softBreak(el, style, n.text, key)}</el.Text></el.Link>
  return <el.Text key={key} color={style.theme.link}>{style.hyperlinks && href !== n.text ? <el.Link href={href} label={n.text} /> : <el.Link href={href} />}</el.Text>
}

const renderInline = (el: ElementTable, style: Style, nodes: Inline[], keyBase: string, numberFace: { color?: string } = { color: style.theme.number }): RenderNode[] => {
  const { Text } = el
  const t = style.theme
  return nodes.map((n, i) => {
    const key = `${keyBase}.${i}`
    switch (n.kind) {
      case 'text':
        return plainRun(el, style, n.text, key)
      case 'strong':
        return <Text key={key} bold color={t.strong}>{renderInline(el, style, n.children, key)}{softBreak(el, style, inlineText(n.children), key)}</Text>
      case 'emphasis':
        return <Text key={key} italic color={t.emphasis}>{renderInline(el, style, n.children, key)}{softBreak(el, style, inlineText(n.children), key)}</Text>
      case 'strike':
        return <Text key={key} strikethrough dimColor>{renderInline(el, style, n.children, key)}{softBreak(el, style, inlineText(n.children), key)}</Text>
      case 'code':
        return <Text key={key} color={t.inlineCode}>{n.href === undefined ? n.text : <el.Link href={asciiHref(n.href)} label={n.text} />}{softBreak(el, style, n.text, key)}</Text>
      case 'math':
        return <Text key={key} italic color={t.emphasis}>{n.text}</Text>
      case 'link':
        return renderLink(el, style, n, key)
      case 'image':
        return <Text key={key} color={t.link}>{n.text}</Text>
      case 'number':
        return <Text key={key} {...numberFace}>{n.text}</Text>
      case 'path':
        return <Text key={key} color={t.path}>{n.href === undefined ? n.text : <el.Link href={n.href} label={n.text} />}{softBreak(el, style, n.text, key)}</Text>
      case 'dim':
        return n === ROW_MARK ? <Text key={key} color={t.rule}>{n.text}</Text> : <Text key={key} {...tintLook(n.tint)}>{n.text}</Text>
      case 'footnote':
        return <Text key={key} color={t.accent} {...noteHover(style, n.note)}>{n.text}</Text>
    }
  })
}

const renderFlow = (el: ElementTable, style: Style, lines: Inline[][], key: string, props: TextLook = {}, tip?: Tip, columns = Infinity) => {
  const { Text } = el
  return lines.map((line, i) => pressInline(el, style, line, columns, `${key}.${i}`, tip, props) ?? <Text key={`${key}.${i}`} {...props}>{renderInline(el, style, line, `${key}.${i}`)}</Text>)
}

type Mark = { start: number; end: number; text: string; note: number }
type TextLook = { italic?: boolean; color?: string; bold?: boolean; dimColor?: boolean; strikethrough?: boolean }

const marksIn = (nodes: Inline[], at = 0): Mark[] => {
  const out: Mark[] = []
  for (const n of nodes) {
    const length = inlineText([n]).length
    if (n.kind === 'footnote' && n.note !== undefined) out.push({ start: at, end: at + length, text: n.text, note: n.note })
    else if ('children' in n) out.push(...marksIn(n.children, at))
    at += length
  }
  return out
}

const piecesOf = (text: string, a: number, b: number, columns: number, marks: Mark[]): (readonly [number, number])[] => {
  if (width(text.slice(a, b)) <= columns) return [[a, b]]
  const out: [number, number][] = []
  let start = a
  let at = a
  let taken = 0
  for (const g of graphemes(text.slice(a, b))) {
    const step = width(g)
    if (at > start && taken + step > columns) {
      const cut = marks.find(m => m.start < at && at < m.end)?.start ?? at
      if (cut > start) {
        out.push([start, cut])
        taken = width(text.slice(cut, at))
        start = cut
      }
    }
    at += g.length
    taken += step
  }
  out.push([start, b])
  return out
}

const pressInline = (el: ElementTable, style: Style, nodes: Inline[], columns: number, key: string, tip: Tip | undefined, look: TextLook = {}, box: { justifyContent?: 'flex-start' | 'flex-end' | 'center' } = {}): RenderElement | null => {
  const held = style.reorder && containsRtl(nodes)
  const marks = tip && !(held && style.shape === 'engine') ? marksIn(nodes).flatMap(m => {
    const press = tip(m.note)
    return press ? [{ ...m, press }] : []
  }) : []
  if (!marks.length) return null
  const { Box, Text, Button } = el
  const run = (a: number, b: number) => <Text key={`${key}.t${a}`} {...look}>{renderInline(el, style, sliceInline(nodes, a, b), `${key}.t${a}`)}</Text>
  const text = inlineText(nodes)
  const words = held && width(text) <= columns ? [[0, text.length] as const] : [...text.matchAll(/\s*\S+\s*/g)].flatMap(m => piecesOf(text, m.index, m.index + m[0].length, Math.max(1, columns), marks))
  return (
    <Box key={key} flexDirection="row" flexWrap="wrap" {...box}>
      {words.map(([a, b]) => {
        const inside = marks.filter(m => m.start >= a && m.end <= b)
        if (!inside.length) return run(a, b)
        const parts: RenderElement[] = []
        let at = a
        for (const m of inside) {
          if (m.start > at) parts.push(run(at, m.start))
          parts.push(
            <Button key={`${key}.n${m.start}`} plain {...noteHover(style, m.note)} onPress={m.press}>
              <Text color={style.theme.accent} bold={look.bold}>{m.text}</Text>
            </Button>,
          )
          at = m.end
        }
        if (at < b) parts.push(run(at, b))
        return <Box key={`${key}.w${a}`} flexDirection="row" flexShrink={0}>{parts}</Box>
      })}
    </Box>
  )
}

export const PRISM_COLORS: Record<string, keyof Theme> = {
  comment: 'codeComment', prolog: 'codeComment', doctype: 'codeComment', cdata: 'codeComment',
  string: 'codeString', char: 'codeString', 'template-string': 'codeString', 'attr-value': 'codeString', url: 'codeString',
  number: 'number', boolean: 'number', constant: 'number', symbol: 'number', inserted: 'diffAdded',
  keyword: 'codeFlag', important: 'codeFlag', atrule: 'codeFlag', rule: 'codeFlag', deleted: 'diffRemoved',
  function: 'codeCommand', 'class-name': 'codeCommand', builtin: 'codeCommand', key: 'codeCommand', selector: 'codeCommand',
  property: 'link', tag: 'link', 'attr-name': 'emphasis', variable: 'emphasis', regex: 'path',
}

type Segment = { text: string; color?: string; italic: boolean }

const shownCode = (text: string, style: Style, room?: number, command = false): string => (style.reorder ? codeVisual(text, style.shape, room, width, command) : text)

const slotOf = (token: Exclude<PrismToken, string>): keyof Theme | undefined => {
  const own = PRISM_COLORS[token.type]
  if (own || !token.alias) return own
  if (typeof token.alias === 'string') return PRISM_COLORS[token.alias]
  for (const name of token.alias) {
    const found = PRISM_COLORS[name]
    if (found) return found
  }
  return undefined
}

const pushPiece = (row: Segment[], text: string, color: string | undefined, italic: boolean, style: Style, room?: number): void => {
  const shown = !style.reorder || italic ? text : shownCode(text, style, room)
  const last = style.reorder ? undefined : row[row.length - 1]
  if (last && last.color === color && last.italic === italic) last.text += shown
  else row.push({ text: shown, color, italic })
}

const pushLines = (out: Segment[][], text: string, firstBr: number, color: string | undefined, italic: boolean, style: Style, shown: number, room?: number): boolean => {
  let from = 0
  let at = firstBr
  for (;;) {
    const piece = at === -1 ? text.slice(from) : text.slice(from, at)
    if (piece) pushPiece(out[out.length - 1]!, piece, color, italic, style, room)
    if (at === -1) return false
    if (out.length === shown) return true
    out.push([])
    from = at + 1
    at = text.indexOf('\n', from)
  }
}

const pushText = (out: Segment[][], text: string, color: string | undefined, italic: boolean, style: Style, shown: number, room?: number): boolean => {
  if (!text) return false
  const br = text.indexOf('\n')
  if (br !== -1) return pushLines(out, text, br, color, italic, style, shown, room)
  pushPiece(out[out.length - 1]!, text, color, italic, style, room)
  return false
}

const inkOf = (theme: Theme, slot: keyof Theme): string | undefined =>
  theme[slot] ?? (slot === 'diffAdded' ? theme.number : slot === 'diffRemoved' ? theme.codeFlag : undefined)

const walkToken = (out: Segment[][], token: PrismToken, style: Style, color: string | undefined, italic: boolean, shown: number, room?: number): boolean => {
  if (typeof token === 'string') return pushText(out, token, color, italic, style, shown, room)
  const slot = slotOf(token)
  const nextColor = slot ? inkOf(style.theme, slot) : color
  const nextItalic = italic || token.type === 'comment'
  const content = token.content
  if (typeof content === 'string') {
    const text = token.type === 'comment' && style.reorder ? commentVisual(content, style.shape) : content
    return pushText(out, text, nextColor, nextItalic, style, shown, room)
  }
  return Array.isArray(content) ? walkTokens(out, content, style, nextColor, nextItalic, shown, room) : walkToken(out, content, style, nextColor, nextItalic, shown, room)
}

const walkTokens = (out: Segment[][], tokens: PrismToken[], style: Style, color: string | undefined, italic: boolean, shown: number, room?: number): boolean => {
  for (const token of tokens) if (walkToken(out, token, style, color, italic, shown, room)) return true
  return false
}

const KEPT_CHARS = 1000000
const keptTotals = new WeakMap<Map<string, unknown>, { size: number; chars: number }>()

const keptChars = (cache: Map<string, unknown>): number => {
  const known = keptTotals.get(cache)
  if (known?.size === cache.size) return known.chars
  let chars = 0
  for (const key of cache.keys()) chars += key.length
  return chars
}

export const remember = <T,>(cache: Map<string, T>, key: string, make: () => T, limit = 200): T => {
  const hit = cache.get(key)
  if (hit !== undefined) {
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  const value = make()
  let chars = keptChars(cache) + (cache.has(key) ? 0 : key.length)
  cache.set(key, value)
  for (const old of cache.keys()) {
    if (cache.size <= limit && (chars <= KEPT_CHARS || old === key)) break
    chars -= old.length
    cache.delete(old)
  }
  keptTotals.set(cache, { size: cache.size, chars })
  return value
}

const highlighted = new WeakMap<Theme, Map<string, Segment[][] | null>>()

const grammarFor = (lang: string) => {
  const name = lang.toLowerCase()
  const grammar = Object.hasOwn(languages, name) ? languages[name] : undefined
  return grammar !== null && typeof grammar === 'object' ? grammar : undefined
}

const LONG_WORD = 1000

const IN_WORD = Uint8Array.from({ length: 128 }, (_, code) => (code === 36 || code === 95 || (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122) ? 1 : 0))

const isWordCode = (ch: number): boolean => ch >= 0xa0 || IN_WORD[ch] === 1

const hasLongWord = (code: string): boolean => {
  const len = code.length
  if (len <= LONG_WORD) return false
  for (let pos = LONG_WORD; pos < len; ) {
    if (!isWordCode(code.charCodeAt(pos))) {
      pos += LONG_WORD + 1
      continue
    }
    let left = pos - 1
    while (left >= 0 && isWordCode(code.charCodeAt(left))) left--
    let right = pos + 1
    while (right < len && isWordCode(code.charCodeAt(right))) right++
    if (right - left - 1 > LONG_WORD) return true
    pos = right + LONG_WORD + 1
  }
  return false
}

const segmentRows = (style: Style, lines: string[], lang: string, room?: number, shown = lines.length, isOpen = false): Segment[][] | null => {
  const grammar = grammarFor(lang)
  if (!grammar) return null
  const code = !isOpen && lines.length === 1 ? lines[0]! : (isOpen ? lines.slice(0, shown) : lines).join('\n')
  const cache = highlighted.get(style.theme) ?? new Map<string, Segment[][] | null>()
  highlighted.set(style.theme, cache)
  return remember(cache, `${style.reorder ? style.shape : ''}\0${room ?? ''}\0${lang}\0${shown}\0${code}`, () => (hasLongWord(code) ? null : tokenRows(style, code, grammar, shown, room)))
}

const appendSeg = (row: Segment[], text: string, color: string | undefined, italic: boolean): void => {
  if (!text) return
  const last = row[row.length - 1]
  if (last && last.color === color && last.italic === italic) last.text += text
  else row.push({ text, color, italic })
}

const walkFlat = (row: Segment[], tokens: PrismToken[], theme: Theme, color: string | undefined, italic: boolean): void => {
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!
    if (typeof token === 'string') {
      appendSeg(row, token, color, italic)
      continue
    }
    const slot = PRISM_COLORS[token.type] ?? (token.alias ? slotOf(token) : undefined)
    const nextColor = slot ? inkOf(theme, slot) : color
    const nextItalic = italic || token.type === 'comment'
    const content = token.content
    if (typeof content === 'string') appendSeg(row, content, nextColor, nextItalic)
    else if (Array.isArray(content)) walkFlat(row, content, theme, nextColor, nextItalic)
    else walkFlat(row, [content], theme, nextColor, nextItalic)
  }
}

const tokenRows = (style: Style, code: string, grammar: object, shown: number, room?: number): Segment[][] => {
  const tokens = tokenize(code, grammar)
  if (!style.reorder && code.indexOf('\n') === -1) {
    const row: Segment[] = []
    walkFlat(row, tokens, style.theme, undefined, false)
    return [row]
  }
  const out: Segment[][] = [[]]
  walkTokens(out, tokens, style, undefined, false, shown, room)
  return out
}

const highlightBlock = ({ Text }: ElementTable, style: Style, lines: string[], lang: string, key: string, room?: number, shown?: number, isOpen?: boolean): RenderElement[] | null => {
  const rows = segmentRows(style, lines, lang, room, shown, isOpen)
  if (!rows) return null
  return rows.map((row, r) => (
    <Text key={`${key}.${r}`} color={style.theme.codeText}>
      {row.length ? row.map((s, i) => <Text key={`${key}.${r}.${i}`} color={s.color} italic={s.italic}>{s.text}</Text>) : ' '}
    </Text>
  ))
}

const gutterOf = (lines: string[], numbered: boolean) => (numbered ? String(lines.length).length + 2 : 0)

const heldSegments = (style: Style, lines: string[], lang: string, shown: number, isOpen?: boolean): Segment[][] => {
  const plain = plainBlock(lang, lines)
  return (isShellLang(lang) ? lines.slice(0, shown).map(line => shellLine(style, line, plain)) : segmentRows(style, lines, lang, undefined, shown, isOpen)) ?? lines.slice(0, shown).map(text => (text ? [{ text, italic: false }] : []))
}

const heldCode = (el: ElementTable, style: Style, lines: string[], shown: number, lang: string, gutter: number, room: number, key: string, isOpen?: boolean): RenderElement[] =>
  heldSegments(style, lines, lang, shown, isOpen).flatMap((segs, i) =>
    visualRows(tabbed(wordPieces(segs, null)), room).map((part, k) => (
      <el.Box key={`${key}.h${i}.${k}`} flexDirection="row">
        {numberedLine(el, style, `  ${gutter ? (k ? ' '.repeat(gutter + 2) : `${String(i + 1).padStart(gutter)}  `) : ''}`, part, `${key}.h${i}.${k}`)}
      </el.Box>
    )))

const figureFallbackLines = (block: Extract<Block, { kind: 'code' }>): string[] => isFigureLang(block.lang) ? block.lines.map(figureText) : block.lines

const codeRows = (el: ElementTable, style: Style, lines: string[], shown: number, lang: string, numbered: boolean, room: number, key: string, isOpen?: boolean, links?: readonly (readonly CodeLink[] | undefined)[]): RenderElement[] => {
  if (style.nativeCode) return [<el.Code key="code" source={lines.slice(0, shown).join('\n') || ' '} {...(lang ? { language: lang } : {})} {...(numbered ? { startLine: 1 } : {})} />]
  const plain = plainBlock(lang, lines)
  const draw = (line: string, i: number): RenderElement => { const found = links?.[i]; return found ? linkedLine(el, style, line, found, `${key}.${i}`) : codeLine(el, style, line, lang, `${key}.${i}`, room, plain) }
  if (style.shape === 'engine' && !plain && !isShellLang(lang) && Object.keys(grammarFor(lang) ?? {}).length === 0) {
    return lines.slice(0, shown).map((line, i) => {
      const text = BOX_DRAWING.test(line) ? null : engineProse(line)
      return text === null ? <el.Text key={`${key}.ltr${i}`} {...heldLtr(style)}>{draw(line, i)}</el.Text> : <el.Text key={`${key}.${i}`} color={style.theme.codeText}>{text}</el.Text>
    })
  }
  const rows = (isShellLang(lang) || links ? null : highlightBlock(el, style, lines, lang, key, room, shown, isOpen)) ?? lines.slice(0, shown).map(draw)
  return style.shape === 'engine' ? rows.map((row, i) => <el.Text key={`${key}.ltr${i}`} {...heldLtr(style)}>{row}</el.Text>) : rows
}

const linkedLine = ({ Text, Link }: ElementTable, style: Style, line: string, links: readonly CodeLink[], key: string): RenderElement => {
  const pieces: RenderNode[] = []
  let at = 0
  links.forEach(({ start, end, href }, i) => {
    if (start > at) pieces.push(line.slice(at, start))
    pieces.push(<Link key={`l${i}`} href={asciiHref(href)} label={line.slice(start, end)} />)
    at = end
  })
  if (at < line.length) pieces.push(line.slice(at))
  return <Text key={key} color={style.theme.codeText}>{pieces}</Text>
}

const codeBody = (el: ElementTable, style: Style, rows: RenderElement[], gutter: number, held: boolean, more: RenderNode | null): RenderElement => {
  const { Box, Text } = el
  return (
    <Box flexDirection="column" paddingLeft={held ? 0 : 2}>
      {held || !gutter || style.nativeCode ? rows : rows.map((row, i) => row.type === 'Text' ? <Box key={`n${i}`} flexDirection="row"><Text color={style.theme.codeComment} dimColor>{`${String(i + 1).padStart(gutter)}  `}</Text>{row}</Box> : row)}
      {held && more ? <Box paddingLeft={2}>{more}</Box> : more}
    </Box>
  )
}

const codeShell = (style: Style): { props: { borderStyle?: 'round'; borderColor?: string; backgroundColor?: string; paddingX?: number }; width: number } => {
  if (style.nativeCode || style.codeStyle === 'plain') return { props: {}, width: 0 }
  const fill = style.codeStyle === 'framed' ? undefined : style.theme.codeFill ?? previewBand(style.theme, style.background)
  const framed = style.codeStyle !== 'filled' || !fill
  return {
    props: { paddingX: 1, ...(framed ? { borderStyle: 'round' as const, borderColor: style.theme.codeBorder ?? style.theme.rule } : {}), ...(fill ? { backgroundColor: fill } : {}) },
    width: framed ? 4 : 2,
  }
}

const isShellLang = (lang: string) => lang === '' || /^(sh|bash|zsh|shell|console|fish|powershell|ps1)$/i.test(lang)

const BOX_DRAWING = /[\u2500-\u257F]/

const plainBlock = (lang: string, lines: readonly string[]): boolean => lang === '' && lines.some(line => BOX_DRAWING.test(line))

const SHELL_COMMENT = /^\s*#/

const codeLine = (el: ElementTable, style: Style, line: string, lang: string, key: string, room?: number, plain = false): RenderElement => {
  const { Text } = el
  const t = style.theme
  const isShell = isShellLang(lang)
  if (plain || BOX_DRAWING.test(line)) return <Text key={key} color={t.codeText}>{line || ' '}</Text>
  const comment = style.reorder ? commentTail(line, style.shape) : null
  if (comment) {
    return (
      <Text key={key} color={t.codeText}>
        {comment.head ? codeLine(el, style, comment.head, lang, `${key}.h`) : null}
        <Text color={t.codeComment}>{comment.marker + comment.tail}</Text>
      </Text>
    )
  }
  if (!isShell) return <Text key={key} color={t.codeText}>{shownCode(line, style, room) || ' '}</Text>
  if (SHELL_COMMENT.test(line)) return <Text key={key} color={t.codeComment}>{line}</Text>
  return <Text key={key} color={t.codeText}>{shellSegments(style, line, room).map((s, i) => <Text key={`${key}.${i}`} color={s.color}>{s.text}</Text>)}</Text>
}

const shellLine = (style: Style, line: string, plain = false): Segment[] => {
  if (!line) return []
  if (plain || BOX_DRAWING.test(line)) return [{ text: line, color: style.theme.codeText, italic: false }]
  if (SHELL_COMMENT.test(line)) return [{ text: line, color: style.theme.codeComment, italic: false }]
  return shellSegments(style, line)
}

const shellSegments = (style: Style, line: string, room?: number): Segment[] => {
  const t = style.theme
  let seenCommand = false
  const colorOf = (p: string): string | undefined => {
    if (/^\s+$/.test(p)) return undefined
    if (/^["']/.test(p)) return t.codeString
    if (/^--?[\w-]/.test(p)) return t.codeFlag
    if (!seenCommand && !/^[$>|&;]+$/.test(p)) {
      seenCommand = true
      return t.codeCommand
    }
    if (/^(\||&&|;|\|\|)$/.test(p)) seenCommand = false
    return undefined
  }
  return shownCode(line, style, room, true).split(/("[^"]*"|'[^']*'|\s+)/).filter(p => p !== '').map(text => ({ text, color: colorOf(text), italic: false }))
}

const tableCells = (block: Extract<Block, { kind: 'table' }>) => [...block.header, ...block.rows.flat()]

const mostlyRtl = (style: Style, lines: Inline[][]): boolean => lines.filter(line => flowOf(style, line, Infinity)?.base === 'R').length * 2 > lines.length

const isRtlTable = (style: Style, block: Extract<Block, { kind: 'table' }>): boolean => mostlyRtl(style, tableCells(block).filter(cell => displayText(cell).trim() !== ''))

const ART_WIDTH = 100

const cellText = (style: Style) => (style.hyperlinks ? inlineText : displayText)

const tableSize = (block: Extract<Block, { kind: 'table' }>, shown: (cell: Inline[]) => string = displayText) => {
  const cells = [block.header, ...block.rows].map(r => block.header.map((_, c) => shown(r[c]!)))
  const column = (measure: (s: string) => number) => block.header.map((_, c) => Math.max(...cells.map(r => measure(r[c]!))))
  return { natural: column(widestLine), words: column(longestWord) }
}

type Face = Exclude<Ink, string | undefined>

const own = (face: Face): Face => Object.fromEntries(Object.entries(face).filter(([, v]) => v !== undefined))

const numberPaint = (face: Face, header: boolean, t: Theme): { color?: string } =>
  header || face.color === undefined || face.color === t.tableText ? { color: t.number } : {}

const INLINE_FACE: Partial<Record<Inline['kind'], (t: Theme) => Face>> = {
  strong: t => ({ color: t.strong, bold: true }),
  emphasis: t => ({ color: t.emphasis, italic: true }),
  math: t => ({ color: t.emphasis, italic: true }),
  code: t => ({ color: t.inlineCode }),
  link: t => ({ color: t.link }),
  image: t => ({ color: t.link }),
  number: t => ({ color: t.number }),
  path: t => ({ color: t.path }),
  footnote: t => ({ color: t.accent }),
}

const cellInks = (t: Theme, nodes: Inline[], face: Face): Ink[] => nodes.flatMap(n => {
  const inner = { ...face, ...own(INLINE_FACE[n.kind]?.(t) ?? {}) }
  return 'children' in n ? cellInks(t, n.children, inner) : Array<Ink>(displayText([n]).length).fill(inner)
})

const blank = (n: number): Ink[] => Array<Ink>(n).fill(undefined)

const glyphInks = (piece: string, from: number, paint: Ink[]): Ink[] => {
  let at = from
  return graphemes(piece).flatMap(g => {
    const ink = paint[at]
    at += g.length
    return cells(g).map(() => ink)
  })
}

const placed = (piece: string, w: number, align: 'left' | 'right' | 'center') => {
  const room = Math.max(0, w - width(piece))
  const left = align === 'right' ? room : align === 'center' ? Math.floor(room / 2) : 0
  return { left, right: room - left }
}

const tablePicture = (block: Extract<Block, { kind: 'table' }>, screen: boolean, t: Theme = {}): { text: string; inks: Ink[][] } => {
  const rows = [block.header, ...block.rows].map(r => block.header.map((_, c) => r[c]!))
  const texts = rows.map(r => r.map(displayText))
  const { natural, words } = tableSize(block)
  const widths = columnWidths(natural, ART_WIDTH - 4, 3, words)
  const rule: Ink = own({ color: t.tableRule, dim: !t.tableRule || undefined })
  const header = own({ color: t.tableHeader, bold: screen || undefined })
  const lines: string[] = []
  const inks: Ink[][] = []
  const line = (l: string, m: string, r: string, fill = '─') => {
    const text = l + widths.map(w => fill.repeat(w + 2)).join(m) + r
    lines.push(text)
    inks.push(cells(text).map(() => rule))
  }
  const alignOf = (i: number, c: number): TableAlign => (i === 0 && !screen ? 'center' : block.align[c]!)
  const paintOf = (i: number, c: number) => (i === 0 ? Array<Ink>(texts[i]![c]!.length).fill(header) : cellInks(t, rows[i]![c]!, own({ color: t.tableText })))
  const row = (i: number) => {
    const paints = texts[i]!.map((_, c) => paintOf(i, c))
    const pieces = texts[i]!.map((text, c) => wrapRanges(text, widths[c]!))
    for (let k = 0; k < Math.max(...pieces.map(p => p.length)); k++) {
      const parts = pieces.map((p, c) => {
        const [a, b] = p[k] ?? [0, 0]
        const piece = texts[i]![c]!.slice(a, b)
        const { left, right } = placed(piece, widths[c]!, alignOf(i, c))
        return { text: ` ${' '.repeat(left)}${piece}${' '.repeat(right)} │`, ink: [...blank(left + 1), ...glyphInks(piece, a, paints[c]!), ...blank(right + 1), rule] }
      })
      lines.push(`│${parts.map(part => part.text).join('')}`)
      inks.push([rule, ...parts.flatMap(part => part.ink)])
    }
  }
  line('┌', '┬', '┐')
  row(0)
  for (let i = 1; i < rows.length; i++) {
    if (i === 1 && screen) line('╞', '╪', '╡', '═')
    else line('├', '┼', '┤')
    row(i)
  }
  line('└', '┴', '┘')
  return { text: lines.join('\n'), inks }
}

const tableGrid = (block: Extract<Block, { kind: 'table' }>): string => tablePicture(block, false).text

export const tableArt = (block: Extract<Block, { kind: 'table' }>): string => ['```', tableGrid(block), '```'].join('\n')

const rightToLeft = (block: Extract<Block, { kind: 'table' }>): Extract<Block, { kind: 'table' }> => {
  const flip = <T,>(row: T[], blank: T) => block.header.map((_, c) => row[c] ?? blank).reverse()
  return { ...block, header: flip(block.header, []), rows: block.rows.map(row => flip(row, [])), align: flip(block.align, 'left') }
}

const tableArts = (block: Extract<Block, { kind: 'table' }>, t: Theme, rtl: boolean) => {
  let picture: { text: string; inks: Ink[][] } | undefined
  const drawn = () => (picture ??= tablePicture(rtl ? rightToLeft(block) : block, true, t))
  return { art: () => tableArt(rtl ? rightToLeft(block) : block), grid: () => drawn().text, hues: () => drawn().inks }
}

const artsOf = (drawn: { art?: string; hues?: () => Hues } | undefined, block: Block, t: Theme, rtl: boolean): { art?: string | (() => string); grid?: string | (() => string); hues?: () => Hues } =>
  drawn?.art !== undefined ? { art: drawn.art, grid: drawn.art, hues: drawn.hues } : block.kind === 'table' ? tableArts(block, t, rtl) : {}

const columnRoom = (box: boolean, columns: number): number => (box ? columns - 4 : columns)

const tableMinimums = (natural: number[], words: number[]): number[] => natural.map((w, c) => Math.min(w, Math.max(1, words[c] ?? 1)))

const textsOf = (style: Style, block: TableBlock): boolean =>
  style.reorder && style.shape === 'inverse' && !style.gridFace && isRtlTable(style, block)

const tablePlan = (block: TableBlock, style: Style, columns: number, texts: boolean) => {
  const box = style.tableStyle === 'box'
  const gap = box ? 0 : style.tableStyle === 'grid' ? 3 : 2
  const sizingGap = box || style.tableStyle === 'grid' ? 3 : 2
  const { natural, words } = tableSize(block, cellText(style))
  const room = columnRoom(box, columns)
  const minimum = tableMinimums(natural, words)
  const spread = minimum.reduce((a, b) => a + b, sizingGap * Math.max(0, minimum.length - 1))
  if (natural.length > 0 && !texts && !style.gridFace && (style.tableLayout === 'stacked' || (style.tableLayout === 'auto' && spread > room))) {
    return { stack: true, box, gap, natural, words, widths: [] as number[] }
  }
  const widths = style.tableLayout === 'compact' && !style.gridFace
    ? columnWidths(natural, Math.min(room, spread), sizingGap, words)
    : columnWidths(natural, room, sizingGap, words)
  const clipped = style.gridFace === true && !texts && widths.some((w, c) => w < minimum[c]!)
  return { stack: clipped, box, gap, natural, words, widths: clipped ? [] : widths }
}

const stackedPlan = (header: TableCell[], columns: number) => {
  const widest = header.reduce((a, cell) => Math.max(a, width(displayText(cell))), 0)
  const labelW = Math.min(Math.max(widest, 1), Math.max(1, Math.floor(columns / 3)))
  return { labelW, room: Math.max(1, columns - labelW - 1) }
}

const stackedHeight = (block: TableBlock, columns: number): number => {
  const { labelW, room } = stackedPlan(block.header, columns)
  const pair = (cells: TableCell[]) =>
    Math.max(1, ...block.header.map((h, c) => Math.max(textRows(displayText(h), labelW), textRows(displayText(cells[c]!), room))))
  return Math.max(1, block.rows.reduce((sum, r) => sum + pair(r), Math.max(0, block.rows.length - 1)))
}

const padTo = (runs: Inline[], w: number): Inline[] => [...runs, { kind: 'text' as const, text: ' '.repeat(Math.max(0, w - width(inlineText(runs)))) }]

const stackedTable = (el: ElementTable, style: Style, block: TableBlock, columns: number, key: string, tip?: Tip): RenderElement => {
  const { Box, Text } = el
  const t = style.theme
  const { labelW, room } = stackedPlan(block.header, columns)
  const separators = style.tableStyle !== 'minimal' && block.rows.length > 0
  const label = (labels: Inline[][], i: number, k: string): RenderElement => {
    if (!style.gridFace) return <Text bold color={t.tableHeader}>{labels[i] ? flatRuns(el, style, padTo(labels[i]!, labelW), k) : ' '.repeat(labelW)}</Text>
    return <Box width={drawnCells(style, labelW)} flexShrink={0}><Text bold color={t.tableHeader}>{labels[i] ? flatRuns(el, style, labels[i]!, k) : ''}</Text></Box>
  }
  const separator = (i: number): RenderElement => {
    if (!style.gridFace) return <Text key={`${key}.s${i}`} color={t.tableRule} dimColor={!t.tableRule}>{'─'.repeat(columns)}</Text>
    return (
      <Box key={`${key}.s${i}`} flexDirection="row" height={1} alignItems="center">
        <Box width={drawnCells(style, columns)} flexShrink={1} minWidth={0} height={HAIRLINE} backgroundColor={ruleInk(style)} />
      </Box>
    )
  }
  const pressable = (cell: TableCell, line: Inline[], c: number, i: number, k: string): RenderElement | null => {
    const text = <Text>{renderInline(el, style, line, `${k}.${c}.v${i}`)}</Text>
    const button = pressToCopy(el, style, cell, line, `${k}.${c}.v${i}`, `${k}.${c}`, text)
    return button === text ? null : button
  }
  const pairLine = (labels: Inline[][], values: Inline[][], cell: TableCell, c: number, i: number, k: string): RenderElement => {
    const line = values[i]
    const tipped = line ? pressInline(el, style, line, room, `${k}.${c}.v${i}`, tip) : null
    const button = style.copyCell && line && !tipped ? pressable(cell, line, c, i, k) : null
    return (
      <Box key={`${k}.${c}.${i}`} flexDirection="row">
        {label(labels, i, `${k}.${c}.h${i}`)}
        <Text>
          {' '}
          {button || !line ? '' : tipped ?? renderInline(el, style, line, `${k}.${c}.v${i}`)}
        </Text>
        {button}
      </Box>
    )
  }
  const record = (cells: TableCell[], i: number): RenderElement[] => {
    const k = `${key}.r${i}`
    return block.header.flatMap((h, c) => {
      const labels = wrapInline(headerRuns(h), labelW)
      const values = wrapInline(cells[c]!, room)
      return Array.from({ length: Math.max(1, Math.max(labels.length, values.length)) }, (_, l) => pairLine(labels, values, cells[c]!, c, l, k))
    })
  }
  const lines: RenderElement[] = block.rows.flatMap((r, i) => [
    ...record(r, i),
    ...(separators && i < block.rows.length - 1 ? [separator(i)] : []),
  ])
  return <Box key={key} flexDirection="column">{lines}</Box>
}

const clip = ({ Box }: ElementTable, w: number, drawn: RenderElement, key?: string) => (
  <Box key={key} flexDirection="column" minWidth={w}>
    <Box height={0} flexGrow={1} overflow="hidden">
      {drawn}
    </Box>
  </Box>
)

const HAIRLINE = 0.06
const WALL_WIDTH = 0.12

const ruleInk = (style: Style) => style.theme.tableRule ?? 'gray'

const thematicBreak = ({ Box, Text }: ElementTable, style: Style, columns: number, key: string) => {
  const length = Math.max(8, Math.min(columns, 80))
  if (!style.gridFace) return <Text key={key} color={style.theme.rule} dimColor={!style.theme.rule}>{'─'.repeat(length)}</Text>
  return (
    <Box key={key} flexDirection="row" height={1} alignItems="center">
      <Box width={length} flexShrink={1} minWidth={0} height={HAIRLINE} backgroundColor={style.theme.rule ?? 'gray'} />
    </Box>
  )
}

const percentShares = (widths: number[]): number[] => {
  const total = widths.reduce((sum, w) => sum + w, 0) || 1
  const exact = widths.map(w => (100 * w) / total)
  const shares = exact.map(Math.floor)
  const left = 100 - shares.reduce((sum, n) => sum + n, 0)
  exact.map((x, i) => ({ i, rest: x - shares[i]! })).sort((a, b) => b.rest - a.rest).slice(0, left).forEach(({ i }) => shares[i]!++)
  return shares
}

const drawnCells = (style: Style, n: number): number => (style.monoFace ? Math.ceil(n / DESKTOP_ROOM) + 1 : n)

const WORD_FLOOR_MAX = 24
const WORD_PIECE = 12

const tableColumn = (style: Style, w: number, share: number, word: number) =>
  style.gridFace ? { width: `${share}%`, flexShrink: 1, minWidth: drawnCells(style, Math.min(word, w, WORD_FLOOR_MAX)) } : { width: w, flexShrink: 0 }

const tableRuleRun = ({ Box, Text }: ElementTable, style: Style, w: number, share: number, word: number, char: string, heavy: boolean, key: string) => {
  if (!style.gridFace) return <Text key={key} color={style.theme.tableRule} dimColor={!heavy && !style.theme.tableRule}>{char.repeat(w)}</Text>
  return <Box key={key} {...tableColumn(style, w, share, word)} height={char === '━' ? 2 * HAIRLINE : HAIRLINE} backgroundColor={ruleInk(style)} />
}

const tableRoot = (style: Style, flip: boolean, laid: number) =>
  style.monoFace ? { width: laid, flexShrink: 1, minWidth: 0 }
  : flip ? { alignSelf: 'flex-end' as const }
  : style.gridFace ? { alignSelf: 'flex-start' as const } : {}

const laidWidth = (style: Style, widths: number[], columns: number, box: boolean, gap: number): number =>
  Math.min(Math.floor(columns / DESKTOP_ROOM), widths.reduce((sum, w) => sum + drawnCells(style, w), 0) + (box ? 3 : gap) * Math.max(0, widths.length - 1) + (box ? 3 : 0))

const laidLine = (style: Style) => (style.gridFace ? { flexWrap: 'nowrap' as const } : {})

const breakWord = (word: string): string =>
  longestWord(word) <= WORD_PIECE ? word : graphemes(word).map((g, i) => (i > 0 && i % WORD_PIECE === 0 ? SOFT_BREAK.text : '') + g).join('')

const breakLong = (nodes: Inline[]): Inline[] =>
  nodes.map(n => ('children' in n ? { ...n, children: breakLong(n.children) } : { ...n, text: n.text.replace(/\S+/g, breakWord) }))

const laidBreak = (style: Style, runs: Inline[], floor: number): Inline[] => {
  if (!style.gridFace) return runs
  const broken = floor > WORD_FLOOR_MAX ? breakLong(runs) : runs
  const text = inlineText(broken)
  return width(text) > Math.min(floor, WORD_FLOOR_MAX) && !/[\s\u200B]/.test(text) ? [...broken, SOFT_BREAK] : broken
}

const laidRuleSpace = (style: Style) => (style.gridFace ? { marginY: 1, ...laidLine(style) } : {})

const laidCell = (style: Style, box: boolean) => (style.gridFace ? { alignItems: 'flex-start' as const, ...(box ? { paddingY: 1 } : {}) } : {})

const laidEdge = ({ Box }: ElementTable, style: Style, key: string, double: boolean) => {
  const line = (k: string) => <Box key={k} height={HAIRLINE} flexShrink={0} backgroundColor={ruleInk(style)} />
  if (!double) return line(key)
  return <Box key={key} flexDirection="column" justifyContent="space-between" height={0.3} flexShrink={0}>{line(`${key}.a`)}{line(`${key}.b`)}</Box>
}

const isBlank = (ch: string | undefined) => ch === ' ' || ch === LTR_BLANK

const laidWall = ({ Box }: ElementTable, style: Style) => (key: string, text: string) => (
  <Box key={key} width={WALL_WIDTH} flexShrink={0} backgroundColor={ruleInk(style)} {...(isBlank(text[0]) ? { marginLeft: 1 } : {})} {...(isBlank(text[text.length - 1]) ? { marginRight: 1 } : {})} />
)

const drawsTextRows = (style: Style, rtl: boolean) => rtl && style.shape === 'inverse' && !style.gridFace

const tableEdges = (style: Style, block: Extract<Block, { kind: 'table' }>, rtl: boolean, mirror: boolean) => {
  const held = !rtl && mirrored(style) && tableCells(block).some(containsRtl)
  return {
    opening: mirror ? ROW_MARK_TEXT : held ? LTR_BLANK : '',
    wall: (text: string) => (mirror ? text.replace('│', WALL) : held ? text.replace(/ $/, LTR_BLANK) : text),
    held,
    marked: !mirror && !held,
  }
}

const heavyBetween = (style: Style, buckets: (Bucket | undefined)[], group: Group | undefined, groupOption: GroupTable, i: number): boolean =>
  statusHeavy(style.statusMatrix, buckets, i) || groupHeavy(groupOption, group, i)

const treeRuns = (tree: Tree | undefined, style: Style, group: Group | undefined): { option: GroupTable; runs: Group | undefined } => ({
  option: tree ? (style.treeTable === 'full' ? 'full' : 'merge') : style.groupTable,
  runs: tree ? { column: 0, starts: tree.starts[0]!, sizes: tree.sizes[0]! } : group,
})

const squeeze = (text: string) => text.replace(/\s+/g, ' ').trim()

export const selectionInCell = (selection: string, cell: string): string | undefined => {
  const whole = squeeze(cell)
  const longest = (line: string) => [line, ...line.split(/│|\s{2,}/)].map(squeeze).filter(piece => piece && whole.includes(piece)).sort((a, b) => b.length - a.length).slice(0, 1)
  const [first, ...rest] = selection.split('\n').flatMap(longest)
  return rest.reduce<string | undefined>((joined, piece) => joined && [`${joined} ${piece}`, joined + piece].find(text => whole.includes(text)), first)
}

const linksIn = (nodes: Inline[]): boolean => nodes.some(n => ('href' in n && n.href !== undefined) || ('children' in n && linksIn(n.children)))

const withoutMarks = (nodes: Inline[]): string => nodes.map(n => (n.kind === 'footnote' ? '' : 'children' in n ? withoutMarks(n.children) : n.text)).join('')

const pressToCopy = (el: ElementTable, style: Style, cell: Inline[], line: Inline[], key: string, cellKey: string, text: RenderElement): RenderElement => {
  const copyCell = style.copyCell
  if (!copyCell || linksIn(cell) || !inlineText(line).trim()) return text
  const value = withoutMarks(cell).trim()
  if (!value) return text
  const { Button } = el
  const within = style.within ?? ''
  return <Button key={`${within}${key}.cell`} plain label={inlineText(line).trim()} hover={{ scope: `cell:${style.noteKey ?? ''}:${within}${cellKey}`, inverse: true }} onPress={press => copyCell(value, press.surface)}>{text}</Button>
}

const renderTable = (el: ElementTable, style: Style, block: Extract<Block, { kind: 'table' }>, columns: number, key: string, rtl: boolean, tip?: Tip) => {
  const { Box, Text } = el
  const t = style.theme
  const shape = tableShape(block, style)
  const base = shape.base
  const tree = shape.tree
  const heat = shape.heat
  const group = groupOf(base, tree ? 'off' : style.groupTable, style.statusMatrix === 'group')
  const { option: groupOption, runs } = treeRuns(tree, style, group)
  if (tablePlan(base, style, columns, textsOf(style, base)).stack) return stackedTable(el, style, base, columns, key, tip)
  const drawn = group ? { ...shape.block, rows: groupRows(shape.block, group, style.groupTable) } : shape.block
  const texts = textsOf(style, drawn)
  const plan = tablePlan(drawn, style, columns, texts)
  if (plan.stack) return stackedTable(el, style, base, columns, key, tip)
  const shown = cellText(style)
  const status = statusOf(base, style.statusMatrix, false)
  const layout = statusRows(drawn, status, style.statusMatrix)
  const { natural, words, widths, box, gap } = plan
  const test = testReport(el, t, base, style.testMatrix, `${key}.t`)
  const foot = test ? undefined : statusFooter(el, t, status, style.statusMatrix, `${key}.f`)
  const bench = benchOf(base, style.benchTable)
  const spark = benchSpark(el, t, base, bench, style.benchTable, `${key}.s`)
  const schema = schemaOf(base, style.schemaTable)
  const api = apiOf(base, style.apiTable)
  const compare = compareOf(base, style.compareTable)
  const kv = kvOf(base, style.kvTable)
  const rowAt = compare || kv || group || tree || heat ? new Map(drawn.rows.map((cells, r) => [cells, r])) : undefined
  const look = (at: number | undefined) => (c: number, cell: TableCell, plain: { color?: string } = {}) => treeLook(t, tree, at, c, groupLook(t, group, at, c, statusLook(t, status, c, cell, benchLook(t, bench, c, cell, schemaLook(t, schema, c, cell, compareLook(t, compare, at, c, cell, apiLook(t, api, c, cell, kvLook(t, kv, at, c, cell, heatLook(t, heat, at, c, plain)))))))))
  const shares = percentShares(widths)
  const laid = laidWidth(style, widths, columns, box, gap)
  const order = natural.map((_, c) => c)
  const mirror = rtl && mirrored(style)
  const flip = rtl && !mirror
  const { opening, wall, held, marked } = tableEdges(style, base, rtl, mirror)
  if (flip) order.reverse()
  const lead = (k: string) => (opening ? <Text key={`${k}.m`} color={t.rule}>{opening}</Text> : null)
  const columnGap = held ? 0 : gap
  const spacer = (k: string) => (held ? <Text key={k}>{LTR_BLANK + ' '.repeat(gap - 1)}</Text> : null)
  const ruleChar = style.tableStyle === 'grid' ? '━' : '─'
  const justify = (c: number) =>
    base.align[c] === 'right' ? 'flex-end' : base.align[c] === 'center' ? 'center' : 'flex-start'
  const cellSide = (c: number, isRight: boolean) => (isRight && base.align[c] !== 'center' ? 'flex-end' : justify(c))

  const rule = (k: string, heavy: boolean) => (
    <Box key={k} flexDirection="row" columnGap={columnGap} {...laidRuleSpace(style)}>
      {lead(k)}
      {order.map((c, i) => [
        i > 0 && spacer(`${k}.${c}g`),
        tableRuleRun(el, style, widths[c]!, shares[c]!, words[c]!, heavy ? ruleChar : '─', heavy, `${k}.${c}`),
      ])}
    </Box>
  )

  const bar = (k: string, text: string, lines = 1) => (
    <Text key={k} color={t.tableRule} dimColor={!t.tableRule}>{Array.from({ length: lines }, () => text).join('\n')}</Text>
  )
  const clipped = (lines: number) => (k: string, text: string) => clip(el, width(text), bar(`${k}.b`, text, lines), k)
  const edge = (k: string, [left, fill, mid, right]: string) =>
    style.gridFace ? laidEdge(el, style, k, fill === '═') : bar(k, (mirror ? WALL : left) + order.map(c => fill!.repeat(widths[c]! + 2)).join(mid) + (mirror ? WALL : right))

  const terminalRow = (cells: Inline[][], k: string, isHeader: boolean) => {
    const parts: Inline[] = box ? [{ kind: 'dim', text: '│ ' }] : []
    order.forEach((c, i) => {
      if (i > 0) parts.push(box ? { kind: 'dim', text: ' │ ' } : { kind: 'text', text: ' '.repeat(gap) })
      const cell = flowOf({ ...style, shape: 'visual' }, cells[c]!, Infinity)
      const content = cell ? cell.lines[0]! : cells[c]!
      const pad = Math.max(0, widths[c]! - width(inlineText(content)))
      const side = cellSide(c, true)
      const before = side === 'flex-end' ? pad : side === 'center' ? Math.floor(pad / 2) : 0
      parts.push({ kind: 'text', text: ' '.repeat(before) }, ...(isHeader ? [{ kind: 'strong' as const, children: content }] : content), { kind: 'text', text: ' '.repeat(pad - before) })
    })
    if (box) parts.push({ kind: 'dim', text: ' │' })
    return <Text key={k}>{renderInline(el, style, terminalLine(parts), k)}</Text>
  }

  const sourceRow = (at: number | undefined, whole: Inline[][]) => (at === undefined ? whole : base.rows[at]!)

  const row = (cells: Inline[][], k: string, isHeader: boolean, border: (k: string, text: string) => RenderElement = bar, at?: number, whole = cells, cellKey = k) => drawsTextRows(style, rtl) ? terminalRow(cells, k, isHeader) : (
    <Box key={k} flexDirection="row" columnGap={columnGap} alignItems="stretch" {...laidLine(style)}>
      {!box && lead(k)}
      {box && border(`${k}.l`, wall('│ '))}
      {order.map((c, i) => {
        const w = widths[c]!
        const cell = cellFlow(style, cells[c]!, whole[c]!, held, marked)
        const content = cell ? cell.lines[0]! : cells[c]!
        const side = mirror ? (base.align[c] === 'center' ? 'center' : 'flex-start') : cellSide(c, rtl || cell?.base === 'R')
        const runs = laidBreak(style, isHeader ? headerRuns(content) : content, words[c]!)
        const face = isHeader ? { bold: true, color: t.tableHeader } : look(at)(c, cells[c]!, own({ color: t.tableText }))
        const numberFace = numberPaint(face, isHeader, t)
        const cellBox = (
          <Box key={`${k}.${c}`} {...tableColumn(style, w, shares[c]!, words[c]!)} {...laidCell(style, box)} justifyContent={side}>
            {pressInline(el, style, runs, w, `${k}.${c}.p`, tip, face, { justifyContent: side })
              ?? (isHeader
                ? <Text bold color={t.tableHeader}>{style.gridFace || runs.some(n => n.kind !== 'text') ? renderInline(el, style, runs, `${k}.${c}`) : inlineText(runs)}</Text>
                : mirror && inlineText(content).trim() === '' ? <Text>{' '.repeat(w)}</Text>
                : pressToCopy(el, style, sourceRow(at, whole)[c]!, runs, `${k}.${c}`, `${cellKey}.${c}`, <Text {...face}>{renderInline(el, style, runs, `${k}.${c}`, numberFace)}</Text>))}
          </Box>
        )
        return [i > 0 && (box ? border(`${k}.${c}s`, wall(' │ ')) : spacer(`${k}.${c}g`)), cellBox]
      })}
      {box && border(`${k}.r`, wall(' │'))}
    </Box>
  )

  const wrappedRow = (cells: Inline[][], k: string, isHeader: boolean, at?: number) => {
    if (style.gridFace) return [row(cells, k, isHeader, laidWall(el, style), at)]
    if (cells.some(hasLink)) return [row(cells, k, isHeader, clipped(Math.max(1, ...widths.map((w, c) => mostLines(shown(cells[c]!), w)))), at)]
    const wrapped = widths.map((w, c) => {
      const content = cells[c]!
      if (natural[c]! <= w && !inlineText(content).includes('\n')) return [content]
      return wrapInline(isHeader ? headerRuns(content) : content, w)
    })
    return Array.from({ length: Math.max(...wrapped.map(l => l.length)) }, (_, i) =>
      row(wrapped.map(l => l[i] ?? []), `${k}.${i}`, isHeader, undefined, at, cells, k))
  }

  if (box) {
    const lines: RenderElement[] = [edge(`${key}.t`, '┌─┬┐'), ...wrappedRow(drawn.header, `${key}.h`, true), edge(`${key}.hr`, '╞═╪╡')]
    layout.rows.forEach((r, i) => {
      if (i > 0) lines.push(edge(`${key}.r${i}r`, groupEdge(groupOption, runs, i, statusEdge(style.statusMatrix, layout.buckets, i - 1, '├─┼┤', '╞═╪╡'), '╞═╪╡')))
      lines.push(...wrappedRow(r, `${key}.r${i}`, false, rowAt?.get(r)))
    })
    lines.push(edge(`${key}.b`, '└─┴┘'))
    return <Box key={key} flexDirection="column" {...tableRoot(style, flip, laid)}>{lines}{foot}{test}{spark}</Box>
  }

  const body: RenderElement[] = [row(drawn.header, `${key}.h`, true), rule(`${key}.hr`, true)]
  layout.rows.forEach((r, i) => {
    body.push(row(r, `${key}.r${i}`, false, undefined, rowAt?.get(r)))
    if (style.tableStyle !== 'minimal' && i < layout.rows.length - 1) body.push(rule(`${key}.r${i}r`, heavyBetween(style, layout.buckets, runs, groupOption, i)))
  })
  return <Box key={key} flexDirection="column" {...tableRoot(style, flip, laid)}>{body}{foot}{test}{spark}</Box>
}

const renderHeading = (el: ElementTable, style: Style, block: Extract<Block, { kind: 'heading' }>, key: string) => {
  const rtl = flowOf(style, block.inline, Infinity)
  if (!rtl) return drawHeading(el, style, block, block.inline, key)
  if (rtl.base === 'R' && mirrored(style) && style.headingStyle === 'banner' && block.level <= 2) return mirroredBanner(el, style, block.level, rtl.lines[0]!, key)
  const heading = drawHeading(el, style, block, rtl.lines[0]!, key)
  return rtl.base === 'R' && !mirrored(style) ? <el.Box key={key} alignSelf="flex-end">{heading}</el.Box> : heading
}

const mirroredBanner = (el: ElementTable, style: Style, level: number, inline: Inline[], key: string) => {
  const { Box, Text } = el
  const color = style.theme.heading
  const text = <Text key={`${key}.h`} bold underline={level === 2} color={color}>{level === 1 ? `${WALL} ` : ''}{renderInline(el, style, inline, key)}{level === 1 ? ` ${WALL}` : ''}</Text>
  if (level === 2) return text
  const edge = (k: string) => <Text key={k} color={color}>{WALL + '━'.repeat(width(inlineText(inline)) + 2) + WALL}</Text>
  return <Box key={key} flexDirection="column">{edge(`${key}.t`)}{text}{edge(`${key}.b`)}</Box>
}

const bannerRule = ({ Box, Text }: ElementTable, style: Style, color: string | undefined, label: string) =>
  style.gridFace ? (
    <Box flexDirection="row" height={0.5} alignItems="center">
      <Box width={0} flexGrow={1} height={2 * HAIRLINE} backgroundColor={color ?? 'gray'} />
    </Box>
  ) : <Text color={color}>{'━'.repeat(width(label))}</Text>

const drawHeading = (el: ElementTable, style: Style, block: Extract<Block, { kind: 'heading' }>, inline: Inline[], key: string) => {
  const { Box, Text } = el
  const t = style.theme
  const color = block.level <= 2 ? t.heading : t.accent ?? t.heading
  const label = inlineText(inline)
  switch (style.headingStyle) {
    case 'uppercase':
      return <Text key={key} bold color={color}>{flatRuns(el, style, block.level === 1 ? headerRuns(inline).map(n => ('text' in n ? { ...n, text: n.text.toUpperCase() } : n)) : inline, key)}</Text>
    case 'underline':
      return <Text key={key} bold underline={block.level <= 2} color={color}>{flatRuns(el, style, inline, key)}</Text>
    case 'banner':
      if (block.level === 1) return <Box key={key} alignSelf="flex-start" borderStyle="bold" borderColor={color} paddingX={1}><Text bold color={color}>{renderInline(el, style, inline, key)}</Text></Box>
      return block.level === 2
        ? <Box key={key} flexDirection="column" alignSelf="flex-start"><Text bold color={color}>{renderInline(el, style, inline, key)}</Text>{bannerRule(el, style, color, label)}</Box>
        : <Text key={key} bold color={block.level === 3 ? color : t.strong}>{renderInline(el, style, inline, key)}</Text>
    default:
      return <Text key={key} bold color={color}>{renderInline(el, style, inline, key)}</Text>
  }
}

const ALERT_COLOR = { note: 'blue', tip: 'green', important: 'magenta', warning: 'yellow', caution: 'red' } as const

const ALERT_TOKEN = { note: 'alertNote', tip: 'alertTip', important: 'alertImportant', warning: 'alertWarning', caution: 'alertCaution' } as const

const prose = (style: Style) => (style.inside === 'quote' ? { italic: true, color: style.theme.quote } : style.ink ? { color: style.ink } : {})

const bulletOf = (style: Style, item: { marker: string; depth: number }): string => {
  if (/\d/.test(item.marker)) return item.marker
  if (style.listMarker === 'dash') return '-'
  return item.depth ? '◦' : '•'
}

const RULE_RUN = /^([^─━═\n]*)([─━═]{8,})$/u

type RuleRun = { label: string; run: string; isCode: boolean }

const ruleOf = (node: Inline): RuleRun | undefined => {
  if ((node.kind !== 'code' && node.kind !== 'text') || ('href' in node && node.href !== undefined)) return undefined
  const m = RULE_RUN.exec(node.text)
  return m && (node.kind === 'code' || !m[1]) ? { label: m[1]!, run: m[2]!, isCode: node.kind === 'code' } : undefined
}

const trimLine = (nodes: Inline[]): Inline[] => {
  const text = inlineText(nodes)
  return sliceInline(nodes, text.length - text.trimStart().length, text.trimEnd().length)
}

const laidRule = ({ Box, Text }: ElementTable, style: Style, rule: RuleRun, key: string) => {
  const color = rule.isCode ? style.theme.inlineCode : prose(style).color ?? style.theme.rule
  const label = rule.label.trimEnd()
  return (
    <Box key={key} flexDirection="row" height={1} alignItems="center" columnGap={label === rule.label ? 0 : 1}>
      {label ? <Box flexShrink={0}><Text color={color}>{label}</Text></Box> : null}
      <Box width={drawnCells(style, width(rule.run))} flexShrink={1} minWidth={0} height={rule.run[0] === '─' ? HAIRLINE : 2 * HAIRLINE} backgroundColor={color ?? 'gray'} />
    </Box>
  )
}

const ruledParagraph = (el: ElementTable, style: Style, inline: Inline[], columns: number, key: string, tip?: Tip): RenderElement | undefined => {
  const rules = style.gridFace ? inline.map(ruleOf) : []
  if (!rules.some(Boolean)) return undefined
  const rows: RenderElement[] = []
  const look = { ...(style.narration ? { bold: true } : {}), ...prose(style) }
  const prosed = (from: number, to: number) => {
    const line = trimLine(inline.slice(from, to))
    const k = `${key}.l${from}`
    if (line.length) rows.push(pressInline(el, style, line, columns, k, tip, look) ?? <el.Text key={k} {...look}>{renderInline(el, style, line, k)}</el.Text>)
  }
  let from = 0
  rules.forEach((rule, i) => {
    if (!rule) return
    prosed(from, i)
    rows.push(laidRule(el, style, rule, `${key}.r${i}`))
    from = i + 1
  })
  prosed(from, inline.length)
  return <el.Box key={key} flexDirection="column">{rows}</el.Box>
}

const renderParagraph = (el: ElementTable, style: Style, block: Extract<Block, { kind: 'paragraph' }>, columns: number, key: string, tip?: Tip) => {
  const { Box, Text } = el
  const rtl = flowOf(style, block.inline, columns)
  if (rtl?.base === 'R') return <Box key={key} flexDirection="column" {...(mirrored(style) ? {} : { alignItems: 'flex-end' as const })}>{renderFlow(el, style, rtl.lines, key, prose(style), tip, columns)}</Box>
  const inline = rtl ? rtl.lines[0]! : block.inline
  const look = { ...(style.narration ? { bold: true } : {}), ...prose(style) }
  return ruledParagraph(el, style, inline, columns, key, tip) ?? pressInline(el, style, inline, columns, key, tip, look) ?? cjkFlow(el, style, inline, columns, key, look) ?? renderProse(el, style, inline, key, look, (ns, k) => renderInline(el, style, ns, k)) ?? <Text key={key} bold={style.narration} {...prose(style)}>{renderInline(el, style, inline, key)}</Text>
}

const leadInline = (blocks: Block[]): Inline[] => {
  const first = blocks[0]
  if (first?.kind === 'paragraph' || first?.kind === 'heading') return first.inline
  if (first?.kind === 'list') return first.items[0]?.inline ?? []
  return first?.kind === 'quote' || first?.kind === 'alert' ? leadInline(first.blocks) : []
}

const renderNested = (el: ElementTable, style: Style, blocks: Block[], columns: number, key: string, copy?: CopyButton, fold?: Fold, tip?: Tip) =>
  renderBlocks(el, { ...style, within: `${style.within ?? ''}${key}.` }, blocks, columns, drawMath(el, style, blocks), copy && ((text, id, label, html) => copy(text, `${key}.${id}`, label, html)), fold && ((id, hidden, k) => fold(id, hidden, `${key}.${k}`)), tip)

const quoteBar = (el: ElementTable, text: string, color: string | undefined, lines: number) =>
  lines <= 1 ? <el.Text color={color}>{text}</el.Text> : clip(el, width(text), <el.Text color={color}>{Array.from({ length: lines }, () => text).join('\n')}</el.Text>)

const renderQuote = (el: ElementTable, style: Style, block: Extract<Block, { kind: 'quote' }>, columns: number, key: string, copy?: CopyButton, fold?: Fold, tip?: Tip) => {
  const { Box } = el
  const t = style.theme
  const inner = columns - 2
  const lines = heightOf(block.blocks, inner, style)
  const body = <Box flexDirection="column" rowGap={1}>{renderNested(el, { ...style, inside: 'quote' }, block.blocks, inner, key, copy, fold, tip)}</Box>
  if (!mirrored(style) && flowOf(style, leadInline(block.blocks), inner)?.base === 'R') {
    return (
      <Box key={key} flexDirection="row" justifyContent="flex-end" alignItems="stretch">
        {body}
        {quoteBar(el, ' │', t.accent, lines)}
      </Box>
    )
  }
  return (
    <Box key={key} flexDirection="row" alignItems="stretch">
      {quoteBar(el, mirrored(style) ? ROW_MARK_TEXT : '│ ', t.accent, lines)}
      {body}
    </Box>
  )
}

const renderAlert = (el: ElementTable, style: Style, block: Extract<Block, { kind: 'alert' }>, columns: number, key: string, copy?: CopyButton, fold?: Fold, tip?: Tip) => {
  const { Box, Text } = el
  const color = style.theme[ALERT_TOKEN[block.level]] ?? (style.background ? ALERT_COLOR[block.level] : undefined)
  const inner = columns - 4
  const hebrew = flowOf(style, leadInline(block.blocks), inner)?.base === 'R'
  const label = block.level[0]!.toUpperCase() + block.level.slice(1)
  const body = block.blocks.length ? <Box flexDirection="column" rowGap={1}>{renderNested(el, { ...style, inside: 'alert' }, block.blocks, inner, key, copy, fold, tip)}</Box> : null
  if (hebrew && mirrored(style)) {
    const lines = 1 + (block.blocks.length ? 1 + heightOf(block.blocks, inner, style) : 0)
    const edge = (k: string) => <Text key={k} color={color}>{WALL + '─'.repeat(inner + 2) + WALL}</Text>
    return (
      <Box key={key} flexDirection="column" alignSelf="flex-start">
        {edge(`${key}.t`)}
        <Box flexDirection="row" alignItems="stretch">
          {quoteBar(el, ROW_MARK_TEXT, color, lines)}
          <Box flexDirection="column" width={inner}>
            <Text bold color={color}>{label}</Text>
            {body}
          </Box>
          {quoteBar(el, ` ${WALL}`, color, lines)}
        </Box>
        {edge(`${key}.b`)}
      </Box>
    )
  }
  return (
    <Box key={key} flexDirection="column" alignSelf={hebrew ? 'flex-end' : 'flex-start'} {...(hebrew ? { alignItems: 'flex-end' as const } : {})} borderStyle="round" borderColor={color} paddingX={1}>
      <Text bold color={color}>{label}</Text>
      {body}
    </Box>
  )
}

const listSide = (style: Style, block: Extract<Block, { kind: 'list' }>): 'R' | 'L' | undefined => {
  if (!style.reorder || !block.items.some(item => containsRtl(item.inline))) return undefined
  return mostlyRtl(style, block.items.map(item => item.inline)) ? 'R' : 'L'
}

const laidRow = (style: Style) => (style.gridFace ? { alignItems: 'flex-start' as const, ...laidLine(style) } : {})

const laidMarker = ({ Box }: ElementTable, style: Style, marker: RenderElement) => (style.gridFace ? <Box flexShrink={0}>{marker}</Box> : marker)

const leftItem = (el: ElementTable, style: Style, depth: number, lead: string, color: string | undefined, inline: Inline[], room: number, k: string, look: TextLook, tip?: Tip) => {
  const { Box, Text } = el
  return (
    <Box key={k} flexDirection="row" paddingLeft={depth * 2} {...laidRow(style)}>
      {laidMarker(el, style, <Text color={color}>{lead}</Text>)}
      {pressInline(el, style, inline, room, `${k}.i`, tip, look) ?? cjkFlow(el, style, inline, room, `${k}.i`, look) ?? renderProse(el, style, inline, `${k}.i`, look, (ns, nk) => renderInline(el, style, ns, nk)) ?? <Text {...look}>{renderInline(el, style, inline, k)}</Text>}
    </Box>
  )
}

const leadSide = (style: Style, block: Block, room: number) => (block.kind === 'list' ? listSide(style, block) : flowOf(style, leadInline([block]), room)?.base)

const heldItem = (el: ElementTable, style: Style, item: Extract<Block, { kind: 'list' }>['items'][number], glyph: string, color: string | undefined, room: number, k: string, look: TextLook, tip?: Tip) => {
  const { Box, Text } = el
  const lines = mirrored(style) ? flowOf(style, item.inline, room - 1, false)!.lines.map(line => [{ kind: 'text' as const, text: LTR_BLANK }, ...line]) : flowOf(style, item.inline, room)!.lines
  return (
    <Box key={k} flexDirection="row" paddingLeft={item.depth * 2} {...laidRow(style)}>
      {laidMarker(el, style, <Text color={color}>{mirrored(style) ? glyph : `${glyph} `}</Text>)}
      <Box flexDirection="column">{renderFlow(el, style, lines, k, look, tip, room)}</Box>
    </Box>
  )
}

const listRow = (el: ElementTable, style: Style, item: Extract<Block, { kind: 'list' }>['items'][number], glyph: string, glyphColor: string | undefined, side: 'R' | 'L' | undefined, room: number, k: string, look: TextLook, tip?: Tip) => {
  const { Box, Text } = el
  const rtl = flowOf(style, item.inline, room)
  const right = side ? side === 'R' : rtl?.base === 'R'
  const lines = rtl?.lines ?? [mirrored(style) ? [ROW_MARK, ...item.inline] : item.inline]
  const drawn = () => (rtl ? null : pressInline(el, style, lines[0]!, room, `${k}.i`, tip, look, mirrored(style) ? {} : { justifyContent: 'flex-end' })) ?? renderFlow(el, style, lines, k, look, tip, room)
  return right && mirrored(style) ? (
    <Box key={k} flexDirection="row" {...laidRow(style)}>
      {laidMarker(el, style, <Text color={glyphColor}>{`${' '.repeat(item.depth * 2)}${glyph} `}</Text>)}
      <Box flexDirection="column">{drawn()}</Box>
    </Box>
  ) : right ? (
    <Box key={k} flexDirection="row" justifyContent="flex-end" paddingRight={item.depth * 2} {...laidRow(style)}>
      <Box flexDirection="column" alignItems="flex-end">{drawn()}</Box>
      {laidMarker(el, style, <Text color={glyphColor}>{` ${listMarker(glyph, style.shape)}`}</Text>)}
    </Box>
  ) : rtl?.base === 'R' ? (
    heldItem(el, style, item, glyph, glyphColor, room, k, look, tip)
  ) : (
    leftItem(el, style, item.depth, `${glyph} `, glyphColor, rtl ? rtl.lines[0]! : item.inline, room, k, look, tip)
  )
}

const TASK_GLYPHS = { checks: ['[ ]', '[✓]'], ticks: ['○', '✓'], box: ['□', '✓'], progress: ['○', '✓'] } as const

const renderList = (el: ElementTable, style: Style, block: Extract<Block, { kind: 'list' }>, columns: number, key: string, copy?: CopyButton, fold?: Fold, tip?: Tip) => {
  const { Box, Text } = el
  const t = style.theme
  const tasks = block.items.filter(item => item.task !== undefined)
  const done = tasks.filter(item => item.task).length
  const filled = tasks.length ? Math.round((done / tasks.length) * 20) : 0
  const strike = style.taskStyle === 'checks' || style.taskStyle === 'box'
  const tick = style.taskStyle === 'ticks' || style.taskStyle === 'progress'
  const side = listSide(style, block)
  return (
    <Box key={key} flexDirection="column">
      {style.taskStyle === 'progress' && tasks.length > 0 && (
        <Text>
          <Text color={t.accent}>{'━'.repeat(filled)}</Text>
          <Text color={t.bullet} dimColor>{'─'.repeat(20 - filled)}</Text>
          <Text color={t.bullet}>{` ${done}/${tasks.length} done`}</Text>
        </Text>
      )}
      {block.items.map((full, i) => {
        const item = { ...full, depth: Math.min(full.depth, Math.floor(columns / 4)) }
        const k = `${key}.${i}`
        const glyph = item.task !== undefined ? TASK_GLYPHS[style.taskStyle][item.task ? 1 : 0] : bulletOf(style, item)
        const glyphColor = item.task && tick ? t.accent : t.bullet
        const pad = item.depth * 2 + glyph.length + 1
        const look = { ...(item.task === true ? { dimColor: true, strikethrough: strike } : {}), ...prose(style) }
        const row = listRow(el, style, item, glyph, glyphColor, side, columns - pad, k, look, tip)
        if (!item.blocks) return row
        return (
          <Box key={k} flexDirection="column">
            {row}
            <Box flexDirection="column" paddingLeft={pad}>{renderNested(el, style, item.blocks, columns - pad, k, copy, fold, tip)}</Box>
          </Box>
        )
      })}
    </Box>
  )
}

export type CopyButton = (text: string | (() => string), key: string, label?: string, rich?: (() => string) | 'png' | 'open', hues?: () => Hues) => RenderElement | null
export type Hues = Ink[][]
export type Drawn = Map<number, { element?: RenderElement; art?: string; hues?: () => Hues; note?: string; open?: () => string; scales?: boolean; fills?: boolean }>
export type FoldLook = { label?: string; face?: (folded: boolean) => RenderElement }
export type Fold = (id: string, hidden: number, key: string, look?: FoldLook) => { folded: boolean; element: RenderElement; faced: boolean; around?: (rows: RenderElement, hover: TextHoverProps) => RenderElement } | null
export type Tip = (note: number) => (() => void) | undefined

export const instanceKey = (id: string): string => {
  let hash = 5381
  for (let i = 0; i < id.length; i++) hash = (hash * 33 + id.charCodeAt(i)) | 0
  return (hash >>> 0).toString(36)
}

export const noteTip = (blocks: Block[], toast: (text: string) => void): Tip | undefined => {
  const notes = blocks.find(block => block.kind === 'notes')
  if (notes?.kind !== 'notes') return undefined
  const text = new Map(notes.notes.map(note => [note.note, `${note.mark} ${inlineText(note.inline)}`]))
  return note => {
    const line = text.get(note)
    return line === undefined ? undefined : () => toast(line)
  }
}

const NUMBER_AT = 10
const NUMBER_MAX = 400
const FOLD_AT = 30
const FOLD_SHOW = 20

const codeRest = ({ Text }: ElementTable, total: number, shown: number, key: string): RenderElement[] => (shown === DIFF_MAX && total > shown ? [<Text key={`${key}.rest`} dimColor>{`… +${total - shown} lines`}</Text>] : [])

const codeId = (lines: string[]): string => {
  let hash = 5381
  for (const line of lines) {
    for (let i = 0; i < line.length; i++) hash = (hash * 33 + line.charCodeAt(i)) | 0
    hash = (hash * 33 + 10) | 0
  }
  return `${lines.length}:${(hash >>> 0).toString(36)}`
}

const unquoted = (block: Extract<Block, { kind: 'quote' | 'alert' }>): string[] => {
  const lines = block.raw.split('\n').map(line => line.replace(/^\s*>\s?/, ''))
  return block.kind === 'alert' ? lines.filter((line, i) => i > 0 || !/^\s*\[![A-Za-z]+\]\s*$/.test(line)) : lines
}

const copySource = (style: Style, block: Block): string | undefined =>
  block.kind === 'code' ? block.lines.join('\n')
  : block.kind === 'table' ? block.raw
  : style.inside || !style.textCopyButtons ? undefined
  : block.kind === 'list' ? block.raw
  : block.kind === 'quote' || block.kind === 'alert' ? unquoted(block).join('\n')
  : undefined

const sectionOf = (blocks: Block[], b: number): Block[] => {
  const head = blocks[b]
  if (head?.kind !== 'heading') return []
  const end = blocks.findIndex((block, i) => i > b && block.kind === 'heading' && block.level <= head.level)
  return blocks.slice(b + 1, end < 0 ? undefined : end).filter(block => block.kind !== 'notes')
}

const sectionSource = (style: Style, blocks: Block[], b: number): string | undefined => {
  if (!style.sectionCopyButtons || style.inside) return undefined
  const section = sectionOf(blocks, b)
  if (!section.length || (section.length === 1 && copySource(style, section[0]!) !== undefined)) return undefined
  return section.map(block => block.raw).join('\n\n')
}

const blockSource = (style: Style, blocks: Block[], b: number): string | undefined => copySource(style, blocks[b]!) ?? sectionSource(style, blocks, b)

export const drawMath = (el: ElementTable, style: Style, blocks: Block[], drawn: Drawn = new Map()): Drawn => {
  for (const [i, block] of blocks.entries()) {
    const tex = drawn.has(i) ? null : mathOf(block)
    const text = tex === null || !texParses(tex) ? null : texText(tex)
    if (!text || text.includes('\\')) continue
    const look = { italic: true, color: style.theme.emphasis }
    const rtl = flowOf(style, [{ kind: 'text', text }], Infinity)
    drawn.set(i, { element: <el.Box key={`b${i}`} paddingLeft={2}>{rtl ? renderFlow(el, style, rtl.lines, `b${i}.m`, look) : <el.Text {...look}>{text}</el.Text>}</el.Box> })
  }
  return drawn
}

const opensWithCopy = (block: Block): boolean =>
  block.kind === 'quote' && (block.blocks[0]?.kind === 'code' || block.blocks[0]?.kind === 'table' || (block.blocks[0] !== undefined && opensWithCopy(block.blocks[0])))

const holdsOnlyEmptyCode = (block: Block): boolean =>
  block.kind === 'quote' && block.blocks.length === 1 && ((block.blocks[0]!.kind === 'code' && block.blocks[0]!.lines.length === 0) || holdsOnlyEmptyCode(block.blocks[0]!))

export const MARK = 2

export const markerRoom = (style: Style): number => (style.copyButtons && style.copyButtonStyle === 'hover' ? MARK : 0)

const codeLabel = (block: Extract<Block, { kind: 'code' }>): string => `── ${block.lang || 'code'}`

type Float = { needs: number; marker: RenderElement }

const buttonText = (button: RenderElement | null | undefined): string | undefined =>
  button?.type === 'Button' ? `[ ${button.props.label} ]` : button?.type === 'Text' ? (button.children ?? []).filter((c): c is string => typeof c === 'string').join('') : undefined

const keyOf = (button: RenderElement): string => String(('props' in button ? (button.props as { key?: unknown } | undefined)?.key : undefined) ?? '')

const shrinksToFit = (element: RenderElement): boolean =>
  element.type === 'Box' && typeof element.props?.width === 'number' && element.props.flexShrink === 1 && element.props.minWidth === 0

const lane = ({ Box }: ElementTable, key: string, held: RenderElement, end: boolean) => (
  <Box key={key} flexDirection="row" flexShrink={1} minWidth={0} {...(end ? { justifyContent: 'flex-end' as const } : {})}>{held}</Box>
)

const bareFigure = (el: ElementTable, style: Style, key: string, element: RenderElement, rtlTable: boolean): RenderElement =>
  shrinksToFit(element) ? lane(el, key, element, rtlTable && !mirrored(style)) : element

const copyAbove = (el: ElementTable, style: Style, b: number, element: RenderElement, button: RenderElement, side: { mirror: boolean; wide: boolean; rtlTable: boolean }): RenderElement => {
  const { Box } = el
  if (shrinksToFit(element)) {
    return lane(el, `c${b}`, (
      <Box flexDirection="column" flexShrink={1} minWidth={0}>
        <Box flexDirection="row" justifyContent="flex-end">{button}</Box>
        {lane(el, `t${b}`, element, false)}
      </Box>
    ), side.rtlTable && !mirrored(style))
  }
  return (
    <Box key={`c${b}`} flexDirection="column" {...(side.mirror ? { width: '100%' } : side.wide ? {} : { alignSelf: 'flex-start' as const })}>
      <Box justifyContent="flex-end">{button}</Box>
      {element}
    </Box>
  )
}

const standsBeside = (block: Block | undefined, drawn: ReturnType<Drawn['get']>): boolean => block?.kind === 'table' || (drawn?.art !== undefined && !drawn.fills)

const takesRow = (block: Block, drawn: ReturnType<Drawn['get']>, rtl: boolean, rtlTable: boolean): boolean => !!drawn?.fills || (rtl && (block.kind === 'list' || rtlTable))

const markedRow = (el: ElementTable, key: string, element: RenderElement, float: Float, start: boolean, fills = false) => {
  const { Box } = el
  const fits = shrinksToFit(element)
  const row = (
    <Box flexDirection="row" columnGap={1} minWidth={float.needs} justifyContent="space-between" {...(fits ? { flexShrink: 1 } : {})}>
      {start ? float.marker : null}
      {element}
      {start ? null : float.marker}
    </Box>
  )
  if (fits) return lane(el, key, row, start)
  return <Box key={key} flexDirection="column" {...(start ? { alignItems: 'flex-end' as const } : fills ? {} : { alignSelf: 'flex-start' as const })}>{row}</Box>
}

type CodeBlock = Extract<Block, { kind: 'code' }>

export const planBlock = (plan: string): CodeBlock => ({ kind: 'code', lang: 'plan', lines: plan.split('\n'), raw: plan })

export const isPlan = (style: Style, block: Block): block is CodeBlock => style.planStyle !== 'off' && block.kind === 'code' && block.lang === 'plan'

export const planRoom = (style: Style): number => (style.planStyle === 'card' ? 4 : 0)

export const renderPlan = ({ Box }: ElementTable, style: Style, body: RenderElement[], key: string): RenderElement =>
  style.planStyle === 'card' ? (
    <Box key={key} flexDirection="column" rowGap={1} borderStyle="round" borderColor={style.theme.rule} borderDimColor={!style.theme.rule} paddingX={1}>{body}</Box>
  ) : (
    <Box key={key} flexDirection="column" rowGap={1}>{body}</Box>
  )

export const renderPlanHead = ({ Box, Text }: ElementTable, style: Style, filePath?: string): RenderElement => (
  <Box flexDirection="column">
    <Text color={style.theme.accent}>Approved Claude's plan</Text>
    {filePath ? <Text dimColor>{`Plan saved to: ${shortPath(style, filePath)} · /plan to edit`}</Text> : null}
  </Box>
)

const copyLabel = (style: Style, block: Block, art: unknown): string | undefined => {
  if (block.kind === 'table') return '⧉ md'
  if (isPlan(style, block)) return '⧉ copy plan'
  return art === undefined ? undefined : '⧉ source'
}

const openOf = (entry: { open?: () => string } | undefined, copy: CopyButton | undefined, key: string): RenderElement | null | undefined =>
  entry?.open && copy?.(entry.open, key, '⤢ open', 'open')

const noteRow = ({ Box, Text }: ElementTable, style: Style, note: string, open: (() => string) | undefined, copy: CopyButton | undefined, key: string): RenderElement => {
  const text = <Text color={style.theme.codeComment}>{note}</Text>
  const button = openOf({ open }, copy, key)
  return button ? <Box flexDirection="row" columnGap={2}>{text}{button}</Box> : text
}

export const renderBlocks = (el: ElementTable, style: Style, blocks: Block[], columns: number, drawn: Drawn = new Map(), copy?: CopyButton, fold?: Fold, tip?: Tip): RenderElement[] => {
  const { Box, Text } = el
  const t = style.theme
  const hover = style.copyButtonStyle === 'hover'
  const reserved = (buttons: (RenderElement | null | undefined)[]): number =>
    buttons.reduce<number>((w, button) => {
      const shown = buttonText(button)
      return shown === undefined ? w : w + (w ? 1 : 0) + width(shown)
    }, 0)
  const fitted = (parts: (RenderElement | null | undefined)[]): RenderElement[] =>
    parts.reduce<RenderElement[]>((kept, part) => (part && (!kept.length || reserved([...kept, part]) <= columns) ? [...kept, part] : kept), [])
  const scopeOf = (button: RenderElement): string => `copy:${style.noteKey ?? ''}:${keyOf(button)}`
  const floating = (kept: RenderElement[], low = false, start = false): Float => {
    const scope = scopeOf(kept[0]!)
    return {
      needs: reserved(kept),
      marker: (
        <Box flexShrink={0} alignSelf={low ? 'flex-end' : 'flex-start'} hover={{ scope }}>
          <Text {...quiet(style)}>⧉</Text>
          <Box position="absolute" {...(low ? { bottom: 0 } : { top: 0 })} {...(start ? { left: 0 } : { right: 0 })} display="none" hover={{ scope, display: 'flex' }}>{kept.flatMap((button, i) => (i ? [<Text key={`gap${i}`}> </Text>, button] : [button]))}</Box>
        </Box>
      ),
    }
  }
  const shown = blocks.map(block => drawable(block, style))
  const rtlTables = shown.map(block => style.reorder && block.kind === 'table' && isRtlTable(style, block))
  const buttons = blocks.map((block, b) => {
    const text = hover && holdsOnlyEmptyCode(block) ? undefined : blockSource(style, blocks, b)
    const isPlainCode = block.kind === 'code' && !drawn.get(b)?.element
    const { art, grid, hues } = artsOf(drawn.get(b), block, style.theme, rtlTables[b]!)
    const first = text === undefined || isPlainCode ? null : copy?.(text, `copy${b}`, copyLabel(style, block, art))
    const second = first && art !== undefined ? copy?.(art, `art${b}`, '⧉ art') : null
    const html = first && block.kind === 'table' ? copy?.(() => tableText(block), `html${b}`, '⧉ html', () => tableHtml(block, rtlTables[b])) : null
    return { first, second, html, png: second && copy?.(grid!, `png${b}`, '▣ png', 'png', hues), open: second && openOf(drawn.get(b), copy, `open${b}`) }
  })
  const codeHead = (label: string, button: RenderElement | null, shell: number) => {
    if (!hover || !button) return null
    const float = floating([button])
    return { ...float, minWidth: Math.min(columns, width(label) + 1 + float.needs + shell) }
  }
  const room = (b: number) => (hover && buttons[b]!.first ? columns - MARK : columns)
  const beside = (b: number) => (!buttons[b]!.first ? columns : hover ? columns - MARK : columns - reserved([buttons[b]!.first]) - 2)
  const rendered = shown.map((block, b) => {
    const key = `b${b}`
    switch (block.kind) {
      case 'heading':
        return renderHeading(el, style, block, key)
      case 'paragraph':
        return drawn.get(b)?.element ?? renderParagraph(el, style, block, columns, key, tip)
      case 'quote':
        return renderQuote(el, style, block, beside(b), key, copy, fold, tip)
      case 'alert':
        return renderAlert(el, style, block, beside(b), key, copy, fold, tip)
      case 'rule':
        return thematicBreak(el, style, columns, key)
      case 'code': {
        const done = drawn.get(b)?.element
        if (done) return done
        const note = drawn.get(b)?.note
        const lines = figureFallbackLines(block)
        const toggle = lines.length > FOLD_AT ? fold?.(codeId(lines), lines.length - FOLD_SHOW, `fold${b}`) : null
        const shown = toggle?.folded ? FOLD_SHOW : Math.min(lines.length, DIFF_MAX)
        const numbered = lines.length >= NUMBER_AT && lines.length <= NUMBER_MAX
        const shell = codeShell(style)
        const room = columns - 2 - shell.width - gutterOf(lines, numbered)
        const gutter = numbered ? String(lines.length).length : 0
        const held = !style.nativeCode && mirrored(style) && lines.some(line => hasRtl(line) && (!opensLatin(line) || width(line) > room))
        const rows = [...(held ? heldCode(el, style, lines, shown, block.lang, gutter, room, key, block.isOpen) : codeRows(el, style, lines, shown, block.lang, numbered, room, key, block.isOpen, block.links)), ...codeRest(el, lines.length, shown, key)]
        const button = copy?.(lines.join('\n'), `copy${b}`) ?? null
        const label = codeLabel(block)
        const head = codeHead(label, button, shell.width)
        return (
          <Box key={key} flexDirection="column" alignSelf="flex-start" minWidth={head?.minWidth} {...shell.props}>
            {note ? noteRow(el, style, note, drawn.get(b)?.open, copy, `open${b}`) : null}
            <Box flexDirection="row" justifyContent="space-between" columnGap={head ? 1 : 4}>
              <Text color={t.codeComment}>{label}</Text>
              {head ? head.marker : button}
            </Box>
            {codeBody(el, style, rows, gutter, held, toggle?.element ?? null)}
          </Box>
        )
      }
      case 'list':
        return renderList(el, style, block, room(b), key, copy, fold, tip)
      case 'table':
        return renderTable(el, style, block, room(b), key, rtlTables[b]!, tip)
      case 'notes':
        return (
          <Box key={key} flexDirection="column">
            <Text dimColor>{'─'.repeat(Math.min(columns, 12))}</Text>
            {block.notes.map((note, i) => <Text key={`${key}.${i}`} dimColor {...noteHover(style, note.note)}>{note.mark} {renderInline(el, style, note.inline, `${key}.${i}`)}</Text>)}
          </Box>
        )
    }
  })
  const copied = rendered.map((element, b) => {
    const block = blocks[b]!
    const { first, second, html, png, open } = buttons[b]!
    if (!first) return bareFigure(el, style, `c${b}`, element, rtlTables[b]!)
    const { Box } = el
    const hebrew = style.reorder && hasRtl(block.raw)
    const rtl = hebrew && !mirrored(style)
    const mirror = hebrew && mirrored(style)
    if (hover) {
      const wide = rtl && (block.kind === 'list' || block.kind === 'quote' || block.kind === 'alert' || rtlTables[b])
      const start = !!wide && (!!rtlTables[b] || leadSide(style, block, room(b)) === 'R')
      return markedRow(el, `c${b}`, element, floating(fitted([first, second, html, png, open]), opensWithCopy(block), start), start, !!drawn.get(b)?.fills)
    }
    const button = second ? (
      <el.Box key={`copies${b}`} flexDirection="row" flexWrap="wrap" columnGap={1}>
        {first}
        {second}
        {html}
        {png}
        {open}
      </el.Box>
    ) : first
    return (block.kind === 'quote' || block.kind === 'alert' || block.kind === 'heading') && !mirrored(style) ? (
      <Box key={`c${b}`} flexDirection="row" columnGap={2} {...(rtl ? { justifyContent: 'flex-end' as const } : {})}>
        {element}
        {opensWithCopy(block) ? <Box alignSelf="flex-end">{button}</Box> : button}
      </Box>
    ) : copyAbove(el, style, b, element, button, { mirror, wide: takesRow(block, drawn.get(b), rtl, rtlTables[b]!), rtlTable: rtlTables[b]! })
  })
  const cut = budgetCut(copied)
  const isFigure = (b: number) => b < cut && standsBeside(blocks[b], drawn.get(b))
  const out: RenderElement[] = []
  for (let b = 0; b < cut; b++) {
    if (!isFigure(b) || !isFigure(b + 1)) {
      out.push(copied[b]!)
      continue
    }
    const start = b
    while (isFigure(b + 1)) b++
    out.push(
      <Box key={`row${start}`} flexDirection="row" flexWrap="wrap" columnGap={4} rowGap={1}>
        {copied.slice(start, b + 1).map((figure, i) => <Box key={`f${start + i}`} flexShrink={style.gridFace && (blocks[start + i]?.kind === 'table' || drawn.get(start + i)?.scales) ? 1 : 0} {...(shrinksToFit(rendered[start + i]!) ? { minWidth: 0 } : {})}>{figure}</Box>)}
      </Box>,
    )
  }
  return [...out, ...restSource(el, blocks.slice(cut), REST_ROOM - textIn(out))]
}

const NODE_BUDGET = 19800

const nodesIn = (n: unknown): number =>
  Array.isArray(n) ? n.reduce<number>((sum, c) => sum + nodesIn(c), 0) : n !== null && typeof n === 'object' ? 1 + nodesIn((n as { children?: unknown }).children) : typeof n === 'string' ? 1 : 0

const REST_ROOM = 59000

const TEXT_BUDGET = 90000

const textIn = (n: unknown): number =>
  Array.isArray(n) ? n.reduce<number>((sum, c) => sum + textIn(c), 0) : typeof n === 'string' ? n.length : n !== null && typeof n === 'object' ? textIn((n as { children?: unknown }).children) : 0

const budgetCut = (elements: RenderElement[]): number => {
  let left = NODE_BUDGET
  let room = TEXT_BUDGET
  const cut = elements.findIndex(element => (left -= nodesIn(element)) < 0 || (room -= textIn(element)) < 0)
  return cut < 0 ? elements.length : cut
}

const REST_CHUNK = 8000
const chunks = (text: string): string[] =>
  text.split('\n').reduce<string[]>((out, line) => {
    for (let at = 0; at < Math.max(line.length, 1); at += REST_CHUNK) {
      const piece = line.slice(at, at + REST_CHUNK)
      const last = out.length - 1
      if (at === 0 && last >= 0 && out[last]!.length + piece.length + 1 <= REST_CHUNK) out[last] += `\n${piece}`
      else out.push(piece)
    }
    return out
  }, [])
const restSource = ({ Text }: ElementTable, rest: Block[], room: number): RenderElement[] => {
  if (!rest.length) return []
  const lines = rest.map(block => block.raw).join('\n\n').split('\n')
  const fit = lines.findIndex(line => (room -= line.length + 1) < 0)
  const kept = fit < 0 ? lines : lines.slice(0, fit)
  const text = kept.length ? chunks(kept.join('\n').trimEnd()).map((text, i) => <Text key={`rest${i}`} dimColor>{text}</Text>) : []
  return fit < 0 ? text : [...text, <Text key="restMore" dimColor>{`… +${lines.length - fit} lines · /prismantis copy for the whole reply`}</Text>]
}

export type ToolRow = { tool: string; input: unknown; isRunning: boolean; isErrored: boolean; isInterrupted: boolean }

const VERBS: Record<string, string> = {
  Bash: 'Ran', PowerShell: 'Ran', Read: 'Read', Write: 'Wrote', Edit: 'Edited', MultiEdit: 'Edited', NotebookEdit: 'Edited',
  Grep: 'Searched', Glob: 'Listed', WebFetch: 'Fetched', WebSearch: 'Searched the web for', Agent: 'Delegated', Task: 'Delegated',
}

const field = (input: unknown, ...keys: string[]): string | undefined => {
  if (input === null || typeof input !== 'object') return undefined
  for (const k of keys) {
    const v = (input as Record<string, unknown>)[k]
    if (typeof v === 'string' && v.trim() !== '') return v.replace(CONTROL, '')
  }
  return undefined
}

const TARGET_FIELDS = ['file_path', 'notebook_path', 'path', 'pattern', 'url', 'query', 'description', 'skill']

const statusColor = (t: Theme, row: ToolRow) =>
  row.isErrored ? t.codeFlag : row.isInterrupted ? t.codeComment : row.isRunning ? t.accent : t.number

const toolDim = (style: Style) => style.toolStyle !== "classic"

const runningDot = (style: Style, running: boolean) => (!running ? '●' : style.runningDot === 'ring' ? '◌' : style.dotDark ? ' ' : '●')

const toolGutter = ({ Box, Text }: ElementTable, style: Style, color: string | undefined, running: boolean) =>
  style.toolStyle.startsWith("tree")
    ? <Box width={4} flexShrink={0}><Text color={color}>{'  ⎿ '}</Text></Box>
    : <Box width={2} flexShrink={0}><Text color={color}>{runningDot(style, running)}</Text></Box>

const toolLayout = (el: ElementTable, style: Style, columns: number, label: string, color: string | undefined, running: boolean, text: RenderElement) => {
  const { Box, Text } = el
  if (style.toolStyle !== "chat") return <Box flexDirection="row" width="100%">{toolGutter(el, style, color, running)}<Box flexShrink={1} minWidth={0}>{text}</Box></Box>
  const w = Math.min(width(label) + 2, Math.max(20, Math.floor(columns * 0.6)))
  return (
    <Box flexDirection="row" justifyContent="flex-end" width="100%">
      <Box width={w} flexDirection="row">{text}<Text color={color}>{` ${runningDot(style, running)}`}</Text></Box>
    </Box>
  )
}

export const holdsImage = (output: unknown): boolean => {
  if (Array.isArray(output)) return output.some(holdsImage)
  if (output === null || typeof output !== 'object') return false
  const { type, isImage, content } = output as { type?: unknown; isImage?: unknown; content?: unknown }
  return type === 'image' || isImage === true || holdsImage(content)
}

const COUNT_LINE_ROOM = 1000

const overCountLine = ({ Box, Text }: ElementTable, columns: number, row: RenderElement, engine: RenderElement | undefined): RenderElement =>
  engine ? (
    <Box flexDirection="row">
      <Box flexGrow={1} marginTop={-1}>{engine}</Box>
      <Box flexDirection="column" flexShrink={0}>
        <Box flexDirection="row">
          <Box flexDirection="column" flexShrink={0} marginTop={-1} marginLeft={-3 * columns} marginRight={3 * columns}>
            {engine}
            <Box width={columns} />
          </Box>
          <Box marginLeft={-2 * columns} />
          <Box flexDirection="column" flexShrink={0}>
            <Box flexGrow={1} height={1} width={columns} overflow="hidden">
              <Text>{Array(Math.ceil(2 * COUNT_LINE_ROOM / columns)).fill(' '.repeat(columns)).join('\n')}</Text>
            </Box>
            <Box marginTop={-1} width={columns}>{row}</Box>
            <Box marginTop={-2} marginLeft={-COUNT_LINE_ROOM - columns} marginRight={columns}>{engine}</Box>
          </Box>
        </Box>
      </Box>
    </Box>
  ) : row

type Places = Pick<Style, 'cwd' | 'home'>

const slashes = (path: string): string => path.replace(/\\/g, '/').replace(/\/+$/, '')

const folded = (path: string): string => (/^[a-z]:(\/|$)/i.test(path) ? path.toLowerCase() : path)

export const shortPath = (style: Places, path: string): string => {
  const target = folded(slashes(path))
  for (const [root, home] of [[style.cwd, false], [style.home, true]] as const) {
    const base = folded(slashes(root))
    if (base !== '' && target.startsWith(`${base}/`)) return home ? `~${path.slice(base.length)}` : path.slice(base.length + 1)
  }
  return path
}

const compactPath = (path: string): string => {
  const parts = path.split('/')
  if (!path.startsWith('/') || parts.length <= 6) return path
  return [...parts.slice(0, 3), '…', ...parts.slice(-2)].join('/')
}

const sameDir = (a: string, b: string): boolean => a !== '' && folded(slashes(a)) === folded(slashes(b))

export const shortTarget = (places: Places, path: string): string => (sameDir(places.cwd, path) ? '.' : sameDir(places.home, path) ? '~' : compactPath(shortPath(places, path)))


const MCP_PREFIX = /^mcp__(.+?)__/

const mcpArgs = (tool: string, input: unknown): string | undefined => {
  if (!tool.startsWith('mcp__') || input === null || typeof input !== 'object') return undefined
  const args = Object.entries(input).filter(([, v]) => v !== null && typeof v !== 'object').map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
  return args.length ? `(${args.join(', ')})` : undefined
}

const rowTarget = (style: Style, row: ToolRow, isShell: boolean): { target?: string; path?: string } => {
  if (isShell) return { target: field(row.input, 'command')?.split('\n')[0] }
  const found = targetOf(style, row.input, TARGET_FIELDS)
  return found.target === undefined ? { target: mcpArgs(row.tool, row.input) } : found
}

const PATH_FIELDS = ['file_path', 'notebook_path', 'path']

const FILE_TOOLS = new Set(['Read', 'Edit', 'MultiEdit', 'Write', 'NotebookEdit', 'Grep', 'Glob'])

const toolPath = (tool: string | undefined, path: string | undefined): string | undefined => (tool !== undefined && FILE_TOOLS.has(tool) ? path : undefined)

const targetOf = (style: Style, input: unknown, fields: string[]): { target?: string; path?: string } => {
  const target = field(input, ...fields)
  const path = target !== undefined && PATH_FIELDS.some(k => field(input, k) === target) ? target : undefined
  return { target: path === undefined ? target : shortPath(style, path), path }
}

const RESULT_LINES = 3

export const renderShellResult = (el: ElementTable, style: Style, output: unknown): RenderElement => {
  const { Box, Text } = el
  const out = output !== null && typeof output === 'object' ? (output as Record<string, unknown>) : {}
  const shown = shellLines(style, out, false)
  const head = shown.slice(0, RESULT_LINES).map(l => ({ ...l, text: shortenPaths(l.text, style), runs: l.runs?.map(r => ({ ...r, text: shortenPaths(r.text, style) })) }))
  return (
    <Box flexDirection="column">
      {head.length === 0 ? heldRow(el, style, 'l0', '  ⎿  ', '', <Text dimColor>(No output)</Text>) : head.map((l, i) => heldRow(el, style, `l${i}`, i ? '     ' : '  ⎿  ', l.text, outputCell(el, l, 'truncate-end')))}
      {shown.length > head.length ? heldRow(el, style, 'more', '     ', '', <Text dimColor>{`… +${shown.length - head.length} lines`}</Text>) : null}
    </Box>
  )
}

const TINT_CHARS = 200000
const TINT_LINES = 400
const TINT_RUNS = 8000
const NOT_JSON = Symbol('not json')

const jsonValue = (text: string): unknown => {
  const t = text.trim()
  if (!/^[[{]/.test(t) || !/[\]}]$/.test(t)) return NOT_JSON
  try {
    return JSON.parse(t)
  } catch {
    return NOT_JSON
  }
}

const tintedLines = (style: Style, lines: string[], lang: string): OutputLine[] | undefined => {
  const rows = segmentRows(style, lines, lang)
  if (!rows) return undefined
  return lines.map((text, i) => {
    const row = rows[i] ?? []
    return { text, color: style.theme.codeText, runs: row.length ? row.map(s => ({ text: s.text, color: s.color, italic: s.italic || undefined })) : undefined }
  })
}

const jsonShown = (value: unknown, body: string, expanded: boolean): string => {
  if (!expanded || body.includes('\n') || body.replace(/("(?:[^"\\]|\\.)*")|\s+/g, (_, s) => s ?? '') !== JSON.stringify(value)) return body
  const pretty = JSON.stringify(value, null, 2)
  const room = Math.min(TINT_LINES, OUTPUT_LINES)
  return pretty.split('\n', room + 1).length > room ? body : pretty
}

const OVERFLOW = /^(Error: result \()([\d,]+)( characters\) exceeds maximum allowed tokens\. Output has been saved to )(\S+?)(\.?)$/

const overflowLines = (theme: Theme, lines: string[]): OutputLine[] | undefined => {
  const head = OVERFLOW.exec(lines[0] ?? '')
  if (!head) return undefined
  const [line, lead, size, middle, path, end] = head as unknown as string[]
  const first = { text: line!, runs: [{ text: lead!, color: theme.codeFlag }, { text: size!, color: theme.number }, { text: middle!, color: theme.codeText }, { text: path!, color: theme.path }, ...(end ? [{ text: end, color: theme.codeText }] : [])] }
  return [first, ...lines.slice(1).map(text => ({ text, runs: text ? [{ text, dim: true }] : undefined }))]
}

const DIFF_HEAD = /^(diff |index |--- |\+\+\+ |new file|deleted file|old mode|new mode|similarity|rename |Binary )/

const hunkRuns = (theme: Theme, line: string): AnsiRun[] => {
  const hunk = /^(@@ [^@]* @@)(.*)$/.exec(line)
  if (hunk) return [{ text: hunk[1]!, color: theme.codeCommand }, ...(hunk[2] ? [{ text: hunk[2], color: theme.codeComment }] : [])]
  const mark = line[0]
  const color = mark === '+' ? (theme.diffAdded ?? theme.number) : mark === '-' ? (theme.diffRemoved ?? theme.codeFlag) : mark === '\\' ? theme.codeComment : theme.codeText
  return [{ text: line, color }]
}

const headRuns = (theme: Theme, line: string): AnsiRun[] =>
  line.startsWith('diff ') ? [{ text: line, color: theme.heading, bold: true }] : [{ text: line, color: DIFF_HEAD.test(line) ? theme.codeComment : theme.codeText }]

const diffOutputLines = (theme: Theme, lines: string[]): OutputLine[] => {
  let inHunk = false
  return lines.map(text => {
    if (text.startsWith('diff ')) inHunk = false
    else if (text.startsWith('@@ ')) inHunk = true
    return { text, runs: text ? (inHunk ? hunkRuns : headRuns)(theme, text) : undefined }
  })
}

const runCount = (lines: OutputLine[]): number => lines.reduce((n, l) => n + (l.runs?.length ?? 1), 0)

export const outputTint = (style: Style, text: string, expanded: boolean): OutputLine[] | undefined => {
  if (text.length > TINT_CHARS || hasAnsi(text)) return undefined
  const body = text.replace(CONTROL, '').replace(/^\n+|\s+$/g, '')
  const whole = jsonValue(body)
  if (whole !== NOT_JSON) return tintedLines(style, jsonShown(whole, body, expanded).split('\n'), 'json')
  const lines = body.split('\n')
  if (pasteLang(body) === 'diff') return diffOutputLines(style.theme, lines)
  const overflow = overflowLines(style.theme, lines)
  if (overflow) return overflow
  const json = lines.map(l => jsonValue(l) !== NOT_JSON)
  if (!json.includes(true)) return undefined
  return lines.map((text, i) => (json[i] ? tintedLines(style, [text], 'json')?.[0] : undefined) ?? { text })
}

const shellLines = (style: Style, out: Record<string, unknown>, expanded: boolean, errorColor?: string): OutputLine[] => {
  const stderr = outputLines(out.stderr, errorColor)
  const tinted = style.highlightOutput && stderr.length === 0 && typeof out.stdout === 'string' ? outputTint(style, out.stdout, expanded) : undefined
  const fits = tinted !== undefined && tinted.length <= TINT_LINES && runCount(tinted) <= TINT_RUNS
  return [...(fits ? tinted : outputLines(out.stdout)), ...stderr]
}

const textBlocks = (blocks: unknown[]): string | undefined =>
  blocks.length > 0 && blocks.every(b => b !== null && typeof b === 'object' && (b as { type?: unknown }).type === 'text' && typeof (b as { text?: unknown }).text === 'string')
    ? blocks.map(b => (b as { text: string }).text).join('\n')
    : undefined

export const resultText = (tool: string, output: unknown): string | undefined => {
  if (typeof output === 'string') return output
  if (Array.isArray(output)) return textBlocks(output)
  if (output === null || typeof output !== 'object') return undefined
  const out = output as Record<string, unknown>
  if (tool === 'Bash' || tool === 'PowerShell') {
    if (out.backgroundTaskId || out.isImage || out.interrupted || (typeof out.stderr === 'string' && out.stderr.trim())) return undefined
    return typeof out.stdout === 'string' ? out.stdout : undefined
  }
  return Array.isArray(out.content) ? textBlocks(out.content) : undefined
}

type Cell = { at: number; run: AnsiRun; ch: string; w: number }

const cellsOf = (line: OutputLine, limit: number): Cell[] => {
  const cells: Cell[] = []
  for (const [at, run] of (line.runs ?? [{ text: line.text }]).entries()) {
    if (cells.length >= limit) break
    for (const ch of graphemes(run.text.slice(0, limit))) cells.push({ at, run, ch, w: width(ch) })
  }
  return cells
}

const joinCells = (line: OutputLine, cells: Cell[]): OutputLine => {
  const runs: (AnsiRun & { at: number })[] = []
  for (const c of cells) {
    const last = runs.at(-1)
    if (last?.at === c.at) last.text += c.ch
    else runs.push({ ...c.run, text: c.ch, at: c.at })
  }
  return { text: runs.map(r => r.text).join(''), color: line.color, runs: runs.map(({ at: _, ...run }) => run) }
}

const wrapRuns = (line: OutputLine, room: number, most: number): { rows: OutputLine[]; cut: boolean } => {
  const rows: Cell[][] = [[]]
  let used = 0
  const done = (cut: boolean) => ({ rows: rows.filter(r => r.length).map(r => joinCells(line, r)), cut })
  for (const cell of cellsOf(line, room * most * 2)) {
    if (used + cell.w > room && used > 0) {
      if (rows.length === most) return done(true)
      rows.push([])
      used = 0
    }
    rows.at(-1)!.push(cell)
    used += cell.w
  }
  return done(false)
}

const foldedRows = (lines: OutputLine[], room: number): { shown: OutputLine[]; hidden: number; cut: boolean } => {
  const shown: OutputLine[] = []
  for (const [i, line] of lines.entries()) {
    const wrapped = wrapRuns(line, room, RESULT_LINES - shown.length)
    shown.push(...(wrapped.rows.length ? wrapped.rows : [line]))
    if (wrapped.cut || shown.length >= RESULT_LINES) return { shown, hidden: lines.length - i - 1, cut: wrapped.cut }
  }
  return { shown, hidden: 0, cut: false }
}

const foldNote = (hidden: number, cut: boolean): string | undefined =>
  hidden > 0 ? `… +${hidden} ${hidden === 1 ? 'line' : 'lines'} (ctrl+o to expand)` : cut ? '… (ctrl+o to expand)' : undefined

export const renderToolText = (el: ElementTable, style: Style, tool: string, output: unknown, expanded: boolean, columns = DEFAULT_COLUMNS): RenderElement | undefined => {
  const text = resultText(tool, output)
  const lines = text === undefined ? undefined : outputTint(style, text, expanded)
  if (!lines || lines.length > TINT_LINES || (expanded && runCount(lines) > TINT_RUNS)) return undefined
  const label = (i: number) => (i ? '     ' : '  ⎿  ')
  if (expanded) return <el.Box flexDirection="column">{lines.map((l, i) => heldRow(el, style, `t${i}`, label(i), l.text, outputCell(el, l)))}</el.Box>
  const { shown, hidden, cut } = foldedRows(lines, Math.max(20, columns - 6))
  const more = foldNote(hidden, cut)
  return (
    <el.Box flexDirection="column">
      {shown.map((l, i) => heldRow(el, style, `t${i}`, label(i), l.text, outputCell(el, l, 'truncate-end')))}
      {more ? heldRow(el, style, 'more', '     ', '', <el.Text dimColor>{more}</el.Text>) : null}
    </el.Box>
  )
}

type ParsedFile = { prefixed?: boolean; from?: string | null; to?: string | null; renamed?: [string, string]; hunks: { oldStart: number; newStart: number; lines: string[] }[] }

export type DiffOutput = { head: string[]; edits: BashEdits }

const HUNK_HEAD = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/
const FILE_META = /^(index |(new|deleted) file mode 100644$|similarity index|dissimilarity index)/

const decodeEscape = (raw: string, i: number): [string, number] | undefined => {
  const next = raw[i]
  if (next === '"' || next === '\\') return [next, i + 1]
  if (!next || next < '0' || next > '3') return undefined
  const oct = raw.slice(i, i + 3)
  if (!/^[0-7]{3}$/.test(oct)) return undefined
  const byte = Number.parseInt(oct, 8)
  return byte < 0x20 || byte === 0x7f ? undefined : [`%${byte.toString(16).padStart(2, '0')}`, i + 3]
}

const decodePercent = (pct: string): string | undefined => {
  try {
    const out = decodeURIComponent(pct)
    return out && out.replace(CONTROL, '') === out ? out : undefined
  } catch {
    return undefined
  }
}

const decodeGitPath = (raw: string): string | undefined => {
  if (!raw.startsWith('"')) return raw && raw.replace(CONTROL, '') === raw ? raw : undefined
  if (!raw.endsWith('"') || raw.length < 2) return undefined
  let pct = ''
  for (let i = 1; i < raw.length - 1; ) {
    const ch = raw[i]!
    if (ch !== '\\') {
      pct += ch === '%' ? '%25' : ch
      i++
      continue
    }
    const esc = decodeEscape(raw, i + 1)
    if (!esc) return undefined
    pct += esc[0]
    i = esc[1]
  }
  return decodePercent(pct)
}

const splitGitSides = (rest: string): [string, string] | undefined => {
  const q = /^"((?:[^"\\]|\\.)*)" (.+)$/.exec(rest)
  if (q) return [`"${q[1]}"`, q[2]!]
  if (rest.endsWith('"')) {
    const mid = rest.indexOf(' "')
    if (mid > 0) return [rest.slice(0, mid), rest.slice(mid + 1)]
  }
  const ab = /^(a\/.+) (b\/.+)$/.exec(rest)
  if (ab) return [ab[1]!, ab[2]!]
  if (rest.length % 2 === 1) {
    const mid = (rest.length - 1) / 2
    if (rest[mid] === ' ' && rest.slice(0, mid) === rest.slice(mid + 1)) return [rest.slice(0, mid), rest.slice(mid + 1)]
  }
  const plain = /^(\S+) (\S+)$/.exec(rest)
  return plain ? [plain[1]!, plain[2]!] : undefined
}

const gitHeader = (line: string): { prefixed: boolean } | undefined => {
  if (!line.startsWith('diff --git ')) return undefined
  const sides = splitGitSides(line.slice(11))
  if (!sides) return undefined
  const [left, right] = [decodeGitPath(sides[0]), decodeGitPath(sides[1])]
  if (!left || !right) return undefined
  return { prefixed: left.startsWith('a/') && right.startsWith('b/') }
}

const sidePath = (line: string): string | null | undefined => {
  const body = line.slice(4)
  const raw = (body.startsWith('"') ? body.replace(/\t[^\t]*$/, '') : body.split('\t', 1)[0]!).trimEnd()
  return raw === '/dev/null' ? null : decodeGitPath(raw)
}

const hunkLine = (hunk: ParsedFile['hunks'][number], line: string, left: number[]): boolean => {
  const mark = line[0] ?? ' '
  if (mark !== ' ' && mark !== '-' && mark !== '+' && mark !== '\\') return false
  if (mark !== '+' && mark !== '\\') left[0]!--
  if (mark !== '-' && mark !== '\\') left[1]!--
  hunk.lines.push(line === '' ? ' ' : line)
  return left[0]! >= 0 && left[1]! >= 0
}

const fileMeta = (file: ParsedFile, line: string): boolean => {
  if (FILE_META.test(line)) return true
  const rename = /^rename (from|to) (.+)$/.exec(line)
  if (!rename) return false
  const decoded = decodeGitPath(rename[2]!)
  if (!decoded) return false
  const [from, to] = file.renamed ?? ['', '']
  file.renamed = rename[1] === 'from' ? [decoded, to] : [from, decoded]
  return true
}

const fromLine = (files: ParsedFile[], file: ParsedFile | undefined, line: string): boolean => {
  const from = sidePath(line)
  if (from === undefined) return false
  if (!file || file.hunks.length || file.from !== undefined) files.push({ hunks: [] })
  files.at(-1)!.from = from
  return true
}

const hunkHeaderLine = (file: ParsedFile, line: string, left: number[]): boolean => {
  const hunk = HUNK_HEAD.exec(line)
  if (!hunk) return false
  file.hunks.push({ oldStart: Number(hunk[1]), newStart: Number(hunk[3]), lines: [] })
  left[0] = hunk[2] === undefined ? 1 : Number(hunk[2])
  left[1] = hunk[4] === undefined ? 1 : Number(hunk[4])
  return true
}

const fileLine = (files: ParsedFile[], line: string, left: number[]): boolean => {
  const file = files.at(-1)
  if (line.startsWith('diff --git ')) {
    const head = gitHeader(line)
    return head ? files.push({ prefixed: head.prefixed, hunks: [] }) > 0 : false
  }
  if (line.startsWith('--- ')) return fromLine(files, file, line)
  if (!file) return false
  if (line.startsWith('+++ ')) return (file.to = sidePath(line)) !== undefined
  if (hunkHeaderLine(file, line, left)) return true
  if (line.startsWith('\\')) return (file.hunks.at(-1)?.lines.push(line) ?? 0) > 0
  return line === '' || (file.hunks.length === 0 && fileMeta(file, line))
}

const parseDiff = (lines: string[]): { head: string[]; files: ParsedFile[] } | undefined => {
  const head: string[] = []
  const files: ParsedFile[] = []
  const left = [0, 0]
  for (const line of lines) {
    if (left[0]! > 0 || left[1]! > 0) {
      if (!hunkLine(files.at(-1)!.hunks.at(-1)!, line, left)) return undefined
    } else if (!fileLine(files, line, left)) {
      if (files.length || line.startsWith('diff --git ') || line.startsWith('--- ')) return undefined
      head.push(line)
    }
  }
  return left[0] || left[1] || files.length === 0 ? undefined : { head, files }
}

const sideName = (raw: string | null | undefined, prefixed: boolean, prefix: string): string | null | undefined =>
  raw && prefixed && raw.startsWith(prefix) ? raw.slice(2) : raw

const wholeSide = (kind: 'created' | 'deleted', path: string, rows: DiffLine[], mark: '+' | '-'): FileChange | undefined =>
  rows.some(r => r.mark === '\\') ? undefined : { kind, path, lines: rows.filter(r => r.mark === mark).map(r => r.text) }

const parsedChange = (file: ParsedFile): FileChange | undefined => {
  const prefixed = file.prefixed ?? (Boolean(file.from?.startsWith('a/')) && Boolean(file.to?.startsWith('b/')))
  const [from, to] = [sideName(file.from, prefixed, 'a/'), sideName(file.to, prefixed, 'b/')]
  const path = to ?? from ?? file.renamed?.[1]
  if (!path || (file.renamed && file.hunks.length > 0)) return undefined
  if (file.hunks.length === 0) return file.renamed?.[0] && file.renamed[1] ? { kind: 'renamed', path: file.renamed[0], to: file.renamed[1] } : undefined
  const rows = diffLines({ structuredPatch: file.hunks })
  if (!rows) return undefined
  if (from === null) return wholeSide('created', path, rows, '+')
  if (to === null) return wholeSide('deleted', path, rows, '-')
  return { kind: 'modified', path, rows }
}

const withoutEndBreaks = (text: string): string => {
  let end = text.length
  while (end > 0 && text[end - 1] === '\n') end--
  return text.slice(0, end)
}

export const diffOutput = (text: string): DiffOutput | undefined => {
  if (text.length > TINT_CHARS || hasAnsi(text)) return undefined
  const parsed = parseDiff(withoutEndBreaks(text.replace(CONTROL, '')).replace(/^\n+/, '').split('\n'))
  if (!parsed) return undefined
  const files = parsed.files.map(parsedChange)
  if (!files.every((f): f is FileChange => f !== undefined)) return undefined
  return { head: parsed.head, edits: { files, more: 0, shared: false } }
}

const HEAD_LINES = 6
const HEAD_OPEN = 200

const DIFF_OUTPUT_NODES = 12000

const inWorkspace = (path: string): boolean => !/^([/\\~]|[a-z]:)/i.test(path) && !path.split(/[/\\]/).includes('..')

const fittedCards = (el: ElementTable, style: Style, files: FileChange[], fold: Fold, id: string, columns?: number): RenderElement[] => {
  const budget = { left: DIFF_EXTRA }
  const cards: RenderElement[] = []
  let left = DIFF_OUTPUT_NODES
  files.every((file, i) => {
    const card = editCard(el, inWorkspace(file.path) ? style : { ...style, pathLinks: false }, file, fold, id, i, budget, columns)
    left -= nodesIn(card)
    return (left >= 0 || cards.length === 0) && cards.push(card) > 0
  })
  return [...cards, ...moreFiles(el, files.length - cards.length)]
}

export const renderDiffOutput = (el: ElementTable, style: Style, diff: DiffOutput, fold: Fold, id: string, columns?: number, open = false): RenderElement => {
  const shown = diff.head.slice(0, open ? HEAD_OPEN : HEAD_LINES)
  const hidden = diff.head.length - shown.length
  const more = `… +${hidden} ${hidden === 1 ? 'line' : 'lines'}${open ? '' : ' (ctrl+o to expand)'}`
  const label = (i: number) => (i ? '     ' : '  ⎿  ')
  return (
    <el.Box flexDirection="column">
      {shown.map((text, i) => heldRow(el, style, `h${i}`, label(i), text, outputCell(el, { text, color: style.theme.codeText }, 'truncate-end')))}
      {hidden > 0 ? heldRow(el, style, 'hmore', '     ', '', <el.Text dimColor>{more}</el.Text>) : null}
      {diffRow(el, style, fittedCards(el, style, diff.edits.files, fold, id, columns), shown.length > 0)}
    </el.Box>
  )
}

const DIFF_LINES = 20
const DIFF_MAX = 400
const DIFF_EXTRA = 5000

type DiffLine = { mark: '+' | '-' | ' ' | '\\'; num: number; text: string; hunk: number }

const HEX = /^#[0-9a-f]{6}$/i

const channels = (hex: string): number[] => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))

export const tint = (base: string | undefined, color: string | undefined, share: number): string | undefined => {
  if (!base || !color || !HEX.test(base) || !HEX.test(color)) return undefined
  const [b, c] = [channels(base), channels(color)]
  return `#${b.map((v, i) => Math.round(v * (1 - share) + c[i]! * share).toString(16).padStart(2, '0')).join('')}`
}

const luminances = new Map<string, number>()

const luminance = (hex: string): number => {
  const known = luminances.get(hex)
  if (known !== undefined) return known
  if (luminances.size > 4096) luminances.clear()
  const value = freshLuminance(hex)
  luminances.set(hex, value)
  return value
}

const freshLuminance = (hex: string): number => {
  const [r, g, b] = channels(hex).map(v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

export const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

const TEXT_CONTRAST = 4.5

export const fullHue = (hex: string): string => {
  const [r, g, b] = channels(hex).map(v => v / 255) as [number, number, number]
  const max = Math.max(r, g, b)
  const spread = max - Math.min(r, g, b)
  const lightness = (max + max - spread) / 2
  if (spread === 0 || spread / (1 - Math.abs(2 * lightness - 1)) < 0.1) return hex
  const sector = max === r ? ((g - b) / spread + 6) % 6 : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4
  const x = 1 - Math.abs((sector % 2) - 1)
  const pure = [[1, x, 0], [x, 1, 0], [0, 1, x], [0, x, 1], [x, 0, 1], [1, 0, x]][Math.floor(sector)]!
  return `#${pure.map(v => Math.round(v! * 255).toString(16).padStart(2, '0')).join('')}`
}

const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)

const fromLinear = (v: number): number => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)

export const oklch = (hex: string): [number, number, number] => {
  const [r, g, b] = channels(hex).map(v => toLinear(v / 255)) as [number, number, number]
  const [l, m, s] = [
    0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b,
    0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b,
    0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b,
  ].map(Math.cbrt) as [number, number, number]
  const [L, A, B] = [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
  return [L, Math.hypot(A, B), Math.atan2(B, A)]
}

const oklchRgb = (L: number, C: number, h: number): number[] => {
  const [A, B] = [C * Math.cos(h), C * Math.sin(h)]
  const [l, m, s] = [L + 0.3963377774 * A + 0.2158037573 * B, L - 0.1055613458 * A - 0.0638541728 * B, L - 0.0894841775 * A - 1.291485548 * B].map(v => v ** 3) as [number, number, number]
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map(fromLinear)
}

export const fromOklch = (L: number, C: number, h: number): string => {
  let chroma = C
  while (chroma > 0 && oklchRgb(L, chroma, h).some(v => v < -0.0005 || v > 1.0005)) chroma = Math.max(0, chroma - 0.002)
  return `#${oklchRgb(L, chroma, h).map(v => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('')}`
}

const ownTint = (text: string, color: string, dark: boolean): string => {
  const [start, chroma, hue] = oklch(color)
  let lightness = start
  while ((dark ? lightness > 0 : lightness < 1) && contrast(text, fromOklch(lightness, chroma, hue)) < TEXT_CONTRAST) lightness += dark ? -0.01 : 0.01
  return fromOklch(Math.min(1, Math.max(0, lightness)), chroma, hue)
}

const diffTints = new Map<string, string | undefined>()

export const diffTint = (text: string | undefined, color: string | undefined, hued = true): string | undefined =>
  remember(diffTints, `${text}|${color}|${hued}`, () => freshDiffTint(text, color, hued))

const freshDiffTint = (text: string | undefined, color: string | undefined, hued: boolean): string | undefined => {
  if (!text || !color || !HEX.test(text) || !HEX.test(color)) return undefined
  const dark = contrast(text, '#000000') >= contrast(text, '#ffffff')
  if (!hued) return ownTint(text, color, dark)
  const base = dark ? '#000000' : '#ffffff'
  const hue = fullHue(color)
  let share = dark ? 0.3 : 0.2
  while (share > 0.05 && contrast(text, tint(base, hue, share)!) < TEXT_CONTRAST) share -= 0.01
  return tint(base, hue, share)
}

export const leftToEngine = (output: unknown, press: boolean): boolean => {
  if (output === null || typeof output !== 'object') return false
  const out = output as { type?: unknown; staged?: unknown }
  return out.staged === true || (out.type === 'create' && !press)
}

export const diffLines = (output: unknown): DiffLine[] | undefined => {
  if (output === null || typeof output !== 'object') return undefined
  const out = output as { structuredPatch?: unknown }
  if (!Array.isArray(out.structuredPatch) || out.structuredPatch.length === 0) return undefined
  const rows: DiffLine[] = []
  for (const [index, hunk] of (out.structuredPatch as { oldStart?: unknown; newStart?: unknown; lines?: unknown }[]).entries()) {
    if (typeof hunk?.oldStart !== 'number' || typeof hunk.newStart !== 'number' || !Array.isArray(hunk.lines)) return undefined
    for (const row of hunkRows(hunk.lines, hunk.oldStart, hunk.newStart, index)) rows.push(row)
  }
  return rows
}

const SAFE_DIFF = /^[ -~\t\n]*$/

const hunkRows = (lines: unknown[], oldStart: number, newStart: number, hunk: number): DiffLine[] => {
  const rows: DiffLine[] = []
  let [o, n] = [oldStart, newStart]
  for (const l of lines) {
    if (typeof l !== 'string') continue
    const mark = (l[0] === '+' || l[0] === '-' || l[0] === '\\' ? l[0] : ' ') as DiffLine['mark']
    let num = 0
    if (mark === '-') num = o++
    else if (mark !== '\\') {
      if (mark === ' ') o++
      num = n++
    }
    const raw = l.slice(1)
    rows.push({ mark, num, text: SAFE_DIFF.test(raw) ? raw : raw.replace(CONTROL, ''), hunk })
  }
  return rows
}

const realLines = (rows: DiffLine[]): number => rows.filter(r => r.mark !== '\\').length

const firstLines = (rows: DiffLine[], count: number): DiffLine[] => {
  let [end, seen] = [0, 0]
  while (end < rows.length && (rows[end]!.mark === '\\' || seen < count)) if (rows[end++]!.mark !== '\\') seen++
  return rows.slice(0, end)
}

const EXTENSIONS: Record<string, string> = {
  mts: 'typescript', cts: 'typescript', mjs: 'javascript', cjs: 'javascript', pyi: 'python', rs: 'rust',
  h: 'c', cc: 'cpp', cxx: 'cpp', hpp: 'cpp', hh: 'cpp', hxx: 'cpp', jsonc: 'json', htm: 'html', tf: 'hcl',
}

export const pathLanguage = (path: string | undefined): string | undefined => {
  const name = path?.split(/[\\/]/).pop() ?? ''
  if (/^(Dockerfile|Containerfile)(\.|$)/i.test(name)) return 'dockerfile'
  const dot = name.lastIndexOf('.')
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
  if (Object.hasOwn(EXTENSIONS, ext)) return EXTENSIONS[ext]
  return ext && grammarFor(ext) ? ext : undefined
}

const lifted = new Map<string, string>()

export const onTint = (color: string | undefined, bg: string): string | undefined => {
  if (!color || !HEX.test(color) || !HEX.test(bg) || contrast(color, bg) >= TEXT_CONTRAST) return color
  return remember(lifted, `${color}${bg}`, () => {
    const toward = contrast(bg, '#ffffff') >= contrast(bg, '#000000') ? '#ffffff' : '#000000'
    let share = 0
    while (share < 1 && contrast(tint(color, toward, share)!, bg) < TEXT_CONTRAST) share = Math.min(1, share + 0.02)
    return tint(color, toward, share)!
  })
}

const fileSegments = (style: Style, path: string | undefined, lines: string[]): Segment[][] => {
  const lang = pathLanguage(path)
  return (lang === undefined ? null : segmentRows(style, lines, lang)) ?? lines.map(text => (text ? [{ text, italic: false }] : []))
}

const diffSegments = (style: Style, rows: DiffLine[], path: string | undefined): Segment[][] => {
  const out: Segment[][] = rows.map(r => ((r.mark === '-' || r.mark === '\\') && r.text ? [{ text: r.text, italic: false }] : []))
  let start = 0
  while (start < rows.length) {
    let end = start
    while (end < rows.length && rows[end]!.hunk === rows[start]!.hunk) end++
    const after = Array.from({ length: end - start }, (_, i) => start + i).filter(r => rows[r]!.mark === ' ' || rows[r]!.mark === '+')
    const now = fileSegments(style, path, after.map(r => rows[r]!.text))
    after.forEach((r, i) => (out[r] = now[i]!))
    start = end
  }
  return out
}

const WORD_SHARE = 0.3

const WORD_STEP = 0.06

const wordTints = new Map<string, string | undefined>()

export const wordTint = (text: string | undefined, color: string | undefined, hued = true): string | undefined =>
  remember(wordTints, `${text}|${color}|${hued}`, () => freshWordTint(text, color, hued))

const freshWordTint = (text: string | undefined, color: string | undefined, hued: boolean): string | undefined => {
  const row = diffTint(text, color, hued)
  if (!row || hued || !text || !color) return row && tint(row, color, WORD_SHARE)
  const [, chroma, hue] = oklch(color)
  const dark = contrast(text, '#000000') >= contrast(text, '#ffffff')
  const lightness = Math.max(0, Math.min(1, oklch(row)[0] + (dark ? -WORD_STEP : WORD_STEP)))
  const deeper = fromOklch(lightness, chroma, hue)
  return deeper === row ? ownTint(text, tint(row, text, WORD_SHARE)!, dark) : deeper
}

const WORD_CELLS = 40000
const WORD_CHANGE = 0.5

const SPACE = 2

const KIND = Uint8Array.from({ length: 128 }, (_, code) => (/\w/.test(String.fromCharCode(code)) ? 1 : /\s/.test(String.fromCharCode(code)) ? SPACE : 0))

const kindAt = (text: string, at: number): number => {
  const code = text.charCodeAt(at)
  return code < 128 ? KIND[code]! : /\s/.test(text[at]!) ? SPACE : 0
}

const solid = (unit: string): boolean => kindAt(unit, 0) !== SPACE

type Span = [number, number]

type WordLine = { text: string; cut: Uint8Array | null; join: Uint8Array | null }

const cutAtPos = (cut: Uint8Array | null, at: number): number => (cut ? cut[at]! : at === 0 ? 1 : 0)

const clusterEnd = (join: Uint8Array | null, at: number, limit: number): number => {
  let end = at + 1
  if (join) while (end < limit && join[end]) end++
  return end
}

const clusterStart = (join: Uint8Array | null, at: number): number => {
  while (at > 0 && join?.[at]) at--
  return at
}

const wordLine = (segs: Segment[], knownText?: string): WordLine => {
  const text = knownText ?? segs.map(s => s.text).join('')
  const join = graphemeJoins(text)
  if (segs.length <= 1) return { text, cut: null, join }
  let cut: Uint8Array | null = null
  let at = 0
  for (const s of segs) {
    if (at > 0 && splits(text, at, join)) {
      if (!cut) cut = new Uint8Array(text.length + 1)
      cut[at] = 1
    }
    at += s.text.length
  }
  return { text, cut, join }
}

const unitEnd = ({ text, cut, join }: WordLine, at: number, limit: number): number => {
  const kind = kindAt(text, clusterStart(join, at))
  let end = clusterEnd(join, at, limit)
  if (kind) while (end < limit && !(cut && cut[end]) && kindAt(text, end) === kind) end = clusterEnd(join, end, limit)
  return end
}

const unitStart = ({ text, cut, join }: WordLine, end: number): number => {
  let at = clusterStart(join, end - 1)
  const kind = kindAt(text, at)
  if (kind) {
    while (at > 0 && !(cut && cut[at])) {
      const prev = clusterStart(join, at - 1)
      if (kindAt(text, prev) !== kind) break
      at = prev
    }
  }
  return at
}

const splits = (text: string, at: number, join: Uint8Array | null): boolean =>
  at > 0 && !(join && join[at]) && kindAt(text, at) !== 0 && kindAt(text, at) === kindAt(text, clusterStart(join, at - 1))

const sameCut = (a: WordLine, b: WordLine, at: number, to: number): boolean => cutAtPos(a.cut, at) === cutAtPos(b.cut, to) || !splits(a.text, at, a.join)

const CHUNK = 256

const fastHead = (a: string, b: string, limit: number): number => {
  let same = 0
  while (same + CHUNK <= limit && a.slice(same, same + CHUNK) === b.slice(same, same + CHUNK)) same += CHUNK
  while (same < limit && a.charCodeAt(same) === b.charCodeAt(same)) same++
  return same
}

const fastTail = (a: string, b: string, limit: number): number => {
  const [sizeA, sizeB] = [a.length, b.length]
  let same = 0
  while (same + CHUNK <= limit && a.slice(sizeA - same - CHUNK, sizeA - same) === b.slice(sizeB - same - CHUNK, sizeB - same)) same += CHUNK
  while (same < limit && a.charCodeAt(sizeA - same - 1) === b.charCodeAt(sizeB - same - 1)) same++
  return same
}

const cutHead = (a: WordLine, b: WordLine, limit: number): number => {
  let same = 0
  while (same < limit && a.text.charCodeAt(same) === b.text.charCodeAt(same) && sameCut(a, b, same, same)) same++
  return same
}

const cutTail = (a: WordLine, b: WordLine, limit: number): number => {
  const [sizeA, sizeB] = [a.text.length, b.text.length]
  let same = 0
  while (same < limit && a.text.charCodeAt(sizeA - same - 1) === b.text.charCodeAt(sizeB - same - 1) && (same === 0 || sameCut(a, b, sizeA - same, sizeB - same))) same++
  return same
}

const sharedHead = (a: WordLine, b: WordLine): number => {
  const limit = Math.min(a.text.length, b.text.length)
  const same = !a.cut && !b.cut ? fastHead(a.text, b.text, limit) : cutHead(a, b, limit)
  if (same === 0) return 0
  const start = unitStart(a, same)
  return unitEnd(a, start, a.text.length) === same && unitEnd(b, start, b.text.length) === same ? same : start
}

const sharedTail = (a: WordLine, b: WordLine, head: number): number => {
  const [sizeA, sizeB] = [a.text.length, b.text.length]
  const limit = Math.min(sizeA, sizeB) - head
  const same = !a.cut && !b.cut ? fastTail(a.text, b.text, limit) : cutTail(a, b, limit)
  if (same === 0) return 0
  const end = unitEnd(a, sizeA - same, sizeA)
  return unitStart(a, end) === sizeA - same && unitStart(b, end - sizeA + sizeB) === sizeB - same ? same : sizeA - end
}

const unitsIn = (line: WordLine, from: number, to: number): string[] => {
  const units: string[] = []
  for (let at = from; at < to; ) {
    const end = unitEnd(line, at, to)
    units.push(line.text.slice(at, end))
    at = end
  }
  return units
}

const hasInk = (text: string, need: number): number => {
  let left = need
  for (let at = 0; at < text.length && left > 0; at++) if (kindAt(text, at) !== SPACE) left--
  return left
}

const keptMiddle = (a: string[], b: string[]): [boolean[], boolean[]] => {
  const width = b.length + 1
  const lcs = new Uint16Array((a.length + 1) * width)
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) lcs[i * width + j] = a[i] === b[j] ? lcs[(i + 1) * width + j + 1]! + 1 : Math.max(lcs[(i + 1) * width + j]!, lcs[i * width + j + 1]!)
  }
  const kept: [boolean[], boolean[]] = [a.map(() => false), b.map(() => false)]
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) kept[0][i++] = kept[1][j++] = true
    else if (lcs[(i + 1) * width + j]! >= lcs[i * width + j + 1]!) i++
    else j++
  }
  return kept
}

const changedUnits = (units: string[], kept: boolean[]): boolean[] => {
  const changed = units.map((u, i) => !kept[i] && solid(u))
  return units.map((_, i) => changed[i]! || (!kept[i] && changed[i - 1] === true && changed[i + 1] === true))
}

const weight = (units: string[], flags: boolean[]): number => units.reduce((n, u, i) => (flags[i] && solid(u) ? n + u.length : n), 0)

const spansOf = (units: string[], flags: boolean[], from: number): Span[] => {
  const spans: Span[] = []
  let at = from
  units.forEach((unit, i) => {
    const last = spans[spans.length - 1]
    if (flags[i] && last?.[1] === at) last[1] = at + unit.length
    else if (flags[i]) spans.push([at, at + unit.length])
    at += unit.length
  })
  return spans
}

const freshWordDiff = (a: WordLine, b: WordLine): [Span[], Span[]] | null => {
  const head = sharedHead(a, b)
  const tail = sharedTail(a, b, head)
  const [midA, midB] = [unitsIn(a, head, a.text.length - tail), unitsIn(b, head, b.text.length - tail)]
  if (midA.length * midB.length > WORD_CELLS) return null
  const kept = keptMiddle(midA, midB)
  const flags = [changedUnits(midA, kept[0]), changedUnits(midB, kept[1])] as const
  const changed = weight(midA, flags[0]) + weight(midB, flags[1])
  return changed === 0 || hasInk(b.text, hasInk(a.text, changed / WORD_CHANGE)) > 0 ? null : [spansOf(midA, flags[0], head), spansOf(midB, flags[1], head)]
}

const wordDiffs = new Map<string, [Span[], Span[]] | null>()
const segWordDiffs = new WeakMap<Segment[], Map<string, [Span[], Span[]] | null>>()
const ROW_PAIRS = 4

const wordDiff = (a: Segment[], b: Segment[], textA?: string, textB?: string): [Span[], Span[]] | null => {
  if (a.length <= 1) {
    const keyA = textA ?? (a[0]?.text ?? '')
    let byA = segWordDiffs.get(b)
    if (!byA) {
      byA = new Map()
      segWordDiffs.set(b, byA)
    }
    return remember(byA, keyA, () => freshWordDiff(wordLine(a, keyA), wordLine(b, textB)), ROW_PAIRS)
  }
  return remember(wordDiffs, `${a.map(s => s.text).join('\u0001')}\n${b.map(s => s.text).join('\u0001')}`, () => freshWordDiff(wordLine(a, textA), wordLine(b, textB)))
}

const runOf = (rows: DiffLine[], from: number, mark: '+' | '-', hunk: number): [number[], number] => {
  const at: number[] = []
  let end = from
  for (; end < rows.length && rows[end]!.hunk === hunk && (rows[end]!.mark === mark || rows[end]!.mark === '\\'); end++) if (rows[end]!.mark === mark) at.push(end)
  return [at, end]
}

const drawnAsWritten = (style: Style, rows: DiffLine[]): boolean => !style.reorder && rows.every(r => r.text.indexOf('\n') === -1)

const wordFlags = (rows: DiffLine[], segments: Segment[][], exact: boolean): (Span[] | null)[] => {
  const flags: (Span[] | null)[] = rows.map(() => null)
  for (let i = 0; i < rows.length; ) {
    if (rows[i]!.mark !== '-') {
      i++
      continue
    }
    const [removed, mid] = runOf(rows, i, '-', rows[i]!.hunk)
    const [added, end] = runOf(rows, mid, '+', rows[i]!.hunk)
    for (let k = 0; k < Math.min(removed.length, added.length); k++) {
      const ra = removed[k]!
      const rb = added[k]!
      const diff = exact ? wordDiff(segments[ra]!, segments[rb]!, rows[ra]!.text, rows[rb]!.text) : wordDiff(segments[ra]!, segments[rb]!)
      if (diff) [flags[ra], flags[rb]] = diff
    }
    i = Math.max(end, i + 1)
  }
  return flags
}

type Piece = Segment & { word?: boolean }

const merged = (pieces: Piece[]): Piece[] =>
  pieces.reduce<Piece[]>((acc, p) => {
    const last = acc[acc.length - 1]
    if (last && last.color === p.color && last.italic === p.italic && Boolean(last.word) === Boolean(p.word)) acc[acc.length - 1] = { ...last, text: last.text + p.text }
    else acc.push(p)
    return acc
  }, [])

const addPiece = (out: Piece[], seg: Segment, text: string, word: boolean): void => {
  const last = out[out.length - 1]
  if (last && last.color === seg.color && last.italic === seg.italic && Boolean(last.word) === word) out[out.length - 1] = { ...last, text: last.text + text }
  else out.push(word ? { ...seg, text, word } : text === seg.text ? seg : { ...seg, text, word })
}

const wordPieces = (segs: Segment[], spans: Span[] | null, alreadyMerged = false): Piece[] => {
  if (!spans) return alreadyMerged ? segs : merged(segs.map(s => ({ ...s, word: false })))
  const edges = spans.flat()
  const out: Piece[] = []
  let [base, k] = [0, 0]
  for (const s of segs) {
    const len = s.text.length
    while (edges[k]! <= base) k++
    const edge = edges[k] ?? Infinity
    if (base + len <= edge) {
      addPiece(out, s, s.text, k % 2 === 1)
      base += len
      continue
    }
    for (let at = 0; at < len; ) {
      while (edges[k]! <= base + at) k++
      const to = Math.min(len, (edges[k] ?? Infinity) - base)
      addPiece(out, s, s.text.slice(at, to), k % 2 === 1)
      at = to
    }
    base += len
  }
  return out
}

const TAB = 8

const tabbed = (pieces: Piece[], knownText?: string): Piece[] => {
  if (knownText !== undefined ? knownText.indexOf('\t') === -1 : !pieces.some(p => p.text.includes('\t'))) return pieces
  let col = 0
  return pieces.map(p => {
    let text = ''
    for (const g of graphemes(p.text)) {
      const out = g === '\t' ? ' '.repeat(TAB - (col % TAB)) : g
      text += out
      col += width(out)
    }
    return { ...p, text }
  })
}

const cutAt = (blank: boolean, space: number, from: number, at: number): number => (blank || space <= from ? at : space)

const firstInk = (text: string, from: number, to: number): number => {
  let i = from
  while (i < to && text.charCodeAt(i) === 32) i++
  return i
}

const lastSpaceAfter = (text: string, after: number, before: number): number => {
  for (let i = before - 1; i > after; i--) if (text.charCodeAt(i) === 32) return i
  return -1
}

const plainStarts = (text: string, room: number): number[] => {
  const starts = [0]
  const len = text.length
  if (text.indexOf(' ') === -1) {
    for (let from = room; from < len; from += room) starts.push(from)
    return starts
  }
  let from = 0
  while (from + room < len) {
    const at = from + room
    if (text.charCodeAt(at) === 32) {
      from = at
    } else {
      const ink = firstInk(text, from, at)
      const sp = ink < at ? lastSpaceAfter(text, ink, at) : -1
      from = sp > ink ? sp + 1 : at
    }
    starts.push(from)
  }
  return starts
}

const rowStarts = (text: string, room: number): number[] => {
  const starts = [0]
  let [used, at, space, seen] = [0, 0, -1, false]
  for (const g of graphemes(text)) {
    const step = width(g)
    const from = starts[starts.length - 1]!
    const blank = /\s/.test(g)
    if (used + step > room && at > from) {
      const cut = cutAt(blank, space, from, at)
      starts.push(cut)
      used = width(text.slice(cut, at))
      seen = /\S/.test(text.slice(cut, at))
      space = -1
    }
    at += g.length
    used += step
    if (!blank) seen = true
    else if (seen) space = at
  }
  return starts
}

const splitRows = <P extends Piece>(pieces: P[], starts: number[]): P[][] => {
  const rows: P[][] = starts.map(() => [])
  let [at, r] = [0, 0]
  for (const p of pieces) {
    const len = p.text.length
    while (r + 1 < starts.length && starts[r + 1]! <= at) r++
    const next = starts[r + 1] ?? Infinity
    if (at + len <= next) {
      rows[r]!.push(p)
      at += len
      continue
    }
    for (let from = 0; from < len; ) {
      while (r + 1 < starts.length && starts[r + 1]! <= at + from) r++
      const end = Math.min(len, (starts[r + 1] ?? Infinity) - at)
      rows[r]!.push({ ...p, text: p.text.slice(from, end) })
      from = end
    }
    at += len
  }
  return rows
}

const DIFF_ROOM = 8

const ASCII_PRINT = /^[ -~]*$/

const visualRows = <P extends Piece>(pieces: P[], room: number | undefined, knownText?: string): P[][] => {
  if (room === undefined || room < DIFF_ROOM) return [pieces]
  const text = knownText ?? pieces.map(p => p.text).join('')
  if (ASCII_PRINT.test(text)) return text.length <= room ? [pieces] : splitRows(pieces, plainStarts(text, room))
  return width(text) <= room ? [pieces] : splitRows(pieces, rowStarts(text, room))
}

const lift = (color: string | undefined, band: string | undefined) => {
  const lifted = band && color ? onTint(color, band) : undefined
  return lifted && lifted !== color ? { hover: { color: lifted } } : {}
}

const drawPiece = (Text: ElementTable['Text'], p: Piece, fallback: string | undefined, bg: string | undefined, word: string | undefined, key: string, band: string | undefined): RenderNode => {
  const lit = p.word && word !== undefined
  if (!lit && !p.color && !p.italic) return p.text
  const on = lit ? word : bg
  const color = on ? onTint(p.color ?? fallback, on) : p.color
  if (lit) return <Text key={key} color={color} italic={p.italic} backgroundColor={word}>{p.text}</Text>
  return band ? <Text key={key} color={color} italic={p.italic} {...lift(p.color, band)}>{p.text}</Text> : <Text key={key} color={color} italic={p.italic}>{p.text}</Text>
}

const drawCode = ({ Text }: ElementTable, style: Style, pieces: Piece[], bg: string | undefined, word: string | undefined, key: string, band?: string): RenderNode[] | string => {
  if (!pieces.length) return ' '
  const out: RenderNode[] = new Array(pieces.length)
  const fallback = style.theme.codeText
  for (let j = 0; j < pieces.length; j++) out[j] = drawPiece(Text, pieces[j]!, fallback, bg, word, `${key}.${j}`, band)
  return out
}

type Budget = { left: number }

const spend = (budget: Budget, cost: number): boolean => {
  if (cost > budget.left) return false
  budget.left -= cost
  return true
}

const filePieces = (style: Style, path: string | undefined, lines: string[]): Piece[][] => fileSegments(style, path, lines).map(segs => tabbed(wordPieces(segs, null)))

const onBand = (color: string | undefined, band: string | undefined) => {
  const lifted = band && color ? onTint(color, band) : undefined
  return lifted ? { hover: { color: lifted } } : {}
}

const muted = (style: Style, band: string | undefined) => onBand(style.theme.codeComment ?? style.theme.codeText, band)

const numberedLine = (el: ElementTable, style: Style, label: string, pieces: Piece[], key: string, band?: string): RenderElement[] => [
  <el.Text key={`${key}.g`} color={style.theme.codeComment} dimColor {...muted(style, band)}>{heldLabel(style, label, pieceText(pieces))}</el.Text>,
  <el.Text key={`${key}.c`} color={style.theme.codeText} {...lift(style.theme.codeText, band)}>{drawCode(el, style, pieces, undefined, undefined, `${key}.c`, band)}</el.Text>,
]

const partCost = (part: Piece[]): number => Math.max(1, part.reduce((m, p) => m + (p.color || p.italic || p.word ? 2 : 1), 0))

const lineCost = (parts: Piece[][], bar: boolean, note: boolean, row = 0): number =>
  parts.reduce((n, part) => n + (bar ? 8 : 6) + row + partCost(part), 0) - (note ? 0 : bar ? 9 : 7)

const plainParts = (text: string): Piece[][] => [text ? [{ text, italic: false, word: false }] : []]

type MarkColors = Record<DiffLine['mark'], string | undefined>

type DiffPaint = { look: Style['diffStyle']; gutter: number; marks: MarkColors; tints: MarkColors; words: MarkColors }

const UNTINTED: MarkColors = { '+': undefined, '-': undefined, ' ': undefined, '\\': undefined }

const markColors = (theme: Theme): MarkColors => ({ ...UNTINTED, '+': theme.diffAdded ?? theme.number, '-': theme.diffRemoved ?? theme.codeFlag, '\\': theme.codeText })

const diffPaint = (style: Style, gutter: number): DiffPaint => {
  const t = style.theme
  const marks = markColors(t)
  const tinted = style.diffStyle === 'card' || style.diffStyle === 'full'
  const own = style.ownColors ?? []
  const hued = { '+': !own.includes(t.diffAdded ? 'diffAdded' : 'number'), '-': !own.includes(t.diffRemoved ? 'diffRemoved' : 'codeFlag') }
  const lines = { ...UNTINTED, '+': diffTint(t.codeText, marks['+'], hued['+']), '-': diffTint(t.codeText, marks['-'], hued['-']) }
  return {
    look: style.diffStyle,
    gutter,
    marks,
    tints: tinted ? lines : UNTINTED,
    words: tinted ? { ...UNTINTED, '+': wordTint(t.codeText, marks['+'], hued['+']), '-': wordTint(t.codeText, marks['-'], hued['-']) } : lines,
  }
}

const codeRoom = (paint: DiffPaint, columns: number | undefined): number | undefined =>
  columns === undefined ? undefined : columns - 5 - (paint.look === 'card' ? 4 : 0) - (paint.look === 'bar' ? 2 : 0) - paint.gutter - 3

const barOf = (mark: DiffLine['mark']): string => (mark === ' ' || mark === '\\' ? '  ' : '▌ ')

const markOf = (mark: DiffLine['mark']): string => (mark === '\\' ? '  ' : `${mark} `)

const numberOf = (paint: DiffPaint, r: DiffLine, k: number): string => `${k || r.mark === '\\' ? ' '.repeat(paint.gutter) : String(r.num).padStart(paint.gutter)} `

const lineRows = (el: ElementTable, style: Style, paint: DiffPaint, r: DiffLine, i: number, parts: Piece[][]): RenderElement[] => {
  const bg = paint.tints[r.mark]
  const code = style.theme.codeText
  const codeColor = bg ? onTint(code, bg) : code
  return parts.map((part, k) => (
    <el.Box key={k ? `d${i}.${k}` : `d${i}`} flexDirection="row" {...(bg ? { backgroundColor: bg } : NO_BG)}>
      {lineText(el, style, paint, r, `d${i}.${k}`, k, part, 0, false, codeColor)}
    </el.Box>
  ))
}

type ShapedLine = { r: DiffLine; i: number; parts: Piece[][]; gap: boolean }

type DiffShape = { paint: DiffPaint; room: number | undefined; lines: ShapedLine[] }

const minLineCost = (segs: Segment[], bar: boolean, note: boolean, row: number): number => {
  let cost = 0
  for (const s of segs) cost += s.color || s.italic ? 2 : 1
  return (bar ? 8 : 6) + row + Math.max(1, cost) - (note ? 0 : bar ? 9 : 7)
}

const shapedLine = (style: Style, paint: DiffPaint, room: number | undefined, r: DiffLine, i: number, segs: Segment[], spans: Span[] | null, hasGap: boolean, budget: Budget, row: number, exact: boolean): ShapedLine => {
  const gap = hasGap && spend(budget, 2)
  const bar = paint.look === 'bar'
  const note = r.mark === '\\'
  if (!style.reorder && minLineCost(segs, bar, note, row) > budget.left) return { r, i, gap, parts: note ? [] : plainParts(r.text) }
  const pieces = tabbed(wordPieces(segs, spans, !style.reorder), exact ? r.text : undefined)
  const known = exact && r.text.indexOf('\t') === -1 ? r.text : undefined
  const parts = visualRows(pieces, room, known)
  if (spend(budget, lineCost(parts, bar, note, row))) return { r, i, gap, parts }
  return { r, i, gap, parts: note ? [] : plainParts(r.text) }
}

const diffShape = (style: Style, shown: DiffLine[], path: string | undefined, columns: number | undefined, budget: Budget, row: number): DiffShape => {
  const paint = diffPaint(style, String(Math.max(0, ...shown.map(r => r.num))).length)
  const segments = diffSegments(style, shown, path)
  const exact = drawnAsWritten(style, shown)
  const flags = wordFlags(shown, segments, exact)
  const room = codeRoom(paint, columns)
  return {
    paint,
    room,
    lines: shown.map((r, i) => shapedLine(style, paint, room, r, i, segments[i]!, flags[i] ?? null, i > 0 && r.hunk !== shown[i - 1]!.hunk, budget, row, exact)),
  }
}

const gapRow = (el: ElementTable, paint: DiffPaint, key: string): RenderElement => <el.Text key={key} dimColor>{paint.look === 'bar' ? '  ...' : '...'}</el.Text>

const TEXT_ROW = 2

const diffBody = (el: ElementTable, style: Style, shown: DiffLine[], path: string | undefined, columns: number | undefined, budget: Budget): RenderElement[] => {
  const { paint, lines } = diffShape(style, shown, path, columns, budget, 0)
  return lines.flatMap(({ r, i, parts, gap }) => [...(gap ? [gapRow(el, paint, `gap${i}`)] : []), ...lineRows(el, style, paint, r, i, parts)])
}

const NO_BG = {}

const lineText = (el: ElementTable, style: Style, paint: DiffPaint, r: DiffLine, key: string, k: number, part: Piece[], pad: number, fill = true, knownCode?: string): RenderNode[] => {
  const { Text } = el
  const bg = paint.tints[r.mark]
  const on = bg && fill ? { backgroundColor: bg } : NO_BG
  const code = knownCode ?? (bg ? onTint(style.theme.codeText, bg) : style.theme.codeText)
  return [
    ...(paint.look === 'bar' ? [<Text key={`${key}.b`} color={paint.marks[r.mark]} {...on}>{barOf(r.mark)}</Text>] : []),
    <Text key={`${key}.n`} dimColor {...on}>{heldLabel(style, numberOf(paint, r, k), r.text)}</Text>,
    <Text key={`${key}.m`} color={paint.marks[r.mark]} dimColor={r.mark === ' '} {...on}>{markOf(r.mark)}</Text>,
    <Text key={`${key}.c`} color={code} {...on}>{drawCode(el, style, part, bg, paint.words[r.mark], key)}</Text>,
    ...(bg && pad > 0 ? [<Text key={`${key}.p`} {...on}>{' '.repeat(pad)}</Text>] : []),
  ]
}

const diffText = (el: ElementTable, style: Style, shown: DiffLine[], path: string | undefined, columns: number | undefined, budget: Budget): RenderElement => {
  const { paint, room, lines: kept } = diffShape(style, shown, path, columns, budget, TEXT_ROW)
  const lead = (paint.look === 'bar' ? 2 : 0) + paint.gutter + 3
  const used = (part: Piece[]) => lead + (part.length ? width(part.map(p => p.text).join('')) : 1)
  const fits = room !== undefined && room >= DIFF_ROOM
  const span = !fits ? 0 : paint.look === 'full' ? lead + room : Math.max(0, ...kept.flatMap(l => l.parts.map(used)))
  const rows = kept.flatMap(({ r, i, parts, gap }) => [
    ...(gap ? [[gapRow(el, paint, `t${i}.g`)]] : []),
    ...parts.map((part, k) => lineText(el, style, paint, r, `t${i}.${k}`, k, part, span - used(part))),
  ])
  return <el.Text key="rows">{rows.flatMap((row, n) => (n ? ['\n', ...row] : row))}</el.Text>
}

const diffBox = (el: ElementTable, style: Style, rows: DiffLine[], fold: Fold, id: string, key: string, path: string | undefined, budget: Budget, columns: number | undefined, title?: string): RenderElement => {
  const { Box, Text } = el
  const t = style.theme
  const added = rows.filter(r => r.mark === '+').length
  const removed = rows.filter(r => r.mark === '-').length
  const total = realLines(rows)
  const toggle = total > DIFF_LINES ? fold?.(id, total - DIFF_LINES, `fold${key}`) : null
  const shown = firstLines(rows, toggle?.folded === false ? DIFF_MAX : DIFF_LINES)
  const hidden = total - realLines(shown)
  const marks = markColors(t)
  const frame = style.diffStyle === 'card' ? { borderStyle: 'round', borderColor: t.rule, paddingX: 1 } : {}
  const head = (
    <Text key="head">
      {title === undefined ? null : <Text color={t.path}>{style.pressPreview === true && toggle?.around ? `${title} ` : drawPieces(el, style, [{ text: title, path }, { text: ' ' }])}</Text>}
      <Text color={marks['+']} dimColor={added === 0}>{`+${added}`}</Text>
      <Text> </Text>
      <Text color={marks['-']} dimColor={removed === 0}>{`−${removed}`}</Text>
    </Text>
  )
  const press = style.pressPreview === true ? toggle?.around : undefined
  return (
    <Box key={`card${key}`} flexDirection="column" flexShrink={1} {...frame}>
      {press ? press(<Text key="all">{head}{'\n'}{diffText(el, style, shown, path, columns, budget)}</Text>, { inverse: false }) : [head, ...diffBody(el, style, shown, path, columns, budget)]}
      {hidden > 0 && toggle?.folded !== true ? <Text dimColor>{`… +${hidden} lines`}</Text> : null}
      {toggle?.element ?? null}
    </Box>
  )
}

const diffRow = (el: ElementTable, style: Style, cards: RenderElement[], below: boolean): RenderElement => (
  <el.Box flexDirection="row">
    <el.Text dimColor>{below ? '     ' : '  ⎿  '}</el.Text>
    <el.Box flexDirection="column" flexShrink={1} {...(style.diffStyle === 'full' ? { flexGrow: 1 } : { alignItems: 'flex-start' as const })}>{cards}</el.Box>
  </el.Box>
)

const editedIntoBeing = (output: unknown, rows: DiffLine[]): WholeFile | undefined => {
  const out = output as { filePath?: unknown; oldString?: unknown; originalFile?: unknown }
  const fresh = out.oldString === '' && (out.originalFile === null || out.originalFile === '') && rows.every(r => r.mark === '+' || r.mark === '\\')
  return fresh && typeof out.filePath === 'string' ? { kind: 'created', path: out.filePath, lines: rows.filter(r => r.mark === '+').map(r => r.text) } : undefined
}

const written = (output: unknown): WholeFile | undefined => {
  if (output === null || typeof output !== 'object') return undefined
  const out = output as { type?: unknown; filePath?: unknown; content?: unknown }
  return out.type === 'create' && typeof out.filePath === 'string' && typeof out.content === 'string' ? { kind: 'created', path: out.filePath, lines: lines(out.content) } : undefined
}

export const renderDiffCard = (el: ElementTable, style: Style, output: unknown, fold: Fold, id: string, columns?: number): RenderElement | undefined => {
  const budget = { left: DIFF_EXTRA }
  const write = written(output)
  if (write) return diffRow(el, style, [wholeFileCard(el, style, write, fold, id, '', budget, columns, false)], false)
  const rows = diffLines(output)
  if (rows === undefined) return undefined
  const made = editedIntoBeing(output, rows)
  const path = (output as { filePath?: unknown }).filePath
  return diffRow(el, style, [made ? wholeFileCard(el, style, made, fold, id, '', budget, columns) : diffBox(el, style, rows, fold, id, '', typeof path === 'string' ? path : undefined, budget, columns)], false)
}

type WholeFile = { kind: 'created' | 'deleted'; path: string; lines: string[] }

export type FileChange = { kind: 'modified'; path: string; rows: DiffLine[] } | WholeFile | { kind: 'renamed'; path: string; to: string }

export type BashEdits = { files: FileChange[]; more: number; shared: boolean; others?: string[] }

export const EDIT_NOTES = {
  first: 'every file that changed while this ran, by this command or anything else: a view of the changes, not an audit of the command',
  shared: 'another command ran in this repository at the same time, so changes by either may show under either one',
  tree: 'a git step in this command can move the working tree, so these may be its changes rather than edits',
} as const

export const bashEdits = (output: unknown): BashEdits | undefined => {
  if (output === null || typeof output !== 'object') return undefined
  const diff = (output as { bashEditDiff?: unknown }).bashEditDiff
  if (diff === null || typeof diff !== 'object') return undefined
  const { files, moreFiles, shared, changedFiles } = diff as { files?: unknown; moreFiles?: unknown; shared?: unknown; changedFiles?: unknown }
  if (!Array.isArray(files) || files.length === 0) return undefined
  const changed = files.map(fileChange)
  if (!changed.every((f): f is FileChange => f !== undefined)) return undefined
  const shown = renamed(changed)
  return { files: shown, more: typeof moreFiles === 'number' && moreFiles > 0 ? moreFiles : 0, shared: shared === true, others: otherPaths(shown, changedFiles) }
}

const otherPaths = (shown: FileChange[], changedFiles: unknown): string[] => {
  const known = new Set(shown.flatMap(f => (f.kind === 'renamed' ? [f.path, f.to] : [f.path])))
  const paths = Array.isArray(changedFiles) ? changedFiles.filter((p): p is string => typeof p === 'string' && !known.has(p)) : []
  return [...new Set(paths)]
}

const fileChange = (entry: unknown): FileChange | undefined => {
  const file = entry as { filePath?: unknown; hunks?: unknown; created?: unknown; deleted?: unknown } | null
  const kind = file?.created === true ? 'created' : file?.deleted === true ? 'deleted' : 'modified'
  const rows = kind !== 'modified' && Array.isArray(file?.hunks) && file.hunks.length === 0 ? [] : diffLines({ structuredPatch: file?.hunks })
  if (typeof file?.filePath !== 'string' || rows === undefined) return undefined
  if (kind === 'modified') return { kind, path: file.filePath, rows }
  const mark = kind === 'created' ? '+' : '-'
  return { kind, path: file.filePath, lines: rows.filter(r => r.mark === mark).map(r => r.text) }
}

const pairable = (file: FileChange): file is WholeFile => (file.kind === 'created' || file.kind === 'deleted') && file.lines.length > 0

const sameLines = (a: string[], b: string[]): boolean => a.length === b.length && a.every((line, i) => line === b[i])

const renamed = (files: FileChange[]): FileChange[] => {
  const paired = new Set<FileChange>()
  const out: FileChange[] = []
  for (const file of files) {
    if (paired.has(file)) continue
    const twin = pairable(file) ? files.find((other): other is WholeFile => !paired.has(other) && pairable(other) && other.kind !== file.kind && sameLines(other.lines, file.lines)) : undefined
    if (!twin) {
      out.push(file)
      continue
    }
    paired.add(file).add(twin)
    const [from, to] = file.kind === 'deleted' ? [file, twin] : [twin, file]
    out.push({ kind: 'renamed', path: from.path, to: to.path })
  }
  return out
}

export const withoutBashEdits = (output: unknown): unknown => {
  if (output === null || typeof output !== 'object') return output
  const { bashEditDiff: _, ...rest } = output as Record<string, unknown>
  return rest
}

export const hasShellOutput = (output: unknown): boolean => {
  const out = output !== null && typeof output === 'object' ? (output as Record<string, unknown>) : {}
  return lines(out.stdout).length + lines(out.stderr).length > 0
}

const PREVIEW_LINES = 10

export const lineCount = (n: number): string => (n === 0 ? 'empty' : `${n} ${n === 1 ? 'line' : 'lines'}`)

const BAND_SHARE = 0.12
const BAND_FLOOR = 0.06
export const BAND_STEP = 1.2
const BAND_MOST = 0.4

const previewInks = (theme: Theme): string[] =>
  [theme.codeText, ...Object.values(PRISM_COLORS).map(k => theme[k])].filter((c): c is string => c !== undefined && HEX.test(c))

const stepped = (share: number, by: number): number => Math.round((share + by) * 100) / 100

const bandFrom = (background: string, text: string, step = BAND_STEP): string => {
  let share = 0.02
  while (share < BAND_MOST && contrast(tint(background, text, share)!, background) < step) share = stepped(share, 0.01)
  return tint(background, text, share)!
}

export const previewBand = (theme: Theme, background?: string): string | undefined => {
  const text = theme.codeText
  if (!text || !HEX.test(text)) return undefined
  if (background && HEX.test(background)) return bandFrom(background, text)
  const base = contrast(text, '#000000') >= contrast(text, '#ffffff') ? '#000000' : '#ffffff'
  const inks = previewInks(theme).filter(c => contrast(c, base) >= TEXT_CONTRAST)
  let share = BAND_SHARE
  while (share > BAND_FLOOR && inks.some(c => contrast(c, tint(base, text, share)!) < TEXT_CONTRAST)) share = stepped(share, -0.01)
  return tint(base, text, share)
}

const PREVIEW_ROW = 4
const PLAIN_LINE = 7

const previewRows = (pieces: Piece[], text: string, room: number | undefined, budget: Budget): Piece[][] => {
  const rich = visualRows(pieces, room)
  if (spend(budget, Math.max(0, rich.reduce((n, part) => n + PREVIEW_ROW + partCost(part), 0) - PLAIN_LINE))) return rich
  return [tabbed(plainParts(text)[0]!)]
}

const previewText = (el: ElementTable, style: Style, path: string, shown: string[], key: string, band: string | undefined, columns: number | undefined, budget: Budget): RenderNode[] => {
  const gutter = String(shown.length).length
  const room = columns === undefined ? undefined : columns - 5 - gutter - 2
  return filePieces(style, path, shown).flatMap((pieces, i) =>
    previewRows(pieces, shown[i]!, room, budget).flatMap((part, k) => [
      ...(i || k ? ['\n'] : []),
      ...numberedLine(el, style, k ? ' '.repeat(gutter + 2) : `${String(i + 1).padStart(gutter)}  `, part, `${key}.${i}.${k}`, band),
    ]))
}

const wholeHead = (el: ElementTable, style: Style, file: WholeFile, band?: string): RenderElement => (
  <el.Text key="head">
    {band ? <el.Text {...onBand(style.theme.codeText, band)}>{'Created '}</el.Text> : file.kind === 'created' ? 'Created ' : 'Deleted '}
    <el.Text color={style.theme.path} {...lift(style.theme.path, band)}>{shortPath(style, file.path)}</el.Text>
    <el.Text dimColor {...muted(style, band)}>{` (${lineCount(file.lines.length)})`}</el.Text>
  </el.Text>
)

type RowsOf = { marked: boolean; press: boolean; band: string | undefined; columns: number | undefined; budget: Budget }

const wholeRows = (el: ElementTable, style: Style, file: WholeFile, shown: number, { marked, press, band, columns, budget }: RowsOf): RenderElement | null => {
  const lines = file.lines.slice(0, shown)
  if (lines.length === 0) return null
  if (!marked) return <el.Text key="rows">{previewText(el, style, file.path, lines, 'rows', band, columns, budget)}</el.Text>
  const diff = lines.map((text, i): DiffLine => ({ mark: file.kind === 'created' ? '+' : '-', num: i + 1, text, hunk: 0 }))
  return press ? diffText(el, style, diff, file.path, columns, budget) : <el.Box key="rows" flexDirection="column">{diffBody(el, style, diff, file.path, columns, budget)}</el.Box>
}

type Toggle = ReturnType<Fold>

const wholeToggle = (fold: Fold, file: WholeFile, head: RenderElement, id: string, key: string): Toggle => {
  const n = file.lines.length
  if (file.kind === 'created') return n > PREVIEW_LINES ? fold(id, n - PREVIEW_LINES, `fold${key}`) : null
  return n > 0 ? fold(id, n, `fold${key}`, { label: `show ${lineCount(n)}`, face: () => head }) : null
}

const wholeBody = (el: ElementTable, style: Style, file: WholeFile, head: RenderElement, rows: RenderElement | null, toggle: Toggle, band: string | undefined): (RenderElement | null)[] | RenderElement => {
  const press = style.pressPreview === true ? toggle?.around : undefined
  const hover = { inverse: false, ...(band ? { backgroundColor: band } : {}) }
  if (press && file.kind === 'created') return press(<el.Text key="all">{wholeHead(el, style, file, band)}{rows ? ['\n', rows] : null}</el.Text>, hover)
  return [toggle?.faced ? toggle.element : head, rows && press ? press(rows, hover) : rows]
}

const wholeFileCard = (el: ElementTable, style: Style, file: WholeFile, fold: Fold, id: string, key: string, budget: Budget, columns: number | undefined, marked = true): RenderElement => {
  const n = file.lines.length
  const created = file.kind === 'created'
  const head = wholeHead(el, style, file)
  const toggle = wholeToggle(fold, file, head, id, key)
  const shown = Math.min(n, toggle?.folded === false ? DIFF_MAX : created ? PREVIEW_LINES : 0)
  const press = style.pressPreview === true && toggle?.around !== undefined
  const band = press && !marked ? previewBand(style.theme, style.background) : undefined
  const rows = wholeRows(el, style, file, shown, { marked, press, band, columns, budget })
  const rest = n > shown && (toggle ? !toggle.folded : created)
  return (
    <el.Box key={`file${key}`} flexDirection="column">
      {wholeBody(el, style, file, head, rows, toggle, band)}
      {rest ? <el.Text key="rest" dimColor>{`… +${n - shown} lines`}</el.Text> : null}
      {toggle && !toggle.faced ? toggle.element : null}
    </el.Box>
  )
}

const renamedLine = (el: ElementTable, style: Style, from: string, to: string, key: string): RenderElement => (
  <el.Text key={`file${key}`}>
    {'Renamed '}
    <el.Text color={style.theme.path}>{shortPath(style, from)}</el.Text>
    {' → '}
    <el.Text color={style.theme.path}>{shortPath(style, to)}</el.Text>
  </el.Text>
)

const OTHERS_SHOWN = 3

const pathText = (el: ElementTable, style: Style, path: string, linked: boolean, key = 'path'): RenderElement => (
  <el.Text key={key} color={style.theme.path}>{linked ? drawPieces(el, style, [{ text: shortPath(style, path), path }]) : shortPath(style, path)}</el.Text>
)

const changeCounts = (el: ElementTable, style: Style, rows: DiffLine[]): RenderElement[] => {
  const marks = markColors(style.theme)
  const added = rows.filter(r => r.mark === '+').length
  const removed = rows.filter(r => r.mark === '-').length
  return [
    ...(added ? [<el.Text key="added" color={marks['+']}>{` +${added}`}</el.Text>] : []),
    ...(removed ? [<el.Text key="removed" color={marks['-']}>{` −${removed}`}</el.Text>] : []),
  ]
}

const listedFile = (el: ElementTable, style: Style, file: FileChange, key: string): RenderElement => {
  if (file.kind === 'renamed') return renamedLine(el, style, file.path, file.to, key)
  const verb = file.kind === 'modified' ? 'Updated' : file.kind === 'created' ? 'Created' : 'Deleted'
  const tail = file.kind === 'modified' ? changeCounts(el, style, file.rows) : [<el.Text key="lines" dimColor>{` (${lineCount(file.lines.length)})`}</el.Text>]
  return <el.Text key={`file${key}`}>{`${verb} `}{pathText(el, style, file.path, file.kind !== 'deleted')}{tail}</el.Text>
}

const otherFiles = (el: ElementTable, style: Style, edits: BashEdits): RenderElement[] => {
  if (!edits.more) return []
  const shown = (edits.others ?? []).slice(0, OTHERS_SHOWN)
  const rest = edits.more - shown.length
  return [
    <el.Text key="more" dimColor>{`… +${edits.more} ${edits.more === 1 ? 'file' : 'files'} changed`}</el.Text>,
    ...shown.map((path, i) => pathText(el, style, path, true, `other${i}`)),
    ...(shown.length && rest > 0 ? [<el.Text key="others" dimColor>{`… +${rest} more`}</el.Text>] : []),
  ]
}

const editCard = (el: ElementTable, style: Style, file: FileChange, fold: Fold, id: string, i: number, budget: Budget, columns: number | undefined): RenderElement =>
  file.kind === 'modified' ? diffBox(el, style, file.rows, fold, `${id}:${i}`, String(i), file.path, budget, columns, shortPath(style, file.path))
  : file.kind === 'renamed' ? renamedLine(el, style, file.path, file.to, String(i))
  : wholeFileCard(el, style, file, fold, `${id}:${i}`, String(i), budget, columns)

const moreFiles = (el: ElementTable, more: number): RenderElement[] => (more ? [<el.Text key="more" dimColor>{`… +${more} more ${more === 1 ? 'file' : 'files'}`}</el.Text>] : [])

export const renderBashEdits = (el: ElementTable, style: Style, edits: BashEdits, fold: Fold, id: string, below = false, notes: readonly string[] = [], columns?: number): RenderElement => {
  if (style.shellEdits === 'list') return diffRow(el, style, [...edits.files.map((file, i) => listedFile(el, style, file, String(i))), ...otherFiles(el, style, edits), ...editNoteLines(el, notes)], below)
  const budget = { left: DIFF_EXTRA }
  const cards = edits.files.map((file, i) => editCard(el, style, file, fold, id, i, budget, columns))
  return diffRow(el, style, [...cards, ...moreFiles(el, edits.more), ...editNoteLines(el, notes)], below)
}

const editNoteLines = (el: ElementTable, notes: readonly string[]): RenderElement[] => notes.map((note, i) => <el.Text key={`note${i}`} dimColor>{`(${note})`}</el.Text>)

const TREE_MOVERS = new Set(['checkout', 'switch', 'stash', 'pull', 'merge', 'rebase', 'reset', 'restore', 'clean', 'cherry-pick', 'revert'])

const gitSubcommand = (args: string[]): string | undefined => {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!
    if (!arg.startsWith('-')) return arg
    if (arg === '-C' || arg === '-c') i++
  }
  return undefined
}

export const editNotes = (edits: BashEdits, first: boolean, command?: string): string[] => [
  ...(first ? [EDIT_NOTES.first] : []),
  ...(edits.shared ? [EDIT_NOTES.shared] : []),
  ...(command !== undefined && movesTree(command) ? [EDIT_NOTES.tree] : []),
]

export const movesTree = (command: string): boolean =>
  parseShell(command).segments.some(({ words }) => {
    const argv = commandWords(words)
    const [name, ...rest] = argv[0] === 'sudo' ? argv.slice(1) : argv
    return name?.split('/').pop() === 'git' && TREE_MOVERS.has(gitSubcommand(rest) ?? '')
  })

const NOISE_LINES = /^((Error:\s*)?Exit code \d+|at\s+(\S+\s+\()?\S+:\d+(:\d+)?\)?|Node\.js v\d.*|exit status \d+|\.\.\. \d+ more)$/i

const REFUSAL = /^(Error:\s*)?(The user doesn't want to proceed|Permission (for|to) .*\bdenied|The server-side auto mode classifier|\S+ hook error:)/i

export const refusalReason = (output: unknown): string | undefined => {
  if (typeof output !== 'string' || /^(Error:\s*)?Exit code \d+/m.test(output) || !REFUSAL.test(output)) return undefined
  return output.replace(CONTROL, '').replace(/\s+/g, ' ').trim()
}

export const rememberCall = (calls: Set<string>, id: string, limit = 2000): void => {
  calls.delete(id)
  calls.add(id)
  if (calls.size > limit) calls.delete(calls.values().next().value!)
}

export type CallWatch = { running: Set<string>; done: Set<string>; dropped: Set<string> }

type WatchedCall = { tool_use_id?: string; tool: string; input: unknown; isRunning: boolean }

const callFields = (tool: string, input: unknown): Record<string, unknown> => ({ ...(input !== null && typeof input === 'object' ? input : {}), tool })

export const watchCalls = (watch: CallWatch, calls: readonly WatchedCall[]): { moved: boolean; finished: Record<string, unknown>[] } => {
  let moved = false
  const finished: Record<string, unknown>[] = []
  for (const { tool_use_id: id, tool, input, isRunning } of calls) {
    if (!id) continue
    const live = isRunning && !watch.done.has(id) && !watch.dropped.has(id)
    moved ||= watch.running.has(id) !== live
    if (live) watch.running.add(id)
    else watch.running.delete(id)
    if (isRunning || watch.done.has(id)) continue
    rememberCall(watch.done, id)
    finished.push(callFields(tool, input))
  }
  return { moved, finished }
}

export const dropRunning = (watch: CallWatch): void => {
  for (const id of watch.running) rememberCall(watch.dropped, id)
  watch.running.clear()
}

export const SCRIPT_TOOL = 'REPL'

export const SCRIPT_SHOW = 30

export type ScriptStatus = 'running' | 'done' | 'failed'

export type Script = { id: string; code: string; status: ScriptStatus }

export type ScriptParts = { lines: string[]; copy: RenderElement | null; fold: ReturnType<Fold>; status: ScriptStatus; columns: number }

const scriptTitle = (lines: readonly string[]) => `Code · ${lineCount(lines.length)}`

const scriptRows = (el: ElementTable, style: Style, parts: ScriptParts, room: number): RenderElement[] =>
  codeRows(el, style, parts.lines, parts.fold?.folded ? SCRIPT_SHOW : parts.lines.length, 'javascript', false, Math.max(8, room), 'script')

const buttonWidth = (button: RenderElement): number => (button.type === 'Button' && button.props.plain ? width(button.props.label ?? '') : width(buttonText(button) ?? ''))

const cutTo = (text: string, room: number): string => {
  if (width(text) <= room) return text
  let kept = ''
  for (const g of graphemes(text)) {
    if (width(kept + g) > room - 1) break
    kept += g
  }
  return `${kept}…`
}

const frameScript = (el: ElementTable, style: Style, parts: ScriptParts): RenderElement => {
  const { Box, Text } = el
  const color = style.theme.codeBorder ?? style.theme.accent
  const title = scriptTitle(parts.lines)
  const toggle = parts.fold?.element ?? null
  if (style.nativeCode) {
    return (
      <Box flexDirection="column" alignSelf="flex-start" borderStyle="round" borderColor={color} paddingX={1}>
        <Box flexDirection="row" justifyContent="space-between" columnGap={2}><Text color={style.theme.codeComment}>{title}</Text>{parts.copy}</Box>
        {scriptRows(el, style, parts, parts.columns - 4)}
        {toggle}
      </Box>
    )
  }
  const copyWidth = parts.copy ? buttonWidth(parts.copy) + 2 : 0
  const wide = Math.min(parts.columns, Math.max(width(title) + copyWidth + 7, widestLine(parts.lines.join('\n')) + 4))
  const copy = width(title) + copyWidth + 7 <= wide ? parts.copy : null
  const head = cutTo(title, wide - 7)
  const side = (key: string, body: RenderNode) => (
    <Box key={key} flexDirection="row" width={wide}>
      <Text color={color}>│ </Text>
      <Box width={wide - 4} overflow="hidden">{body}</Box>
      <Text color={color}> │</Text>
    </Box>
  )
  return (
    <Box flexDirection="column" width={wide}>
      <Box flexDirection="row" width={wide}>
        <Text color={color}>╭─ </Text>
        <Text color={style.theme.codeComment}>{head}</Text>
        <Text color={color}>{` ${'─'.repeat(Math.max(1, wide - 6 - width(head) - (copy ? copyWidth : 0)))}${copy ? ' ' : ''}`}</Text>
        {copy}
        <Text color={color}>{copy ? ' ─╮' : '─╮'}</Text>
      </Box>
      {scriptRows(el, style, parts, wide - 4).map((row, i) => side(`r${i}`, row))}
      {toggle ? side('more', toggle) : null}
      <Text color={color}>{`╰${'─'.repeat(wide - 2)}╯`}</Text>
    </Box>
  )
}

const railScript = (el: ElementTable, style: Style, parts: ScriptParts): RenderElement => {
  const { Box, Text } = el
  const fill = style.theme.codeFill ?? previewBand(style.theme, style.background)
  const rail = (key: string, body: RenderNode | null) => (
    <Box key={key} flexDirection="row">
      <Text color={style.theme.accent}>▌ </Text>
      {body}
    </Box>
  )
  return (
    <Box flexDirection="column" alignSelf="flex-start" {...(fill ? { backgroundColor: fill } : {})}>
      <Box flexDirection="row" justifyContent="space-between" columnGap={2}>
        {rail('head', <Text color={style.theme.codeComment}>{scriptTitle(parts.lines)}</Text>)}
        {parts.copy}
      </Box>
      {scriptRows(el, style, parts, parts.columns - 2).map((row, i) => rail(`r${i}`, row))}
      {parts.fold ? rail('fold', parts.fold.element) : null}
    </Box>
  )
}

const barScript = (el: ElementTable, style: Style, parts: ScriptParts): RenderElement => {
  const { Box, Text } = el
  const fill = style.theme.codeFill ?? previewBand(style.theme, style.background)
  return (
    <Box flexDirection="column">
      <Box flexDirection="row" justifyContent="space-between" columnGap={2} backgroundColor={style.theme.accent}>
        <Text inverse bold color={style.theme.accent}>{`▶ ${scriptTitle(parts.lines)} · ${parts.status}`}</Text>
        {parts.copy}
      </Box>
      <Box flexDirection="column" paddingX={1} {...(fill ? { backgroundColor: fill } : {})}>
        {scriptRows(el, style, parts, parts.columns - 2)}
        {parts.fold?.element ?? null}
      </Box>
    </Box>
  )
}

const chipParts = (lines: readonly string[], folded: boolean, columns: number) => {
  const head = `${folded ? '▸' : '▾'} ${scriptTitle(lines)}`
  return { head, shown: cutTo((lines.find(line => line.trim()) ?? '').trim(), columns - width(head) - 5) }
}

export const chipLabel = (lines: readonly string[], columns: number): string => {
  const { head, shown } = chipParts(lines, true, columns)
  return shown ? `${head} · ${shown} …` : head
}

export const scriptChip = (el: ElementTable, style: Style, lines: readonly string[], folded: boolean, columns: number): RenderElement => {
  const { Text } = el
  const { head, shown } = chipParts(lines, folded, columns)
  return (
    <Text>
      <Text color={style.theme.accent}>{head}</Text>
      {folded && shown ? <Text color={style.theme.codeComment}>{` · ${shown} …`}</Text> : null}
    </Text>
  )
}

const chipScript = (el: ElementTable, style: Style, parts: ScriptParts): RenderElement => {
  const { Box } = el
  const open = parts.fold !== null && !parts.fold.folded
  return (
    <Box flexDirection="column">
      <Box flexDirection="row" columnGap={2}>
        {parts.fold?.element ?? scriptChip(el, style, parts.lines, true, parts.columns)}
        {open ? parts.copy : null}
      </Box>
      {open ? <Box flexDirection="column" paddingLeft={2}>{codeRows(el, style, parts.lines, parts.lines.length, 'javascript', false, parts.columns - 2, 'script')}</Box> : null}
    </Box>
  )
}

const SCRIPT_LOOKS: Record<Style['scriptStyle'], (el: ElementTable, style: Style, parts: ScriptParts) => RenderElement> = { frame: frameScript, rail: railScript, bar: barScript, chip: chipScript }

export const drawScript = (el: ElementTable, style: Style, parts: ScriptParts, key: string): RenderElement => (
  <el.Box key={key} flexDirection="column" paddingLeft={2}>
    {SCRIPT_LOOKS[style.scriptStyle](el, style, { ...parts, columns: parts.columns - 2 })}
  </el.Box>
)

export const scriptLines = (code: string): string[] | undefined => {
  const clean = code.replace(CONTROL, '').replace(/\s+$/, '')
  return clean.trim() ? clean.split('\n') : undefined
}

export const errorReason = (output: unknown): string | undefined => {
  const out = output !== null && typeof output === 'object' ? (output as Record<string, unknown>) : {}
  const text = typeof output === 'string' ? output : typeof out.stderr === 'string' && out.stderr.trim() ? out.stderr : out.stdout
  if (typeof text !== 'string') return undefined
  return text.replace(CONTROL, '').split('\n').map(l => l.trim()).filter(l => l !== '' && !NOISE_LINES.test(l)).at(-1)
}

export const renderFailure = (el: ElementTable, style: Style, output: unknown, key?: string): RenderElement | undefined => {
  const refusal = refusalReason(output)
  const reason = refusal ?? errorReason(output)
  if (reason === undefined) return undefined
  const chat = style.toolStyle === 'chat'
  const shown = refusal ?? shortenPaths(reason, style)
  return (
    <el.Box key={key} flexDirection="row" width="100%" justifyContent={chat ? 'flex-end' : 'flex-start'}>
      <el.Text color={style.theme.codeFlag} wrap={refusal === undefined ? 'truncate-middle' : 'wrap'}>{`${chat ? '' : heldLabel(style, '  ⎿ ', shown)}${shown}`}</el.Text>
    </el.Box>
  )
}

const shellLabel = (call: ToolRow, style: Style): string => {
  const command = field(call.input, 'command') ?? ''
  const plain = call.tool === 'Bash' ? describeShell(command, style) : undefined
  if (plain) return plain
  const description = field(call.input, 'description')
  if (description === undefined) return `Ran ${shortenPaths(command.split('\n')[0]!, style)}`
  const programs = call.tool === 'Bash' ? programsOf(command) : []
  return programs.length ? `${description} · ${programs.join(', ')}` : description
}

const callPieces = (call: ToolRow, style: Style): LinkPiece[] => {
  if (call.tool === 'Bash' || call.tool === 'PowerShell') return [{ text: shellLabel(call, style) }]
  if (call.tool === 'Grep') {
    const pattern = field(call.input, 'pattern')
    const path = field(call.input, 'path')
    if (pattern !== undefined) return path === undefined ? [{ text: `Searched . for "${pattern}"` }] : [{ text: 'Searched ' }, { text: shortTarget(style, path), path }, { text: ` for "${pattern}"` }]
  }
  const verb = call.tool === 'Skill' ? 'Loaded skill' : VERBS[call.tool] ?? call.tool.replace(MCP_PREFIX, '$1 ')
  const target = field(call.input, ...TARGET_FIELDS)
  const args = call.tool === 'Skill' ? field(call.input, 'args') : undefined
  if (target === undefined) return [{ text: [verb, mcpArgs(call.tool, call.input)].filter(Boolean).join(' ') }]
  const path = toolPath(call.tool, PATH_FIELDS.some(k => field(call.input, k) === target) ? target : undefined)
  return [{ text: `${verb} ` }, { text: shortTarget(style, target), path }, ...(args ? [{ text: ` ${args}` }] : [])]
}

const quietToolRow = (el: ElementTable, style: Style, row: ToolRow, columns: number): RenderElement => {
  const t = style.theme
  const dot = statusColor(t, row)
  const pieces = callPieces(row, style)
  const label = `${pieceText(pieces)}${row.isInterrupted ? ' interrupted' : row.isErrored ? ' failed' : ''}`
  return toolLayout(el, style, columns, label, dot, row.isRunning, (
    <el.Text wrap="truncate-end" dimColor={toolDim(style)}>
      {drawPieces(el, style, pieces)}
      {row.isInterrupted ? <el.Text dimColor> interrupted</el.Text> : row.isErrored ? <el.Text color={t.codeFlag}> failed</el.Text> : null}
    </el.Text>
  ))
}

export const renderToolRow = (el: ElementTable, style: Style, row: ToolRow, columns = DEFAULT_COLUMNS): RenderElement => {
  if (style.toolOutput !== 'full') return quietToolRow(el, style, row, columns)
  const { Text } = el
  const t = style.theme
  const isShell = row.tool === 'Bash' || row.tool === 'PowerShell'
  const verb = VERBS[row.tool] ?? row.tool.replace(MCP_PREFIX, '$1 ')
  const found = rowTarget(style, row, isShell)
  const target = found.target
  const dot = statusColor(t, row)
  const isPath = target !== undefined && (found.path !== undefined || /^(~|\.{0,2}\/|[A-Za-z]:\\)/.test(target))

  const label = `${verb}${target === undefined ? "" : ` ${target}`}${row.isInterrupted ? " interrupted" : row.isErrored ? " failed" : ""}`
  return toolLayout(el, style, columns, label, dot, row.isRunning, (
      <Text wrap="truncate-end" dimColor={toolDim(style)}>
        <Text bold={!toolDim(style)} dimColor={toolDim(style)}>{verb}</Text>
        {target === undefined ? null : <Text> </Text>}
        {target === undefined ? null : isShell ? codeLine(el, style, target, 'bash', 'cmd') : <Text color={isPath ? t.path : t.inlineCode} dimColor={toolDim(style)}>{drawPieces(el, style, [{ text: target, path: toolPath(row.tool, found.path) }])}</Text>}
        {row.isInterrupted ? <Text dimColor> interrupted</Text> : row.isErrored ? <Text color={t.codeFlag}> failed</Text> : null}
      </Text>
  ))
}

const READ_TOOLS = new Set(['Read', 'Grep', 'Glob', 'LS', 'NotebookRead', 'WebFetch', 'WebSearch', 'Skill'])

const READ_COMMANDS = new Set([
  'awk', 'basename', 'cat', 'cd', 'column', 'cut', 'diff', 'dirname', 'du', 'echo', 'file', 'find', 'grep', 'head', 'jq', 'less',
  'ls', 'nl', 'pdftotext', 'printf', 'pwd', 'readlink', 'realpath', 'rg', 'sed', 'sort', 'stat', 'tail', 'test', 'tr', 'tree',
  'true', 'uniq', 'wc', 'which',
])

const READ_SUBCOMMANDS: Record<string, RegExp> = {
  git: /^(log|show|diff|status|blame|grep|ls-files|rev-parse|branch --show-current)\b/,
  gh: /^((pr|issue|run|release) (view|list|diff|checks)|search)\b/,
}

const flagValue = (args: string[], i: number, flag: string): string => {
  const arg = args[i]!
  return arg === flag ? (args[i + 1] ?? '') : arg.slice(flag.length).replace(/^=/, '')
}

const ghApiReadsOnly = (rest: string[]): boolean =>
  !rest.some((a, i) => {
    if (/^(-[fF]|--field|--raw-field|--input)/.test(a)) return true
    if (!/^(-X|--method)/.test(a)) return false
    return !/^GET$/i.test(flagValue(rest, i, a.startsWith('--') ? '--method' : '-X'))
  })

type ShellPart = { words: string[]; piped: boolean }

const HEREDOC = /<<(?!<)-?\s*(['"]?)([A-Za-z_][\w-]*)\1/g

const dropHeredocBodies = (command: string): string => {
  const lines = command.split('\n')
  const out: string[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    out.push(line)
    for (const [, , end] of line.matchAll(HEREDOC)) {
      while (i + 1 < lines.length && lines[i + 1]!.trim() !== end) i++
      i++
    }
  }
  return out.join('\n')
}

const parseShell = (source: string): { segments: ShellPart[]; redirects: boolean } => {
  const command = dropHeredocBodies(source)
  const segments: ShellPart[] = [{ words: [], piped: false }]
  let word = ''
  let quote = ''
  let started = false
  let redirects = false
  const current = () => segments[segments.length - 1]!
  const endWord = () => {
    if (started) current().words.push(word)
    word = ''
    started = false
  }
  const endSegment = (piped: boolean) => {
    endWord()
    if (current().words.length) segments.push({ words: [], piped })
    else current().piped = piped
  }
  for (let i = 0; i < command.length; i++) {
    const ch = command[i]!
    if (quote) {
      if (ch === quote) quote = ''
      else if (ch === '\\' && quote === '"' && /[$`"\\\n]/.test(command[i + 1] ?? '')) word += command[++i]
      else word += ch
    } else if (ch === '"' || ch === "'") {
      quote = ch
      started = true
    } else if (ch === '\\' && command[i + 1] === '\n') {
      i++
    } else if (ch === '\\' && i + 1 < command.length) {
      word += command[++i]
      started = true
    } else if (ch === '\n' || ch === ';') {
      endSegment(false)
    } else if (ch === '&' && command[i + 1] === '&') {
      i++
      endSegment(false)
    } else if (ch === '&' && command[i + 1] !== '>' && command[i - 1] !== '|' && command[i - 1] !== '>') {
      endSegment(false)
    } else if (ch === '|') {
      const or = command[i + 1] === '|'
      if (or) i++
      endSegment(!or)
    } else if (ch === '>' || ch === '<') {
      const harmless = ch === '>' && /^(&\d|\s*\/dev\/null)/.exec(command.slice(i + 1))
      if (harmless) i += harmless[0].length
      else redirects = true
      if (/^(\d|&)$/.test(word)) {
        word = ''
        started = false
      }
      endWord()
    } else if (/\s/.test(ch)) {
      endWord()
    } else {
      word += ch
      started = true
    }
  }
  endWord()
  return { segments: segments.filter(s => s.words.length), redirects }
}

const isAssignment = (word: string) => /^[A-Za-z_][A-Za-z0-9_]*=/.test(word)

const LEADING_KEYWORDS = new Set(['do', 'then', 'else', 'elif', 'if', 'while', 'until', '!', '{', '(', 'time'])
const HEADER_KEYWORDS = new Set(['for', 'select', 'done', 'fi', 'esac', '}', ')'])

const commandWords = (words: string[]) => {
  let i = 0
  while (i < words.length && (isAssignment(words[i]!) || LEADING_KEYWORDS.has(words[i]!))) i++
  return HEADER_KEYWORDS.has(words[i] ?? '') ? [] : words.slice(i)
}

const readsOnly = ({ words }: ShellPart): boolean => {
  const [name, ...rest] = commandWords(words)
  if (name === undefined) return true
  const args = rest.join(' ')
  if (name === 'gh' && rest[0] === 'api') return ghApiReadsOnly(rest.slice(1))
  if (Object.hasOwn(READ_SUBCOMMANDS, name)) return READ_SUBCOMMANDS[name]!.test(args) && !(name === 'git' && rest.some(a => /^--output\b/.test(a)))
  if (!READ_COMMANDS.has(name)) return false
  if (name === 'sed') {
    const [script, ...files] = rest.filter(a => a !== '-n')
    return script !== undefined && /^\d+(,\d+)?p$/.test(script) && files.every(f => !f.startsWith('-'))
  }
  if (name === 'find') return !rest.some(a => /^-(delete|exec|execdir|ok|okdir|fprint|fprint0|fprintf|fls)$/.test(a))
  if (name === 'awk') return !rest.some(a => /^(-f|--file|-i|--include|-E|--exec|-l|--load)/.test(a)) && !/system\s*\(|getline|@(include|load)|[|>]/.test(args)
  if (name === 'sort') return !rest.some(a => /^(-[A-Za-z]*o|--output)/.test(a))
  if (name === 'uniq') return operandsOf(name, rest).length < 2
  if (name === 'tree') return !rest.some(a => /^(-o|--output)/.test(a))
  if (name === 'rg') return !rest.some(a => /^--pre/.test(a))
  if (name === 'pdftotext') return rest.at(-1) === '-'
  return true
}

export const isReadOnlyCall = (tool: string, input: unknown): boolean => {
  if (READ_TOOLS.has(tool)) return true
  if (tool !== 'Bash' && tool !== 'PowerShell') return false
  const command = field(input, 'command')
  if (command === undefined) return false
  if (/\$\(|`|<<|\btee\b/.test(command)) return false
  const shell = parseShell(command)
  return !shell.redirects && shell.segments.every(readsOnly)
}

const TRIVIAL_PROGRAMS = new Set(['cd', 'echo', 'export', 'printf', 'pwd', 'set', 'test', 'true'])

export const programsOf = (command: string): string[] => {
  const names: string[] = []
  for (const part of parseShell(command).segments) {
    const name = commandWords(part.words)[0]?.split('/').pop()
    if (name && !TRIVIAL_PROGRAMS.has(name) && !names.includes(name)) names.push(name)
  }
  return names.length > 3 ? [...names.slice(0, 3), '…'] : names
}

export const shortenPaths = (text: string, places: Places): string => {
  const prefix = (path: string) => new RegExp(`(?<![\\w.~:/-])${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/`, 'g')
  let out = text
  if (places.cwd) out = out.replace(prefix(places.cwd), '')
  if (places.home) out = out.replace(prefix(places.home), '~/')
  return out.replace(/(?<![\w.~:/-])\/[^\s'"`;|&<>()]+/g, compactPath)
}

const VALUE_FLAGS: Record<string, Set<string>> = {
  grep: new Set(['-A', '-B', '-C', '-m', '-e', '-f', '--max-count', '--include', '--exclude', '--exclude-dir']),
  rg: new Set(['-A', '-B', '-C', '-m', '-e', '-f', '-g', '-t', '--type', '--glob', '--max-count', '--max-depth']),
  tree: new Set(['-L', '-P', '-I']),
  uniq: new Set(['-f', '-s', '-w']),
}

const operandsOf = (name: string, args: string[]): string[] => {
  const valued = VALUE_FLAGS[name]
  const out: string[] = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!
    if (valued?.has(a)) i++
    else if (!a.startsWith('-')) out.push(a)
  }
  return out
}

const describeCommand = (name: string, args: string[], places: Places): string | undefined => {
  const files = (list: string[]) => list.map(f => shortTarget(places, f)).join(', ')
  const ops = operandsOf(name, args)
  if (TRIVIAL_PROGRAMS.has(name)) return ''
  if (name === 'sed') {
    const range = args.find(a => /^\d+(,\d+)?p$/.test(a))
    const targets = ops.filter(a => a !== range)
    if (!range || !targets.length) return undefined
    const [from, to] = range.slice(0, -1).split(',')
    return `Read ${files(targets)} lines ${from}${to ? `–${to}` : ''}`
  }
  if (name === 'cat' || name === 'less' || name === 'nl') return ops.length ? `Read ${files(ops)}` : undefined
  if (name === 'pdftotext') return ops.length ? `Read ${files(ops.slice(0, 1))}` : undefined
  if (name === 'head' || name === 'tail') {
    const targets = ops.filter(a => !/^\d+$/.test(a))
    return targets.length ? `Read ${name === 'head' ? 'start' : 'end'} of ${files(targets)}` : undefined
  }
  if (name === 'grep' || name === 'rg') {
    const e = args.indexOf('-e')
    const pattern = e >= 0 ? args[e + 1] : ops[0]
    const paths = e >= 0 ? ops : ops.slice(1)
    return pattern === undefined ? undefined : `Searched ${paths.length ? files(paths) : '.'} for "${pattern}"`
  }
  if (name === 'ls' || name === 'tree') return `Listed ${ops.length ? files(ops) : '.'}`
  if (name === 'find') return `Listed ${args[0] && !args[0].startsWith('-') ? files([args[0]]) : '.'}`
  if (name === 'wc') return ops.length ? `Counted ${files(ops)}` : undefined
  return undefined
}

export const describeShell = (command: string, places: Places = { cwd: '', home: '' }): string | undefined => {
  if (!isReadOnlyCall('Bash', { command })) return undefined
  const vars = new Map<string, string>()
  const expand = (w: string) => w.replace(/\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?/g, (m, v: string) => vars.get(v) ?? m)
  const parts: string[] = []
  for (const segment of parseShell(command).segments) {
    const words = commandWords(segment.words)
    if (!words.length) {
      for (const w of segment.words.filter(isAssignment)) vars.set(w.slice(0, w.indexOf('=')), expand(w.slice(w.indexOf('=') + 1)))
      continue
    }
    if (segment.piped) continue
    const [name, ...args] = words.map(expand)
    if (args.some(a => /\$\{?[A-Za-z_]/.test(a))) return undefined
    const text = describeCommand(name!, args, places)
    if (text === undefined) return undefined
    if (text) parts.push(text)
  }
  return parts.length ? parts.join(' · ') : undefined
}

const OUTPUT_LINES = 120

const lines = (value: unknown): string[] => (typeof value === 'string' && value !== '' ? value.replace(CONTROL, '').replace(/\n$/, '').split('\n') : [])

const BOX_INDENT = 2

const SHELL_FRAME = BOX_INDENT + 4

const COMMAND_LEAD = 2

type HeldPiece = Piece & { bold?: boolean }

type OutputLine = { text: string; color?: string; runs?: AnsiRun[] }

const outputLines = (value: unknown, color?: string): OutputLine[] => {
  if (typeof value !== 'string' || !hasAnsi(value)) return lines(value).map(text => ({ text, color }))
  return ansiLines(value.replace(/\n$/, '')).map(runs => ({ text: runs.map(r => r.text).join(''), color, runs: hasLook(runs) ? runs : undefined }))
}

const outputCell = (el: ElementTable, line: OutputLine, wrap?: 'truncate-end'): RenderElement => {
  const { Text } = el
  if (!line.runs) return <Text color={line.color} wrap={wrap}>{line.text === '' ? ' ' : line.text}</Text>
  const run = (r: AnsiRun, key?: string) => (
    <Text key={key} wrap={key ? undefined : wrap} color={r.color ?? line.color} bold={r.bold} dimColor={r.dim} italic={r.italic} underline={r.underline} inverse={r.inverse} strikethrough={r.strikethrough}>
      {r.text}
    </Text>
  )
  if (line.runs.length === 1) return run(line.runs[0]!)
  return <Text wrap={wrap}>{line.runs.map((r, j) => run(r, `a${j}`))}</Text>
}

const trimLead = ([first, ...rest]: HeldPiece[]): HeldPiece[] => {
  if (!first) return rest
  const text = first.text.trimStart()
  return text ? [{ ...first, text }, ...rest] : rest
}

const wrappedRows = (pieces: HeldPiece[], room: number | undefined): HeldPiece[][] => {
  const rows = visualRows(pieces, room)
  if (rows.length === 1) return rows
  return visualRows(tabbed(pieces), room).flatMap((part, k) => (k ? [trimLead(part)].filter(p => p.length) : [part]))
}

const outputLineRows = (style: Style, text: string, room: number | undefined): string[] =>
  mirrored(style) && hasRtl(text) ? wrappedRows([{ text, italic: false, word: false }], room).map(pieceText) : [text]

const outputRows = (style: Style, shown: OutputLine[], room: number | undefined): { rows: OutputLine[]; hidden: number } => {
  const rows: OutputLine[] = []
  let whole = 0
  for (const l of shown) {
    const left = OUTPUT_LINES - rows.length
    if (left <= 0) break
    const head = room !== undefined && mirrored(style) && hasRtl(l.text) ? clusters(l.text, left * room) : l.text
    const split = outputLineRows(style, head, room)
    const intact = split.length === 1 && head === l.text
    rows.push(...split.slice(0, left).map(text => ({ text, color: l.color, runs: intact ? l.runs : undefined })))
    if (split.length > left || head.length < l.text.length) break
    whole++
  }
  return { rows, hidden: shown.length - whole }
}

const commandRows = (style: Style, line: string, head: string, tail: string, room: number | undefined): HeldPiece[][] | null => {
  if (!mirrored(style) || !hasRtl(line) || SHELL_COMMENT.test(line) || BOX_DRAWING.test(line)) return null
  const mark = (text: string): HeldPiece[] => (text ? [{ text, italic: false, word: false, bold: true }] : [])
  const code = wordPieces(shellSegments(style, line).map(seg => ({ ...seg, color: seg.color ?? style.theme.codeText })), null)
  return wrappedRows([...mark(head), ...code, ...mark(tail)], room)
}

const commandLine = (el: ElementTable, style: Style, row: ToolRow, line: string, i: number, last: boolean, room: number | undefined): RenderElement[] => {
  const { Box, Text } = el
  const held = commandRows(style, line, i === 0 ? `${row.tool}(` : '', last ? ')' : '', room)
  const cells = held?.map(part => ({ text: pieceText(part), cell: part.map((p, j) => <Text key={`${j}`} bold={p.bold} color={p.color}>{p.text}</Text>) })) ?? [
    { text: line, cell: [i === 0 ? <Text key="h" bold>{`${row.tool}(`}</Text> : null, codeLine(el, style, line, 'bash', `cmd${i}`), last ? <Text key="t" bold>)</Text> : null] },
  ]
  return cells.map(({ text, cell }, k) => (
    <Box key={`c${i}.${k}`} flexDirection="row">
      <Box width={COMMAND_LEAD} flexShrink={0}>{i === 0 && k === 0 ? <Text color={statusColor(style.theme, row)}>{runningDot(style, row.isRunning)}</Text> : <Text>{heldLabel(style, '  ', text)}</Text>}</Box>
      <Text>{cell}</Text>
    </Box>
  ))
}

const commandLines = (el: ElementTable, style: Style, row: ToolRow, columns: number | undefined): RenderElement[] => {
  const command = (field(row.input, 'command') ?? '').split('\n')
  return command.flatMap((line, i) => commandLine(el, style, row, line, i, i === command.length - 1, columns === undefined ? undefined : columns - COMMAND_LEAD))
}

const renderShellCommand = (el: ElementTable, style: Style, row: ToolRow, columns?: number): RenderElement => (
  <el.Box flexDirection="column">{commandLines(el, style, row, columns)}</el.Box>
)

const renderTintedCall = (el: ElementTable, style: Style, row: ToolRow & { output?: unknown }, columns?: number): RenderElement | undefined => {
  if (!style.highlightOutput || row.isErrored || row.isRunning || row.output === undefined) return undefined
  const body = renderToolText(el, style, row.tool, row.output, true, columns)
  return body ? <el.Box flexDirection="column">{renderToolRow(el, style, row, columns)}{body}</el.Box> : undefined
}

export const renderExpandedCall = (el: ElementTable, style: Style, row: ToolRow & { output?: unknown }, withOutput: boolean, columns?: number): RenderElement | undefined => {
  if (row.tool !== 'Bash' && row.tool !== 'PowerShell') return withOutput ? renderTintedCall(el, style, row, columns) : undefined
  if (typeof row.output === 'string') return undefined
  return withOutput ? renderExpandedShell(el, style, row, columns) : renderShellCommand(el, style, row, columns)
}

const renderExpandedShell = (el: ElementTable, style: Style, row: ToolRow & { output?: unknown }, columns?: number): RenderElement => {
  const { Box, Text } = el
  const t = style.theme
  const out = row.output !== null && typeof row.output === 'object' ? (row.output as Record<string, unknown>) : {}
  const shown = shellLines(style, out, true, t.codeFlag)
  const { rows, hidden } = outputRows(style, shown, columns === undefined ? undefined : columns - SHELL_FRAME)
  return (
    <Box flexDirection="column">
      {commandLines(el, style, row, columns)}
      {row.isRunning ? null : (
        <Box paddingLeft={BOX_INDENT}>
          <Box flexDirection="column" alignSelf="flex-start" borderStyle="round" borderColor={t.codeComment} paddingRight={1}>
            {rows.length === 0 ? heldRow(el, style, 'o0', ' ', '', <Text dimColor>(No output)</Text>) : rows.map((r, i) => heldRow(el, style, `o${i}`, ' ', r.text, outputCell(el, r)))}
            {hidden ? heldRow(el, style, 'more', ' ', '', <Text dimColor>{`\u2026 +${hidden} lines`}</Text>) : null}
          </Box>
        </Box>
      )}
    </Box>
  )
}

const GROUPS: [RegExp, string, string, string][] = [
  [/^(Bash|PowerShell)$/, 'ran', 'running', 'command'],
  [/^Read$/, 'read', 'reading', 'file'],
  [/^(Write|Edit|MultiEdit|NotebookEdit)$/, 'edited', 'editing', 'file'],
  [/^(Grep|Glob)$/, 'searched', 'searching', 'pattern'],
  [/^(WebFetch|WebSearch)$/, 'fetched', 'fetching', 'page'],
  [/^(Agent|Task)$/, 'delegated', 'delegating', 'task'],
]

export const groupSummary = (calls: readonly { tool: string }[], isRunning = false): string => {
  const counts = new Map<string, number>()
  for (const call of calls) {
    const [, past, now, noun] = GROUPS.find(([re]) => re.test(call.tool)) ?? [, 'used', 'using', call.tool.replace(MCP_PREFIX, '$1 ')]
    const label = `${isRunning ? now : past} ${noun}`
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  const parts = [...counts].map(([label, n]) => {
    const [verb, ...noun] = label.split(' ')
    const name = noun.join(' ')
    return `${verb} ${n} ${n === 1 ? name : name.endsWith('h') ? `${name}es` : `${name}s`}`
  })
  const text = parts.join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const quietResults = (el: ElementTable, style: Style, calls: readonly (ToolRow & { output?: unknown })[]): RenderElement[] => {
  const isShell = (c: ToolRow) => c.tool === 'Bash' || c.tool === 'PowerShell'
  return calls.flatMap((c, i) => (c.isErrored || c.output === undefined || !isShell(c) || isReadOnlyCall(c.tool, c.input) || holdsImage(c.output) ? [] : [<el.Box key={`o${i}`}>{renderShellResult(el, style, c.output)}</el.Box>]))
}

export const isUnfinished = (c: Omit<ToolRow, 'tool' | 'input'> & { output?: unknown }): boolean => c.isRunning || (c.output === undefined && !c.isErrored && !c.isInterrupted)

const quietToolGroup = (el: ElementTable, style: Style, calls: readonly (ToolRow & { output?: unknown })[], isActive: boolean, columns: number, engine?: RenderElement): RenderElement => {
  const t = style.theme
  const failed = calls.filter(c => c.isErrored)
  const running = isActive && calls.some(isUnfinished)
  const dot = failed.length ? t.codeFlag : running ? t.accent : t.number
  const labels = calls.map(c => callPieces(c, style)).filter((l, i, all) => pieceText(l) !== (i ? pieceText(all[i - 1]!) : undefined))
  const label = labels.map(pieceText).join(' · ')
  const reasons = failed.map((c, i) => renderFailure(el, style, c.output, `r${i}`)).filter((r): r is RenderElement => r !== undefined)
  const results = style.toolOutput === 'rows' ? [] : quietResults(el, style, calls)
  const row = overCountLine(el, columns, toolLayout(el, style, columns, label, dot, running, (
    <el.Text wrap="truncate-end" dimColor={toolDim(style)}>{drawPieces(el, style, labels.flatMap((l, i) => (i ? [{ text: ' · ' }, ...l] : l)))}</el.Text>
  )), engine)
  if (!reasons.length && !results.length) return row
  return (
    <el.Box flexDirection="column">
      {row}
      {reasons}
      {results}
    </el.Box>
  )
}

export const renderToolGroup = (el: ElementTable, style: Style, calls: readonly (ToolRow & { output?: unknown })[], isActive: boolean, columns = DEFAULT_COLUMNS, engine?: RenderElement): RenderElement => {
  if (style.toolOutput !== 'full') return quietToolGroup(el, style, calls, isActive, columns, engine)
  const { Text } = el
  const t = style.theme
  const failed = calls.filter(c => c.isErrored).length
  const running = isActive && calls.some(isUnfinished)
  const dot = failed ? t.codeFlag : running ? t.accent : t.number
  const last = calls[calls.length - 1]
  const lastFound = last ? targetOf(style, last.input, ['command', ...TARGET_FIELDS]) : {}
  const lastTarget = lastFound.target?.split('\n')[0]
  const summary = groupSummary(calls, running)
  const label = `${summary}${failed ? ` · ${failed} failed` : ""}${lastTarget ? ` · last: ${lastTarget}` : ""}`
  return overCountLine(el, columns, toolLayout(el, style, columns, label, dot, running, (
      <Text wrap="truncate-end" dimColor={toolDim(style)}>
        <Text bold={!toolDim(style)} dimColor={toolDim(style)}>{summary}</Text>
        {failed ? <Text color={t.codeFlag}>{` · ${failed} failed`}</Text> : null}
        {lastTarget ? <Text dimColor>{drawPieces(el, style, [{ text: ' · last: ' }, { text: lastTarget, path: toolPath(last?.tool, lastFound.path) }])}</Text> : null}
      </Text>
  )), engine)
}

export const formatDuration = (ms: number): string => {
  const s = Math.round(ms / 1000)
  if (s < 60) return `${Math.max(s, 0)}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

export const renderTurnDuration = ({ Text }: ElementTable, style: Style, word: string, durationMs: number, time?: string): RenderElement => (
  <Text color={style.theme.codeComment}>
    {`✻ ${word} for `}
    <Text color={style.theme.number}>{formatDuration(durationMs)}</Text>
    {time === undefined ? null : ' · '}
    {time === undefined ? null : <Text color={style.theme.number}>{time}</Text>}
  </Text>
)

export const holdsEngineRow = (n: RenderNode): boolean =>
  typeof n !== 'string' && (n.type === 'engine' || ('children' in n && (n.children ?? []).some(holdsEngineRow)))

export const swapEngineRow = (tree: RenderElement | undefined, own: RenderElement): RenderElement => {
  const walk = (n: RenderNode): RenderNode => {
    if (typeof n === 'string') return n
    if (n.type === 'engine') return own
    return 'children' in n && n.children ? { ...n, children: n.children.map(walk) } : n
  }
  return tree ? walk(tree) as RenderElement : own
}

export const pasteLang = (body: string): string => {
  const s = body.trim()
  if (/^[[{]/.test(s)) {
    try {
      JSON.parse(s)
      return 'json'
    } catch {}
  }
  if (/^@@ /m.test(s) && /^(diff |--- |\+\+\+ )/m.test(s)) return 'diff'
  return /^<[a-z!?]/i.test(s) && />$/.test(s) ? 'markup' : ''
}

const PASTE = /<pasted_content id="([^"]*)">\n?([\s\S]*?)\n?<\/pasted_content id="\1">/g

export const promptSource = (typed: string): string => typed.replace(PASTE, (_, _id, body: string) => body).replace(/^\n+|\n+$/g, '')

export type DrawPaste = (body: string, key: string) => RenderElement

const CHAT_SHARE = 0.75

const headDot = (style: Pick<Style, 'smallDot'>): string => (style.smallDot ? '●' : '⬤')

const youHead = (style: Style): string => {
  if (style.promptAlign === 'left') return style.bubbleLabels === 'small' ? '● You' : `${headDot(style)}  You`
  if (style.bubbleLabels === 'small') return 'You ● '
  return style.smallDot ? 'You  ● ' : 'You ⬤  '
}

const claudeHead = (style: Style): string => style.bubbleLabels === 'small' ? '● Claude' : `${headDot(style)}  Claude`

const youColor = (theme: Theme): string | undefined => theme.promptBorder ?? theme.diffAdded ?? theme.accent

export const BUBBLE_STEP = 1.3

const darkBackground = (hex: string): boolean => contrast(hex, '#000000') < contrast(hex, '#ffffff')

const bubbleBand = (background: string, color: string, hued: boolean): string => {
  if (!darkBackground(background)) return bandFrom(background, color)
  return bandFrom(background, hued ? fullHue(color) : color, BUBBLE_STEP)
}

export const bubbleFill = (theme: Theme, background: string | undefined, color: string | undefined, hued = false): string | undefined =>
  background && HEX.test(background) && color && HEX.test(color) ? bubbleBand(background, color, hued) : previewBand(theme, background)

const MIDNIGHT = '#0080c0'

export const replyFill = (theme: Theme, background: string | undefined): string | undefined =>
  theme.replyFill ?? (background && HEX.test(background) ? tint(background, MIDNIGHT, darkBackground(background) ? 0.05 : 0.06) : previewBand(theme, background))

const promptFill = (theme: Theme, background: string | undefined, color: string | undefined): string | undefined => theme.promptFill ?? bubbleFill(theme, background, color, true)

const readableOn = (ink: string | undefined, fill: string | undefined, fallback: string | undefined): string | undefined =>
  ink && fill && fallback && HEX.test(ink) && HEX.test(fill) && contrast(ink, fill) < TEXT_CONTRAST ? fallback : ink

const promptInk = (style: Style): string | undefined => {
  const t = style.theme
  if (style.promptStyle === 'chevron') return t.accent
  if (style.promptStyle === 'framed') return t.promptText ?? t.heading
  return style.promptStyle === 'bubble' ? t.promptText ?? readableOn(t.heading, promptFill(t, style.background, youColor(t)), t.codeText) : t.heading
}

const isChatPrompt = (style: Style): boolean => style.promptStyle === 'bubble' || style.promptStyle === 'framed'

const promptRoom = (style: Style, columns: number): number => (isChatPrompt(style) && style.promptWidth !== 'full' ? Math.floor(columns * CHAT_SHARE) : columns)

const chatWidth = (lines: readonly string[], room: number, stamp: number, pasted: boolean): number =>
  pasted ? room : Math.min(room, Math.max(...lines.map(width)) + stamp + 4)

const chatSize = (style: Style, hebrew: boolean, lines: readonly string[], columns: number, time: string | undefined, pasted: boolean): number | '100%' =>
  hebrew && mirrored(style) ? '100%' : chatWidth(lines, promptRoom(style, columns), time === undefined ? 0 : time.length + 1, pasted)

const hugsText = (style: Style, size: number | '100%'): boolean => style.gridFace === true && size !== '100%'

const chatRoom = (style: Style, size: number | '100%') => (hugsText(style, size) ? { flexShrink: 1 } : { width: size, flexShrink: 0 })

const textSide = (style: Style, size: number | '100%') => (style.promptTextAlign === 'right' && size !== '100%' ? { justifyContent: 'flex-end' as const } : {})

const placeTime = (style: Style, sent: string | undefined): { time?: string; below?: string } =>
  isChatPrompt(style) && style.clockPosition === 'below' ? { below: sent } : { time: sent }

const chatPrompt = (el: ElementTable, style: Style, content: RenderElement, size: number | '100%', below?: string): RenderElement => {
  const color = youColor(style.theme)
  const width = style.promptWidth === 'full' ? '100%' : size
  const side = style.promptAlign === 'left' ? ('flex-start' as const) : ('flex-end' as const)
  const bubble = (
    <el.Box borderStyle="round" borderColor={color} {...(style.promptStyle === 'bubble' ? { backgroundColor: promptFill(style.theme, style.background, color) } : {})} paddingX={1} {...chatRoom(style, width)} {...textSide(style, size)}>{content}</el.Box>
  )
  return (
    <el.Box flexDirection="column" width="100%" {...(size === '100%' ? {} : { alignItems: side })}>
      {style.bubbleLabels === 'off' ? null : <el.Text color={color} bold>{youHead(style)}</el.Text>}
      {hugsText(style, width) ? <el.Box flexDirection="row" justifyContent={side} width={`${Math.round(CHAT_SHARE * 100)}%`}>{bubble}</el.Box> : bubble}
      {below === undefined ? null : <el.Text color={style.theme.number}>{below}</el.Text>}
    </el.Box>
  )
}

const promptMark = (el: ElementTable, style: Style, rtl: boolean, tall: number): RenderElement => {
  const glyph = style.promptStyle === 'bar' ? (rtl ? ' ▐' : '▌ ') : rtl ? ' ‹' : '› '
  return style.promptStyle === 'bar' && tall > 1 ? quoteBar(el, glyph, style.theme.accent, tall) : <el.Text color={style.theme.accent} bold>{glyph}</el.Text>
}

const linesEnd = (style: Style, hebrew: boolean, rtl: boolean): boolean => (hebrew ? rtl : isChatPrompt(style) && style.promptTextAlign === 'right')

export const renderUserPrompt = (el: ElementTable, style: Style, typed: string, columns: number, sent?: string, paste?: DrawPaste): RenderElement => {
  const { Box, Text } = el
  const { time, below } = placeTime(style, sent)
  const pastes: string[] = []
  const text = typed.replace(PASTE, (_, _id, body: string) => `\0${pastes.push(body) - 1}\0`).replace(/^\n+|\n+$/g, '')
  const own = (line: string) => paste && /^\0\d+\0$/.test(line) ? pastes[Number(line.slice(1, -1))]! : undefined
  const told = (line: string) => line.replace(/\0(\d+)\0/g, (_, n) => `[Pasted text +${lineCount(pastes[Number(n)]!.split('\n').length)}]`)
  const t = style.theme
  const color = promptInk(style)
  const rows = text.split('\n')
  const marked = rows.map(line => hyperlinks(parseInline(told(line), { numbers: false, paths: false }), style))
  const lines = rows.map((line, i) => (own(line) === undefined ? flowOf(style, marked[i]!, promptRoom(style, columns) - 4 - (time === undefined ? 0 : time.length + 1)) : null))
  const hebrew = lines.some(l => l?.base === 'R')
  const rtl = hebrew && !mirrored(style)
  const body = (
    <Box flexDirection="column" {...(linesEnd(style, hebrew, rtl) ? { alignItems: 'flex-end' as const } : {})}>
      {rows.map((line, i) => {
        const pasted = own(line)
        if (pasted !== undefined) return paste!(pasted, `paste${i}`)
        const flow = lines[i]
        return flow ? renderFlow(el, style, flow.lines, `p${i}`, { color, bold: style.promptStyle === 'chevron' }) : <Text key={`p${i}`} color={color} bold={style.promptStyle === 'chevron'}>{marked[i]!.every(n => n.kind === 'text') ? told(line) || ' ' : renderInline(el, style, marked[i]!, `p${i}`)}</Text>
      })}
    </Box>
  )
  const stamp = time === undefined ? null : <Box flexShrink={0}><Text color={t.codeComment}>{rtl ? ` ${time}` : `${time} `}</Text></Box>
  const content = stamp === null ? body : <Box flexDirection="row">{rtl ? body : stamp}{rtl ? stamp : body}</Box>
  if (isChatPrompt(style)) return chatPrompt(el, style, content, chatSize(style, hebrew, marked.map(inlineText), columns, time, rows.some(line => own(line) !== undefined)), below)
  if (style.promptStyle === 'wide') {
    return <Box borderStyle="round" borderColor={t.accent} paddingX={1} justifyContent={rtl ? 'flex-end' : 'flex-start'} width="100%">{content}</Box>
  }
  const room = columns - 2 - (time === undefined ? 0 : time.length + 1)
  const tall = rows.reduce((sum, line) => sum + (own(line) === undefined ? textRows(told(line), room) : own(line)!.split('\n').length + 4), 0)
  const mark = promptMark(el, style, rtl, tall)
  return <Box flexDirection="row" alignItems="stretch" {...(rtl ? { justifyContent: 'flex-end' as const } : {})}>{rtl ? content : mark}{rtl ? mark : content}</Box>
}

type ReplyLook = Exclude<Style['replyStyle'], 'auto'>

const chosenLook = (style: Style): ReplyLook => (style.replyStyle !== 'auto' ? style.replyStyle : style.promptStyle === 'bubble' ? 'bubble' : 'off')

const replyLook = (style: Style): ReplyLook => {
  const look = chosenLook(style)
  return look === 'solid' && replyFill(style.theme, style.background) === undefined ? 'framed' : look
}

export const fillOf = (style: Style): string | undefined => {
  const look = replyLook(style)
  return look === 'framed' || look === 'off' ? undefined : replyFill(style.theme, style.background)
}

const inked = (style: Style): Style => {
  const fill = fillOf(style)
  const ink = fill && HEX.test(fill) && (style.gridFace || !darkBackground(fill)) ? style.theme.codeText : undefined
  return ink ? { ...style, ink, theme: { ...style.theme, tableText: style.theme.tableText ?? ink } } : style
}

export const replyStyleFor = (style: Style, text: string): Style => inked(mirrored(style) && hasRtl(text) ? { ...style, replyStyle: 'off' } : style)

const QUIET_SHARE = 0.35

export const drawsOwnFill = (style: Style): boolean => style.gridFace === true && fillOf(style) !== undefined

const quietInk = (style: Style): string | undefined => {
  const fill = style.gridFace && style.ink ? fillOf(style) : undefined
  const muted = tint(style.ink, fill, QUIET_SHARE)
  return muted === undefined || fill === undefined ? undefined : contrast(muted, fill) < TEXT_CONTRAST ? style.ink : muted
}

const quiet = (style: Style): { dimColor: true } | { color: string } => {
  const color = quietInk(style)
  return color === undefined ? { dimColor: true } : { color }
}

export const replyRoom = (style: Style): number => ({ off: 0, solid: 0, bubble: 2, framed: 2 })[replyLook(style)]

const solidEdge = (width: number, top: boolean): string => (width < 2 ? (top ? '▄' : '▀').repeat(width) : top ? `▗${'▄'.repeat(width - 2)}▖` : `▝${'▀'.repeat(width - 2)}▘`)

const claudeColor = (theme: Theme): string | undefined => theme.replyBorder ?? (theme.accent === undefined ? undefined : 'claude')

const shrinks = (style: Style) => (style.gridFace ? { minWidth: 0 } : {})

const replyFrame = (el: ElementTable, style: Style, body: RenderElement, columns: number): RenderElement => {
  const t = style.theme
  const fill = fillOf(style)
  if (replyLook(style) === 'solid') {
    const width = columns + 2
    return (
      <el.Box flexDirection="column" width={width} flexShrink={0}>
        <el.Text color={fill} wrap="truncate-end">{solidEdge(width, true)}</el.Text>
        <el.Box flexDirection="column" paddingX={1} backgroundColor={fill}>{body}</el.Box>
        <el.Text color={fill} wrap="truncate-end">{solidEdge(width, false)}</el.Text>
      </el.Box>
    )
  }
  return <el.Box flexDirection="column" flexGrow={1} {...shrinks(style)} paddingX={1} borderStyle="round" borderColor={claudeColor(t)} borderDimColor backgroundColor={fill}>{body}</el.Box>
}

export const renderReply = (el: ElementTable, style: Style, drawn: RenderElement[], first: boolean, columns: number, corner: boolean): RenderElement => {
  const room = corner ? <el.Box width={MARK} flexShrink={0} /> : null
  const body = <el.Box flexDirection="column" rowGap={1} flexGrow={1} {...shrinks(style)}>{drawn}</el.Box>
  if (replyLook(style) === 'off') {
    return (
      <el.Box key="msg" flexDirection="row" {...shrinks(style)}>
        <el.Box width={2} flexShrink={0}>
          <el.Text color={style.theme.accent}>{first ? '●' : ' '}</el.Text>
        </el.Box>
        {body}
        {room}
      </el.Box>
    )
  }
  return (
    <el.Box key="msg" flexDirection="column" {...shrinks(style)}>
      {first && style.bubbleLabels !== 'off' ? <el.Text color={claudeColor(style.theme)} bold>{claudeHead(style)}</el.Text> : null}
      {replyFrame(el, style, <el.Box flexDirection="row" {...shrinks(style)}>{body}{room}</el.Box>, columns)}
    </el.Box>
  )
}
