import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { pieRgba, pieText } from '../hooks/charts'
import { showcaseText } from '../hooks/help'
import { fitImage, imageFile } from '../hooks/latex'
import { parse } from '../hooks/markdown'
import { diagramPalette, PIE_ROW_PX } from '../hooks/mermaid'
import { PRESETS } from '../hooks/presets'
import { claudeAt } from './claude-version'
import { startSession } from './clipboard-env'

const PNG_160x80 = 'iVBORw0KGgoAAAANSUhEUgAAAKAAAABQAQAAAAC2JkOZAAAAFklEQVR42mNgGAWjYBSMglEwCgYeAAAGkAAB8Q2GVgAAAABJRU5ErkJggg=='
const KITTY = { TERM: 'xterm-kitty', HOME: '/home/me' }

const reply = (text: string) => ({
  plugin: 'prismantis',
  component: 'AssistantMessage' as const,
  props: { text, isFirstOfReply: true },
  viewport: { columns: 120, rows: 40 },
  surface: 'terminal' as const,
})

const unix = (path: string) => path.replace(/\\/g, '/').replace(/^[A-Za-z]:/, '')

const files = (on: On, found: Record<string, string> = {}, kinds: Record<string, 'file' | 'other'> = {}) => {
  const reads: string[] = []
  on('fs.stat', (_, e) => {
    const path = unix(e.path)
    return path in found || path in kinds ? { value: { kind: kinds[path] ?? 'file', size: ((found[path] ?? '').length * 3) / 4, mtimeMs: 0, isLink: false } } : { deny: `no such file ${path}` }
  })
  on('fs.read', (_, e) => {
    const path = unix(e.path)
    reads.push(path)
    return path in found ? { value: { base64: found[path]! } } : { deny: `no such file ${path}` }
  })
  return reads
}

for (const [name, env] of [
  ['kitty', KITTY],
  ['iTerm2', { TERM_PROGRAM: 'iTerm.app', TERM_PROGRAM_VERSION: '3.5.0', HOME: '/home/me' }],
] as const) test(`a local PNG on its own line draws as an image in ${name}`, async ($, on) => {
  mock.env(on, env)
  const reads = files(on, { '/home/me/shot.png': PNG_160x80 })

  const ui = await $.ui.mount(reply('Here:\n\n![the screenshot](~/shot.png)'))

  const image = await ui.find({ type: 'Image' })
  expect(image?.props.alt).toBe('the screenshot')
  expect(image?.props.source).toEqual({ png: PNG_160x80 })
  expect(Number(image?.props.columns) / Number(image?.props.rows)).toBe(4)
  expect(reads).toEqual(['/home/me/shot.png'])
  await ui.unmount()
})

test('iTerm2 outside fullscreen, where Claude Code draws no picture, keeps the link', async ($, on) => {
  mock.env(on, { TERM_PROGRAM: 'iTerm.app', TERM_PROGRAM_VERSION: '3.5.0', HOME: '/home/me' })
  files(on, { '/home/me/shot.png': PNG_160x80 })
  const mounted = (isFullscreen: boolean) => ({ ...reply('![the screenshot](~/shot.png)'), viewport: { columns: 120, rows: 40, isFullscreen } })

  const classic = await $.ui.mount(mounted(false))
  expect(await classic.find({ type: 'Image' })).toBeUndefined()
  expect((await classic.findAll({ type: 'Text', text: /^the screenshot$/ })).map(n => n.props.color)).toContain(PRESETS['catppuccin-mocha'].link)
  await classic.unmount()
  const fullscreen = await $.ui.mount(mounted(true))
  expect(await fullscreen.find({ type: 'Image' })).toBeDefined()
  await fullscreen.unmount()
})

for (const value of ['0', 'false']) test(`Orca with its inline images off, CLAUDE_CODE_FORCE_TERMINAL_IMAGES=${value}, keeps the link and the text pie`, async ($, on) => {
  mock.env(on, { TERM_PROGRAM: 'Orca', TERM: 'xterm-256color', KITTY_WINDOW_ID: '1', CLAUDE_CODE_FORCE_TERMINAL_IMAGES: value })
  files(on, { '/home/me/shot.png': PNG_160x80 })
  const ui = await $.ui.mount(reply('![the screenshot](/home/me/shot.png)\n\n```mermaid\npie\n  "a" : 60\n  "b" : 40\n```'))
  expect(await ui.find({ type: 'Image' })).toBeUndefined()
  expect((await ui.findAll({ type: 'Text', text: /^the screenshot$/ })).map(n => n.props.color)).toContain(PRESETS['catppuccin-mocha'].link)
  await ui.unmount()
})

test('CLAUDE_CODE_FORCE_TERMINAL_IMAGES=0 leaves kitty drawing pictures, as Claude Code does', async ($, on) => {
  mock.env(on, { ...KITTY, CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '0' })
  files(on, { '/home/me/shot.png': PNG_160x80 })
  const ui = await $.ui.mount(reply('![the screenshot](/home/me/shot.png)'))
  expect(await ui.find({ type: 'Image' })).toBeDefined()
  await ui.unmount()
})

test('Orca with its inline images on draws a local PNG', async ($, on) => {
  mock.env(on, { TERM_PROGRAM: 'Orca', TERM: 'xterm-256color', CLAUDE_CODE_FORCE_TERMINAL_IMAGES: '1' })
  files(on, { '/home/me/shot.png': PNG_160x80 })
  const ui = await $.ui.mount(reply('![the screenshot](/home/me/shot.png)'))
  expect((await ui.find({ type: 'Image' }))?.props.alt).toBe('the screenshot')
  await ui.unmount()
})

test('a PNG data URL draws without reading a file', async ($, on) => {
  mock.env(on, KITTY)
  const reads = files(on)

  const ui = await $.ui.mount(reply(`![dot](data:image/png;base64,${PNG_160x80})`))

  expect((await ui.find({ type: 'Image' }))?.props.alt).toBe('dot')
  expect(reads).toEqual([])
  await ui.unmount()
})

test('a web image is never fetched and stays a link with its alt text', async ($, on) => {
  mock.env(on, KITTY)
  const reads = files(on)

  const ui = await $.ui.mount(reply('![build badge](https://example.com/badge.png)'))

  expect(await ui.find({ type: 'Image' })).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /^build badge/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /!\[/ })).toBeUndefined()
  expect(reads).toEqual([])
  await ui.unmount()
})

for (const [name, env] of [
  ['other terminals show', { TERM: 'xterm-256color', HOME: '/home/me' }],
  ['iTerm2 before 3.5 shows', { TERM_PROGRAM: 'iTerm.app', TERM_PROGRAM_VERSION: '3.4.23', HOME: '/home/me' }],
  ['iTerm2 of unknown version shows', { TERM_PROGRAM: 'iTerm.app', HOME: '/home/me' }],
] as const) test(`${name} the alt text instead of the markdown`, async ($, on) => {
  mock.env(on, env)
  const reads = files(on, { '/home/me/shot.png': PNG_160x80 })

  const ui = await $.ui.mount(reply('![the screenshot](~/shot.png)'))

  expect(await ui.find({ type: 'Image' })).toBeUndefined()
  expect((await ui.findAll({ type: 'Text', text: /^the screenshot$/ })).map(n => n.props.color)).toContain(PRESETS['catppuccin-mocha'].link)
  expect(await ui.find({ type: 'Text', text: /!\[|shot\.png/ })).toBeUndefined()
  expect(reads).toEqual([])
  await ui.unmount()
})

test('a file that is not a PNG, or an image inside a sentence, stays text', async ($, on) => {
  mock.env(on, KITTY)
  const reads = files(on, { '/tmp/notes.txt': btoa('just some text, not a picture at all') }, { '/tmp/pipe.png': 'other' })

  for (const text of ['![notes](/tmp/notes.txt)', '![missing](/tmp/gone.png)', '![pipe](/tmp/pipe.png)', 'see ![the shot](/tmp/notes.txt) here']) {
    const ui = await $.ui.mount(reply(text))
    expect(await ui.find({ type: 'Image' })).toBeUndefined()
    await ui.unmount()
  }
  expect(reads).toEqual(['/tmp/notes.txt'])
})

const fileLinksOn = (on: On) => on('session.version', () => ({ value: { version: '2.1.289', base: '2.1.289' } }))

test('with file links on, a file:// image line still draws as an image and links nothing', async ($, on) => {
  mock.env(on, { ...KITTY, WSL_DISTRO_NAME: 'Ubuntu' })
  fileLinksOn(on)
  files(on, { '/home/me/shot.png': PNG_160x80 })

  for (const src of ['file:///home/me/shot.png', '~/shot.png', '/home/me/shot.png']) {
    const ui = await $.ui.mount(reply(`Here:\n\n![the screenshot](${src})`))
    expect((await ui.find({ type: 'Image' }))?.props.alt).toBe('the screenshot')
    expect(await ui.findAll({ type: 'Link' })).toHaveLength(0)
    await ui.unmount()
  }
})

test('with file links on, an image in a terminal without kitty graphics shows its alt text, not a hyperlink', async ($, on) => {
  mock.env(on, { TERM: 'xterm-256color', HOME: '/home/me', FORCE_HYPERLINK: '1' })
  fileLinksOn(on)
  files(on, { '/home/me/shot.png': PNG_160x80 })

  for (const text of ['![the screenshot](file:///home/me/shot.png)', 'see ![the screenshot](file:///home/me/shot.png) here']) {
    const ui = await $.ui.mount(reply(text))
    expect(await ui.find({ type: 'Image' })).toBeUndefined()
    expect(await ui.findAll({ type: 'Link' })).toHaveLength(0)
    expect((await ui.findAll({ type: 'Text', text: /^the screenshot$/ })).map(n => n.props.color)).toContain(PRESETS['catppuccin-mocha'].link)
    await ui.unmount()
  }
})

test('image sources resolve to local files or inline bytes only', async () => {
  expect(imageFile('file:///tmp/a%20b.png', '/h')).toEqual({ path: '/tmp/a b.png' })
  expect(imageFile('~/a.png', '/h')).toEqual({ path: '/h/a.png' })
  expect(imageFile('file://localhost/tmp/a.png', '/h')).toEqual({ path: '/tmp/a.png' })
  for (const src of ['file://host/share/a.png', 'file:////host/share/a.png', 'file://%2F%2Fhost/a.png', '//host/share/a.png', '\\\\host\\share\\a.png', '/\\host\\a.png', 'file:///tmp/%E0.png']) expect(imageFile(src, '/h')).toBeNull()
  expect(imageFile('docs/a.png', '/h')).toEqual({ path: 'docs/a.png' })
  for (const src of ['https://x.io/a.png', 'http://x.io/a.png', 'ftp://x.io/a.png', 'data:image/png;base64,abc', 'data:text/html;base64,PGh0bWw+PGh0bWw+PGh0bWw+PGh0bWw+PGh0bWw+']) expect(imageFile(src, '/h')).toBeNull()
  expect(fitImage({ width: 4000, height: 100 }, 80)).toEqual({ columns: 78, rows: 1 })
  expect(fitImage({ width: 400, height: 4000 }, 80).rows).toBe(20)
})

const PNG_400x4000 = 'iVBORw0KGgoAAAANSUhEUgAAAZAAAA+gAQAAAAD8gXeRAAAADklEQVR4nGNgGAUjFwAAAf4AAQxe9ssAAAAASUVORK5CYII='

for (const [imageSize, rows] of [[undefined, 20], ['small', 20], ['medium', 40], ['large', 60], ['huge', 20]] as const) test(`imageSize ${imageSize} draws a tall image at most ${rows} rows`, { options: imageSize ? { imageSize } : {} }, async ($, on) => {
  mock.env(on, KITTY)
  files(on, { '/home/me/tall.png': PNG_400x4000 })

  const ui = await $.ui.mount({ ...reply('![tall](~/tall.png)'), viewport: { columns: 120, rows: 80 } })

  expect((await ui.find({ type: 'Image' }))?.props.rows).toBe(rows)
  await ui.unmount()
})

test('the demo carries an image sample', async () => {
  const blocks = parse(showcaseText([]), { numbers: false, paths: false })
  expect(blocks.some(b => b.kind === 'paragraph' && b.inline.length === 1 && b.inline[0]!.kind === 'image')).toBe(true)
})

const PIE = '```mermaid\npie title Pets\n  "Dogs" : 386\n  "Cats" : 85\n  "Rats" : 15\n```'

test('a round pie draws as a smooth image beside its text legend in kitty', async ($, on) => {
  mock.env(on, KITTY)
  await startSession($, on)

  const ui = await $.ui.mount(reply(PIE))

  const image = await ui.find({ type: 'Image' })
  const side = 12 * PIE_ROW_PX
  expect(image?.props.source).toEqual({ rgba: expect.any(String), width: side, height: side })
  expect([image?.props.columns, image?.props.rows]).toEqual([24, 12])
  expect(atob(String((image?.props.source as { rgba: string }).rgba)).length).toBe(side * side * 4)
  expect(await ui.find({ type: 'Text', text: /^Pets$/ })).toBeDefined()
  const texts = await ui.findAll({ type: 'Text' })
  const swatches = texts.filter(n => n.text === '██').map(n => n.props.color)
  expect(swatches).toEqual(diagramPalette(PRESETS['catppuccin-mocha']).slice(0, 3))
  expect(await ui.find({ type: 'Text', text: /▟/ })).toBeUndefined()
  await ui.unmount()
})

const textPie = async (ui: { find: (q: { type: string; text?: RegExp }) => Promise<unknown> }) => [!!(await ui.find({ type: 'Image' })), !!(await ui.find({ type: 'Text', text: /▟/ }))]

test('a round pie stays text without kitty graphics', async ($, on) => {
  mock.env(on, { TERM: 'xterm-256color', HOME: '/home/me' })
  await startSession($, on)
  const plain = await $.ui.mount(reply(PIE))
  expect(await textPie(plain)).toEqual([false, true])
  await plain.unmount()
})

test('a round pie in kitty stays text on the desktop and while its block is open', async ($, on) => {
  mock.env(on, KITTY)
  await startSession($, on)
  for (const mounted of [{ ...reply(PIE), surface: 'desktop' as const }, reply(PIE.replace(/```$/, ''))]) {
    const ui = await $.ui.mount(mounted)
    expect((await textPie(ui))[0]).toBe(false)
    await ui.unmount()
  }
})

for (const linkColor of ['cyan', 'blueBright', 'ansi256(12)']) test(`a round pie stays text when a slice color is the terminal's own ${linkColor}`, { options: { linkColor } }, async ($, on) => {
  mock.env(on, KITTY)
  await startSession($, on)
  const ui = await $.ui.mount(reply(PIE))
  expect(await textPie(ui)).toEqual([false, true])
  await ui.unmount()
})

for (const [name, env, options] of [
  ['under tmux', { ...KITTY, TMUX: '/tmp/tmux-501/default,1,0' }, {}],
  ['in a mirrored layout', KITTY, { rtl: 'iterm' }],
] as const) test(`a round pie in kitty stays text ${name}`, { options }, async ($, on) => {
  mock.env(on, env)
  await startSession($, on)
  const ui = await $.ui.mount(reply(PIE))
  expect(await textPie(ui)).toEqual([false, true])
  await ui.unmount()
})

test('a round pie with Hebrew labels stays text in Ghostty, so the legend keeps its reordering', async ($, on) => {
  mock.env(on, { TERM_PROGRAM: 'ghostty', TERM: 'xterm-ghostty', HOME: '/home/me' })
  await startSession($, on)
  const ui = await $.ui.mount(reply(PIE.replace('"Dogs"', '"כלבים גדולים"')))
  expect(await textPie(ui)).toEqual([false, true])
  expect(await ui.find({ type: 'Text', text: /םילודג םיבלכ/ })).toBeDefined()
  await ui.unmount()
})

test('pie pixels take their slice color, fade at the rim and stay clear outside the circle', () => {
  const side = 100
  const px = pieRgba([0.25, 1], [[255, 0, 0], [0, 0, 255]], side)
  const at = (x: number, y: number) => [...px.subarray((y * side + x) * 4, (y * side + x) * 4 + 4)]
  expect(at(75, 25)).toEqual([255, 0, 0, 255])
  expect(at(25, 75)).toEqual([0, 0, 255, 255])
  expect(at(0, 0)).toEqual([0, 0, 0, 0])
  const alphas = Array.from({ length: side * side }, (_, i) => px[i * 4 + 3]!)
  expect(alphas.some(a => a > 0 && a < 255)).toBe(true)
})

test('an image whose file appears after a reply draws on the next render', async ($, on) => {
  mock.env(on, KITTY)
  const found: Record<string, string> = {}
  const reads = files(on, found)

  const before = await $.ui.mount(reply('![later](/home/me/later.png)'))
  expect(await before.find({ type: 'Image' })).toBeUndefined()
  await before.unmount()

  found['/home/me/later.png'] = PNG_160x80
  const after = await $.ui.mount(reply('![later](/home/me/later.png)'))
  expect((await after.find({ type: 'Image' }))?.props.source).toEqual({ png: PNG_160x80 })
  expect(reads).toEqual(['/home/me/later.png'])
  await after.unmount()
})

test('an image file written again at the same path draws its new picture', async ($, on) => {
  mock.env(on, KITTY)
  const wide = 'iVBORw0KGgoAAAANSUhEUgAAAMgAAABQAQAAAAB0FgcdAAAAGElEQVR4nGNgGAWjYBSMglEwCkbBKEAFAAggAAGm0bC9AAAAAElFTkSuQmCC'
  let file = { png: PNG_160x80, mtimeMs: 1 }
  const reads: string[] = []
  on('fs.stat', () => ({ value: { kind: 'file', size: (file.png.length * 3) / 4, mtimeMs: file.mtimeMs, isLink: false } }))
  on('fs.read', (_, e) => {
    reads.push(e.path)
    return { value: { base64: file.png } }
  })
  const source = async () => {
    const ui = await $.ui.mount(reply('![shot](/home/me/shot.png)'))
    const png = (await ui.find({ type: 'Image' }))?.props.source
    await ui.unmount()
    return png
  }

  expect(await source()).toEqual({ png: PNG_160x80 })
  expect(await source()).toEqual({ png: PNG_160x80 })
  file = { png: wide, mtimeMs: 2 }
  expect(await source()).toEqual({ png: wide })
  expect(reads).toHaveLength(2)
})

test('a local image whose read failed is read again on the next render, but a file that is no PNG is not', async ($, on) => {
  mock.env(on, KITTY)
  const reads: string[] = []
  let readable = false
  on('fs.stat', () => ({ value: { kind: 'file', size: 100, mtimeMs: 1, isLink: false } }))
  on('fs.read', (_, e) => {
    reads.push(unix(e.path))
    if (e.path.endsWith('broken.png')) return { value: { base64: 'bm90IGEgcG5n' } }
    return readable ? { value: { base64: PNG_160x80 } } : { deny: 'busy' }
  })
  const drawn = async (path: string) => {
    const ui = await $.ui.mount(reply(`![shot](${path})`))
    const image = await ui.find({ type: 'Image' })
    await ui.unmount()
    return image !== undefined
  }

  expect(await drawn('/home/me/shot.png')).toBe(false)
  readable = true
  expect(await drawn('/home/me/shot.png')).toBe(true)
  expect(await drawn('/home/me/broken.png')).toBe(false)
  expect(await drawn('/home/me/broken.png')).toBe(false)
  expect(reads).toEqual(['/home/me/shot.png', '/home/me/shot.png', '/home/me/broken.png'])
})

test('a local image that vanishes after its stat is read again once it is back', async ($, on) => {
  mock.env(on, KITTY)
  const stats: string[] = []
  let there = false
  on('fs.stat', (_, e) => {
    stats.push(unix(e.path))
    return { value: { kind: 'file', size: 100, mtimeMs: 1, isLink: false } }
  })
  on('fs.read', () => (there ? { value: { base64: PNG_160x80 } } : { deny: 'no such file' }))
  const drawn = async () => {
    const ui = await $.ui.mount(reply('![shot](/home/me/shot.png)'))
    const image = await ui.find({ type: 'Image' })
    await ui.unmount()
    return image !== undefined
  }

  expect(await drawn()).toBe(false)
  there = true
  expect(await drawn()).toBe(true)
  expect(stats).toEqual(['/home/me/shot.png', '/home/me/shot.png'])
})

test('the image cache keeps about 32 MB of pictures and reads an evicted one again', async ($, on) => {
  mock.env(on, KITTY)
  const head = PNG_160x80.replace(/=+$/, '')
  const big = head + 'A'.repeat(2_600_000 - head.length)
  const paths = Array.from({ length: 18 }, (_, i) => `/home/me/big${i}.png`)
  const reads = files(on, Object.fromEntries(paths.map(path => [path, big])))

  for (const path of [...paths, paths[17]!, paths[0]!]) {
    const ui = await $.ui.mount(reply(`![shot](${path})`))
    expect(await ui.findAll({ type: 'Image' })).toHaveLength(1)
    await ui.unmount()
  }

  expect(reads.filter(path => path === paths[0])).toHaveLength(2)
  expect(reads.filter(path => path === paths[17])).toHaveLength(1)
})

const disc = (art: string) => {
  const lines = art.split('\n').slice(1).map(line => line.split('   ██')[0]!.trimEnd())
  return { rows: lines.length, columns: Math.max(...lines.map(line => line.length)) - Math.min(...lines.filter(line => line.trim()).map(line => line.search(/\S/))) }
}

for (const aspect of [undefined, 2.5]) test(`a round pie is as wide as it is tall for a ${aspect ?? 2}:1 cell`, () => {
  const { rows, columns } = disc(pieText(PIE.split('\n').slice(1, -1).join('\n'), false, 120, 6, aspect)!.text)
  expect(rows).toBeGreaterThan(6)
  expect(Math.abs(columns - rows * (aspect ?? 2))).toBeLessThanOrEqual(1)
})

test('a round pie on the desktop draws wider than in a terminal, for its taller cells', async ($, on) => {
  mock.env(on, { TERM: 'xterm-256color', HOME: '/home/me' })
  await startSession($, on)
  const glyphs = async (surface: 'terminal' | 'desktop') => {
    const ui = await $.ui.mount({ ...reply(PIE), surface })
    const count = (JSON.stringify(await ui.drawn()).match(/[▖▗▘▙▚▛▜▝▞▟▌▐▀▄]/g) ?? []).length
    await ui.unmount()
    return count
  }
  expect(await glyphs('desktop')).toBeGreaterThan(await glyphs('terminal'))
})

test('a round pie in VS Code is as wide as it is tall in its picture, whose cells are 2:1', async $ => {
  const ui = await $.ui.mount({ ...reply(PIE), surface: 'vscode' })
  const { rows, columns } = disc(String((await ui.find({ type: 'Svg' }))?.props.alt))
  expect(rows).toBeGreaterThan(6)
  expect(Math.abs(columns - rows * 2)).toBeLessThanOrEqual(1)
  await ui.unmount()
})

test('a quoted pie title draws without its quotes, on the pie line or its own line', () => {
  for (const source of ['pie title "Punchy\'s kills"\n  "shells" : 3\n  "crabs" : 1', 'pie showData\n  title "Punchy\'s kills"\n  "shells" : 3\n  "crabs" : 1']) {
    expect(pieText(source, false, 80)!.text.split('\n')[0]).toBe("Punchy's kills")
  }
})

const PICTURE_TERMINAL = { ...KITTY, FORCE_HYPERLINK: '0' }
const IMAGE_BLOCK = { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: PNG_160x80 } }
const groupCall = (tool: string, input: unknown, output: unknown, isErrored = false) => ({ tool_use_id: `p-${tool}`, tool, input, isRunning: false, isErrored, isInterrupted: false, output })
const PICTURE_CALLS = {
  'a Read': groupCall('Read', { file_path: '/work/blue.png' }, { type: 'image', file: { base64: PNG_160x80, type: 'image/png' } }),
  'an MCP screenshot': groupCall('mcp__browser__screenshot', { tab: 1 }, [{ type: 'text', text: 'Took it' }, IMAGE_BLOCK]),
  'an MCP result object': groupCall('mcp__browser__screenshot', { tab: 1 }, { content: [IMAGE_BLOCK] }),
  'a shell command': groupCall('Bash', { command: 'python3 plot.py' }, { stdout: `data:image/png;base64,${PNG_160x80}`, stderr: '', interrupted: false, isImage: true }),
}
const TEXT_CALL = groupCall('Read', { file_path: '/work/a.txt' }, { type: 'text', file: { content: 'type: image' } })
const pictureGroup = (calls: ReturnType<typeof groupCall>[], more: { isFullscreen?: boolean; isActive?: boolean; surface?: 'terminal' | 'desktop'; columns?: number } = {}) => ({
  plugin: 'prismantis',
  component: 'ToolGroup' as const,
  props: { calls, isActive: more.isActive ?? false, isExpanded: false },
  viewport: { columns: more.columns ?? 100, rows: 40, isFullscreen: more.isFullscreen ?? true },
  surface: more.surface ?? 'terminal' as const,
})
const hostDraws = (on: On, base = '2.1.354') => {
  claudeAt(on, base)
  on('ui.render', { component: 'ToolGroup' }, () => ({ type: 'engine' as const, ref: 0 }))
}
const drawnGroup = async (ui: { drawn: () => Promise<unknown> }) => JSON.stringify(await ui.drawn())

for (const [name, call] of Object.entries(PICTURE_CALLS)) test(`${name} that holds a picture keeps Claude Code's thumbnails under its finished row`, async ($, on) => {
  mock.env(on, PICTURE_TERMINAL)
  hostDraws(on)
  const ui = await $.ui.mount(pictureGroup([TEXT_CALL, call]))
  const drawn = await drawnGroup(ui)
  expect(drawn).toContain('"type":"engine"')
  expect(drawn).toMatch(/Read \d files?/)
  expect(drawn).not.toContain('"position":"absolute"')
  await ui.unmount()
})

type DrawnNode = { type?: string; props?: Record<string, unknown>; children?: unknown }
const childrenOf = (node: DrawnNode): unknown[] => [node.children ?? node.props?.children ?? []].flat()
const nodesUnder = (node: unknown, above: DrawnNode[] = []): { node: DrawnNode; above: DrawnNode[] }[] => {
  if (Array.isArray(node)) return node.flatMap(child => nodesUnder(child, above))
  if (node === null || typeof node !== 'object') return []
  const box = node as DrawnNode
  return [{ node: box, above }, ...childrenOf(box).flatMap(child => nodesUnder(child, [...above, box]))]
}
const marginOf = (nodes: DrawnNode[], side: string) => nodes.reduce((sum, { props }) => sum + Number(props?.[side] ?? 0), 0)

for (const columns of [24, 40, 80, 100, 140, 200]) test(`a count line that wraps at ${columns} columns is covered to its last row, whatever its length`, async ($, on) => {
  mock.env(on, PICTURE_TERMINAL)
  hostDraws(on)
  const ui = await $.ui.mount(pictureGroup([TEXT_CALL, PICTURE_CALLS['an MCP screenshot']], { columns }))
  const nodes = nodesUnder(await ui.drawn())
  const [shown, wrapped, oneLine, ...rest] = nodes.filter(({ node }) => node.type === 'engine')
  expect(rest).toEqual([])
  expect([marginOf(shown!.above, 'marginLeft'), marginOf(shown!.above, 'marginRight')]).toEqual([0, 0])
  expect([marginOf(wrapped!.above, 'marginLeft'), marginOf(wrapped!.above, 'marginRight')]).toEqual([-3 * columns, 3 * columns])
  expect(marginOf(oneLine!.above, 'marginLeft')).toBeLessThanOrEqual(-1000 - columns)
  expect(marginOf(oneLine!.above, 'marginRight')).toBe(columns)
  const cover = nodes.find(({ node }) => node.props?.overflow === 'hidden')!.node
  expect(cover.props).toMatchObject({ flexGrow: 1, height: 1, width: columns })
  const blank = nodesUnder(childrenOf(cover)).flatMap(({ node }) => childrenOf(node)).join('').split('\n')
  expect(blank.length * columns).toBeGreaterThanOrEqual(2000)
  expect(blank.every(line => line === ' '.repeat(columns))).toBe(true)
  await ui.unmount()
})

for (const [name, env, base, more] of [
  ['Claude Code 2.1.352', PICTURE_TERMINAL, '2.1.352', {}],
  ['the main screen', PICTURE_TERMINAL, '2.1.354', { isFullscreen: false }],
  ['tmux', { ...PICTURE_TERMINAL, TMUX: '/tmp/tmux-1' }, '2.1.354', {}],
  ['a terminal with no pictures', { TERM: 'xterm-256color', HOME: '/home/me' }, '2.1.354', {}],
  ['the desktop app', PICTURE_TERMINAL, '2.1.354', { surface: 'desktop' as const }],
  ['a group that is still running, whose hint line can wrap', PICTURE_TERMINAL, '2.1.354', { isActive: true }],
] as const) test(`a group with a picture draws only its row in ${name}`, async ($, on) => {
  mock.env(on, env)
  hostDraws(on, base)
  const ui = await $.ui.mount(pictureGroup([PICTURE_CALLS['a Read']], more))
  const drawn = await drawnGroup(ui)
  expect(drawn).not.toContain('"type":"engine"')
  expect(drawn).toContain('blue.png')
  await ui.unmount()
})

test('a group with no picture, or one another mod draws, keeps only its row', async ($, on) => {
  mock.env(on, PICTURE_TERMINAL)
  claudeAt(on, '2.1.354')
  on('ui.render', { component: 'ToolGroup' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>another mod</Text>
  })
  for (const call of [TEXT_CALL, PICTURE_CALLS['a Read']]) {
    const ui = await $.ui.mount(pictureGroup([call]))
    const drawn = await drawnGroup(ui)
    expect(drawn).not.toContain('another mod')
    expect(drawn).not.toContain('"overflow":"hidden"')
    await ui.unmount()
  }
})

for (const toolOutput of ['quiet', 'rows'] as const) test(`toolOutput ${toolOutput} keeps the thumbnails between the row and a failure, and never prints a picture's bytes`, { options: { toolOutput } }, async ($, on) => {
  mock.env(on, PICTURE_TERMINAL)
  hostDraws(on)
  const failed = groupCall('Read', { file_path: '/work/gone.png' }, 'Error: File does not exist.', true)
  const ui = await $.ui.mount(pictureGroup([failed, PICTURE_CALLS['a shell command']]))
  const drawn = await drawnGroup(ui)
  expect(drawn.indexOf('"type":"engine"')).toBeGreaterThan(-1)
  expect(drawn.indexOf('File does not exist.')).toBeGreaterThan(drawn.indexOf('"type":"engine"'))
  expect(drawn).not.toContain('data:image')
  await ui.unmount()
})
