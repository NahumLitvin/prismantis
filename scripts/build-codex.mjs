import { build } from 'esbuild'
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writeOrca } from './orca.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'codex')

const bundled = await build({
  stdin: {
    contents: `export { HINT, showcaseText } from './plugin/hooks/help'
export { FIGURE_HINT } from './plugin/hooks/figure'
export { PRESETS, PRESET_NAMES, PRESET_BACKGROUNDS } from './plugin/hooks/presets'
export { PRISM_COLORS } from './plugin/hooks/render'`,
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  external: ['claude-code'],
  logLevel: 'error',
})
const cc = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`)

const CODEX = [
  'This session runs in OpenAI Codex, not Claude Code. The notes after this paragraph are what prismantis tells Claude in Claude Code; follow them with these Codex differences.',
  'Codex draws markdown tables, headings, lists, links and fenced code itself, and mermaid only for flowchart, sequenceDiagram, stateDiagram-v2, classDiagram and erDiagram. Any other mermaid kind prints as source, so draw it as a figure instead.',
  'Codex also prints a diagram as source when it is wider than the terminal or uses syntax Codex does not draw. In a flowchart use only [box], {decision} and ([stadium]) nodes, at most 16, with no classDef, class, style or click, no subgraph inside a subgraph and no HTML but <br>; in a sequence diagram put no ; in a message. Use flowchart TD past 4 steps, at most 4 nodes side by side, labels under 20 characters, and sequence diagrams with at most 4 one-word participants and messages under 16 characters.',
  'A figure block prints as written in a plain code block, so leave out the {role:text} color markup. There are no copy buttons and GitHub alerts draw as plain quotes.',
].join(' ')

const ANTIGRAVITY = [
  'This session runs in Google Antigravity, not Claude Code. The notes after this paragraph are what prismantis tells Claude in Claude Code; follow them with these Antigravity differences.',
  'Here Antigravity draws the reply, not prismantis: it draws markdown tables, headings, lists, links and fenced code itself, and mermaid only for flowchart and sequenceDiagram. Any other mermaid kind prints as source, so draw it as a figure instead.',
  'Antigravity keeps its own colors, so leave out the {role:text} color markup: a figure block prints as written in a plain code block. There are no copy buttons and GitHub alerts draw as plain quotes.',
].join(' ')

const TEXTMATE = {
  comment: ['comment'], prolog: ['meta.preprocessor'], doctype: ['meta.tag.sgml.doctype'], cdata: ['string.unquoted.cdata'],
  string: ['string'], char: ['constant.character'], 'template-string': ['string.template'], 'attr-value': ['string.quoted.attribute-value'], url: ['markup.underline.link'],
  number: ['constant.numeric'], boolean: ['constant.language'], constant: ['constant', 'variable.other.constant'], symbol: ['constant.other.symbol'], inserted: ['markup.inserted'],
  keyword: ['keyword', 'storage', 'storage.type', 'storage.modifier'], important: ['keyword.other.important'], atrule: ['keyword.control.at-rule'], rule: ['keyword.other.rule'], deleted: ['markup.deleted'],
  function: ['entity.name.function', 'support.function'], 'class-name': ['entity.name.type', 'entity.name.class', 'support.type', 'support.class'], builtin: ['support.function.builtin'], key: ['support.type.property-name'], selector: ['entity.name.selector'],
  property: ['variable.other.property'], tag: ['entity.name.tag'], 'attr-name': ['entity.other.attribute-name'], variable: ['variable'], regex: ['string.regexp'],
}
const EXTRA = { inlineCode: ['markup.inline.raw.string.markdown', 'markup.raw.inline.markdown'], heading: ['markup.heading'], strong: ['markup.bold'], emphasis: ['markup.italic'], quote: ['markup.quote'], bullet: ['markup.list'], link: ['markup.underline.link'] }

const rule = (scopes, fg) => `\t\t<dict><key>scope</key><string>${scopes.join(', ')}</string><key>settings</key><dict><key>foreground</key><string>${fg}</string></dict></dict>`
const tokenColors = t => [
  ...Object.entries(cc.PRISM_COLORS).map(([prism, slot]) => ({ scope: TEXTMATE[prism], color: t[slot] })),
  ...Object.entries(EXTRA).map(([slot, scope]) => ({ scope, color: t[slot] })),
].filter(({ scope, color }) => scope && color)
const tmTheme = (name, t) => {
  const rules = tokenColors(t).map(({ scope, color }) => rule(scope, color))
  const fg = t.codeText ? `<key>foreground</key><string>${t.codeText}</string>` : ''
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
\t<key>name</key><string>${name}</string>
\t<key>settings</key>
\t<array>
\t\t<dict><key>settings</key><dict>${fg}</dict></dict>
${rules.join('\n')}
\t</array>
</dict>
</plist>
`
}

const skill = (name, description, body) => `---\nname: ${name}\ndescription: ${description}\n---\n\n${body}`

const bundle = () => readdirSync(out, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => join(f.parentPath, f.name)).sort().map(f => [f, readFileSync(f, 'utf8')]).join('\0')
const before = bundle()
const { version: shipped } = JSON.parse(readFileSync(join(out, '.codex-plugin/plugin.json'), 'utf8'))
rmSync(out, { recursive: true, force: true })
const write = (path, text) => {
  mkdirSync(dirname(join(out, path)), { recursive: true })
  writeFileSync(join(out, path), text)
}

write('hint.md', `${CODEX}\n\n${cc.HINT}\n\n${cc.FIGURE_HINT}\n`)
write('hooks.json', `${JSON.stringify({ hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'cat "$PLUGIN_ROOT/hint.md"', commandWindows: 'type "%PLUGIN_ROOT%\\hint.md"' }] }] } }, null, 2)}\n`)
const DEMO_NOTE = '> This is the Claude Code demo. In Codex, copy buttons, tool rows, diff cards, alert boxes, heading styles, figures and charts are not drawn yet: see codex/README.md in the prismantis repo.'
write('skills/prismantis/SKILL.md', skill('prismantis', 'Show the prismantis demo. Use when the user runs $prismantis or asks what prismantis is or does.',
  `Reply with exactly the markdown between the START and END lines, nothing before or after it.\n\nSTART\n${DEMO_NOTE}\n${cc.showcaseText(cc.PRESET_NAMES)}END\n`))
for (const name of cc.PRESET_NAMES) write(`skills/prismantis-themes/themes/prismantis-${name}.tmTheme`, tmTheme(`prismantis-${name}`, cc.PRESETS[name]))
write('skills/prismantis-themes/SKILL.md', skill('prismantis-themes', 'Install the prismantis color themes for code and diagrams. Use when the user runs $prismantis-themes or asks for prismantis themes in Codex.',
  `Copy every .tmTheme file from the themes folder next to this SKILL.md into "\${CODEX_HOME:-$HOME/.codex}/themes", creating that folder if needed, with one shell command. Then reply in one line: the themes are installed, and /theme picks one (they are named prismantis-<theme>, ${cc.PRESET_NAMES.length} of them).\n`))

write('README.md', [
  '# prismantis for Codex',
  '',
  'Codex has no way for a plugin to redraw replies, so prismantis in Codex does two things: it gives Codex the same session note as Claude Code, so replies come back with tables, diagrams and figures, and it ships the ' + cc.PRESET_NAMES.length + ' prismantis themes as Codex syntax themes.',
  '',
  '| Codex alone | With prismantis |',
  '|---|---|',
  '| ![Codex in its default colors](../docs/compare/codex-before.png) | ![Codex in prismantis-dracula](../docs/compare/codex-after.png) |',
  '',
  '## Install',
  '',
  '```bash',
  'codex plugin marketplace add NahumLitvin/prismantis && codex plugin add prismantis@prismantis',
  '```',
  '',
  'Start Codex and trust the prismantis hook when Codex asks, or in `/hooks`. The hook sends the session note. Then run `$prismantis-themes` to install the themes, and pick one with `/theme`. `$prismantis` prints the demo.',
  '',
  'Codex asks again when an update changes the files of this plugin. Trust the hook again then: until you do, replies come without the session note, in `codex exec` too.',
  '',
  '## What works',
  '',
  'Full parity with Claude Code waits on one Codex issue. Theme colors for prose ([openai/codex#53662](https://github.com/openai/codex/issues/53662), merged as [openai/codex#54217](https://github.com/openai/codex/pull/54217)) shipped in Codex 0.164.0, so headings, italic, lists, quotes and links take the prismantis theme colors there. [openai/codex#53663](https://github.com/openai/codex/issues/53663), plugins drawing their own fenced blocks, is open, with a proof of concept in [NahumLitvin/codex#1](https://github.com/NahumLitvin/codex/pull/1).',
  '',
  '| Feature | Codex 0.164.0+ | After openai/codex#53663 |',
  '|---|---|---|',
  '| Code, inline code, table headers and mermaid boxes in the theme colors | ✓ | ✓ |',
  '| The session note: tables, diagrams and figures in replies | ✓ | ✓ |',
  '| Headings, bold, italic, quotes, lists and links in the theme colors | ✓ | ✓ |',
  '| Figures and xychart bar and line charts drawn | | ✓ |',
  '| Copy buttons, tool rows, diff cards, prompt styles, alert boxes, footnotes, right-to-left text | | |',
  '',
  'The last row needs Codex to let plugins redraw its interface, as Claude Code does.',
  '',
  'This folder is generated from the Claude Code source by `npm --prefix scripts run build:codex`. Edit the source, not these files.',
  '',
].join('\n'))

const manifest = JSON.parse(readFileSync(join(root, 'plugin/.claude-plugin/plugin.json'), 'utf8'))
const writeManifest = version => write('.codex-plugin/plugin.json', `${JSON.stringify({ name: manifest.name, version, description: `Themeable Codex replies: ${cc.PRESET_NAMES.length} prismantis syntax themes for code, inline code, table headers and mermaid, and a session note that gets tables, diagrams and figures into replies.`, hooks: './hooks.json', skills: './skills' }, null, 2)}\n`)
writeManifest(shipped)
if (bundle() !== before) writeManifest(manifest.version)

const market = JSON.parse(readFileSync(join(root, '.claude-plugin/marketplace.json'), 'utf8'))
mkdirSync(join(root, '.agents/plugins'), { recursive: true })
const pinned = JSON.parse(readFileSync(join(root, '.agents/plugins/marketplace.json'), 'utf8')).plugins
const codexMarket = { ...market, plugins: market.plugins.map(p => ({ ...p, source: pinned.find(c => c.name === p.name).source })) }
writeFileSync(join(root, '.agents/plugins/marketplace.json'), `${JSON.stringify(codexMarket, null, 2)}\n`)

const antigravity = join(root, 'antigravity')
rmSync(antigravity, { recursive: true, force: true })
const writeAgy = (path, text) => {
  mkdirSync(dirname(join(antigravity, path)), { recursive: true })
  writeFileSync(join(antigravity, path), text)
}
writeAgy('plugin.json', `${JSON.stringify({
  $schema: 'https://antigravity.google/schemas/v1/plugin.json',
  name: manifest.name,
  displayName: 'Prismantis',
  version: manifest.version,
  description: 'A session note that gets tables, diagrams and figures into Antigravity replies, and a demo skill.',
  logo: 'assets/logo.png',
  suggestedPrompts: [
    'Compare three approaches in a table, with a recommendation',
    'Draw this flow as a flowchart',
    'Show the prismantis demo',
  ],
  author: manifest.author,
  homepage: manifest.homepage,
  repository: manifest.repository,
  license: manifest.license,
  keywords: ['markdown', 'tables', 'diagrams', 'figures', 'prompt'],
}, null, 2)}\n`)
mkdirSync(join(antigravity, 'assets'), { recursive: true })
copyFileSync(join(root, 'plugin/.claude-plugin/icon.png'), join(antigravity, 'assets/logo.png'))
writeAgy('rules/AGENTS.md', `${ANTIGRAVITY}\n\n${cc.HINT}\n\n${cc.FIGURE_HINT}\n`)
const AGY_DEMO_NOTE = '> This is the Claude Code demo. In Antigravity, prismantis has no colors and only mermaid flowcharts and sequence diagrams are drawn; the other mermaid kinds print as source, and a figure prints as the text picture it is: see antigravity/README.md in the prismantis repo.'
writeAgy('skills/prismantis/SKILL.md', skill('prismantis', 'Show the prismantis demo. Use when the user runs /prismantis or asks what prismantis is or does.',
  `Reply with exactly the markdown between the START and END lines, nothing before or after it.\n\nSTART\n${AGY_DEMO_NOTE}\n${cc.showcaseText(cc.PRESET_NAMES)}END\n`))
writeAgy('README.md', [
  '# prismantis for Antigravity',
  '',
  'Antigravity draws replies itself and keeps its own color scheme, so prismantis in Antigravity does not color anything. It gives Antigravity the same session note as Claude Code, so replies come back with tables, diagrams and figures, and adds a `/prismantis` demo.',
  '',
  '## Install',
  '',
  '```bash',
  'git clone https://github.com/NahumLitvin/prismantis && agy plugin install ./prismantis/antigravity',
  '```',
  '',
  'Or copy this folder to `.agents/plugins/prismantis/` in a workspace, or to `~/.gemini/config/plugins/prismantis/` for every workspace. `/prismantis` prints the demo.',
  '',
  '## What works',
  '',
  '| Feature | Antigravity |',
  '|---|---|',
  '| The session note: tables, diagrams and figures in replies | ✓ |',
  '| Tables, headings, lists, links and fenced code, in the Antigravity color scheme | ✓ |',
  '| Mermaid flowchart and sequenceDiagram, drawn by Antigravity | ✓ |',
  '| Figure blocks, printed as the text pictures they are | ✓ |',
  '| Mermaid state, class, ER, gantt, gitGraph, timeline, pie and xychart | source, so the note asks for a figure instead |',
  '| prismantis themes, copy buttons, tool rows, diff cards, prompt styles, alert boxes, footnotes, right-to-left text | not in Antigravity |',
  '',
  'This folder is generated from the Claude Code source by `npm --prefix scripts run build:codex`. Edit the source, not these files.',
  '',
].join('\n'))

const opencode = join(root, 'opencode')
rmSync(opencode, { recursive: true, force: true })
const pure = { name: 'pure', setup: b => b.onResolve({ filter: /^\.\.?\//, namespace: 'file' }, async args => args.pluginData ? undefined : { ...(await b.resolve(args.path, { kind: args.kind, resolveDir: args.resolveDir, pluginData: true })), sideEffects: false }) }
for (const part of ['server', 'tui']) {
  await build({ entryPoints: [join(root, `scripts/opencode/${part}.ts`)], outfile: join(opencode, `${part}.js`), bundle: true, format: 'esm', platform: 'node', external: ['@opentui/core', 'claude-code'], logLevel: 'error', plugins: [pure] })
}

const mix = (a, b, share) => `#${[1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - share) + parseInt(b.slice(i, i + 2), 16) * share).toString(16).padStart(2, '0')).join('')}`
const opencodeTheme = (t, bg) => {
  const panel = bg ? mix(bg, t.codeText, 0.06) : 'none'
  const element = bg ? mix(bg, t.codeText, 0.12) : 'none'
  return {
    $schema: 'https://opencode.ai/theme.json',
    theme: {
      primary: t.accent, secondary: t.link, accent: t.diagram, error: t.diffRemoved, warning: t.path, success: t.diffAdded, info: t.heading,
      text: t.codeText, textMuted: t.codeComment, background: bg ?? 'none', backgroundPanel: panel, backgroundElement: element,
      border: t.tableRule, borderActive: t.accent, borderSubtle: t.rule,
      diffAdded: t.diffAdded, diffRemoved: t.diffRemoved, diffContext: t.codeComment, diffHunkHeader: t.diagram,
      diffHighlightAdded: t.diffAdded, diffHighlightRemoved: t.diffRemoved,
      diffAddedBg: bg ? mix(bg, t.diffAdded, 0.15) : 'none', diffRemovedBg: bg ? mix(bg, t.diffRemoved, 0.15) : 'none', diffContextBg: panel,
      diffLineNumber: t.codeComment, diffAddedLineNumberBg: bg ? mix(bg, t.diffAdded, 0.25) : 'none', diffRemovedLineNumberBg: bg ? mix(bg, t.diffRemoved, 0.25) : 'none',
      markdownText: t.codeText, markdownHeading: t.heading, markdownLink: t.link, markdownLinkText: t.link, markdownCode: t.inlineCode,
      markdownBlockQuote: t.quote, markdownEmph: t.emphasis, markdownStrong: t.strong, markdownHorizontalRule: t.rule,
      markdownListItem: t.bullet, markdownListEnumeration: t.bullet, markdownImage: t.link, markdownImageText: t.link, markdownCodeBlock: t.codeText,
      syntaxComment: t.codeComment, syntaxKeyword: t.codeFlag, syntaxFunction: t.codeCommand, syntaxVariable: t.emphasis, syntaxString: t.codeString,
      syntaxNumber: t.number, syntaxType: t.codeCommand, syntaxOperator: t.codeFlag, syntaxPunctuation: t.codeText,
    },
  }
}
const opencodeThemes = cc.PRESET_NAMES.filter(n => cc.PRESETS[n].codeText)
mkdirSync(join(opencode, 'themes'), { recursive: true })
for (const name of opencodeThemes) writeFileSync(join(opencode, `themes/prismantis-${name}.json`), `${JSON.stringify(opencodeTheme(cc.PRESETS[name], cc.PRESET_BACKGROUNDS[name]), null, 2)}\n`)
writeFileSync(join(opencode, 'package.json'), `${JSON.stringify({ name: manifest.name, version: manifest.version, description: 'Themeable OpenCode replies: prismantis themes, colored figure blocks, and a session note that gets tables, diagrams and figures into replies.', type: 'module', license: 'MIT', exports: { '.': './server.js', './tui': './tui.js' } }, null, 2)}\n`)
writeFileSync(join(opencode, 'README.md'), [
  '# prismantis for OpenCode',
  '',
  `OpenCode lets a plugin draw its own fenced blocks, so prismantis in OpenCode draws \`\`\`figure blocks in color and the mermaid kinds OpenCode leaves as source as \`\`\`chart blocks, gives OpenCode the same session note as Claude Code, so replies come back with tables, diagrams and figures, and ships ${opencodeThemes.length} prismantis themes that color code and prose.`,
  '',
  '<img alt="prismantis in OpenCode drawing a line chart, a pie, a kanban board and a figure" src="../docs/opencode/demo.gif" width="800">',
  '',
  '[▶ Watch it with sound](https://www.catchkill9.dev/video/prismantis-opencode.mp4) (22 seconds).',
  '',
  '## Install',
  '',
  'Needs OpenCode 2.2.5 or later.',
  '',
  '```bash',
  `opencode plugin add 'github:NahumLitvin/prismantis#v${manifest.version}::path:opencode'`,
  '```',
  '',
  'Run `/prismantis-themes` to install the themes, and pick one in settings > Theme. `/prismantis` prints the demo.',
  '',
  '## Update',
  '',
  'Adding a new version does not replace the old one, and OpenCode keeps using the old one. Remove it first. On macOS and Linux:',
  '',
  '```bash',
  `grep -oh 'github:NahumLitvin/prismantis#[^"]*' ~/.config/opencode/opencode.json* | xargs -n1 opencode plugin remove`,
  `opencode plugin add 'github:NahumLitvin/prismantis#v${manifest.version}::path:opencode'`,
  '```',
  '',
  'On Windows, copy the old source from `opencode plugin list`, run `opencode plugin remove` with it, then run the `add` line.',
  '',
  '## What works',
  '',
  '| Feature | OpenCode |',
  '|---|---|',
  '| The session note: tables, diagrams and figures in replies | ✓ |',
  '| Code, headings, bold, italic, quotes, lists and links in the theme colors | ✓ |',
  '| Figures drawn with their colors | ✓ |',
  '| Mermaid flowchart, sequence, state, gantt, gitGraph and timeline (drawn by OpenCode) | ✓ |',
  '| xychart bar and line charts, pie, quadrantChart, mindmap, journey, kanban, classDiagram and erDiagram (drawn by prismantis as ```chart) | ✓ |',
  '| Copy buttons, tool rows, diff cards, prompt styles, alert boxes, footnotes, right-to-left text | |',
  '',
  'This folder is generated from the Claude Code source by `npm --prefix scripts run build:codex`. Edit the source, not these files.',
  '',
].join('\n'))

writeOrca({ root, manifest, presets: cc.PRESETS, backgrounds: cc.PRESET_BACKGROUNDS, tokenColors })
