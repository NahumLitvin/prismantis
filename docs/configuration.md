# Configuration

[← README](../README.md)

## Guided setup

Run `/prismantis setup` to pick a theme and the five styles that change every session (prompts, replies, tables, code blocks and tool output) from drawn samples, and `/prismantis demo` for a tour of the main features. `/prismantis setup more` goes on through the other styles, from diffs and headings to tables of test results. In a terminal, setup opens a pane: the arrows or Tab move through the styles of a step with a preview of the one in focus, Enter saves it and shows the next step. Where the session has no terminal, as in the desktop app, it walks the same steps in the transcript.

## Configure

Open `/config` and look for the **prismantis** rows, or set values in `~/.claude/settings.json`:

```json
{
  "pluginConfigs": {
    "prismantis@prismantis": {
      "options": {
        "theme": "tokyo-night",
        "tableStyle": "grid",
        "headingStyle": "banner",
        "tableHeaderColor": "#ffcc00",
        "numberColor": "cyan"
      }
    }
  }
}
```

Options sit under `options`, keyed by the plugin's install name. Project settings are not read for plugin options.

| Option | Values | Default |
| --- | --- | --- |
| `enabled` | `true`, `false` | `true` |
| `surfaces` | `all`, or a comma-separated list of `terminal`, `desktop`, `vscode`, `mobile` (like `terminal,vscode`); the rest use Claude Code's own renderer | `all` |
| `theme` | see [Themes](appearance.md#themes), or `random` for a new dark color preset each time the mod loads | `catppuccin-mocha` |
| `themeLight` | any theme: drawn while macOS is in light mode, with `theme` for dark mode (see [Follow light and dark](appearance.md#follow-light-and-dark)); `off` (the default, `theme` draws in both) | `off` |
| `desktopColors` | `match` (the Claude Code desktop app takes the theme's colors, light mode for a light theme; Claude Code 2.1.324+, see [Full app themes for Claude Code desktop](appearance.md#full-app-themes-for-claude-code-desktop)), `off` (the default, the app keeps its own look) | `off` |
| `backdrop` | `off` (the default), `still` (a gradient in the theme's colors), `grid` (a faint grid that moves slowly), `glow` (two soft lights that drift); what the desktop and mobile apps draw behind the conversation, Claude Code 2.1.325+, see [A backdrop for the desktop app](appearance.md#a-backdrop-for-the-desktop-app) | `off` |
| `tableStyle` | `box`, `rules`, `grid`, `minimal` | `box` |
| `tableLayout` | `classic` (today's look, the default), `auto` (stack to cards when the longest words do not fit), `compact` (columns at their longest word), `stacked` (always cards) | `classic` |
| `statusMatrix` | `color` (status cells in theme colors), `summary` (adds a count line under the table), `group` (also reorders rows by status with a heavy rule), `off` (the default) | `off` |
| `testMatrix` | `report` (a line under a table of test results with the share that passed, the other results and the total time), `off` (the default) | `off` |
| `benchTable` | `trend` (changes colored by improvement under a sparkline of the runs), `color` (just the changes colored green for an improvement and red for a regression), `off` (the default) | `off` |
| `schemaTable` | `full` (type cells colored by family and constraint cells marked), `types` (just the type cells), `keys` (just the constraint cells: PK in the accent color, FK in the link color, unique and index cells in gray), `off` (the default) | `off` |
| `compareTable` | `full` (rank cells colored as a medal and the top score marked), `rank` (just the rank cells: 1 in the accent color, 2 and 3 in the link color), `pick` (just the score cell of the top score, in the improvement green and bold), `off` (the default) | `off` |
| `apiTable` | `full` (method cells colored by verb and auth scheme cells marked), `verbs` (just the method cells), `auth` (just the scheme cells: Bearer, OAuth, API key, JWT and Basic in the accent color), `off` (the default) | `off` |
| `kvTable` | `full` (source cells colored by origin and values that moved off their default marked), `sources` (just the source cells: env in the link color, config in the string color, default in gray), `overrides` (just the value cells that differ from their default, in the accent color), `off` (the default) | `off` |
| `groupTable` | `full` (each group labeled once in the accent color, its size beside the label and a heavy rule between groups), `count` (the label plus the group's size), `merge` (just the label once), `off` (the default) | `off` |
| `heatTable` | `bars` (each number by its place in its column, with a block glyph by the same four steps), `color` (each number colored by its place in its column: the lowest in the table's text color, the next in the number color, the next in the accent color and the highest in the accent color and bold), `off` (the default) | `off` |
| `treeTable` | `full` (each run of a column labeled once, its rows as branches, and a heavy rule between top-level groups), `branch` (the labels and branches), `off` (the default) | `off` |
| `pivotTable` | `transpose` (rows and columns swapped, periods down the side and metrics across), `off` (the default) | `off` |
| `taskStyle` | `checks` (`[ ]` `[✓]`, done struck through), `ticks` (`○` `✓`), `box` (`□` `✓`), `progress` (ticks with a done-count bar) | `checks` |
| `listMarker` | `dots` (`•` then `◦` nested), `dash` (`-` at every level, pastes as a markdown list) | `dots` |
| `proseStyle` | `off` (the default, keeps prose as written), `shaped` (splits long sentences on explicit joiners with `│` indent guides, dims `(parenthetical asides)`, and colors semantic tokens), `clauses` (clause splitting and dimmed asides without extra word colors), `highlight` (semantic prose token colors without splitting clauses) | `off` |
| `promptStyle` | `bubble`, `framed`, `wide`, `bar`, `chevron`, `off` | `bubble` |
| `promptAlign` | `right`, `left` (the side of a `bubble` or `framed` prompt; other styles ignore it) | `right` |
| `promptWidth` | `fit`, `full` (`full` draws a `bubble` or `framed` prompt across the whole width, keeping its fill, frame and label; other styles ignore it) | `fit` |
| `promptTextAlign` | `left`, `right` (`right` lines up each line of a `bubble` or `framed` prompt on its right edge; right-to-left prompts always do; other styles ignore it) | `left` |
| `replyStyle` | `auto` (`bubble` while `promptStyle` is `bubble`, else `off`), `bubble`, `solid`, `framed`, `off` | `auto` |
| `bubbleLabels` | `large` (`⬤`), `small` (`●`), `off` (no labels) | `large` |
| `clock` | `off`, `24h`, `12h` | `off` |
| `clockPosition` | `inside`, `below` (`below` draws the time under a `bubble` or `framed` prompt instead of before its text; needs `clock` on; other styles ignore it) | `inside` |
| `headingStyle` | `banner`, `bold`, `underline`, `uppercase` | `banner` |
| `highlightNumbers` | `true`, `false` | `true` |
| `highlightPaths` | `true`, `false` | `true` |
| `highlightOutput` | `true` (tool results that are JSON, JSON lines or a diff draw highlighted, a diff as diff cards with the changed words marked, or in the theme's diff colors when the cards cannot read it, minified JSON pretty-printed under ctrl+o, and a result too large to show names its size and saved file in color; needs `toolRows`), `false` | `false` |
| `fullPaths` | `true` (a path that opens on click shows as its absolute path, so `src/app.ts` reads `/work/app/src/app.ts`), `false` | `false` |
| `folds` | `closed` (long blocks start folded to their first lines), `open` (they start whole, with `show less`) | `closed` |
| `toolRows` | `true`, `false` | `true` |
| `toolStyle` | `chat`, `tree-dim`, `tree-bold`, `classic` | `chat` |
| `thinkingStyle` | `native` (leave thinking rows to Claude Code), `summary` (one dimmed italic `∴ <first sentence> · Thought for Ns` line per thinking block, expanding on click), `full` (expanded thinking text, collapsing on click); needs `toolRows` | `native` |
| `toolOutput` | `full`, `quiet`, `rows` | `full` |
| `runningDot` | `ring` (a still `◌`), `blink` (`●` on and off every half second) | `ring` |
| `unreadPrompts` | `true` (a prompt stays grey and blinks until the model starts on it), `false` | `false` |
| `messageNav` | `true` (in fullscreen, `▲` and `▼` at the right end of the band above the prompt scroll to the message before or after the one at the top of the screen, yours or Claude's), `false` | `false` |
| `copyButtons` | `true`, `false` | `true` |
| `copyButtonStyle` | `dim`, `inline`, `hover` | `dim` |
| `textCopyButtons` | `true`, `false` | `true` |
| `sectionCopyButtons` | `true`, `false` | `false` |
| `cellCopy` | `true` (press a table cell to copy its text, terminal only, Claude Code 2.1.295+), `false` | `false` |
| `promptCopyButtons` | `true`, `false` | `false` |
| `diagramOpen` | `true` (on macOS with Claude Code 2.1.333+, a `⤢ open` button on mermaid diagrams opens them in the browser, see [Diagrams](diagrams.md#open-a-diagram-in-the-browser)), `false` | `false` |
| `diagramHints` | `true`, `false` | `true` |
| `diagramHintsWhen` | `every` (each prompt), `once` (static hints first and after compaction or `/clear`, pane and LaTeX hints when they change) | `every` |
| `issueHint` | `true`, `false` | `true` |
| `keyPointHint` | `true` (each prompt carries a model-only note asking for each reply's key points in bold), `false` | `false` |
| `keyPointHintWhen` | `every` (each prompt), `once` (first prompt and again after compaction or `/clear`) | `every` |
| `rtl` | `auto`, a terminal (`warp`, `kitty`, `apple-terminal`, `iterm`, `ghostty`, `wezterm`, `vscode`, `alacritty`, `windows-terminal`, `gnome`, `konsole`, `orca`), `off` | `auto` |
| `mermaid` | `true`, `false` | `true` |
| `mermaidAscii` | `true`, `false` | `false` |
| `codeStyle` | `plain` (no frame), `framed` (a rounded box), `filled` (a background, or the box in a theme with no colors), `card` (a rounded box on a background) | `plain` |
| `planStyle` | `off` (Claude Code's own plain plan), `bare` (an approved plan drawn like a reply, with a `copy plan` button), `card` (the same in a rounded frame); see [Plans](tool-output.md#plans) | `off` |
| `pieStyle` | `round` (a circle with a legend), `bars` (one bar per slice) | `round` |
| `flowStyle` | `boxes` (boxes and arrows in text), `cards` (a tinted panel per group with a row per step), `outline` (the panels with no tint); how a flowchart of three or more steps in one straight line draws in the desktop app, see [Flowcharts as cards](diagrams.md#flowcharts-as-cards-in-the-desktop-app) | `boxes` |
| `imageSize` | `small` (20 rows), `medium` (40 rows), `large` (60 rows): the tallest a Markdown image draws in kitty, Ghostty, Orca and iTerm2 3.5 or later in fullscreen, never wider than the terminal | `small` |
| `latex` | `true`, `false` | `false` |
| `slackTeams` | `host=id` pairs separated by commas, such as `acme.slack.com=T0123456789` or `acme.enterprise.slack.com=E0123456789`; a click on a message link to one of these hosts opens the Slack app, see [Links](appearance.md) | empty |
| `namedFileLinks` | `true`, `false`; a `file://` link to a file under your home or project folder draws as its name alone and still opens on click, see [Links](appearance.md) | `false` |
| `<token>Color` | any color, see below | theme |
| `diffStyle` | `card` (rounded box, tinted lines), `full` (no box, lines tinted across the width), `marks` (no tint, colored `+` and `−` marks), `bar` (no tint, a colored `▌` before each changed line) | `card` |
| `shellEdits` | `list` (one line per file a shell command changed, `Updated <path> +N −M`, then up to 3 more changed paths), `diffs` (a diff card per file) | `list` |
| `scriptStyle` | `frame` (a rounded box, title in its top border), `rail` (a colored `▌` before every line), `bar` (a filled strip with the script's state), `chip` (one folded line) | `frame` |

A color is hex (`#a6e3a1`, `#fc0`), `rgb(166,227,161)`, `ansi256(114)` or a name (`green`, `cyanBright`). Values that don't parse are ignored. Every token has a `<token>Color` option and a row in `/config`:

| Token | Colors |
| --- | --- |
| `accent` | reply bullet, H3+ headings, quote bar, running tool dots |
| `heading` | H1 and H2 |
| `strong` | **bold** text, `strong` in figures |
| `emphasis` | *italic* text, variables, attribute names |
| `inlineCode` | `inline code` |
| `codeText` | code block text |
| `codeFill` | the fill behind code blocks with `codeStyle: filled` or `card` (a shade a step off the background) |
| `codeBorder` | the frame around code blocks with `codeStyle: framed` or `card` (the `rule` color) |
| `codeCommand` | shell commands, functions, class names, keys |
| `codeFlag` | `--flags`, keywords, failures |
| `codeString` | strings |
| `codeComment` | comments, the code block's language label, `dim` in figures |
| `link` | links, URLs, properties, tags |
| `path` | file paths, regexes |
| `number` | numbers, versions, durations, done dots |
| `quote` | quote text |
| `rule` | rules, diff card borders, chart gridlines |
| `tableHeader` | table header cells |
| `tableRule` | table rules |
| `tableText` | plain text in table body cells, on screen and in the `▣ png` copy (the terminal's own text color) |
| `bullet` | list bullets and numbers |
| `diagram` | diagram lines, `accent` in figures |
| `diagramText` | diagram labels, LaTeX formulas and figure text |
| `diffAdded` | added diff lines: their tint, `+` marks and count (the theme's own green) |
| `diffRemoved` | removed diff lines: their tint, `−` marks and count (the theme's own red) |
| `promptFill` | the fill behind your prompts with `promptStyle: bubble` (a deep shade of the theme's green, a pale one in a light theme) |
| `promptBorder` | the frame and `You ⬤` label of your prompts with `promptStyle: bubble` or `framed`, and the hue of their default fill (the `diffAdded` green) |
| `promptText` | the text of your prompts with `promptStyle: bubble` or `framed` (the `heading` color, or `codeText` where that would not read on the fill) |
| `replyFill` | the fill behind Claude's replies with `replyStyle: bubble` or `solid` (a midnight blue a step off the background, a pale one in a light theme) |
| `alertNote` | the box, bar and label of `> [!NOTE]` alerts (the terminal's blue) |
| `alertTip` | the box, bar and label of `> [!TIP]` alerts (the terminal's green) |
| `alertImportant` | the box, bar and label of `> [!IMPORTANT]` alerts (the terminal's magenta) |
| `alertWarning` | the box, bar and label of `> [!WARNING]` alerts (the terminal's yellow) |
| `alertCaution` | the box, bar and label of `> [!CAUTION]` alerts (the terminal's red) |
| `replyBorder` | the frame and `⬤ Claude` label of Claude's replies with `replyStyle: bubble` or `framed` (Claude Code's own Claude orange) |
| `pngBackground` | the background of the `▣ png` copy (the theme's background, white when it has none) |
