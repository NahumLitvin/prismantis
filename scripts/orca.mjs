import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const TITLES = { 'rose-pine': 'Rosé Pine', 'rose-pine-dawn': 'Rosé Pine Dawn', 'github-dark': 'GitHub Dark', 'github-light': 'GitHub Light' }
const title = name => TITLES[name] ?? name.split('-').map(word => word[0].toUpperCase() + word.slice(1)).join(' ')

const channels = color => [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16))
const mix = (a, b, share) => {
  const to = channels(b)
  return `#${channels(a).map((from, i) => Math.round(from * (1 - share) + to[i] * share).toString(16).padStart(2, '0')).join('')}`
}
const luminance = color => {
  const [r, g, b] = channels(color).map(v => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a, b) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}
const isDark = bg => luminance(bg) < 0.18
const readable = (color, surfaces, min) => {
  const pole = isDark(surfaces[0]) ? '#ffffff' : '#000000'
  for (let share = 0; share < 1; share += 0.02) {
    const tried = mix(color, pole, share)
    if (surfaces.every(surface => contrast(tried, surface) >= min)) return tried
  }
  return pole
}
const labelOn = (fill, bg) => [bg, '#ffffff', '#000000'].find(color => contrast(color, fill) >= 4.5)

const underText = (color, text, card) => {
  const pole = isDark(card) ? '#000000' : '#ffffff'
  for (let share = 0; share < 1; share += 0.02) {
    const tried = mix(color, pole, share)
    if (contrast(mix(card, tried, 0.58), text) >= 4.5) return tried
  }
  return card
}

const tint = (color, text, surface, most) => {
  let share = most
  while (share > 0.06 && contrast(mix(surface, color, share), text) < 4.5) share -= 0.01
  return `${color}${Math.round(share * 255).toString(16).padStart(2, '0')}`
}

const appTheme = (t, bg, tokenColors) => {
  const raised = share => mix(bg, t.codeText, share)
  const [sidebar, card, quiet, hover] = [0.04, 0.06, 0.09, 0.13].map(raised)
  const surfaces = [bg, sidebar, card, quiet, hover]
  const text = (color, min = 4.5) => readable(color, surfaces, min)
  const onPage = (color, min) => readable(color, [bg], min)
  const block = isDark(bg) ? mix(bg, '#000000', 0.12) : raised(0.03)
  const primary = readable(t.accent, [bg, card], 4.5)
  const foreground = text(t.codeText, 5.5)
  const diff = (side, color) => ({ [`--diff-${side}`]: color, [`--diff-${side}-background`]: tint(color, mix(color, foreground, 0.3), card, 0.16), [`--diff-${side}-emphasis`]: tint(color, foreground, bg, 0.24) })
  return {
    schemaVersion: 1,
    base: isDark(bg) ? 'dark' : 'light',
    tokens: {
      '--background': bg, '--editor-surface': bg, '--foreground': foreground,
      '--card': card, '--card-foreground': foreground, '--popover': card, '--popover-foreground': foreground,
      '--primary': primary, '--primary-foreground': labelOn(primary, bg),
      '--secondary': quiet, '--secondary-foreground': foreground, '--muted': quiet, '--muted-foreground': text(t.quote),
      '--accent': hover, '--accent-foreground': foreground,
      '--border': raised(0.18), '--input': raised(0.22), '--ring': primary,
      ...Object.fromEntries([t.accent, t.alertNote, t.alertTip, t.alertWarning, t.alertCaution].map((color, i) => [`--chart-${i + 1}`, underText(color, foreground, card)])),
      '--sidebar': sidebar, '--tab-bar': sidebar,
      '--chat-user-message': quiet, '--chat-code-block': block, '--chat-inline-code': block,
      '--chat-bold-foreground': text(t.strong), '--chat-muted-foreground': text(t.quote), '--chat-inline-code-foreground': text(t.inlineCode),
      '--text-link': text(t.link), '--editor-selection': tint(primary, foreground, bg, 0.3),
      ...diff('added', text(t.diffAdded)), ...diff('removed', text(t.diffRemoved)),
      '--git-decoration-added': text(t.diffAdded, 3), '--git-decoration-modified': text(t.alertWarning, 3), '--git-decoration-deleted': text(t.diffRemoved, 3),
      '--git-decoration-renamed': text(t.alertNote, 3), '--git-decoration-untracked': text(t.alertTip, 3), '--git-decoration-copied': text(t.alertImportant, 3), '--git-decoration-ignored': text(t.codeComment, 3),
    },
    tokenColors: [...tokenColors(t), { scope: 'markup.inline.raw', color: t.inlineCode }, { scope: 'punctuation.definition.list.begin.markdown', color: t.bullet }].map(({ scope, color }) => ({ scope, settings: { foreground: onPage(color, 3) } })),
  }
}

const terminalTheme = (t, bg, name) => {
  const dark = isDark(bg)
  const hues = { red: t.alertCaution, green: t.alertTip, yellow: t.alertWarning, blue: t.alertNote, magenta: t.alertImportant, cyan: cyanOf(t, name) }
  const bright = Object.fromEntries(Object.entries(hues).map(([name, color]) => [`bright${name[0].toUpperCase()}${name.slice(1)}`, mix(color, dark ? '#ffffff' : '#000000', 0.15)]))
  return {
    schemaVersion: 1,
    mode: dark ? 'dark' : 'light',
    terminal: {
      background: bg, foreground: t.codeText, cursor: t.accent, cursorAccent: bg, selectionBackground: mix(bg, t.accent, 0.3), selectionForeground: t.codeText,
      black: dark ? mix(bg, t.codeText, 0.12) : t.codeText, ...hues, white: dark ? t.codeText : mix(bg, t.codeText, 0.2),
      brightBlack: t.codeComment, ...bright, brightWhite: dark ? '#ffffff' : mix(bg, t.codeText, 0.1),
    },
  }
}

const hueOf = color => {
  const [r, g, b] = channels(color)
  const [low, high] = [Math.min(r, g, b), Math.max(r, g, b)]
  if ((high - low) / (high || 1) < 0.15) return undefined
  const turn = high === r ? (g - b) / (high - low) : high === g ? 2 + (b - r) / (high - low) : 4 + (r - g) / (high - low)
  return (turn * 60 + 360) % 360
}
const CYAN = { everforest: 'inlineCode', 'gruvbox-dark': 'inlineCode', 'gruvbox-light': 'inlineCode' }
const cyanOf = (t, name) => t[CYAN[name]] ?? [t.inlineCode, t.path, t.link, t.codeCommand, t.codeString, t.accent].filter(color => color && hueOf(color) !== undefined).sort((a, b) => Math.abs(hueOf(a) - 185) - Math.abs(hueOf(b) - 185))[0]

const readme = names => [
  '# prismantis for Orca',
  '',
  `[Orca](https://github.com/stablyai/orca) runs coding agents side by side. This plugin brings the prismantis palettes to all of it: ${names.length} themes for the app, the chat view and the code editor, each with a terminal theme of the same name.`,
  '',
  '![The same Claude Code reply in six Orca terminals, each in a different theme](images/cover.png)',
  '',
  'It holds colors only. It runs no code and asks for no access.',
  '',
  '## Install',
  '',
  'On its page in Orca\'s plugin directory, press **Install**. From a copy of this repository:',
  '',
  '```bash',
  'git clone https://github.com/NahumLitvin/prismantis && orca plugin install ./prismantis/orca',
  '```',
  '',
  '**Install** in the app switches to Catppuccin Mocha, or to Catppuccin Latte in light mode. After the command, or for another theme, pick it in **Settings > Appearance**, once for the app and once for the terminal.',
  '',
  '## The rest of prismantis in Orca',
  '',
  'These themes color what Orca draws. To draw tables, diagrams, figures and tool rows in a Claude Code terminal, add the Claude Code mod too:',
  '',
  '```bash',
  'claude plugin marketplace add NahumLitvin/prismantis && claude plugin install prismantis@prismantis',
  '```',
  '',
  'Then run `/prismantis setup` in Claude Code and pick the theme you use in Orca. [What works in an Orca terminal](https://github.com/NahumLitvin/prismantis/blob/main/docs/compatibility.md#orca) lists the details.',
  '',
  '## Themes',
  '',
  '| Theme | Name in prismantis |',
  '|---|---|',
  ...names.map(name => `| ${title(name)} | \`${name}\` |`),
  '',
  'Orca drops a color that is hard to see on its background. Where a palette has one, this plugin makes it lighter or darker until Orca keeps it. Every palette is MIT licensed: see [the credits](THIRD_PARTY_NOTICES.md).',
  '',
  'This folder is generated from the Claude Code source by `npm --prefix scripts run build:codex`. Edit the source, not these files.',
  '',
].join('\n')

export const writeOrca = ({ root, manifest, presets, backgrounds, tokenColors }) => {
  const orca = join(root, 'orca')
  const names = Object.keys(presets).filter(name => backgrounds[name])
  for (const folder of ['themes', 'terminal']) rmSync(join(orca, folder), { recursive: true, force: true })
  const write = (path, text) => {
    mkdirSync(dirname(join(orca, path)), { recursive: true })
    writeFileSync(join(orca, path), text)
  }
  const json = (path, value) => write(path, `${JSON.stringify(value, null, 2)}\n`)
  for (const name of names) {
    json(`themes/${name}.json`, appTheme(presets[name], backgrounds[name], tokenColors))
    json(`terminal/${name}.json`, terminalTheme(presets[name], backgrounds[name], name))
  }
  const entries = folder => names.map(name => ({ id: name, title: title(name), path: `${folder}/${name}.json` }))
  const light = names.filter(name => !isDark(backgrounds[name])).length
  json('orca-plugin.json', {
    $schema: 'https://raw.githubusercontent.com/stablyai/orca/main/docs/schemas/plugins/orca-plugin.v2.schema.json',
    manifestVersion: 2,
    execution: 'data',
    id: manifest.name,
    name: 'Prismantis',
    version: manifest.version,
    description: `${names.length} matching themes for the app, chat, code and terminal: ${names.length - light} dark and ${light} light, from Catppuccin and Dracula to Tokyo Night. The same palettes the prismantis mod uses for Claude Code replies.`,
    author: { name: manifest.author.name, url: manifest.author.url },
    repository: manifest.repository,
    homepage: manifest.homepage,
    license: manifest.license,
    icon: 'images/icon.png',
    cover: { path: 'images/cover.png', alt: 'The same Claude Code reply in six Orca terminals, each in a different theme' },
    screenshots: [
      { path: 'images/terminal.png', alt: 'A Claude Code reply with a table and a flowchart in an Orca terminal, both in Catppuccin Mocha', caption: 'App and terminal in one theme' },
      { path: 'images/editor.png', alt: 'A TypeScript file in the Orca code editor in Tokyo Night', caption: 'Code editor' },
      { path: 'images/light.png', alt: 'Orca and a Claude Code reply in Catppuccin Latte', caption: 'Light themes too' },
    ],
    engines: { orca: '>=1.4.246' },
    contributes: { themes: entries('themes'), terminalThemes: entries('terminal') },
  })
  copyFileSync(join(root, 'LICENSE'), join(orca, 'LICENSE'))
  const palettes = readFileSync(join(root, 'plugin/THIRD_PARTY_NOTICES.md'), 'utf8').match(/## Color palettes\n[\s\S]*?(?=\n## |$)/)[0].trim()
  write('THIRD_PARTY_NOTICES.md', `# Third-party notices\n\n${palettes.replace('`hooks/presets.ts`', 'the prismantis source')}\n\nThe text of the MIT license is in [LICENSE](LICENSE).\n`)
  write('README.md', readme(names))
}
