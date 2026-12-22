import type { On } from 'claude-code'
import type { Engine } from 'claude-code/testing'
import { expect, mock, test } from 'claude-code/testing'

import { helpText, showcaseText } from '../hooks/help'
import { PRESETS } from '../hooks/presets'
import { isDarkLook } from '../hooks/system-look'
import { pickLightTheme } from '../hooks/theme'
import { startSession } from './clipboard-env'

const DARK = 'bplist00\u00d4_\u0010\u0013AppleInterfaceStyleTDark'
const LIGHT = 'bplist00\u00d4_\u0010\u0012AppleKeyboardUIMode'
const LIGHT_ON_AUTO = 'bplist00\u00d4_\u0010\u0027AppleInterfaceStyleSwitchesAutomatically\u0009'

const FILE = '/home/me/Library/Preferences/.GlobalPreferences.plist'

const BOTH = { theme: 'catppuccin-mocha', themeLight: 'catppuccin-latte' }
const mocha = PRESETS['catppuccin-mocha'].heading
const latte = PRESETS['catppuccin-latte'].heading

const mac = (on: On, preferences: string | null, environment: Record<string, string> = { HOME: '/home/me' }) => {
  mock.env(on, environment)
  const system = { preferences, reads: 0, runs: 0, clock: mock.clock(on), turn: async ($: Engine, preferences: string | null) => {
    system.preferences = preferences
    await $.classic.FileChanged({ file_path: FILE, event: 'change' })
  } }
  on('fs.read', (_, e, next) => {
    if (!e.path.endsWith('.GlobalPreferences.plist')) return next(e)
    system.reads++
    return system.preferences === null ? { deny: 'no such file' } : { value: system.preferences }
  })
  on('process.run', () => {
    system.runs++
    return { value: { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('config.set', (_, e) => ({ value: e.value }))
  on('classic.FileChanged', () => ({}))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  return system
}

const heading = async ($: Engine, surface: 'terminal' | 'desktop' = 'terminal') => {
  const ui = await $.ui.mount({ plugin: 'prismantis', surface, component: 'AssistantMessage', props: { text: '# Tanks', isFirstOfReply: true }, viewport: { columns: 120, rows: 40 } })
  const color = (await ui.find({ type: 'Text', text: /^Tanks$/ }))?.props.color
  await ui.unmount()
  return color
}

const command = async ($: Engine, args: string) => (await $.command.run({ command: 'prismantis', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 120 } })).text

test('the macOS preferences file tells dark from light, also on the automatic setting', async () => {
  expect(isDarkLook(DARK)).toBe(true)
  expect(isDarkLook(LIGHT)).toBe(false)
  expect(isDarkLook(LIGHT_ON_AUTO)).toBe(false)
  expect(isDarkLook(LIGHT_ON_AUTO + DARK)).toBe(true)
  expect(isDarkLook('')).toBeUndefined()
})

test('themeLight takes a theme name, and anything else is off', async () => {
  expect(pickLightTheme('github-light')).toBe('github-light')
  for (const value of ['off', undefined, 'random', 'vaporwave']) expect(pickLightTheme(value)).toBeUndefined()
})

test('themeLight off, the default, reads nothing and draws theme in light mode', { options: { theme: 'catppuccin-mocha' } }, async ($, on) => {
  const system = mac(on, LIGHT)
  await startSession($, on)
  await system.clock.advance(60000)
  expect(await heading($)).toBe(mocha)
  expect(system.reads).toBe(0)
})

for (const surface of ['terminal', 'desktop'] as const) test(`themeLight draws in light mode, theme in dark mode, and a running session follows (${surface})`, { options: BOTH }, async ($, on) => {
  const system = mac(on, LIGHT)
  await startSession($, on)
  expect(await heading($, surface)).toBe(latte)
  await system.turn($, DARK)
  expect(await heading($, surface)).toBe(mocha)
  await system.turn($, LIGHT_ON_AUTO)
  expect(await heading($, surface)).toBe(latte)
})

test('themeLight has no timer: it reads once, and again only on a change of the file or a prompt', { options: BOTH }, async ($, on) => {
  const system = mac(on, LIGHT)
  await startSession($, on)
  await system.clock.advance(60000)
  expect(system.reads).toBe(1)
  await $.classic.FileChanged({ file_path: '/work/app/.env', event: 'change' })
  expect(system.reads).toBe(1)
  await system.turn($, DARK)
  expect(system.reads).toBe(2)
  expect(system.runs).toBe(0)
})

test('session start asks Claude Code to watch the preferences file, beside what others watch', { options: BOTH }, async ($, on) => {
  mac(on, LIGHT)
  on('classic.SessionStart', () => ({ watchPaths: ['/work/app/.envrc'] }))
  expect((await $.classic.SessionStart({ source: 'startup' })).watchPaths).toEqual(['/work/app/.envrc', FILE])
})

test('nothing is watched while themeLight is off', { options: { theme: 'nord' } }, async ($, on) => {
  const system = mac(on, LIGHT)
  on('classic.SessionStart', () => ({}))
  expect((await $.classic.SessionStart({ source: 'startup' })).watchPaths).toBeUndefined()
  expect(system.reads).toBe(0)
})

test('a missed change is picked up at the next prompt', { options: BOTH }, async ($, on) => {
  const system = mac(on, LIGHT)
  await startSession($, on)
  expect(await heading($)).toBe(latte)
  system.preferences = DARK
  await $.prompt.submit({ text: 'hi', wait: false, origin: { kind: 'composer' } })
  expect(await heading($)).toBe(mocha)
})

test('a reload without session start follows from the first draw', { options: BOTH }, async ($, on) => {
  const system = mac(on, LIGHT)
  expect(await heading($)).toBe(latte)
  await system.turn($, DARK)
  expect(await heading($)).toBe(mocha)
})

test('a switch redraws a reply that is already on screen', { options: BOTH }, async ($, on) => {
  const system = mac(on, LIGHT)
  await startSession($, on)
  const ui = await $.ui.mount({ plugin: 'prismantis', surface: 'terminal', component: 'AssistantMessage', props: { text: '# Tanks', isFirstOfReply: true }, viewport: { columns: 120, rows: 40 } })
  const color = async () => (await ui.find({ type: 'Text', text: /^Tanks$/ }))?.props.color
  expect(await color()).toBe(latte)
  await system.turn($, DARK)
  expect(await color()).toBe(mocha)
  await ui.unmount()
})

test('when two reads overlap, the newest one decides', { options: BOTH }, async ($, on) => {
  mock.env(on, { HOME: '/home/me' })
  const answers: ((preferences: string) => void)[] = []
  let asked: (() => void) | undefined
  on('fs.read', () => (asked ? new Promise<{ value: string }>(answer => { answers.push(value => answer({ value })); asked?.() }) : { value: DARK }))
  on('classic.FileChanged', () => ({}))
  expect(await heading($)).toBe(mocha)
  const change = async () => {
    const isReading = new Promise<void>(resolve => { asked = resolve })
    const done = $.classic.FileChanged({ file_path: FILE, event: 'change' })
    await isReading
    return { done }
  }
  const older = await change()
  const newer = await change()
  answers[1]!(DARK)
  await newer.done
  answers[0]!(LIGHT)
  await older.done
  expect(await heading($)).toBe(mocha)
})

test('where the preferences file cannot be read, theme draws and it is tried once', { options: BOTH }, async ($, on) => {
  const system = mac(on, null)
  on('classic.SessionStart', () => ({}))
  await startSession($, on)
  expect((await $.classic.SessionStart({ source: 'startup' })).watchPaths).toBeUndefined()
  await system.turn($, null)
  expect(await heading($)).toBe(mocha)
  expect(system.reads).toBe(1)
})

test('without HOME, theme draws and nothing is read', { options: BOTH }, async ($, on) => {
  const system = mac(on, LIGHT, {})
  await startSession($, on)
  expect(await heading($)).toBe(mocha)
  expect(system.reads).toBe(0)
})

test('/prismantis theme names both themes and the one drawing now', { options: BOTH }, async ($, on) => {
  const system = mac(on, LIGHT)
  await startSession($, on)
  expect(await command($, 'theme')).toBe('current: catppuccin-latte (dark: catppuccin-mocha, light: catppuccin-latte)')
  expect(await command($, 'theme nord')).toBe('Theme set to nord. It draws while macOS is dark. Now macOS is light and themeLight draws catppuccin-latte.')
  await system.turn($, DARK)
  expect(await command($, 'theme')).toBe('current: catppuccin-mocha (dark: catppuccin-mocha, light: catppuccin-latte)')
  expect(await command($, 'theme nord')).toBe('Theme set to nord.')
})

test('a new random theme waits for dark mode while themeLight draws', { options: { ...BOTH, theme: 'random' } }, async ($, on) => {
  const system = mac(on, LIGHT)
  await startSession($, on)
  const name = /^Theme set to random: (\S+) for now/.exec((await command($, 'random')) ?? '')?.[1] ?? ''
  expect(await heading($)).toBe(latte)
  await system.turn($, DARK)
  expect(await heading($)).toBe((PRESETS as Record<string, { heading?: string }>)[name]!.heading)
})

test('the demo and the help screen show themeLight', async () => {
  expect(showcaseText([])).toContain('"themeLight": "catppuccin-latte"')
  expect(helpText([])).toContain('`themeLight`')
})
