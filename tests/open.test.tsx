import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { claudeAt } from './claude-version'
import { clipboardEnv, recordToasts, runResult, startSession } from './clipboard-env'

const mount = {
  plugin: 'prismantis',
  component: 'AssistantMessage' as const,
  viewport: { columns: 120, rows: 40 },
  surface: 'terminal' as const,
}

const backends = {
  macos: { platform: 'macos', env: {} },
  windows: { platform: 'other', env: { OS: 'Windows_NT', SystemRoot: 'C:\\Windows' } },
  linux: { platform: 'other', env: { DISPLAY: ':0' } },
} as const

const figures = '| Item | Qty |\n|--|--:|\n| 苹果 | 3 |\n\n```mermaid\ngraph LR\nA[User] --> B[Gateway]\n```'

const wide = `\`\`\`mermaid\nsequenceDiagram\n${['Browser', 'Gateway', 'AuthService', 'OrderService', 'PaymentProvider', 'Warehouse', 'Notifications', 'Analytics'].map(p => `  participant ${p}`).join('\n')}\n  Browser->>Gateway: POST /orders\n  OrderService->>PaymentProvider: charge card\n  Notifications->>Analytics: track purchase\n\`\`\``

const opening = { diagramOpen: true }

const recordOpens = (on: On, { present = false, isSet = true, code = 0, stderr = '' } = {}) => {
  claudeAt(on, '2.1.333')
  const seen = { argv: [] as (readonly string[])[], writes: [] as { path: string; text: string; ifVersion?: number }[], steps: [] as string[] }
  on('fs.remove', () => {
    seen.steps.push('remove')
    return present ? { value: undefined } : { deny: 'ENOENT' }
  })
  on('fs.write', (_, e) => {
    seen.steps.push('write')
    seen.writes.push({ path: e.path, text: e.text, ifVersion: e.ifVersion })
    return { value: { isSet, version: 1 } }
  })
  on('process.run', (_, e) => {
    seen.steps.push('open')
    seen.argv.push(e.argv)
    return runResult(code, stderr)
  })
  return seen
}

const openKeys = async (ui: { findAll: (query: { type: string }) => Promise<{ key?: string; props: Record<string, unknown> }[]> }) =>
  (await ui.findAll({ type: 'Button' })).filter(button => button.props.label === '⤢ open').map(button => button.key)

for (const [backend, setup] of Object.entries(backends)) test(`with diagramOpen, a diagram too wide to draw ${backend === 'macos' ? 'opens as a page in the browser' : 'offers no ⤢ open'} on ${backend}`, { options: opening }, async ($, on) => {
  clipboardEnv(on, setup.platform, { ...setup.env, TMPDIR: '/private/tmp/x/' })
  const seen = recordOpens(on)
  const toasts = recordToasts(on)
  await startSession($, on)
  const ui = await $.ui.mount({ ...mount, props: { text: wide, isFirstOfReply: true } })
  await ui.find({ text: /diagram too wide to render/ })
  expect(await openKeys(ui)).toEqual(backend === 'macos' ? ['open0'] : [])
  expect(seen.steps).toEqual([])
  if (backend === 'macos') {
    await ui.press({ key: 'open0' })
    expect(seen.steps).toEqual(['remove', 'write', 'open'])
    const [opener, path] = seen.argv[0]!
    expect(seen.argv).toEqual([[opener, path]])
    expect(opener).toBe('/usr/bin/open')
    expect(path).toMatch(/^\/private\/tmp\/x\/prismantis-diagram-[0-9a-z]+\.html$/)
    expect(seen.writes[0]!.path.replace(/^[A-Z]:/, '').replaceAll('\\', '/')).toBe(path)
    expect(seen.writes[0]!.ifVersion).toBe(0)
    expect(seen.writes[0]!.text).toContain('PaymentProvider')
    expect(toasts).toEqual(['Opened diagram'])
  }
  await ui.unmount()
})

for (const copyButtonStyle of ['dim', 'inline', 'hover'] as const) test(`a drawn diagram offers ⤢ open after ▣ png with copyButtonStyle ${copyButtonStyle}`, { options: { ...opening, copyButtonStyle } }, async ($, on) => {
  clipboardEnv(on, 'macos', { TMPDIR: '/private/tmp/x' })
  const seen = recordOpens(on, { present: true })
  await startSession($, on)
  const ui = await $.ui.mount({ ...mount, props: { text: figures, isFirstOfReply: true } })
  const labels = (await ui.findAll({ type: 'Button' })).filter(button => button.key?.endsWith('1')).map(button => button.props.label)
  expect(labels).toEqual(['⧉ source', '⧉ art', '▣ png', '⤢ open'])
  await ui.press({ key: 'open1' })
  await ui.press({ key: 'open1' })
  expect(seen.steps).toEqual(['remove', 'write', 'open', 'remove', 'write', 'open'])
  expect(seen.writes[1]!.path).toBe(seen.writes[0]!.path)
  expect(seen.writes[0]!.text).toContain('Gateway')
  await ui.unmount()
})

for (const [name, options, surface] of [['by default', {}, 'terminal'], ['with copyButtons off', { ...opening, copyButtons: false }, 'terminal'], ['on the desktop app', opening, 'desktop'], ['on mobile', opening, 'mobile']] as const) test(`no diagram offers ⤢ open ${name}`, { options }, async ($, on) => {
  claudeAt(on, '2.1.333')
  clipboardEnv(on, 'macos')
  await startSession($, on)
  const ui = await $.ui.mount({ ...mount, surface, props: { text: `${figures}\n\n${wide}`, isFirstOfReply: true } })
  await ui.find({ text: /participant Browser|diagram too wide to render/ })
  expect(await openKeys(ui)).toEqual([])
  await ui.unmount()
})

test('the page ⤢ open writes runs no script, allows no request and escapes the diagram text', { options: opening }, async ($, on) => {
  clipboardEnv(on, 'macos', { TMPDIR: '/private/tmp/x' })
  const seen = recordOpens(on)
  await startSession($, on)
  const ui = await $.ui.mount({ ...mount, props: { text: '```mermaid\nsequenceDiagram\n  A->>B: <script>alert(1)</script> "&"\n```', isFirstOfReply: true } })
  await ui.press({ key: 'open0' })
  const page = seen.writes[0]!.text
  expect(page).toContain(`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`)
  expect(page).toContain('&lt;script&gt;')
  expect(page).not.toMatch(/<script/i)
  expect(page.replace('http://www.w3.org/2000/svg', '')).not.toMatch(/https?:\/\/|url\(|@import| src=/)
  expect(page).toContain('download="diagram.svg"')
  await ui.unmount()
})

test('⤢ open says why when macOS cannot open the page', { options: opening }, async ($, on) => {
  clipboardEnv(on, 'macos', { TMPDIR: '/private/tmp/x' })
  recordOpens(on, { code: 1, stderr: 'No application knows how to open it\n' })
  const toasts = recordToasts(on)
  await startSession($, on)
  const ui = await $.ui.mount({ ...mount, props: { text: wide, isFirstOfReply: true } })
  await ui.press({ key: 'open0' })
  expect(toasts).toEqual(['Open failed: No application knows how to open it'])
  await ui.unmount()
})

test('⤢ open opens nothing when the page cannot be created fresh', { options: opening }, async ($, on) => {
  clipboardEnv(on, 'macos', { TMPDIR: '/private/tmp/x' })
  const seen = recordOpens(on, { isSet: false })
  const toasts = recordToasts(on)
  await startSession($, on)
  const ui = await $.ui.mount({ ...mount, props: { text: wide, isFirstOfReply: true } })
  await ui.press({ key: 'open0' })
  expect(seen.argv).toEqual([])
  expect(toasts[0]).toMatch(/^Open failed: .* is in use$/)
  await ui.unmount()
})

for (const [base, offered] of [['2.1.332', false], ['2.1.333', true]] as const) test(`Claude Code ${base} ${offered ? 'offers' : 'cannot create the page safely, so it hides'} ⤢ open`, { options: opening }, async ($, on) => {
  claudeAt(on, base)
  clipboardEnv(on, 'macos')
  await startSession($, on)
  const ui = await $.ui.mount({ ...mount, props: { text: wide, isFirstOfReply: true } })
  await ui.find({ text: /diagram too wide to render/ })
  expect(await openKeys(ui)).toEqual(offered ? ['open0'] : [])
  await ui.unmount()
})

test('a diagram drawn only with shortened labels, from a source over the size cap, offers no ⤢ open', { options: opening }, async ($, on) => {
  claudeAt(on, '2.1.333')
  clipboardEnv(on, 'macos')
  await startSession($, on)
  const ui = await $.ui.mount({ ...mount, props: { text: `\`\`\`mermaid\nflowchart TD\n  A -->|${'long label '.repeat(800)}| B\n\`\`\``, isFirstOfReply: true } })
  expect((await ui.findAll({ type: 'Button' })).map(button => button.props.label)).toContain('⧉ art')
  expect(await openKeys(ui)).toEqual([])
  await ui.unmount()
})

test('an opener that never exits does not block the next ⤢ open', { options: opening }, async ($, on) => {
  claudeAt(on, '2.1.333')
  clipboardEnv(on, 'macos', { TMPDIR: '/private/tmp/x' })
  const toasts = recordToasts(on)
  let calls = 0
  on('fs.remove', () => ({ value: undefined }))
  on('fs.write', () => ({ value: { isSet: true, version: 1 } }))
  on('process.spawn', async function* () {
    if (!calls++) await new Promise(() => undefined)
    return { value: { code: 0, signal: null } }
  })
  on('process.run', () => (calls++ ? runResult(0) : { deny: 'timed out' }))
  await startSession($, on)
  const ui = await $.ui.mount({ ...mount, props: { text: wide, isFirstOfReply: true } })
  void ui.press({ key: 'open0' })
  await ui.press({ key: 'open0' })
  expect(toasts.at(-1)).toBe('Opened diagram')
  await ui.unmount()
})

test('the button row wraps in a narrow window instead of drawing over the diagram', { options: { ...opening, copyButtonStyle: 'inline' } }, async ($, on) => {
  claudeAt(on, '2.1.333')
  clipboardEnv(on, 'macos')
  await startSession($, on)
  const ui = await $.ui.mount({ ...mount, viewport: { columns: 40, rows: 40 }, props: { text: figures, isFirstOfReply: true } })
  expect((await ui.find({ key: 'copies1' }))!.props.flexWrap).toBe('wrap')
  await ui.unmount()
})
