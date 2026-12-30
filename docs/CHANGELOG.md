# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [0.60.0] - 2026-12-30

The key point hint can go once instead of with every prompt, and long words no longer push a desktop table out of its card.

### Added

- `keyPointHintWhen`, `every` by default. With `once`, the key point hint goes with the first prompt of a session, then again only after a compaction or `/clear`, so a long session spends fewer tokens on it. Thanks @Echo009 ([#787](https://github.com/NahumLitvin/prismantis/pull/787)).

### Fixed

- In the Claude Code desktop app, a table column can shrink below a word longer than 24 characters, and that word breaks onto the next line. Before, one long word could push the last column out of the card. Thanks @kurokeita ([#789](https://github.com/NahumLitvin/prismantis/pull/789)).
- A command whose output another mod draws itself, such as show-your-work's `/img`, shows that drawing. Thanks @Liquidmasl ([#788](https://github.com/NahumLitvin/prismantis/pull/788)).
- File paths open on click in Rex. Thanks @raisedadead ([#788](https://github.com/NahumLitvin/prismantis/pull/788)).
- In a Hebrew line, a footnote mark opens its note and code keeps its link and color. On Warp and kitty the mark sits after its English word. In Windows Terminal, and in Hebrew tables in Apple Terminal, the mark still does not open. Thanks @tomerbr1 ([#788](https://github.com/NahumLitvin/prismantis/pull/788)).

## [0.59.0] - 2026-12-30

Copy buttons for pictures and HTML tables in the Claude Code desktop app on macOS, and more links that open on click.

### Added

- `▣ png` and `⧉ html` show in the Claude Code desktop app when the session runs on the same Mac. They stay hidden over SSH, on phones, in VS Code, and on Windows and Linux. If you press one from another computer over Remote Control, prismantis checks that the click reached this Mac's clipboard before it copies the picture or table ([#774](https://github.com/NahumLitvin/prismantis/pull/774)).
- Links that open a file in IntelliJ IDEA, `idea://open?file=…`, open on click, like those of VS Code, Cursor, Windsurf and Zed. Other `idea://` links stay text. Thanks @buer5 and @Applemoon ([#780](https://github.com/NahumLitvin/prismantis/pull/780)).
- A link or image whose target is in angle brackets, like `[notes](<file:///home/me/My Drive/notes.md>)`, draws as one. Before, a space in the target left the whole markdown source on screen. Thanks @tomerbr1 ([#782](https://github.com/NahumLitvin/prismantis/pull/782)).

### Fixed

- A bare URL draws once, not twice, in a terminal without hyperlinks. Thanks @omermosko4 ([#781](https://github.com/NahumLitvin/prismantis/pull/781)).
- With `thinkingStyle` set to `summary` or `full`, thoughts and progress notes draw once after you paste an image. Thanks @Nanako0129 ([#778](https://github.com/NahumLitvin/prismantis/pull/778)).
- In iTerm2, a table cell that opens in Hebrew reads right to left, however much English it holds, and a cell that wraps keeps one direction. Thanks @tomerbr1 ([#765](https://github.com/NahumLitvin/prismantis/pull/765)).

## [0.58.0] - 2026-12-23

A theme plugin for [Orca](https://github.com/stablyai/orca), replies that draw right in Orca's terminal, and flowcharts as cards in the desktop app.

### Added

- An Orca plugin with 19 themes, 13 dark and 6 light. Each one colors Orca's app, chat view, code editor and terminal, so the window matches the reply. It holds colors only and asks for no access. See [the Orca plugin](https://github.com/NahumLitvin/prismantis/blob/main/orca/README.md) ([#771](https://github.com/NahumLitvin/prismantis/pull/771)).
- `flowStyle`, `boxes` by default: in the Claude Code desktop app, `cards` and `outline` draw a flowchart that is one straight line of steps as a list in panels, one per `subgraph`. The rows are text you can select, and they wrap to the window. It has a step in `/prismantis setup` ([#770](https://github.com/NahumLitvin/prismantis/pull/770)).
- Orca's terminal is known by name. Hebrew and Arabic read right to left there, also in Agent Teams panes, pictures follow Orca's Inline Images setting, and `/prismantis` says when Claude Code started without them. Over SSH, where the name may not arrive, set `rtl` to `orca` ([#766](https://github.com/NahumLitvin/prismantis/pull/766), [#767](https://github.com/NahumLitvin/prismantis/pull/767)).
- In Orca, a path with a line, plain or in a code span, opens Orca's editor at that line and column. Links that Orca cannot open show their address ([#766](https://github.com/NahumLitvin/prismantis/pull/766), [#767](https://github.com/NahumLitvin/prismantis/pull/767)).

### Fixed

- The `messageNav` arrows work again after `/clear` ([#768](https://github.com/NahumLitvin/prismantis/pull/768)).
- A state diagram puts a transition label on a row of its own, not over the box border ([#768](https://github.com/NahumLitvin/prismantis/pull/768)).
- The large dot after `You` is no longer cut at the right edge, and the dot in the setup and demo text no longer covers the next letter ([#768](https://github.com/NahumLitvin/prismantis/pull/768)).
- Numbers and English in a Hebrew table line up under their header, a Hebrew prompt with `promptStyle` set to `wide` sits on the right, and Arabic decimals read in order ([#766](https://github.com/NahumLitvin/prismantis/pull/766), [#768](https://github.com/NahumLitvin/prismantis/pull/768)).
- A command that waits for permission says `Running 1 command`, not `Ran 1 command` ([#768](https://github.com/NahumLitvin/prismantis/pull/768)).
- `CLAUDE_CODE_FORCE_TERMINAL_IMAGES=0` no longer turns pictures on ([#766](https://github.com/NahumLitvin/prismantis/pull/766)).

## [0.57.0] - 2026-12-22

A second theme for light mode, a button that opens a diagram in your browser, and the prompt time under its bubble. All three are off until you turn them on.

### Added

- `themeLight`, `off` by default: names a second theme to draw while macOS is in light mode, with `theme` for dark mode. A running session switches by itself, replies already on screen included. On a computer with managed settings, or with a Team or Enterprise account, it follows when you send a prompt. While it is set, prismantis reads macOS's preferences file. Thanks @leeuweriq ([#756](https://github.com/NahumLitvin/prismantis/pull/756), [#761](https://github.com/NahumLitvin/prismantis/pull/761)).
- `diagramOpen`, `false` by default: puts a `⤢ open` button on mermaid diagrams, also on ones too wide to draw, that opens the whole diagram as a page in your browser, with full labels and a `save svg` link. It works in a local macOS terminal on Claude Code 2.1.333 or later. A press writes the page to `$TMPDIR` and runs `/usr/bin/open`. Thanks @1nto5 ([#760](https://github.com/NahumLitvin/prismantis/pull/760), [#762](https://github.com/NahumLitvin/prismantis/pull/762)).
- `clockPosition`, `inside` by default: `below` draws the send time under a `bubble` or `framed` prompt, so your text gets the whole bubble. It needs `clock`, and has a step in `/prismantis setup`. Thanks @OscarTernevid ([#755](https://github.com/NahumLitvin/prismantis/pull/755)).

### Fixed

- In a narrow window the copy buttons over a table or diagram move to a second line and no longer cover it ([#762](https://github.com/NahumLitvin/prismantis/pull/762)).
- `/prismantis random` changes the theme's background along with its other colors ([#756](https://github.com/NahumLitvin/prismantis/pull/756)).

## [0.56.2] - 2026-12-22

Picture thumbnails in tool rows, a session note that stays on in Codex, and OpenCode charts that fit beside the sidebar.

### Fixed

- Pictures Claude reads, and screenshots a tool returns, show as thumbnails under the finished tool row again, and a click enlarges one. This works in fullscreen Ghostty, kitty and iTerm2 on Claude Code 2.1.353 or later ([#757](https://github.com/NahumLitvin/prismantis/pull/757)).
- With `toolOutput` set to `quiet`, a shell command that returns a picture no longer prints its raw bytes ([#757](https://github.com/NahumLitvin/prismantis/pull/757)).
- In Codex, an update no longer turns off the session note, unless it changes the Codex plugin itself. Codex asks you to trust the hook one more time after this update, and `codex exec` sends no note until you do. The install is about 200 KB instead of the whole repo ([#753](https://github.com/NahumLitvin/prismantis/pull/753)).
- The Codex session note names the mermaid syntax Codex draws, so fewer diagrams print as source ([#753](https://github.com/NahumLitvin/prismantis/pull/753)).
- In OpenCode, a chart fits the reply column instead of being cut off by the session sidebar, and draws again when you resize the terminal or open or close the sidebar. One that cannot fit shows its source until there is room ([#752](https://github.com/NahumLitvin/prismantis/pull/752)).
- The OpenCode README says how to update. Adding a new version keeps the old one, and OpenCode goes on using the old one ([#752](https://github.com/NahumLitvin/prismantis/pull/752)).

## [0.56.1] - 2026-12-22

Flowcharts with node ids in any script.

### Fixed

- A flowchart whose node ids are not Latin letters, such as `开始 --> 结束`, draws its boxes and arrows instead of blank space. Thai, Hebrew, Korean, Cyrillic and accented ids do too, also in `style`, `class`, `classDef` and `subgraph` lines ([#749](https://github.com/NahumLitvin/prismantis/pull/749)).
- A diagram with nothing to draw shows its source under `diagram failed to render` ([#749](https://github.com/NahumLitvin/prismantis/pull/749)).

## [0.56.0] - 2026-12-22

A backdrop for the desktop app, thinking in tool rows, images in iTerm2, a new light theme, and desktop tables that wrap.

### Added

- `backdrop`, `off` by default: draws a backdrop behind the conversation in the desktop and mobile apps. `still` is a gradient in the theme's colors, `grid` a faint grid that moves slowly, and `glow` two soft lights that drift. Motion stops when the system asks for reduced motion. It has a step in `/prismantis setup` ([#740](https://github.com/NahumLitvin/prismantis/pull/740)).
- `thinkingStyle`, `native` by default: `summary` draws each thought folded into a tool row as one dimmed `∴ <first sentence> · Thought for Ns` line that opens on a click, and `full` draws the whole thought. It needs `toolRows`, and has a step in `/prismantis setup`. Thanks @Nanako0129 ([#735](https://github.com/NahumLitvin/prismantis/pull/735)).
- Images in iTerm2 3.5 or later in fullscreen: a Markdown image on a line of its own draws as a picture, as in kitty and Ghostty, and so does LaTeX math when `latex` is on. Round pie charts stay text there. Thanks @AndrePersson ([#733](https://github.com/NahumLitvin/prismantis/pull/733)).
- `bailu-light`, a light theme: dark ink on warm rice paper with a vermilion accent. Thanks @hllqkb ([#701](https://github.com/NahumLitvin/prismantis/pull/701)).
- `promptTextAlign`, `left` by default: `right` lines up each line of a `bubble` or `framed` prompt on its right edge. It has a step in `/prismantis setup`. Thanks @hllqkb ([#703](https://github.com/NahumLitvin/prismantis/pull/703)).

### Changed

- Bars in an `xychart-beta` chart end in eighths of a row, so 96 and 100 no longer draw at the same height. Bars below zero and ASCII charts keep half steps. Thanks @minh-ht for the report and the worked example ([#743](https://github.com/NahumLitvin/prismantis/pull/743)).
- In the desktop app a figure draws as one picture in the theme's colors, at one text size for all figures. A figure wider than the reply shrinks to fit ([#693](https://github.com/NahumLitvin/prismantis/pull/693)).
- A bare link ends at the first Chinese, Japanese or Korean character that follows a word, so `https://example.com/x看看` opens `/x`. A character right after `/`, `=` or `#` stays in the link, as in `https://zh.wikipedia.org/wiki/臺灣`. A mixed part such as `/wiki/ABC公司` needs `<address>` or a named link. Thanks @yebei199 for the report and the analysis ([#742](https://github.com/NahumLitvin/prismantis/pull/742)).
- With `namedFileLinks` on, a link to a file under the session's folder draws as its name alone, like one under your home folder. Thanks @tomerbr1 ([#724](https://github.com/NahumLitvin/prismantis/pull/724)).

### Fixed

- In the desktop app, a table cell, paragraph or list item made of short Chinese, Japanese or Korean pieces or several `code` pieces wraps instead of running past the edge. Thanks @YuHanChen04, @inphic and @mariaalexissales for the reports ([#741](https://github.com/NahumLitvin/prismantis/pull/741)).
- A turn with only thinking shows Claude Code's `Thought for Ns` row instead of an empty `●`. Thanks @Nanako0129 ([#735](https://github.com/NahumLitvin/prismantis/pull/735)).
- Links in uppercase and underlined headings and in every table header are clickable again. Thanks @tomerbr1 for the report ([#737](https://github.com/NahumLitvin/prismantis/pull/737)).
- On Windows Terminal and iTerm, a Hebrew or Arabic reply no longer shows its direction marks as `<U+200F>` and `<U+200E>` tags. Thanks @tomerbr1 ([#726](https://github.com/NahumLitvin/prismantis/pull/726), [#727](https://github.com/NahumLitvin/prismantis/pull/727)).
- A flowchart or sequence diagram with Thai labels, joined emoji like `👨‍👩‍👧` or rare CJK letters draws closed boxes and straight lines. Thanks @SL33PiNg ([#730](https://github.com/NahumLitvin/prismantis/pull/730)).
- With `proseStyle: shaped`, the words inside a file path no longer take the name color. Thanks @Boring206 ([#728](https://github.com/NahumLitvin/prismantis/pull/728)).
- A local image draws once its file appears, and draws again when the file changes, with no `/reload`. Thanks @AndrePersson ([#734](https://github.com/NahumLitvin/prismantis/pull/734)).
- With `surfaces: terminal`, prompts carry no drawing hints for the desktop app when none is attached. Thanks @aav-sg for the report ([#738](https://github.com/NahumLitvin/prismantis/pull/738)).
- A WezTerm multiplexer pane hides the `html` and `png` copy buttons, which wrote to the remote machine's clipboard. `md` and `art` stay. Thanks @guillaumejay for the report ([#739](https://github.com/NahumLitvin/prismantis/pull/739)).
- Resuming a long session outside fullscreen leaves 1 extra copy of its end in the scrollback, down from as many as 10: messages that draw at the same time now appear together. The troubleshooting page says why 1 stays and how fullscreen avoids it. Thanks @Nanako0129 and @EnDriash for the reports ([#745](https://github.com/NahumLitvin/prismantis/pull/745)).
- On older Claude Code versions such as 2.1.287, a reply with a link that has characters outside ASCII is drawn by prismantis again. The link is encoded for the click and looks the same ([#746](https://github.com/NahumLitvin/prismantis/pull/746)).

## [0.55.1] - 2026-12-14

Tree-style tool rows stay inside the window.

### Fixed

- With `toolStyle` set to `tree-dim` or `tree-bold`, a long tool row, or a group of calls drawn as one row, ends in `…` at the window edge instead of running past it. Thanks @hllqkb for the report, the cause and the fix ([#699](https://github.com/NahumLitvin/prismantis/pull/699)).

## [0.55.0] - 2026-12-10

Full-width prompts, diff colors in fenced blocks, and `/prismantis setup` saving again.

### Added

- `promptWidth`, `fit` by default: `full` draws a `bubble` or `framed` prompt across the whole width, with the same fill, frame color and `You ⬤` label, so each prompt marks where a turn starts when you scroll back. A long right-to-left prompt wraps at that full width too. It has a step in `/prismantis setup`. Thanks @pyrrej97 for the idea and the sketch ([#697](https://github.com/NahumLitvin/prismantis/pull/697)).

### Fixed

- A fenced `diff` block draws added and removed lines in the theme's diff green and red, the colors tool diffs use, instead of its number and flag colors. A theme with no diff colors keeps the old ones. Thanks @dorshinar for the report and the cause ([#696](https://github.com/NahumLitvin/prismantis/pull/696)).
- `/prismantis setup` and `/prismantis theme` save to the `/config` row Claude Code names for prismantis, so they no longer fail with `no /config row with key prismantis.…` when two copies of prismantis load in one session. Thanks @inphic for the report ([#696](https://github.com/NahumLitvin/prismantis/pull/696)).

## [0.54.0] - 2026-12-10

Message navigation, diff cards for `git diff`, Slack app links and named file links.

### Added

- `messageNav`, off by default: in fullscreen, `▲` and `▼` at the right end of the band above the prompt scroll to the message before or after the one at the top of the screen, yours or Claude's. ctrl+x tab focuses them, and `k` and `j` press them. Thanks @bentzy ([#682](https://github.com/NahumLitvin/prismantis/pull/682)).
- With `highlightOutput` on, `git diff` and `git show` output in a Bash result draws as diff cards, the same cards an Edit draws, with line numbers and the changed words marked. Output the cards can't place keeps the colored diff text, and a very large diff stops at a node budget with `… +N more files`. Thanks @samhvw8 ([#662](https://github.com/NahumLitvin/prismantis/pull/662)).
- `slackTeams` takes `host=id` pairs, and a Slack message link to one of those hosts opens the message, or its thread, in the Slack app. The text and the copied link stay the web link. Thanks @tomerbr1 ([#664](https://github.com/NahumLitvin/prismantis/pull/664)).
- `namedFileLinks`, off by default: a link to a file under your home folder shows only its name and still opens the file. A link outside home, or a label that names another file, still shows its target ([#664](https://github.com/NahumLitvin/prismantis/pull/664)).

### Fixed

- In the desktop app, a table cell of long Chinese or Japanese text with no spaces wraps inside its column instead of running over the next one and off the edge. Thanks @Boring206 for the report ([#686](https://github.com/NahumLitvin/prismantis/pull/686)).

## [0.53.1] - 2026-12-10

Flowchart edge fixes.

### Fixed

- Two edges in opposite directions between the same nodes each keep their own line, label and arrowhead, in every direction, so a request and response pair reads as a loop instead of one line with its labels written into each other. A long label on an edge routed back around the nodes sits on the long middle run, so the line leaving the box stays visible, and a label stays off a run too short to hold it and the arrowhead. Thanks @aav-sg for the report and the label idea ([#673](https://github.com/NahumLitvin/prismantis/pull/673)).
- An inline label with no spaces, like `A -.optional.-> B`, `A --text--> B` or `A ==text==> B`, draws like its spaced form instead of dropping the edge and its target node. Thanks @Applemoon for the report ([#673](https://github.com/NahumLitvin/prismantis/pull/673)).

## [0.53.0] - 2026-12-10

Long prose can draw shaped into clauses, the bubble or framed prompt can sit on the left, and CJK text fills each line in the terminal.

### Added

- `proseStyle` (`off`, `shaped`, `clauses` or `highlight`, default `off`): long paragraphs and list items break on their joiners with indent guides, asides in parentheses dim, and words that flip the meaning (`not`, `never`, `unless`, `only`) stand out. `highlight` colors those words without breaking lines. Bold, italic, code, links, tables, quotes, math, mermaid and right-to-left text keep their drawing. `/prismantis setup prose` shows each style. Thanks @samhvw8 ([#676](https://github.com/NahumLitvin/prismantis/pull/676)).
- `promptAlign` (`right` or `left`, default `right`): `left` draws your `bubble` or `framed` prompt on the left, under `⬤ You`, as wide as its text. `/prismantis setup more` has a "Prompt side" step. Thanks @dKustura ([#670](https://github.com/NahumLitvin/prismantis/pull/670)).

### Changed

- An edit to a long line marks the words that changed. Before, a line pair over the word-diff size limit, about 110 words a side, drew whole red and green blocks, which hit every long Markdown paragraph. Words both lines share at the start and end are dropped before the limit applies, so one changed phrase in a 2,000-word line still gets its marks, and the card builds faster. Thanks @samhvw8 ([#661](https://github.com/NahumLitvin/prismantis/pull/661)).
- Chinese and Japanese text fills each line in the terminal. A line can break between any two CJK characters, never before closing punctuation like `，。）」` or after opening punctuation like `（「`. Table cells and text art follow the same rule. The desktop app and VS Code lay out text themselves and are unchanged. Thanks @Boring206 ([#649](https://github.com/NahumLitvin/prismantis/pull/649)).

### Fixed

- A date like `2026-12-07` or a datetime like `2026-12-07T13:36:31Z`, with or without seconds, a fraction or an offset, draws whole in the number color instead of coloring only the year. Thanks @lalli-oni for the report and the review ([#674](https://github.com/NahumLitvin/prismantis/pull/674)).
- Changing an emoji or a combined character, like `😀` to `😁` or `café` to `cafè`, marks the whole character instead of half of it, and later tabs stay aligned. Thanks @samhvw8 ([#675](https://github.com/NahumLitvin/prismantis/pull/675)).

## [0.52.1] - 2026-12-01

Two flowchart drawing fixes.

### Fixed

- A left-to-right flowchart edge back to an earlier node, like `D --> A`, draws whole with its arrow at small padding, instead of going missing and leaving a stray `┬` inside the box. Thanks @yenteddy for the report ([#655](https://github.com/NahumLitvin/prismantis/pull/655)).
- A subgraph stacked under another one keeps its title on its own row instead of drawing it over its first node, and two labeled edges between the same two nodes join their labels into one, like `reads / writes back`, instead of drawing them over each other. Thanks @SeungyeopShin for the report ([#656](https://github.com/NahumLitvin/prismantis/pull/656)).

## [0.52.0] - 2026-12-01

Tool results can draw in theme colors, shell edits draw one line per file, inline images can be taller, and the diagram hints can go once per session.

### Added

- `highlightOutput` (default off): tool results that are JSON, JSON lines or a unified diff draw in your theme's colors instead of plain text, MCP replies and `jq`, `curl` or `git diff` output included. Folded, a long minified line wraps to three colored rows; under ctrl+o minified JSON pretty-prints, and stays compact, still colored, when the pretty form would outgrow the expanded rows. Diffs use `diffAdded` and `diffRemoved`. Plain text, output with its own ANSI colors, stderr and failures keep Claude Code's drawing. Works in every `toolOutput` mode and needs `toolRows` on. Thanks @SirFrey ([#644](https://github.com/NahumLitvin/prismantis/pull/644)).
- `imageSize` (`small`, `medium` or `large`, default `small`): sets the tallest a Markdown image on its own line draws in kitty and Ghostty, 20, 40 or 60 rows. The width cap does not change. Thanks @ibrahimozkn ([#650](https://github.com/NahumLitvin/prismantis/pull/650)).
- `diagramHintsWhen` (`every` or `once`, default `every`): with `once`, the diagram and figure hints go only with the first prompt of a session, after a compaction and after `/clear`, so a long session carries about 630 tokens of them per compaction instead of about 63k. A change in pane width or LaTeX availability is still reported on the next prompt. Thanks @luysfernnando, and @Echo009 for the design ([#641](https://github.com/NahumLitvin/prismantis/pull/641)).
- In a plain code block, a path inside a line links, not only a line that is wholly a path, like `Plan: D:\work\notes\plan.md, then review`. Thanks @Boring206 ([#631](https://github.com/NahumLitvin/prismantis/pull/631)).

### Changed

- A shell command that changes files (`sed -i`, a script, `git merge` or `pull`) draws one line per file under its output, like `Updated <path> +N −M`, `Created <path> (N lines)`, `Deleted` or `Renamed <old> → <new>`, instead of a diff card for each of the first five. In the merge from [#639](https://github.com/NahumLitvin/prismantis/issues/639) the turn goes from 224 rows to 31. `shellEdits: diffs` in `/config` keeps the old cards, and `/prismantis setup` shows both. Edit and Write results keep their diff cards. Thanks @Malorn44 ([#640](https://github.com/NahumLitvin/prismantis/pull/640)).
- A color you set in `diffAddedColor` or `diffRemovedColor` tints diff lines in its own hue and chroma, so a soft mint or pink no longer comes out as a saturated green or red. Presets look the same. Thanks @allexxitthhyymmia ([#637](https://github.com/NahumLitvin/prismantis/pull/637)).

### Fixed

- Desktop app: a table shrinks to the reply card and wraps its cells instead of running past the reply, copy buttons on a reply's dark card draw as readable dark pills, and a `★ Insight ───` line no longer wraps. The terminal is unchanged. Thanks @eyaltam1971 ([#646](https://github.com/NahumLitvin/prismantis/pull/646)).
- An MCP server whose name has an underscore, like `plugin_x_y`, reads `plugin_x_y tool` instead of the raw `mcp__plugin_x_y__tool`, and an MCP row with no path, URL or query shows its simple arguments after the name, like `(action: "list", per_page: 20)`. Thanks @SirFrey ([#644](https://github.com/NahumLitvin/prismantis/pull/644)).
- An underscore between CJK letters, like `報告_v2版_最終稿.mp4`, stays in the word instead of turning into italics, so the file name shows whole and its path links. Thanks @Boring206 ([#629](https://github.com/NahumLitvin/prismantis/pull/629)).
- A relative path with a digit right after a CJK letter, like `docs/第1章.md`, links once the file is found. Numbers in prose keep their color. Thanks @Boring206 ([#632](https://github.com/NahumLitvin/prismantis/pull/632)).
- In WSL, a Windows drive path like `D:\work\notes\plan.md` links when the file is there, by checking it under `/mnt/d/`. Thanks @Boring206 ([#630](https://github.com/NahumLitvin/prismantis/pull/630)).
- A flowchart with a long or two-line edge label draws every edge up to its box, instead of edges that stop about 20 cells short beside the label. Diagrams without such a label draw as before. Thanks @samhvw8 ([#643](https://github.com/NahumLitvin/prismantis/pull/643)).
- Under `highlightOutput`, long JSON is drawn in full when expanded ([#654](https://github.com/NahumLitvin/prismantis/pull/654)).
- The Codex README and the compatibility page give Codex 0.164.0 as the minimum for heading, list, quote and link colors ([#648](https://github.com/NahumLitvin/prismantis/pull/648)).

## [0.51.0] - 2026-11-24

Prismantis works with Code Mode, and desktop tables fit the reply.

### Added

- Code Mode (`CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1`) now works with prismantis on. Each REPL call draws its script as a code card above the tool calls it makes. `scriptStyle` picks the look: `frame` (the default, a rounded box with a copy button), `rail`, `bar` or `chip`. Scripts over 30 lines fold, and the card needs `toolRows` on. Thanks @samhvw8 ([#590](https://github.com/NahumLitvin/prismantis/pull/590)).
- A line that is a path in a ```` ```text ```` block, or a block with no language, links to its file like a path in inline code. Thanks @Boring206 ([#612](https://github.com/NahumLitvin/prismantis/pull/612)).

### Fixed

- Desktop app: every table column is at least as wide as its longest word draws, so CJK cells and times like `10:15` no longer run into the next column. One wide table or long string no longer pushes the reply bubble past the transcript. Thanks @synkdiver, @huberthsieh, @Rensky, @kojan912-xizhai and @une0516 for the reports ([#607](https://github.com/NahumLitvin/prismantis/pull/607)).
- Desktop app: a table whose longest words cannot fit a narrow pane draws one card per row instead of clipping its right side. Thanks @grant594codarx for the report ([#626](https://github.com/NahumLitvin/prismantis/pull/626)).
- A pipe inside a code span, like `` `l:|=*` ``, stays in its table cell instead of splitting the row and dropping a column. Thanks @WzLYVg387U for the report ([#624](https://github.com/NahumLitvin/prismantis/pull/624)).
- A decimal glued to a unit, like `$3.28/hr` or `1.2M`, no longer has only its whole part in the number color ([#625](https://github.com/NahumLitvin/prismantis/pull/625)).
- A Windows path with digits in it, like `D:\work\take\v4\v4_intro_第1-2段.mp3`, links whole instead of only up to its parent folder. Thanks @Boring206 ([#614](https://github.com/NahumLitvin/prismantis/pull/614)).
- A folder path links on slow machines too: a found path is no longer dropped when Claude Code refuses the write for over a second. Thanks @Boring206 ([#613](https://github.com/NahumLitvin/prismantis/pull/613)).

## [0.50.0] - 2026-11-23

Approved plans draw like replies, prompts get a copy button, and tables can draw as a heatmap, a tree or a pivot.

### Added

- `planStyle` (default `off`): `bare` draws an approved plan in the transcript like a reply, with one `⧉ copy plan` button, and `card` puts it in a rounded frame in the rule color. A `plan` fenced block in a reply draws the same way. The approval dialog and results with no plan text keep Claude Code's row. Thanks @buer5 for the idea ([#611](https://github.com/NahumLitvin/prismantis/pull/611)).
- `promptCopyButtons` (default `false`): a `⧉ copy` button under each of your prompts copies it as typed, pasted text included, without the paste markers. It works in the terminal and the desktop app, in every `promptStyle`, follows `copyButtonStyle` and needs `copyButtons` on. Thanks @zanDobaja for the report ([#609](https://github.com/NahumLitvin/prismantis/pull/609)).
- `heatTable` (`color` or `bars`, default off): in a table of numbers, each number takes a color by where it sits between its column's lowest and highest, the highest in the accent color and bold. `bars` also puts a block glyph from `▁` to `█` after each number, so size reads without color. Thanks @buer5 ([#586](https://github.com/NahumLitvin/prismantis/pull/586)).
- `treeTable` (`branch` or `full`, default off): leading columns whose cells repeat in runs draw as a tree, each run labeled once with `├─` and `└─` branches under it. `full` also draws a heavy rule between top-level groups. It wins over `groupTable` on the same table. Thanks @buer5 ([#586](https://github.com/NahumLitvin/prismantis/pull/586)).
- `pivotTable` (`transpose`, default off): a table of metrics by period swaps rows and columns, so the periods read down the side and fit a narrow terminal better. It adds no totals, so a copied table still copies what was written. Thanks @buer5 ([#586](https://github.com/NahumLitvin/prismantis/pull/586)).

### Changed

- The README fits on a few screens with the current look and links to a page per feature in `docs/` for the details ([#604](https://github.com/NahumLitvin/prismantis/pull/604), [#605](https://github.com/NahumLitvin/prismantis/pull/605)).

### Fixed

- A flowchart whose edges into a node are declared after the node's own outgoing edge, like `C --> D` before `A --> C`, draws instead of falling back to its source. Of 1379 small flowcharts swept, 130 more now draw and none regress. Thanks @bastien-gallay for the report ([#608](https://github.com/NahumLitvin/prismantis/pull/608)).
- Other mods' hooks on the `Baked for 3s` line run again under prismantis, which still draws its themed line. While a turn waits on background agents, Claude Code's waiting text shows. Thanks @YTsnipers for the report ([#610](https://github.com/NahumLitvin/prismantis/pull/610)).

## [0.49.4] - 2026-11-21

Shell output keeps the colors the command printed.

### Fixed

- A shell call's output keeps the command's own colors and styles, so `ls --color`, git, test runners and linters no longer draw as plain text. The 16 basic colors follow your terminal palette, 256-color and truecolor codes draw as their exact color, and bold, dim, italic, underline, inverse and strikethrough carry over. Thanks @SirFrey ([#596](https://github.com/NahumLitvin/prismantis/pull/596)).

## [0.49.3] - 2026-11-20

Edge labels sit on their own edge, CJK URLs stop at the punctuation, and WSL paths open from fullscreen.

### Added

- A [compatibility page](docs/compatibility.md) puts Claude Code, Codex, OpenCode and Antigravity side by side: who draws a reply, how tables, code and mermaid fare, and what is missing where. Thanks @buer5 ([#591](https://github.com/NahumLitvin/prismantis/pull/591)).

### Fixed

- In a top-down or bottom-up flowchart, an edge label sits on its own edge instead of the bottom border of an unrelated box. Labeled TD and BT charts get 3 rows between ranks; other diagrams keep their spacing. Thanks @bastien-gallay for the report ([#592](https://github.com/NahumLitvin/prismantis/pull/592)).
- In Chinese and Japanese replies, a bare URL followed by full-width punctuation such as `，`, `。`, `、`, `（` or `」` links only the URL, instead of running on into the sentence after it. Thanks @Boring206 ([#588](https://github.com/NahumLitvin/prismantis/pull/588)).
- Under WSL in Windows Terminal, Ctrl+clicking a path in fullscreen opens it again, instead of "This link type is currently not supported". Thanks @Boring206 ([#587](https://github.com/NahumLitvin/prismantis/pull/587)).

## [0.49.2] - 2026-11-19

Too-wide flowcharts squeeze to fit, and a diagram that can't draw says why.

### Fixed

- A flowchart too wide for the reply lays out again with one-cell gaps between boxes before it falls back to its source, so a 9-step chain that took 114 columns now draws in 98. Diagrams that already fit keep their spacing ([#582](https://github.com/NahumLitvin/prismantis/pull/582)).
- A diagram that falls back to its source says why: `diagram too wide to render (N cols, M fit)`, or `diagram too long to render (81 lines, max 80)` for a block over the 80-line or 8000-character cap, which used to say `diagram failed to render` ([#582](https://github.com/NahumLitvin/prismantis/pull/582)).

## [0.49.1] - 2026-11-19

Mermaid diagrams, charts and figures draw as pictures in the VS Code extension.

### Fixed

- VS Code extension: mermaid diagrams, charts and figures draw as aligned pictures in the theme's colors, instead of misaligned in the panel's proportional font or falling back to their source with "diagram is N cols, M fit". Hebrew labels keep their right-to-left order. The terminal and the desktop app are unchanged. Thanks @sagikakon2 ([#578](https://github.com/NahumLitvin/prismantis/pull/578)).

## [0.49.0] - 2026-11-18

prismantis runs in Google Antigravity, tables draw properly in the VS Code extension, and two new options.

### Added

- Google Antigravity: a plugin with the prismantis session note as an always-on rule and a `/prismantis` demo, so replies there come back with tables, diagrams and figures. Antigravity draws tables and mermaid flowcharts and sequence diagrams itself; for other diagrams the note asks for a figure block. No themes, since Antigravity's color schemes are built in. Thanks @buer5 ([#561](https://github.com/NahumLitvin/prismantis/pull/561)).
- `fullPaths` (default `false`): a path that opens on click draws as the absolute path its link opens, like `src/app.ts:42` as `/work/app/src/app.ts:42`, with backslashes on Windows. Thanks @Boring206 ([#562](https://github.com/NahumLitvin/prismantis/pull/562)).
- `keyPointHint` (default `false`): a model-only note on each prompt, about 80 tokens, asking Claude to put each reply's key points in bold, which prismantis draws in the theme's `strong` color. Thanks @Boring206 ([#563](https://github.com/NahumLitvin/prismantis/pull/563)).

### Fixed

- VS Code extension: tables draw as boxes that share the reply's width, like the desktop app, instead of rules that missed the columns in the panel's proportional font or stacked cards; two tables in a row both fit, and a wrapped list item keeps its marker beside its text. Side-by-side tables in the desktop app shrink to fit too. Thanks @sagikakon2 ([#557](https://github.com/NahumLitvin/prismantis/pull/557)).
- A quoted pie title, like `pie title "Punchy's kills"`, draws without its quotes ([#574](https://github.com/NahumLitvin/prismantis/pull/574)).

## [0.48.2] - 2026-11-18

Gantt charts with ISO timestamps draw, and the README shows prismantis in OpenCode.

### Fixed

- Gantt charts whose `dateFormat` has literal letters, like the ISO `T` in `YYYY-MM-DDTHH:mm:ss`, or bracketed text, draw instead of showing the source ([#570](https://github.com/NahumLitvin/prismantis/pull/570)).
- OpenCode: `/prismantis` counts the 18 themes OpenCode gets, not all 19 presets ([#569](https://github.com/NahumLitvin/prismantis/pull/569)).

### Changed

- The README links the 1:44 film, and the OpenCode section and `opencode/README.md` show a clip of prismantis drawing charts in OpenCode ([#569](https://github.com/NahumLitvin/prismantis/pull/569)).

## [0.48.1] - 2026-11-18

OpenCode charts stay readable in the default theme, and `/prismantis` there shows only what OpenCode draws.

### Fixed

- OpenCode: chart series, pie slices and kanban columns no longer share near-identical colors in themes like OpenCode's default, where links, numbers and warnings are all orange. A color whose hue repeats an earlier one is swapped for the theme's info, success or error color ([#565](https://github.com/NahumLitvin/prismantis/pull/565)).
- OpenCode: `/prismantis` prints a demo of what OpenCode draws, with class and ER samples, instead of the Claude Code demo with its `/config` options and Claude Code-only features ([#565](https://github.com/NahumLitvin/prismantis/pull/565)).

## [0.48.0] - 2026-11-17

OpenCode draws every mermaid kind its own renderer leaves as source, and two fixes for Windows Terminal.

### Added

- OpenCode: xychart bar and line charts, pie, quadrantChart, mindmap, journey, kanban, classDiagram and erDiagram draw in the active OpenCode theme as ```` ```chart ```` blocks, with the same chart art as Claude Code. The session note tells the model which kinds to write that way, and a body that can't be drawn shows as source. Claude Code reads ```` ```chart ```` as ```` ```mermaid ````, so one reply draws in both. Designed by @buer5 in [#539](https://github.com/NahumLitvin/prismantis/issues/539) ([#558](https://github.com/NahumLitvin/prismantis/pull/558)).

### Changed

- The Codex README says prose colors shipped in Codex 0.169.0, so Codex parity waits on one Codex issue ([#558](https://github.com/NahumLitvin/prismantis/pull/558)).

### Fixed

- On Windows Terminal and Warp for Windows, a Hebrew line in a `text` or untagged code block reads right to left like the same line in a paragraph. Code with a real grammar stays left to right ([#552](https://github.com/NahumLitvin/prismantis/pull/552)).
- In a terminal where Claude Code draws no hyperlinks, a file link whose text is its own path draws as that path alone, so a long percent-escaped `file://` URL no longer wraps and breaks Ctrl+click on Windows Terminal. Thanks @Boring206 ([#554](https://github.com/NahumLitvin/prismantis/pull/554)).

## [0.47.0] - 2026-11-16

The desktop app takes the theme, five more mermaid diagrams draw, and tables learn four new shapes.

### Added

- `desktopColors`: `match` paints the whole Claude Code desktop app (Code tab) in the theme, not only the replies, and switches it to light mode for a light theme. `*Color` overrides carry over. Needs Claude Code 2.1.324 or later; off by default, and turning it back off restores the app's own look. Also the last step of `/prismantis setup more` ([#530](https://github.com/NahumLitvin/prismantis/pull/530)).
- Mermaid `gitGraph` draws as one colored lane per branch with forks, merges and tags. Thanks @Nanako0129 ([#528](https://github.com/NahumLitvin/prismantis/pull/528)).
- Mermaid `kanban` draws as a board of boxed cards with owner, ticket and priority. Thanks @Nanako0129 ([#527](https://github.com/NahumLitvin/prismantis/pull/527)).
- Mermaid `journey` draws as a mood line across the tasks, green where it goes well and red where it hurts. Thanks @Nanako0129 ([#526](https://github.com/NahumLitvin/prismantis/pull/526)).
- Mermaid `mindmap` draws as a colored tree from its root, or an indented outline when too wide. Thanks @Nanako0129 ([#525](https://github.com/NahumLitvin/prismantis/pull/525)).
- Mermaid `quadrantChart` draws as a colored grid with numbered points and a legend. Thanks @Nanako0129 ([#524](https://github.com/NahumLitvin/prismantis/pull/524)).
- `groupTable`: `merge` labels each run of a repeated first column once, `count` adds the run's size like `api (2)`, `full` also draws a rule between groups. Off by default. Thanks @buer5 ([#536](https://github.com/NahumLitvin/prismantis/pull/536)).
- `kvTable`: a config table's source cells colored by origin (env, config, default) and values that moved off their default marked. Off by default. Thanks @buer5 ([#509](https://github.com/NahumLitvin/prismantis/pull/509)).
- `apiTable`: an API table's method cells colored by verb (GET, POST, DELETE) and its auth schemes marked. Off by default. Thanks @buer5 ([#507](https://github.com/NahumLitvin/prismantis/pull/507)).
- `compareTable`: rank 1, 2 and 3 drawn as medals and the top score marked green and bold. Off by default. Thanks @buer5 ([#516](https://github.com/NahumLitvin/prismantis/pull/516)).
- `sectionCopyButtons`: a `⧉ copy` beside each heading copies its section without the heading line. Off by default. Thanks @FlorianBruniaux ([#515](https://github.com/NahumLitvin/prismantis/pull/515)).
- `toolOutput` `rows`: a call that worked shows only its row, edits keep their diff card, failures still show their last line. Thanks @FlorianBruniaux ([#522](https://github.com/NahumLitvin/prismantis/pull/522)).
- Two presets: `kanagawa-wave` from kanagawa.nvim, thanks @mangow314 ([#540](https://github.com/NahumLitvin/prismantis/pull/540)), and `morning-haze` from coralline, thanks @Nanako0129 ([#543](https://github.com/NahumLitvin/prismantis/pull/543)).

### Changed

- Alerts take each theme's own blue, green, purple, yellow and red instead of the terminal's ANSI colors, so every theme's alerts look a little different now. The default `catppuccin-mocha` Tip is `#a6e3a1` instead of ANSI green. Any `alert…Color` you set still wins, and `mono` is unchanged. Thanks @Nanako0129 ([#545](https://github.com/NahumLitvin/prismantis/pull/545)).
- A number in a table cell takes the color the table's look gives that cell instead of the number color ([#516](https://github.com/NahumLitvin/prismantis/pull/516)).
- In the desktop app, prose and table cells use the theme's text color on its fill instead of the app's dim gray. Thanks @Jenso-DE for the report ([#542](https://github.com/NahumLitvin/prismantis/pull/542)).

### Fixed

- A path with Chinese, Japanese, Korean, Hebrew or accented names is colored and linked whole. Thanks @Boring206 ([#533](https://github.com/NahumLitvin/prismantis/pull/533)).
- An absolute path in inline code, like `` `/srv/app/main.ts` ``, links to its file as in text. Thanks @Boring206 ([#538](https://github.com/NahumLitvin/prismantis/pull/538)).
- Under WSL in fullscreen, clicking a path reaches Claude Code's opener instead of doing nothing. Thanks @Boring206 ([#534](https://github.com/NahumLitvin/prismantis/pull/534)).
- Models no longer copy a `{role:text}` placeholder into figures and print raw braces. Thanks @edwardzhanged for the report ([#541](https://github.com/NahumLitvin/prismantis/pull/541)).
- A fence after a bracketed prefix like a timestamp opens its block. Thanks @humanityBG for the report ([#529](https://github.com/NahumLitvin/prismantis/pull/529)).
- Under ctrl+o and `--verbose`, shell commands show in color again. Thanks @SirFrey ([#495](https://github.com/NahumLitvin/prismantis/pull/495)).
- Hebrew reads in order in Warp on Windows with `rtl: auto` instead of reversed ([#501](https://github.com/NahumLitvin/prismantis/pull/501)).
- In the desktop app, a table with Chinese, Japanese or Korean cells fits the reply instead of cutting off its last column. In the terminal such a column may now wrap between characters ([#521](https://github.com/NahumLitvin/prismantis/pull/521)).
- In the desktop app, a round pie is round instead of an upright egg. Thanks @berkay8987 for the measurements ([#494](https://github.com/NahumLitvin/prismantis/pull/494)).

## [0.46.0] - 2026-11-13

Tables learn to read their own content, and setup gets shorter.

### Added

- `tableLayout`: `classic` keeps today's look, `auto` turns rows into label and value cards when columns cannot fit their longest words, `compact` sits every column at its longest word, `stacked` always draws cards. Thanks @buer5 ([#362](https://github.com/NahumLitvin/prismantis/pull/362)).
- `statusMatrix`: status cells like ✓, failed or pending in green, red, amber and gray, with `summary` adding a count line like `✓ 2 · ✗ 1 · ● 1` and `group` reordering rows by status. Off by default. Thanks @buer5 ([#364](https://github.com/NahumLitvin/prismantis/pull/364)).
- `testMatrix`: `report` draws a line under a table of test results with the share that passed, the other results and the total time, like `✓ 2 of 4 (50%) · ✗ 1 · ● 1 · 6.9s total`. Off by default. Thanks @buer5 ([#474](https://github.com/NahumLitvin/prismantis/pull/474), landed in [#482](https://github.com/NahumLitvin/prismantis/pull/482)).
- `benchTable`: change cells like -10% in green for an improvement and red for a regression, and `trend` adds a sparkline of the runs. Off by default. Thanks @buer5 ([#482](https://github.com/NahumLitvin/prismantis/pull/482)).
- `schemaTable`: a schema table's type cells colored by family and its PK, FK and UNIQUE cells marked. Off by default. Thanks @buer5 ([#491](https://github.com/NahumLitvin/prismantis/pull/491)).

### Changed

- `/prismantis setup` asks 6 steps (theme, prompts, replies, tables, code blocks, tool output) instead of 20, and `/prismantis setup more` walks the other 14 ([#498](https://github.com/NahumLitvin/prismantis/pull/498)).

### Fixed

- A test report total under a millisecond reads `250µs` instead of `0µs` ([#498](https://github.com/NahumLitvin/prismantis/pull/498)).

## [0.45.4] - 2026-11-11

### Fixed

- With `copyButtonStyle: hover`, a block's copy buttons stay lit while the pointer moves onto them, so they can be clicked. Thanks @t-rajic-0 ([#488](https://github.com/NahumLitvin/prismantis/pull/488)).
- A table column of named links is as wide as their labels wherever links draw as hyperlinks, instead of leaving room for the hidden URL. Thanks @Malorn44 ([#485](https://github.com/NahumLitvin/prismantis/pull/485)).
- An Edit or Write result with no output no longer makes the tool result hook throw on Claude Code 2.1.321 and later. Thanks @Malorn44 ([#487](https://github.com/NahumLitvin/prismantis/pull/487)).

## [0.45.3] - 2026-11-08

Bug fixes from a third QA round and two reports.

### Fixed

- ▣ png and ⧉ html copy work on Macs whose security agent kills long `osascript -e` scripts. Thanks @arykhoda for the repro and the test ([#407](https://github.com/NahumLitvin/prismantis/pull/407)).
- With `surfaces` limited to the terminal, prompts from the desktop app no longer ask Claude for figures and fenced copy blocks. Thanks @KryptoShrimp ([#476](https://github.com/NahumLitvin/prismantis/pull/476)).
- A line holding only `<br>` is a line break again, as before 0.45.1 ([#463](https://github.com/NahumLitvin/prismantis/pull/463)).
- Long Hebrew replies draw as fast as in 0.44.0 ([#464](https://github.com/NahumLitvin/prismantis/pull/464)).
- `/prismantis copy` waits its turn behind a copy button pressed just before it, and a mistyped target says so instead of copying the whole reply ([#465](https://github.com/NahumLitvin/prismantis/pull/465)).
- A table with an empty column of only `<br>` draws as a table instead of the whole reply going plain ([#466](https://github.com/NahumLitvin/prismantis/pull/466)).
- A link whose label names another site anywhere in it shows its real target ([#467](https://github.com/NahumLitvin/prismantis/pull/467)).
- Hebrew inside a display formula reads right to left like the text around it ([#468](https://github.com/NahumLitvin/prismantis/pull/468)).
- `` `name` `` draws as `name`, without its padding spaces ([#469](https://github.com/NahumLitvin/prismantis/pull/469)).
- Holding an arrow key in `/prismantis setup` walks through every style, and setup samples fit the room beside the list ([#470](https://github.com/NahumLitvin/prismantis/pull/470), [#471](https://github.com/NahumLitvin/prismantis/pull/471)).

## [0.45.2] - 2026-11-07

### Changed

- The bundled Prism and beautiful-mermaid code ships with its real names instead of mangled ones, so anyone auditing the plugin can read it. Nothing draws differently ([#409](https://github.com/NahumLitvin/prismantis/pull/409)).

## [0.45.1] - 2026-11-07

Bug and performance fixes from a second QA round.

### Fixed

- A long streamed reply holds about 24 MB of cache instead of 260 MB ([#453](https://github.com/NahumLitvin/prismantis/pull/453)).
- A JS or TS block holding a very long word, like a JWT, draws at once as plain code instead of freezing the screen ([#451](https://github.com/NahumLitvin/prismantis/pull/451)).
- A very long reply keeps its copy reply button and ends on a clear note ([#452](https://github.com/NahumLitvin/prismantis/pull/452)).
- Formulas, send times, the unread blink and prompt hints survive a busy redraw ([#450](https://github.com/NahumLitvin/prismantis/pull/450)).
- Big tables copy as PNG on the first press, and PNG bars and pies have no seams ([#449](https://github.com/NahumLitvin/prismantis/pull/449)).
- The last copy button you press is what ends up on the clipboard ([#446](https://github.com/NahumLitvin/prismantis/pull/446)).
- ⧉ art of a Hebrew table pastes in screen order, and mono PNG copies draw faint rules and gridlines ([#445](https://github.com/NahumLitvin/prismantis/pull/445), [#447](https://github.com/NahumLitvin/prismantis/pull/447)).
- A quote under a list item draws as a quote ([#454](https://github.com/NahumLitvin/prismantis/pull/454)).
- `&copy;`, `&mdash;` and other common entities draw as symbols, negative numbers are colored whole, and `<https://…>` autolinks lose their brackets ([#448](https://github.com/NahumLitvin/prismantis/pull/448)).
- Backslash escapes and links with a title draw as on GitHub ([#455](https://github.com/NahumLitvin/prismantis/pull/455)).
- Setext headings draw as headings, and HTML tag lines with attributes draw dim ([#458](https://github.com/NahumLitvin/prismantis/pull/458)).
- Flowcharts deeper than 25 levels draw, and the too-wide note says how many columns fit ([#456](https://github.com/NahumLitvin/prismantis/pull/456)).
- No gap above a pasted prompt, its label says "1 line", and a wrapping prompt keeps the space after its 12h send time ([#457](https://github.com/NahumLitvin/prismantis/pull/457), [#444](https://github.com/NahumLitvin/prismantis/pull/444)).

## [0.45.0] - 2026-11-06

A hardening release from two code reviews, an end-to-end bug hunt in real terminals and a QA pass.

### Changed

- A file path with no extension, like `/bin/sh` or `Makefile`, no longer becomes a clickable link, so a click can't launch a program. Folders without an extension still link once prismantis sees they are folders ([#424](https://github.com/NahumLitvin/prismantis/pull/424), [#440](https://github.com/NahumLitvin/prismantis/pull/440)).
- A link whose label names one site but goes to another draws as `label (target)`, also for lookalikes with markup, odd dots or hidden characters, and links in your own prompt get the same checks ([#427](https://github.com/NahumLitvin/prismantis/pull/427), [#438](https://github.com/NahumLitvin/prismantis/pull/438), [#436](https://github.com/NahumLitvin/prismantis/pull/436)).
- An opened code block over 400 lines shows its first 400 and a `… +N lines` note, and a reply too big for Claude Code shows the rest as dim markdown ending in `… +N lines · /prismantis copy for the whole reply`, instead of falling back to Claude Code's own drawing. Copy still gives everything ([#417](https://github.com/NahumLitvin/prismantis/pull/417), [#419](https://github.com/NahumLitvin/prismantis/pull/419), [#437](https://github.com/NahumLitvin/prismantis/pull/437)).
- Copying an alert gives its text without the `[!TYPE]` line, and `/prismantis copy code` skips diagrams ([#421](https://github.com/NahumLitvin/prismantis/pull/421)).
- Hebrew tables copy to PNG and HTML in the order you see them ([#420](https://github.com/NahumLitvin/prismantis/pull/420)).

### Fixed

- A stray terminal escape in a reply no longer erases everything after it, and escapes in tool commands and errors are stripped instead of making the row fall back ([#414](https://github.com/NahumLitvin/prismantis/pull/414), [#426](https://github.com/NahumLitvin/prismantis/pull/426)).
- `&amp;`, `&lt;` and numeric entities show as `&`, `<` and the character, and no longer get escaped twice in the HTML copy ([#412](https://github.com/NahumLitvin/prismantis/pull/412)).
- Two trailing spaces or a backslash break a line inside list items too ([#413](https://github.com/NahumLitvin/prismantis/pull/413)).
- Broken or very deep display math shows as source instead of misleading text or a crash ([#416](https://github.com/NahumLitvin/prismantis/pull/416)).
- Very long table cells, runs of unclosed `$$` lines and long folded code blocks no longer slow drawing down ([#415](https://github.com/NahumLitvin/prismantis/pull/415), [#418](https://github.com/NahumLitvin/prismantis/pull/418)).
- Light themes on a dark terminal draw readable reply text, and `mono` draws alerts without color ([#429](https://github.com/NahumLitvin/prismantis/pull/429), [#430](https://github.com/NahumLitvin/prismantis/pull/430)).
- `promptStyle: bar` runs down the whole prompt, and the `wide` description matches what it draws ([#432](https://github.com/NahumLitvin/prismantis/pull/432), [#431](https://github.com/NahumLitvin/prismantis/pull/431)).
- Deep lists stop indenting at half the width, so every level shows its text ([#433](https://github.com/NahumLitvin/prismantis/pull/433)).
- `/prismantis setup` keeps the focused style visible in a short, narrow terminal ([#434](https://github.com/NahumLitvin/prismantis/pull/434)).
- Under Ctrl+O, failed calls in quiet mode expand, and a command's output shows once ([#435](https://github.com/NahumLitvin/prismantis/pull/435), [#439](https://github.com/NahumLitvin/prismantis/pull/439)).
- Short `#abc` colors in options tint like six-digit ones ([#422](https://github.com/NahumLitvin/prismantis/pull/422)).
- Chart gridlines stay dim in a PNG copy ([#420](https://github.com/NahumLitvin/prismantis/pull/420)).
- Fewer file system checks per turn, and LaTeX and image caches are bounded by size ([#425](https://github.com/NahumLitvin/prismantis/pull/425), [#423](https://github.com/NahumLitvin/prismantis/pull/423)).

## [0.44.0] - 2026-11-06

### Added

- New option `codeStyle` draws code blocks `plain`, `framed`, `filled` or `card`, with `codeBorderColor` and `codeFillColor`, and a `Code blocks` step in `/prismantis setup`. The default stays `plain`. Thanks @zarcell ([#405](https://github.com/NahumLitvin/prismantis/pull/405)).
- `promptStyle` gains `framed`, a frame around your prompt with no fill, also a setup step. The default stays `bubble`. Thanks @zarcell ([#404](https://github.com/NahumLitvin/prismantis/pull/404)).

### Changed

- Highlighted code draws with about half the elements, so scrolling past long code blocks costs less. Nothing looks different. Thanks @Nanako0129 ([#406](https://github.com/NahumLitvin/prismantis/pull/406)).

### Fixed

- Two trailing spaces or a trailing backslash break a paragraph line, as in CommonMark, and a Hebrew paragraph keeps its broken lines in order. Thanks @arykhoda for the report ([#408](https://github.com/NahumLitvin/prismantis/pull/408)).
- An untagged code block holding a box diagram draws as one plain block instead of switching to shell colors line by line. Thanks @berkay8987 ([#394](https://github.com/NahumLitvin/prismantis/pull/394)).
- A blank line between two lines of your prompt stays in the prompt bubble. Thanks @berkay8987 ([#402](https://github.com/NahumLitvin/prismantis/pull/402)).

## [0.43.0] - 2026-11-05

### Changed

- Copy buttons draw dim by default, as bare `⧉ md ⧉ art` labels that light up under the pointer or the focus, so they stop pulling the eye from the reply. `copyButtonStyle` gains `dim` as its new default; set it to `inline` for the accent-colored `[ ⧉ md ]` buttons as before. Older Claude Code versions draw the dim labels in plain white. Thanks @zarcell ([#387](https://github.com/NahumLitvin/prismantis/pull/387)).
- Installs and updates download a zip of the plugin folder, pinned by its SHA-256, instead of cloning the whole repository, and need no git. The install commands are the same ([#392](https://github.com/NahumLitvin/prismantis/pull/392), [#393](https://github.com/NahumLitvin/prismantis/pull/393)).
- The plugin gets an icon, and its README says what prismantis runs, reads and changes on your machine ([#391](https://github.com/NahumLitvin/prismantis/pull/391)).

### Fixed

- In the Claude Code desktop app your own prompts draw with `promptStyle`, as in the terminal, and the bubble fits its text. Thanks @berkay8987 ([#385](https://github.com/NahumLitvin/prismantis/pull/385)).

## [0.42.0] - 2026-11-04

### Added

- PHP code blocks are highlighted, and a `.php` path resolves to the grammar. Thanks @chrislacey89 ([#373](https://github.com/NahumLitvin/prismantis/pull/373)).
- With BBilingual installed, a translation starts on its own line in the colour set by `BBILINGUAL_STYLE`. Other line breaks inside a paragraph still join as before. Thanks @buaazp ([#368](https://github.com/NahumLitvin/prismantis/pull/368)).

### Fixed

- A figure role written as a closing tag, like `{ok}text{/ok}`, draws in colour and no longer counts toward the line's width. Thanks @berkay8987 ([#377](https://github.com/NahumLitvin/prismantis/pull/377)).
- Installing from the marketplace works on a machine without a GitHub SSH key ([#379](https://github.com/NahumLitvin/prismantis/pull/379)).

## [0.41.0] - 2026-11-03

### Added

- New option `surfaces` picks where prismantis draws, as a comma-separated list of `terminal`, `desktop`, `vscode` and `mobile`. Set `"surfaces": "terminal"` to keep Claude Code's own look in the desktop app. The default `all` is unchanged. Thanks @roman-ternovyi for the idea ([#371](https://github.com/NahumLitvin/prismantis/pull/371)).

### Fixed

- A flowchart with a two-node cycle and an outgoing edge, like `A --> B`, `B --> A`, `B --> C`, no longer hangs and stops the mod for the session. It shows as source instead. Thanks @xyangggx for the repro ([#370](https://github.com/NahumLitvin/prismantis/pull/370)).

## [0.40.0] - 2026-11-03

### Added

- New option `bubbleLabels`: `large` (the default, as before), `small` draws `You ●` and `● Claude` with a small dot, and `off` drops both labels and keeps the frames. `/prismantis setup` has a "Bubble labels" step. Thanks @Nanako0129 ([#353](https://github.com/NahumLitvin/prismantis/pull/353)).
- New option `folds`: set it to `open` and long code blocks, diff cards and pastes start whole, with `show less` to fold them. The default `closed` is unchanged. Thanks @Nanako0129 ([#354](https://github.com/NahumLitvin/prismantis/pull/354)).
- New options `runningDot` and `unreadPrompts`: `runningDot: blink` makes a running tool's dot a `●` that blinks every half second, and `unreadPrompts` keeps each prompt you send grey and blinking until Claude starts on it. Both are off by default. Thanks @Nanako0129 ([#357](https://github.com/NahumLitvin/prismantis/pull/357)).
- New options `alertNoteColor`, `alertTipColor`, `alertImportantColor`, `alertWarningColor` and `alertCautionColor` color each GitHub alert kind. Left empty, nothing changes. Thanks @Nanako0129 ([#352](https://github.com/NahumLitvin/prismantis/pull/352)).
- New option `replyBorderColor` colors the frame and label of Claude's bubble. Left empty, nothing changes. Thanks @Nanako0129 ([#356](https://github.com/NahumLitvin/prismantis/pull/356)).
- New option `pngBackgroundColor` sets the background of `▣ png` copies, for example to your terminal's own. Left empty, nothing changes. Thanks @Nanako0129 ([#355](https://github.com/NahumLitvin/prismantis/pull/355)).

### Changed

- A table copied with `▣ png` looks like the table on screen: colored rules and header, bold header, inline colors, bold and italic. New option `tableTextColor` sets the color of plain table text. Thanks @Nanako0129 ([#358](https://github.com/NahumLitvin/prismantis/pull/358)).
- A Skill tool row names the skill it loaded, `Skill keybindings-help` instead of `Skill`. Thanks @Nanako0129 ([#351](https://github.com/NahumLitvin/prismantis/pull/351)).

### Fixed

- Under tmux, screen or Zellij the chat heads read `You ●` and `● Claude`, with no half dots left over the text. README Troubleshooting names `CLAUDE_CODE_TMUX_TRUECOLOR=1` for gray fills in tmux. Thanks @sworgkh ([#363](https://github.com/NahumLitvin/prismantis/pull/363)).

## [0.39.1] - 2026-11-02

### Fixed

- In the Claude desktop app, tables keep the style picked in `/prismantis setup` and no longer break apart or lose text at their right edge: every `tableStyle` draws its lines as thin colored lines, a wide table fits the reply, and long cells wrap inside their column. Banner and `---` rules draw as one line, and a wrapped list item keeps its marker on its first line. Thanks @b33eep ([#333](https://github.com/NahumLitvin/prismantis/pull/333)).
- In the Claude desktop app from Claude Code 2.1.299, mermaid diagrams and figures draw in the app's monospaced face, so boxes, arrows and axes line up, and they are laid out to the room that face really has, so they no longer run past the right edge. Thanks @CodingJinxx ([#279](https://github.com/NahumLitvin/prismantis/pull/279), [#333](https://github.com/NahumLitvin/prismantis/pull/333)).

## [0.39.0] - 2026-11-01

### Added

- prismantis runs in OpenCode 2.2.5 and later: figure blocks drawn in color from the active theme, 16 themes for code and prose (`/prismantis-themes` installs them), the session note and `/prismantis`. Install steps are in [opencode/README.md](https://github.com/NahumLitvin/prismantis/blob/main/opencode/README.md) ([#334](https://github.com/NahumLitvin/prismantis/pull/334)).
- New options `promptBorderColor` and `promptTextColor` color the frame, `You ⬤` label and text of your prompt bubble without changing diff or heading colors. Left empty, nothing changes. Thanks @nick4eva ([#331](https://github.com/NahumLitvin/prismantis/pull/331)).
- New option `textCopyButtons`: set it to `false` to drop the copy buttons on lists, quotes and alerts and keep the ones on code, tables, diagrams and the whole reply. Thanks @nick4eva ([#332](https://github.com/NahumLitvin/prismantis/pull/332)).

### Fixed

- `▣ png` on a figure or diagram pastes it in the theme's colors instead of one gray ([#329](https://github.com/NahumLitvin/prismantis/pull/329)).

## [0.38.2] - 2026-10-30

### Fixed

- In a tiled or split terminal pane narrower than 100 columns, Claude now knows the pane width and writes diagrams that fit it, so they draw instead of falling back to source ([#326](https://github.com/NahumLitvin/prismantis/pull/326)).

## [0.38.1] - 2026-10-30

### Fixed

- Where Claude Code cannot save plugin settings (seen in the VS Code extension over Remote-SSH), `/prismantis theme` and `/prismantis setup` used to fail with "no command.run hook answered it". They now say the save failed and name the key and value to set by hand in `~/.claude/settings.json` ([#323](https://github.com/NahumLitvin/prismantis/pull/323)).

## [0.38.0] - 2026-10-30

### Added

- New option `listMarker`: `dots` (`•` then `◦` nested, the default) or `dash`, which draws `-` at every level so a list you select with the mouse pastes as a markdown list into Slack, GitHub or a doc. Numbered lists keep their numbers, and `/prismantis setup` has a "List bullets" step ([#320](https://github.com/NahumLitvin/prismantis/pull/320)).

### Fixed

- Bold, italic, inline code and links in your own prompt draw as they do in replies with every `promptStyle` but `off`, instead of showing the raw `**` and backticks ([#318](https://github.com/NahumLitvin/prismantis/pull/318)).

## [0.37.1] - 2026-10-29

### Fixed

- In Apple Terminal outside fullscreen, Hebrew and Arabic prompts and replies read in the right order again, inside the chat bubbles too. A Hebrew line with an English path in the middle no longer draws its chunks in reverse ([#315](https://github.com/NahumLitvin/prismantis/pull/315)).

## [0.37.0] - 2026-10-29

### Added

- New option `replyStyle` draws Claude's replies in a bubble of their own under `⬤ Claude`: `bubble` (a rounded frame of Claude's orange on a midnight blue fill), `solid` (the fill to the edge, no frame), `framed` (the frame, no fill) or `off`. Its default, `auto`, is `bubble` while your prompts are a `bubble` and `off` otherwise. `promptFillColor` and `replyFillColor` change the two fills, and `/prismantis setup` has a "Claude's replies" step ([#309](https://github.com/NahumLitvin/prismantis/pull/309)).
- In kitty and Ghostty, a round pie is a smooth picture with its text legend beside it. Other terminals, the desktop app and tmux keep the text circle ([#305](https://github.com/NahumLitvin/prismantis/pull/305)).
- In a terminal outside fullscreen mode, on Claude Code 2.1.294 or later, Obsidian links such as `obsidian://open?vault=notes&file=todo` open Obsidian on click. In fullscreen mode, and for links that would create or change a note or launch a file, they stay text with their URL ([#300](https://github.com/NahumLitvin/prismantis/pull/300)).

### Changed

- `promptStyle: bubble`, the default, draws the conversation as a chat: your prompt on the right under `You ⬤`, as wide as its longest line and at most three quarters of the window, and Claude's replies on the left in their own bubble. `wide`, `bar`, `chevron` and `off` keep both sides as they were. A mouse selection of several lines inside a framed reply picks up the frame's `│`; the copy buttons are unaffected, and `replyStyle: solid` has no side frame ([#309](https://github.com/NahumLitvin/prismantis/pull/309)).

### Fixed

- A figure that falls back to a code block no longer shows its `{accent:…}` role markup as literal text ([#293](https://github.com/NahumLitvin/prismantis/pull/293)).

## [0.36.0] - 2026-10-26

### Added

- A `▣ png` button next to `⧉ art` on tables, diagrams and figures copies a picture of the drawn art, in the theme's text and background colors. It shows in a local macOS or Windows terminal and needs nothing installed; Linux hides it. Hebrew cells read in drawn order, wide letters stay in their box, and bars and box sides have no gaps between rows. If the helper fails, it copies the text and the toast says why ([#276](https://github.com/NahumLitvin/prismantis/pull/276)).
- Links that open a file in Cursor, Windsurf or Zed (`cursor://file/…`, `windsurf://file/…`, `zed://file/…`, with an optional `:line` or `:line:column`) are clickable from Claude Code 2.1.294 on, like `vscode://file/…`. Other links of these editors stay text ([#304](https://github.com/NahumLitvin/prismantis/pull/304)).

### Fixed

- In a figure, a Hebrew label with English words in it, like `נעלם מ-Saved Tabs` or `(נמצא ב-Recent Sessions)`, reads in one piece with its brackets the right way round, on every terminal ([#291](https://github.com/NahumLitvin/prismantis/pull/291)).

## [0.35.2] - 2026-10-26

### Fixed

- On iTerm, the last rows of a long expanded Bash output no longer end in a broken letter, and a cantillated or emoji line that fits is drawn whole ([#299](https://github.com/NahumLitvin/prismantis/pull/299)).

## [0.35.1] - 2026-10-24

### Fixed

- On iTerm, Hebrew lines in an edit's diff card, a new file's card and a code block stay inside the card, next to their line numbers, instead of jumping to the right edge ([#288](https://github.com/NahumLitvin/prismantis/pull/288)).
- On iTerm, Hebrew lines in Bash output stay next to their gutter instead of jumping to the right edge: with `toolOutput: quiet`, in an expanded Bash call (long lines included, command and output) and in a failed tool's reason. A shell code block with a line that opens with Hebrew keeps its colors again ([#289](https://github.com/NahumLitvin/prismantis/pull/289)).

## [0.35.0] - 2026-10-23

### Added

- Paths written without `./` link to their file when it exists in the session folder: `docs/guide/`, `src/app.ts:42` (the `:42` stays out of the URL), `` `src/app.ts` `` in inline code and a bare `notes.md`. Windows paths like `C:\work\notes\plan.md` link too, and a file Claude creates links the next time it is named. Words with slashes like `and/or` and paths that don't exist draw as before ([#275](https://github.com/NahumLitvin/prismantis/pull/275)).
- In Orca, paths link without `FORCE_HYPERLINK` ([#275](https://github.com/NahumLitvin/prismantis/pull/275)).
- A `<br>` in a table cell, also written `<br/>` or `<BR>`, starts a new line in the cell instead of printing as written. `⧉ art` and `⧉ html` keep the break, and inside a code span `<br>` stays literal ([#283](https://github.com/NahumLitvin/prismantis/pull/283)).
- New dark color preset `neon`, from neon-hud: `/prismantis theme neon`, the `theme` picker in `/config`, and `theme random` ([#277](https://github.com/NahumLitvin/prismantis/pull/277)).

### Fixed

- In Hebrew replies, clickable links show only their name, like in English replies, and a link named after a path, a PR number like `#181` or a percentage reads as written ([#285](https://github.com/NahumLitvin/prismantis/pull/285)).
- On iTerm, table cells that mix Hebrew and English keep a number next to its unit (`3m`, `3.5m`), and inline code or a path in a mostly Hebrew cell keeps its written order ([#281](https://github.com/NahumLitvin/prismantis/pull/281)).
- On Windows Terminal, a number stays next to its word in Hebrew tables, paragraphs and lists ([#282](https://github.com/NahumLitvin/prismantis/pull/282)).
- A Hebrew sentence that ends with a path and a period reads in order on every terminal: the period sits after the path ([#284](https://github.com/NahumLitvin/prismantis/pull/284)).
- In the Claude desktop app, the rule under a level 2 heading is as wide as the heading instead of about twice as wide ([#280](https://github.com/NahumLitvin/prismantis/pull/280)).
- The quote bar beside a quoted table reaches the bottom of the table when its cells hold `<br>` lines ([#283](https://github.com/NahumLitvin/prismantis/pull/283)).

## [0.34.0] - 2026-10-22

### Added

- `promptStyle: wide` draws your prompt in the rounded accent bubble across the full width, so each prompt marks a clear break between turns when you scroll back ([#272](https://github.com/NahumLitvin/prismantis/pull/272)).

### Fixed

- On Warp, Ghostty, WezTerm, VS Code and Alacritty, a shell command with a Hebrew argument keeps the command first, also when most of its words are Hebrew ([#271](https://github.com/NahumLitvin/prismantis/pull/271)).

## [0.33.1] - 2026-10-21

### Added

- `/prismantis demo-rtl` shows a `text` code block in Hebrew ([#264](https://github.com/NahumLitvin/prismantis/pull/264)).

### Fixed

- On Warp, Ghostty, WezTerm, VS Code and Alacritty, Hebrew in plain text and shell code blocks, and Hebrew strings in highlighted code, read right to left while the code around them stays where it is. A Hebrew line wider than the block wraps first, so its first row opens the sentence ([#264](https://github.com/NahumLitvin/prismantis/pull/264)).
- On iTerm, inline code and paths in a Hebrew reply draw exactly as written, also when they start or end with `/`, `~`, `.` or `-` ([#265](https://github.com/NahumLitvin/prismantis/pull/265)).
- A Hebrew list with an English item reads as one list on the right, and an English list with one Hebrew item stays on the left ([#266](https://github.com/NahumLitvin/prismantis/pull/266)).

## [0.33.0] - 2026-10-21

### Added

- `/prismantis setup` has steps for headings, copy buttons, times and diffs, each drawn in every look, and in a short terminal the arrows move the focus instead of scrolling ([#253](https://github.com/NahumLitvin/prismantis/pull/253)).
- A paste of 4 lines or more in your prompt draws in a double frame of its own, folded to one `pasted text · N lines` button that opens it as highlighted code, instead of Claude Code's raw `<pasted_content>` tags and every pasted line ([#260](https://github.com/NahumLitvin/prismantis/pull/260)).

### Changed

- With `copyButtonStyle` set to `hover`, each block keeps one dim ⧉ beside it and its buttons appear only while the pointer is on that ⧉, so moving across a reply no longer flashes buttons over the text. Blocks lay out two columns narrower in this mode to make room ([#254](https://github.com/NahumLitvin/prismantis/pull/254)).
- A path that starts with `/` links only when another name follows, so slash commands like `/config` and top folders like `/tmp` stay path-colored text with no hyperlink ([#242](https://github.com/NahumLitvin/prismantis/pull/242)).

### Fixed

- On iTerm, a mostly English table with some Hebrew cells stays one table, every row left to right with its columns lined up ([#255](https://github.com/NahumLitvin/prismantis/pull/255)).
- Copying a table with `art` keeps its borders in line when cells carry bidi marks, as Hebrew replies often do ([#256](https://github.com/NahumLitvin/prismantis/pull/256)).
- A shell command's diff card with file links on no longer vanishes into a `ui.render call rejected` line ([#260](https://github.com/NahumLitvin/prismantis/pull/260)).

## [0.32.1] - 2026-10-20

### Fixed

- A `{role:text}` tag outside a figure, in a table cell or a sentence, draws as its text instead of printing raw. Inline code, unknown roles like `{err:x}` and look-alikes like `{id:42}` stay as written. The figure hint now says roles are for figures only ([#248](https://github.com/NahumLitvin/prismantis/pull/248)).

## [0.32.0] - 2026-10-20

### Added

- On Claude Code 2.1.289 and later, in a terminal that draws hyperlinks and not over SSH, paths in replies (`/`, `~/`, `./`, `../`), the files in tool rows and `file://` links open their file or folder on click. Under WSL they open through `wsl.localhost`. The look is unchanged ([#238](https://github.com/NahumLitvin/prismantis/pull/238)).
- Diff cards highlight code in the file's language and mark the words that changed on a deeper tint, as Claude Code's own diffs do. Removed lines stay plain, unchanged lines are no longer dimmed, `marks` keeps diff colors on the `+` and `−` only, and wrapped lines repeat their mark and tint ([#234](https://github.com/NahumLitvin/prismantis/pull/234)).
- New, deleted and moved files draw as files instead of long green or red diffs: `Created <path> (N lines)` over a preview of the first 10 lines, `Deleted <path> (N lines)` that opens to what it held, and `Renamed <old> → <new>`. From 2.1.295 a click anywhere on a long card opens and closes it ([#236](https://github.com/NahumLitvin/prismantis/pull/236)).

### Changed

- A `file://` link stays clickable only when its label shows the path it opens. Other `file://` links draw as `label (target)` text ([#240](https://github.com/NahumLitvin/prismantis/pull/240)).
- Programs and launchers never open on click: a path or `file://` link ending in an executable or launcher extension (`.exe`, `.app`, `.sh`, `.command`, `.lnk` and 71 more), or inside an `.app` bundle, draws as text ([#240](https://github.com/NahumLitvin/prismantis/pull/240)).

### Fixed

- A box in a figure whose rows slip a few columns off its frame draws closed. Boxes next to it keep their place, or move over in one piece when the box has to grow ([#171](https://github.com/NahumLitvin/prismantis/pull/171)).
- Box figures come out with straight walls more often, especially with Hebrew rows of mixed length, because the figure hint asks the model to pad box rows to the top border ([#243](https://github.com/NahumLitvin/prismantis/pull/243)).

## [0.31.1] - 2026-10-19

### Fixed

- A line holding only an HTML-like tag (`<tldr>`, `<summary>`) draws dim on its own row instead of joining the next line, and `/tldr` no longer gets the path colour. Inline tags (`a <b>bold</b> word`) are unchanged ([#228](https://github.com/NahumLitvin/prismantis/pull/228)).
- Gantt bars line up with their real start and end dates more closely, so tasks of similar length no longer draw the same ([#224](https://github.com/NahumLitvin/prismantis/pull/224)).

## [0.31.0] - 2026-10-19

### Added

- xychart series can be named, `line "east" [..]` or `bar east [..]`, and the legend shows the name instead of `Line 1` or `Bar 1`. Series with no name keep the numbered label ([#225](https://github.com/NahumLitvin/prismantis/pull/225)).

### Fixed

- Each line and bar series of a multi-series xychart draws in its own theme color, and its legend swatch matches. Before, every line drew in one color and grouped bars got a color per bar ([#225](https://github.com/NahumLitvin/prismantis/pull/225)).
- A named xychart series draws instead of vanishing from the chart ([#225](https://github.com/NahumLitvin/prismantis/pull/225)).

## [0.30.0] - 2026-10-19

### Added

- Mermaid `pie` charts draw as a round circle with a legend: each slice in its own theme color, the legend's swatches matching, edges smoothed with quadrant blocks. `pieStyle: bars` in `/config` keeps one bar per slice. Round falls back to bars in ascii mode, in a terminal too narrow for it, and when the theme has fewer distinct colors than slices (Dracula, Nord and Rosé Pine have four, mono none) ([#221](https://github.com/NahumLitvin/prismantis/pull/221)).
- `/prismantis setup` has a seventh step, Pie charts, drawing both styles ([#221](https://github.com/NahumLitvin/prismantis/pull/221)).

### Fixed

- The Codex README links the fenced-block proof of concept on the Codex fork instead of a closed PR ([#220](https://github.com/NahumLitvin/prismantis/pull/220)).

## [0.29.0] - 2026-10-19

### Added

- `/prismantis setup` typed in a terminal opens a pane. Each step lists its styles as buttons; the arrows or Tab move the focus and the pane draws a sample of the style in focus beside the list. Enter saves the pick and moves to the next step, Esc closes the pane and keeps the picks made so far. Sessions with no terminal, like the desktop app, keep the walk in the transcript. Contributed by @b33eep ([#206](https://github.com/NahumLitvin/prismantis/pull/206)).
- Lua code blocks are highlighted. Requested by @emrearmagan ([#213](https://github.com/NahumLitvin/prismantis/issues/213), [#216](https://github.com/NahumLitvin/prismantis/pull/216)).

### Changed

- The Korean section of `/prismantis demo` reads more naturally. Contributed by @gobenpark ([#208](https://github.com/NahumLitvin/prismantis/pull/208)).

### Fixed

- Hebrew numbered items draw ".1" and "(1", number first, where prismantis orders the row itself: terminals without bidi, kitty and Windows Terminal. Terminal.app, GNOME, Konsole and iTerm2 are unchanged. Contributed by @tomerbr1 ([#210](https://github.com/NahumLitvin/prismantis/pull/210)).
- Diagram edges with a Hebrew label keep their lines and arrowhead in place, in box-drawing and ASCII mode alike; before, the arrow could point back at the source. A label like "גרסה+beta" stays whole. Contributed by @tomerbr1 ([#210](https://github.com/NahumLitvin/prismantis/pull/210), [#217](https://github.com/NahumLitvin/prismantis/pull/217)).

## [0.28.0] - 2026-10-17

### Added

- `/prismantis demo` adds a Korean section when `LC_ALL` or `LANG` is Korean: a paragraph, a list, a table, a figure and a flowchart, all in Korean. `/prismantis demo ko` shows it anywhere ([#202](https://github.com/NahumLitvin/prismantis/pull/202)).
- When you say a reply drew wrong, Claude may offer, after asking, to open a minimal repro issue on prismantis. A one-line note rides your first prompt and every tenth after it; `issueHint: false` turns it off ([#203](https://github.com/NahumLitvin/prismantis/pull/203)).

### Fixed

- Figures draw Korean, Japanese and Chinese text. They refused any two-column letter and fell back to source, so labels in those languages never drew; now each takes two columns and frames line up. Emoji are still refused, since terminals disagree on their width. Reported by @gobenpark ([#192](https://github.com/NahumLitvin/prismantis/issues/192), [#201](https://github.com/NahumLitvin/prismantis/pull/201)).

## [0.27.0] - 2026-10-17

### Added

- `/prismantis setup` has a sixth step, Tool output. It draws `full` and `quiet` with the same two calls, a `git status` and a build that fails, so you can see how much of each call shows before picking. Pick with `/prismantis setup output quiet` or `/prismantis setup output 2`. Contributed by @b33eep ([#198](https://github.com/NahumLitvin/prismantis/pull/198)).

## [0.26.0] - 2026-10-17

### Changed

- Hebrew draws right to left in iTerm2 with bidirectional text on. iTerm2 picks each row's direction from its first letter and ignores invisible marks, so a Hebrew row that opens with English now starts with a dim `׀`, and tables, quotes, alerts and banner headings draw their frame with `׀` walls that move with the text. Hebrew rows in mermaid diagrams and figures stay in place, and mixed labels like "האם יש cache?" read right to left. Contributed by @tomerbr1 ([#181](https://github.com/NahumLitvin/prismantis/pull/181)).

### Fixed

- On terminals without bidi (VS Code, Warp, Ghostty, WezTerm), Hebrew labels in mermaid diagrams and figures read right to left. They came out in typing order, so they read backwards ([#194](https://github.com/NahumLitvin/prismantis/pull/194)).
- A done task in Hebrew keeps its dim, struck look in every terminal ([#181](https://github.com/NahumLitvin/prismantis/pull/181)).
- In Windows Terminal, Hebrew code rows keep their order, and text copied from the terminal comes out with plain spaces ([#181](https://github.com/NahumLitvin/prismantis/pull/181)).

## [0.25.2] - 2026-10-17

### Fixed

- A reply holding an 8-bit control character (U+0080 to U+009F, such as the one-byte CSI `\u009b`) now draws with prismantis. Those characters passed the control filter, so Claude Code refused the drawing and showed the reply as plain text; they are now stripped with the other control sequences ([#188](https://github.com/NahumLitvin/prismantis/pull/188)).

## [0.25.1] - 2026-10-16

### Security

- An image source in a reply can no longer point at another machine. `file://` URLs take only an empty host or `localhost`, and paths that start with `//` or `\\` are refused, so on Windows a reply cannot make the mod open an SMB connection, which could leak the login hash. Images load only in kitty and Ghostty, or with `CLAUDE_CODE_FORCE_TERMINAL_IMAGES`, so 0.25.0 was reachable only on Windows with that variable set. Such a source now shows its alt text, and a malformed `%` escape in a `file://` source no longer throws. Reported by @tomerbr1 ([#182](https://github.com/NahumLitvin/prismantis/issues/182), [#185](https://github.com/NahumLitvin/prismantis/pull/185)).

## [0.25.0] - 2026-10-16

### Added

- `/prismantis setup` walks five steps: theme, tables, tasks, your prompts and tool rows. Each step draws every option in its own style. Pick by name or number (`/prismantis setup tables grid` or `/prismantis setup tables 3`), and the pick saves to `/config`, applies right away and shows the next step. Light themes are marked as made for a light terminal ([#178](https://github.com/NahumLitvin/prismantis/pull/178)).
- Mermaid `pie` and `gantt` blocks draw as colored box art instead of source. A pie draws one bar per slice, largest first, with its share, and the value under `showData`. A gantt draws sections and tasks as bars on a shared date or time axis, with `after`, `until`, durations from `ms` to `w` and milestones. `excludes weekends` and `axisFormat` are not handled yet ([#177](https://github.com/NahumLitvin/prismantis/pull/177)).
- In kitty and Ghostty, a markdown image on a line of its own draws as a picture when it is a PNG from a local path, `~/`, `file://` or a `data:` URL, up to 20 rows and 2 MiB. Web images are never downloaded and stay links that show the alt text. Other terminals, tmux and images inside a sentence show the alt text in the link color instead of a stray `!` ([#179](https://github.com/NahumLitvin/prismantis/pull/179)).

### Fixed

- On the desktop app, VS Code and mobile, code blocks keep their indentation and alignment. They draw through the app's own code element, in the app's highlight colors, and folding and the copy button work as before ([#176](https://github.com/NahumLitvin/prismantis/pull/176)).

## [0.24.1] - 2026-10-16

### Fixed

- With `copyButtonStyle: hover`, hovering a block no longer blanks the rest of the row its copy buttons appear on. The buttons cover only their own cells on code blocks, tables, lists, quotes, alerts and mermaid diagrams, a block narrower than its buttons widens to fit them, and right-to-left lists, quotes, alerts and tables show their buttons at the left, where their lines end ([#170](https://github.com/NahumLitvin/prismantis/pull/170)).

## [0.24.0] - 2026-10-15

### Added

- Footnote marks are clickable. Click a mark in a sentence, list item, quote, alert or table cell to see its note in a toast, point at a note to light every mark that cites it, or at a mark to light its note. This works in the desktop app and where the terminal passes the mouse through, as fullscreen mode does, on Claude Code 2.1.295 or later; earlier versions draw the marks as before ([#138](https://github.com/NahumLitvin/prismantis/pull/138)).

### Changed

- Blockquotes and GitHub alerts keep their markdown structure. Paragraphs, lists, code blocks, tables and nested quotes inside a quote draw as they do anywhere else, inside the bar or under the alert title. Code blocks and tables inside a quote keep their own copy buttons, `/prismantis copy code` finds a code block inside a quote, and footnotes inside a quote are numbered with the others ([#155](https://github.com/NahumLitvin/prismantis/pull/155)).

### Fixed

- In fullscreen, a boxed table row with a link no longer draws its borders down through the lines after the table once the table scrolls past the top of the screen ([#155](https://github.com/NahumLitvin/prismantis/pull/155)).

## [0.23.0] - 2026-10-15

### Added

- The `⧉ html` table copy works in a local Windows terminal. It puts the table on the clipboard as HTML and tab-separated text through Windows' built-in PowerShell, so pasting into Slack makes a native table, and Word and web editors keep the header row and column alignment. Over SSH the button stays hidden, as on macOS and Linux ([#144](https://github.com/NahumLitvin/prismantis/pull/144)).

## [0.22.0] - 2026-10-15

### Added

- `diffAdded` and `diffRemoved` theme tokens hold each preset's own green and red for diffs, from its upstream palette: Rosé Pine's foam and love, Nord's nord14 and nord11, Dracula's green and red, Everforest's `#a7c080` and `#e67e80`, GitHub's git added and deleted colors. `diffAddedColor` and `diffRemovedColor` set them like any other token ([#152](https://github.com/NahumLitvin/prismantis/issues/152)).

### Changed

- Diff lines tint from the theme's `diffAdded` and `diffRemoved` instead of its number and flag colors, taking the color's hue at full strength before the 30% black or 20% white mix, so they read bolder (`catppuccin-mocha`'s added lines go from `#324430` to `#064d00`). The `+N −M` counts and the `+` and `−` marks take the same two colors. In `rose-pine-dawn`, `everforest`, `gruvbox-light`, `dracula`, `rose-pine` and `nord`, whose number and flag colors are two pinks, purples or blues, added and removed lines were hard to tell apart (ΔE 2.6 to 11.5); every preset now keeps them at least ΔE 26 apart with code text at 4.5:1 or more, checked by a test ([#152](https://github.com/NahumLitvin/prismantis/issues/152)).

### Fixed

- `codex plugin add prismantis@prismantis` installs the plugin. Codex 0.162 skips a marketplace entry whose source is `github`, the form Claude Code uses, and reported "plugin `prismantis` was not found". The repo now also ships `.agents/plugins/marketplace.json`, which Codex reads first, with the same release pinned as a git `url` source. Claude Code still reads its own marketplace and installs as before.

## [0.21.0] - 2026-10-15

### Added

- Codex: installing prismantis in Codex gives it the same model note as Claude Code, plus what Codex's own renderer cannot draw, so replies come back with tables, fenced commands, mermaid sized for Codex and text figures. `$prismantis` shows the demo, and `$prismantis-themes` installs the 16 themes as Codex syntax themes, which color code, inline code, table headers and mermaid boxes; `/theme` picks one. Prose, headings and copy buttons stay Codex's own. Codex asks you to trust the hook once in `/hooks`. Everything in it is generated from the Claude Code side.

## [0.20.0] - 2026-10-14

### Added

- `diffStyle` picks how Edit, Write and shell edit diffs draw: `card` (the default) frames the lines in a rounded box with tinted lines, `full` drops the box and tints each changed line across the width, `marks` drops the tint and draws the changed lines in the number and flag colors, which reads in 256-color terminals and `mono` too, and `bar` drops the tint and puts a `▌` in the line's color before each changed line. Every style keeps the `+N −M` header, line numbers, folding at 20 lines and one block per changed file. Tool output other than diffs is unchanged ([#132](https://github.com/NahumLitvin/prismantis/issues/132)).
- `copyButtonStyle: hover` shows copy buttons only while the pointer is on their block: a block's buttons float over its top-right corner, or from its left edge on a block narrower than they are, and `⧉ copy reply` over the reply's bottom-right corner, out of the flow, so they reserve no line and nothing moves when they show. `inline`, the default, keeps today's look. ctrl+x tab does not reach a hidden button; `/prismantis copy` still copies without a mouse. The mobile app, which has no pointer, draws them inline.

### Changed

- Diff lines sit on a bolder tint that keeps code text readable: the number or flag color mixed into black on dark themes (30%) or white on light ones (20%), whichever contrasts more with the code text, and less where the text would drop below 4.5:1 (only `solarized-light`, at 17% and 13%). It used to be 20% over the rule color, a gray, which put code text at 3.1:1 in `tokyo-night` and under 4.5:1 in 7 of the 15 color presets; now every one is at 4.5:1 or more ([#132](https://github.com/NahumLitvin/prismantis/issues/132), [#146](https://github.com/NahumLitvin/prismantis/issues/146)).

### Fixed

- Files a shell command changed (`sed -i`, a script) draw as the same diff card as Edit and Write results, in the theme's number and flag colors, instead of Claude Code's own red and green diff. Each changed file gets its own card headed by its path, with `… +K more files` when Claude Code listed more, and each card folds on its own. The command's output still draws above the cards. Dim notes under them say what Claude Code's own diff says: on the first one of a session, that it shows every file that changed while the command ran, by it or anything else; that another command ran in the repository at the same time, when Claude Code saw one; and that a git step in the command (`checkout`, `reset`, `stash`, `pull`, …) can move the working tree. `toolOutput: quiet` keeps these diffs under the command's first lines, where it used to drop them. A failed command, a diff the card cannot read, and `toolRows: false` keep Claude Code's drawing ([#132](https://github.com/NahumLitvin/prismantis/issues/132)).
- The `ruleColor` description in `/config` no longer says it colors heading banners, which take the heading color. It names what the color draws: horizontal rules, diff card borders and chart gridlines ([#132](https://github.com/NahumLitvin/prismantis/issues/132)).

## [0.19.0] - 2026-10-14

### Changed

- Links that open a file in VS Code, `vscode://file/…` and `vscode-insiders://file/…`, are clickable terminal hyperlinks on Claude Code 2.1.294 and later, so a reply can point at `src/app.ts:42` and a click opens that line. Claude Code 2.1.287 throws out the whole reply for such a link and 2.1.294 is the first release known to accept it, so below 2.1.294, when the version cannot be read, and on the desktop app and other remote surfaces, they draw as plain text, as other unclickable links do. Other `vscode://` links, which reach extensions' URI handlers (`vscode://vscode.git/clone?url=…`), always draw as plain text.

### Fixed

- Bar chart heights line up with the y-axis. A bar used to fill the `0` row as well as its own, and charts could settle on one row per tick, so 400 reached the 500 line and 1200 stopped at 1000. Bars are now drawn to the half cell: each one rises from the middle of the axis line, reaches every gridline at or below its value, stops exactly on a gridline it equals, and never passes its value. A terminal draws `─` and `·` through the middle of a cell, so the line under a bar and a tip that ends mid-cell are half blocks (`▀`, `▄`) in the bar's color. `0` sits on the axis line, a line chart at `0` runs along it, every tick gets the same number of rows, and an axis without a set range ends on a whole tick.
- Bar charts with negative values. Every bar used to fill the `0` row, so `2` and `-2` drew to the same height, and an all-negative chart ran its bars up past the top of the chart. The `0` line is now drawn solid like the axis line, and bars grow up or down from its middle and stop exactly where their value is, to the half cell. An all-negative chart hangs its bars from a solid line at the top of the axis.
- Bar values sit at the end of their bar. A value was centered on its tick column, which is right of the middle of an even-width bar, so `1200` hung off its bar's edge. A negative bar's value sat above `0` on the positive side, and the bar at the top of an untitled chart, or any bar in an all-negative chart, lost its value. Values are now centered on their bar, half a cell to the right when they cannot center exactly (`1200` covers a four-wide bar, `800` sits over its last three cells), a negative bar's value sits under it, and a bar that reaches the top of the axis keeps its value on a row above the chart.
- A line over a bar chart passes behind the bars instead of overwriting their tips, so a bar under the line no longer looks shorter than its value.
- Footnote marks in a table's header row draw in the footnote color, as they do in paragraphs and body cells. Before, they took the header color and looked like part of the column name.

## [0.18.4] - 2026-10-14

### Fixed

- Named links like `[docs](https://example.com)` keep the link color but no longer draw their own underline, so the terminal's hyperlink style shows (in Windows Terminal, a dashed underline that turns solid on hover). A terminal that styles hyperlinks only on hover shows colored text until then.
- Bare URLs draw in the link color again, as they did before they became hyperlinks in 0.9.0. Terminals without hyperlinks still show the URL once.
- Plain `http:` links and bare `http://` URLs are clickable terminal hyperlinks on Claude Code 2.1.289 and later, as in Claude Code without prismantis. They drew in the link color but could not be clicked since 0.13.0, because such a link makes Claude Code 2.1.288 and earlier throw out the whole reply; there, and when the version cannot be read, they draw as plain text, as below. The desktop app and other remote surfaces link only `https:` and `http://localhost`, so there they draw as plain text too.
- Links that cannot be clicked no longer look clickable. `mailto:` and other links that do not become hyperlinks draw as plain text, the label then the target in parentheses, as Claude Code draws them: `[mail](mailto:someone@example.com)` draws as `mail (someone@example.com)`, and a label that matches its target draws once. This holds in paragraphs, lists, quotes, headings, table cells, right-to-left text and `$.prismantis.markdown`. Copying keeps the markdown as written.

## [0.18.3] - 2026-10-13

### Changed

- A table cell holding one very long word (a hash, a base64 blob, a minified line) wraps in linear time: a 10,000-character cell redraws in 3 ms instead of 355 ms. Right-to-left lines are laid out once per text and width instead of on every redraw (stream replay bench, 1.2 ms to 0.9 ms per redraw); the first draw of a long Hebrew reply costs about 15% more.
- A streaming reply redraws about 3.7x faster (1.0 ms instead of 3.9 ms per redraw in the stream replay bench), and Hebrew text about 4.8x faster. Diagrams no longer re-measure their art on every redraw, and single characters skip the grapheme segmenter. Nothing looks different.
- A reply with diagrams redraws faster again while it streams: their art width is measured once instead of on every redraw, up to three times per diagram that does not fit (stream replay bench, 3.2 ms to 1.2 ms per redraw).

### Fixed

- `/prismantis theme random` no longer turns off right-to-left reordering, the HTML table copy and path shortening for the rest of the session. It changes only the colors.
- Switching theme while a formula is still being typeset no longer stores the old color as the new theme's image; the formula is typeset again in the new color.
- In kitty, a link whose URL holds Hebrew keeps its URL as written instead of reversing it.
- A TeX command or a shell program named like a built-in JavaScript property (`\toString`, `\constructor`, a `toString` command) no longer draws `function toString() { [native code] }` or breaks quiet tool rows.
- `awk '@include "inplace"'`, `awk -E`, `awk --exec` and `awk -l` can edit files, so `toolOutput: quiet` no longer hides their output as a read.
- `http://localhost:5173?debug=1` and `http://localhost#/home` are clickable again.
- A footnote definition quoted inside a code block no longer becomes a real footnote.
- Two long code blocks that differ only in where their lines break fold and unfold on their own.
- An expanded shell command whose result is an error message shows that message instead of "(No output)".
- Code-shaped prose draws as written. `## Using C#` keeps its `#`, a link with parentheses such as `wiki/Foo_(bar)` keeps its whole URL, bare or named, and a file link written as ``[`render.tsx`](…)`` loses its backticks. `f(*args, **kwargs)` and `f(_a, _)` no longer turn italic or bold, and `**bold *italic* inside**` stays bold. The demo shows these cases.
- A named link in a right-to-left line stays clickable and keeps its target. Before, reordering a Hebrew line turned the link's target into its own reversed text.
- `http://localhost@evil.example/` and `http://localhost.evil.example/` no longer pass as localhost links. Only `http://localhost`, with an optional port, becomes clickable over plain `http`.
- `awk -i inplace` edits a file, so `toolOutput: quiet` no longer hides its output as a read.
- Copying a table as art no longer fails when a column is narrower than a wide character such as `中`.
- After `/prismantis theme random`, new LaTeX formulas draw in the new theme's color instead of the old one.
- Text-style symbols such as `↔`, `™`, `©`, `▶` and `⚠` count as one column, as terminals draw them, so a diagram box around them closes. Emoji drawn as emoji (`✅`, `⚠️`), flags, keycaps like `1️⃣` and rare CJK characters such as `𠀀` count as two.

## [0.18.2] - 2026-10-13

### Fixed

- LaTeX math draws as images wherever `CLAUDE_CODE_FORCE_TERMINAL_IMAGES` is set, the variable that makes Claude Code draw images, also inside tmux, as Claude Code does. Before, prismantis found the terminal only by `TERM_PROGRAM`, `TERM` and `KITTY_WINDOW_ID`, so a background session, whose process carries none of them, drew every formula as text even when viewed in kitty or Ghostty.

## [0.18.1] - 2026-10-13

### Security

- Releases are immutable from 0.18.1 on: a release tag stays on its commit and cannot be moved, deleted or reused, and `gh release verify v0.18.1 -R NahumLitvin/prismantis` checks GitHub's signed attestation for it. Earlier releases stay as they were ([#101](https://github.com/NahumLitvin/prismantis/issues/101)).

## [0.18.0] - 2026-10-13

### Added

- Figures: code blocks tagged `figure` draw line by line as written, colored by role markup such as `{warn:timeout}`, for what reads better as a picture than as a diagram (a timeout racing a retry, a screen layout, before and after). Roles take existing theme colors, so themes and color overrides apply: `accent` the diagram color, `dim` the comment color, `strong` the strong color, and `warn`, `ok` and `note` the theme's reddest, greenest and most amber accent color, each a different one, so their meaning holds in every preset; `warn` draws bold in a theme without colors (`mono`). A figure stays a code block while it streams, when it has more than 80 lines, when a line is wider than the window or than 100 columns, or when a glyph may draw as an emoji or takes two columns, a control character, direction mark or other character that draws no column is in it, or role markup is wrong; a closed figure that stays code says why in one dim line above it, as diagrams do. Frames are not checked: a box that does not close or a side, corner or divider out of its column draws as written. Figures draw with `mermaid` off too, with `⧉ source` still copying the block as written.
- The model-only note behind `diagramHints` gains a short part on figures: when position carries meaning (durations racing on a time axis, a screen layout, phases, before and after) prefer a figure over mermaid, and the prose does not retell it; when you ask to explain, compare or plan something and pictures would make it easier to grasp, build the reply around them, with the core on the first screen as a picture or a sentence; then the role markup, at most 74 columns, one-column glyphs, and edge ticks `▏` for time axes so `█` bars line up. The main part now also skips a diagram that repeats what a figure shows, and skips diagrams and pictures in short or simple answers.

### Changed

- With `diagramHints` on (the default), the model-only note is now about 630 tokens per prompt you type or another plugin sends: about 275 for the main part and about 360 for the new figure part, plus about 80 for the LaTeX part while it runs. All three are counted with Claude's tokenizer; 0.16.0 documented 190 and 60 from a rougher count. Turn `diagramHints` off to drop the whole note.
- The `diagramHints` note also goes with prompts another plugin sends (`$.prompt.submit`, framed or `asUser`), so replies in a session a plugin drives get the same tables, diagrams and figures as typed prompts. Notifications, scheduled tasks and the prompt a headless `claude -p` run starts with still get none; a plugin's prompt inside such a run gets it. A plugin whose prompts must not carry the note works with `diagramHints` off.

### Fixed

- Tables whose delimiter row uses one dash per cell (`|-|-|`), valid GFM, now draw as tables. Before, they drew as one line of text.
- Flowchart edges written without spaces around the arrow, such as `A-->B`, `A-.->B` or `A-->|yes|B`, draw as edges. Before, the first node took in the arrow's dashes and the diagram drew one box labeled `A--` and no arrows. Node names with a hyphen, such as `my-node`, still draw whole.

## [0.17.1] - 2026-10-12

### Security

- Installs and updates come from the release they name, not whatever is on `main`: the marketplace entry pins each release to its tag and commit. A merged change reaches nobody until a release is cut and pinned.

### Fixed

- A reply holding a terminal control character, such as a stray escape sequence, draws with prismantis again instead of falling back to Claude Code's own text. Control characters are dropped from what is drawn and never reach the terminal.

## [0.17.0] - 2026-10-12

### Changed

- Display math that cannot draw as an image (Warp, iTerm2, any terminal without kitty graphics, latex off, or a formula the renderer rejects) now reads as Unicode instead of TeX source: `\frac{T}{R}\left(1 + \ln\frac{R}{T}\right)` draws as `(T/R)·(1 + ln(R/T))`, with sub- and superscripts, Greek, `\mathbb`/`\mathcal` letters and common operators. A formula with a command it does not know keeps its TeX block. Inline math uses the same conversion.

## [0.16.0] - 2026-10-11

### Added

- `clock` shows when you sent each prompt and when each turn finished: the time goes before your prompt and after the duration on the turn's last line (`✻ Baked for 1m 55s · 14:32`). `24h` or `12h`; a time from another day gets its date. With `promptStyle: off` the time goes in front of Claude Code's own prompt row. A row takes only a time recorded before it was first drawn, so prompts and turns from before a resume get no time, and an old row that redraws never takes a new one. Off by default. New option `clock`.

### Fixed

- Inline HTML tags in mermaid labels draw as styles, not as literal tags: `<i>`/`<em>` italic, `<b>`/`<strong>` bold, `<u>` underline, `<s>`/`<del>` struck. Other inline tags such as `<code>` and `<span>` are dropped and their text kept.

## [0.15.1] - 2026-10-11

### Fixed

- A fenced code block indented under a list item draws as a code block inside that item, with its own copy button, highlighting and fold, and the text after it stays in the item. Before, the fences showed as text in the item, and a blank line inside the block ended the list and turned the rest of the reply into code. `/prismantis copy code` finds these blocks too ([#87](https://github.com/NahumLitvin/prismantis/issues/87)).
- The note above a mermaid block that stays source (`diagram is 244 cols, terminal is 96`) drew in near-white body color; it now uses the same gray as the `── mermaid` label under it.
- A tool row whose path is the project root prints `.` also when a Windows drive root differs in letter case or separators (`e:\projects\example` against `E:\projects\example`); POSIX paths still compare exactly.
- The benchmark baseline in `docs/bench-baseline.json` is refreshed, so `bench:check` no longer flags every stage on current hardware.

## [0.15.0] - 2026-10-10

### Added

- Code blocks of 10 lines or more get dim line numbers, and blocks over 30 lines fold to their first 20 with a `+M more lines` button that opens the rest and a `show less` button that folds it back. `⧉ copy` still copies the whole block. The last 500 opened blocks are remembered ([#16](https://github.com/NahumLitvin/prismantis/issues/16)).
- Footnotes draw as superscript marks numbered by first reference, with the notes collected under a dim rule at the end of the reply. A reference without a definition stays as written ([#18](https://github.com/NahumLitvin/prismantis/issues/18)).
- A mermaid block that stays source says why in one dim line above it: `diagram is 188 cols, terminal is 120` when the art is wider than the terminal, `diagram failed to render` when a supported diagram type throws, and `pie diagrams draw as source for now` for types the renderer has no drawing for (pie, gantt, mindmap, timeline, journey, gitGraph). A block still streaming shows no note. Bar and line chart heights are now tested against their values ([#33](https://github.com/NahumLitvin/prismantis/issues/33), [#63](https://github.com/NahumLitvin/prismantis/issues/63)).
- `theme: random` picks one of the dark color presets each time the mod loads (session start or reload) and keeps it until the next load; with random set, each `/prismantis random` re-rolls and redraws right away. `/prismantis theme` shows the pick and the command to keep it, and a bare `/prismantis <theme>` switches like `/prismantis theme <theme>` ([#21](https://github.com/NahumLitvin/prismantis/issues/21)).
- Edit and Write results draw as a diff card: a rounded box headed `+N −M`, added and removed lines on a faint background tint blended from the theme's number and flag colors, line numbers and context dimmed, a zero count dimmed, long lines wrapped right of the line numbers. Diffs over 20 lines fold behind a `+K more lines` button like code blocks, and an opened card stops at 400 lines. A new file shows as all additions. Results it cannot read go to Claude Code's own drawing, and `toolRows: false` turns it off with the other tool rows ([#15](https://github.com/NahumLitvin/prismantis/issues/15)).

### Fixed

- Tool rows on Windows show paths relative to the project (`Wrote notes\scratch.md`) instead of the full `E:\…` path. The project root and the tool's path both come backslashed there, and the match looked for a `/`; both sides are now compared with forward slashes, case-insensitively under a drive letter, and `~` falls back to `USERPROFILE` when `HOME` is unset ([#83](https://github.com/NahumLitvin/prismantis/issues/83)).

## [0.14.0] - 2026-10-09

### Added

- `toolOutput: quiet` shows what Claude did, not what it read. Reads, searches, listings, web fetches and shell commands made only of read-only programs draw their row and nothing under it, and the row says it in plain words (`Read src/report.py lines 1–10`, `Searched src/ for "TODO"`); a shell call without such a form shows its description and the programs it ran. Other shell commands draw their first lines and a count, without the approval line, also inside a collapsed group. Edits keep their diff. A failed call shows the last real line of its error, a refused call (permission rule, auto mode classifier) its full reason. The ids of read-only calls are kept to the last 2000, so a long session does not grow them ([#53](https://github.com/NahumLitvin/prismantis/issues/53)).

### Fixed

- Tool row paths stay relative to the project after `/cd` or a worktree move. They followed the directory the session started in, so paths in a moved session fell back to `~/…`.

## [0.13.1] - 2026-10-09

### Fixed

- Inline `$…$` math draws as italic text without its dollar signs, so `($\rho = 4.3 / 5$)` reads as ρ = 4.3 / 5. Common TeX commands become symbols. Prices like `$5 and $10` and shell variables like `$HOME` stay as written.
- Chart y-axis ticks sit the same number of rows apart. A 0 to 2500 axis used to step 2, 3, 2, 3, 2 rows between its labels, because the chart height ignored how many ticks it needed; it now takes the nearest height that divides evenly.

## [0.13.0] - 2026-10-09

### Added

- Tables offer `⧉ md`, `⧉ art` and `⧉ html` copy actions. `⧉ html` copies the table as HTML, with headers, column alignment and inline formatting, together with tab-separated plain text, and verifies both before reporting success. `⧉ html` shows in a local macOS terminal or a Linux graphical session, where it needs CopyQ running; over SSH, on desktop and on other systems tables offer `⧉ md` and `⧉ art`. Without CopyQ, or when the clipboard helper fails, the action copies the plain text alone.
- LaTeX math: `$$…$$` and ` ```math ` formulas draw as typeset images in kitty and Ghostty through [RaTeX](https://github.com/erweixin/RaTeX)'s renderer, sized to the reply text and padded to whole rows, with a copy button for the LaTeX. Off by default: the `latex` option turns it on, and `ratex-render` must be on your `PATH`. Without the renderer or in other terminals they stay text in a `math` code block. New option `latex` ([#43](https://github.com/NahumLitvin/prismantis/issues/43)).

### Fixed

- Slash command output that carries terminal colors, like `/context`, is left to Claude Code's own drawing. It used to be refused for its escape codes, with a dim `refused` line in the transcript.
- A flowchart whose long edge label made it too wide for the terminal draws with that label cut short, where it used to fall back to its mermaid source. `⧉ source` still copies the full text.
- Tool rows show file paths relative to the project, and under the home directory as `~/…`, like Claude Code's own rows, instead of the full absolute path.
- Mermaid boxes stay closed around Korean, Chinese and Japanese labels. beautiful-mermaid counts each character as one column, so a wide character pushed the right border inward by one column per character. Wide characters are now measured as two columns before layout and drawn in their real width, in flowcharts, sequence diagrams and chart axes alike ([#56](https://github.com/NahumLitvin/prismantis/pull/56)).
- Only `https` and `http://localhost` links become clickable terminal hyperlinks, which every supported Claude Code accepts. On 2.1.287 a `mailto:` or plain `http:` link made Claude Code throw out the whole reply and draw its own. Other links, `javascript:` and `file:` included, draw as link text.
- Earlier replies stay parsed while a long reply streams in, and code and diagrams are not highlighted again on desktop, in fullscreen Apple Terminal or when another mod draws markdown through `$.prismantis.markdown`.
- The terminal is detected once per session instead of on every prompt, and the list of expanded tool calls no longer grows for the whole session.
- A left-to-right flowchart too wide for the terminal draws top to bottom, where it used to fall back to its mermaid source. A five-node pipeline with two-line labels went from 155 columns to 77.

## [0.12.0] - 2026-10-07

### Fixed

- A short table column next to a very wide one no longer breaks inside its words (`10` drawn as `1`/`0`). Columns that fit their share keep their full width, and only the wide ones split the rest ([#41](https://github.com/NahumLitvin/prismantis/pull/41)).
- Boxed tables keep their borders on every line of a row whose cells wrap. The `│` bars used to stop after the first line, leaving the rest of the row open. Rows with a link keep their link whole and get borders that follow the row's height, in terminals with or without clickable links ([#48](https://github.com/NahumLitvin/prismantis/pull/48), thanks @vrevolverrr and @b33eep).
- Double underscores inside a word stay as written, as CommonMark has it: `mcp__serena__activate_project` no longer draws as `mcp` **serena** `activate_project`. `__bold__` on its own still draws bold ([#51](https://github.com/NahumLitvin/prismantis/pull/51), thanks @vrevolverrr).
- A table column keeps at least the width of its longest word when the longest words of all columns fit, so a file path or URL in a narrow table is no longer cut in the middle. The other columns, even ones that would otherwise keep their full width, wrap to make room ([#49](https://github.com/NahumLitvin/prismantis/pull/49), thanks @b33eep).
- Hebrew and Arabic read right to left in Apple Terminal's fullscreen layout, tables included. Apple Terminal runs its own left-to-right bidi over every fullscreen line, so prismantis now sends each line already reordered for that pass. A number touching Latin text (`250ms`) and ordered-list numbers can still land on the wrong side ([#42](https://github.com/NahumLitvin/prismantis/pull/42)).
- Tables with many rows draw about twice as fast as in 0.11.0, because plain ASCII text is measured by its length.

## [0.11.0] - 2026-10-06

### Added

- Other mods can draw markdown the way prismantis draws replies: `$.prismantis.markdown({ surface, text, columns })` answers the drawn tree, without copy buttons, for their own panes and bands. The types ship as a contract in `types/index.d.ts` ([#38](https://github.com/NahumLitvin/prismantis/pull/38), thanks @Malorn44).

## [0.10.0] - 2026-10-06

### Added

- Your own prompts draw in the theme: a rounded bubble by default, or an accent bar or a bold chevron with the new `promptStyle` option (`off` keeps Claude Code's look). Task notifications and teammate messages are left alone ([#14](https://github.com/NahumLitvin/prismantis/issues/14)).
- `toolStyle` keeps tool rows apart from Claude's sentences: `chat` (the default) puts them dimmed on the right, `tree-dim` tucks them under with `⎿`, `tree-bold` adds bold one-line sentences, `classic` keeps the old look.

## [0.9.0] - 2026-10-06

### Added

- Links and bare URLs are clickable: they draw as terminal hyperlinks (OSC 8) and as anchors on desktop. Terminals without hyperlinks show the URL after the text, as before ([#9](https://github.com/NahumLitvin/prismantis/issues/9)).
- `/prismantis copy` copies the last reply and `/prismantis copy code` its last code block, a keyboard path that does not need a click ([#28](https://github.com/NahumLitvin/prismantis/issues/28)).

### Fixed

- The README no longer says `ctrl+x` then `tab` focuses the copy buttons. Since Claude Code 2.1.291 that chord focuses the area above the prompt.

## [0.8.0] - 2026-10-05

### Added

- Replies end with a `⧉ copy reply` button that copies the reply as Claude wrote it. One-line English narration gets none, so the button sits where there is something worth copying. Selecting Hebrew or Arabic on screen copies it in drawn order, reversed; this copies it in reading order.

### Changed

- `/prismantis` and `/prismantis demo` show task lists.
- Tables draw boxed by default: every cell in a box, with a double line under the header. `tableStyle` adds `box` as the new default; `rules`, `grid` and `minimal` stay for a lighter look.
- Tables get a second button, `⧉ art`, that copies a plain boxed table for Slack and chat, inside a ``` code block and wrapped to 100 columns so wide tables keep their shape. `⧉ copy` still gives the markdown.

## [0.7.1] - 2026-10-05

### Fixed

- On Windows the reply marker and the filled arrowheads in sequence and class diagrams drew as color emoji. The marker is now `●`, the same dot Claude Code uses off macOS, and the arrowheads are `►` and `◄`. A test fails if a drawn reply ever adds an emoji-capable character again ([#6](https://github.com/NahumLitvin/prismantis/issues/6)).

## [0.7.0] - 2026-10-05

### Added

- Task lists: `- [ ]` and `- [x]` draw as `[ ]` and `[✓]`, with done items dimmed and struck through. The new `taskStyle` option picks `checks` (the default), `ticks`, `box` or `progress`, which adds a done-count bar above each list. The copy button still copies the markdown as written ([#10](https://github.com/NahumLitvin/prismantis/issues/10)).

## [0.6.1] - 2026-10-05

### Changed

- The model-only note asks Claude to put commands and snippets you may copy in fenced code blocks, which get a copy button, instead of inline code, which does not. The note is now about 190 tokens per prompt.

## [0.6.0] - 2026-10-04

### Added

- The `rtl` option names your terminal (`warp`, `kitty`, `apple-terminal`, `iterm`, `ghostty`, `wezterm`, `vscode`, `alacritty`, `windows-terminal`, `gnome`, `konsole`), and `auto` (the default) detects it. Every terminal gets the right-to-left layout; only the way the letters are sent differs.
- `/prismantis demo-rtl` shows a Hebrew showcase with every element, drawn for the terminal it runs in.

### Fixed

- Hebrew and Arabic read backwards in terminals that do their own bidi. 0.5.0 reordered the letters everywhere, which is right only where the terminal has no bidi (Warp, Ghostty, WezTerm, VS Code, Alacritty, Windows Terminal). Kitty reverses each word itself, so it now gets the words in visual order with each word as written. Apple Terminal, iTerm2, GNOME Terminal and Konsole do whole-line bidi, so they get the letters as written. A terminal prismantis does not recognise is left alone.
- `/prismantis` output now spans the full width, so right-to-left blocks there sit on the right like they do in replies.
- Terminal detection runs again on every prompt, so a plugin reload no longer drops it.

### Changed

- The demo reply and tests use neutral region names (`us-east`, `eu-west`).

## [0.5.0] - 2026-10-04

### Added

- Hebrew and Arabic read in the right order in terminals without bidi support (Warp and most others). Paragraphs, headings, list items, quotes, alerts and table cells that are mostly right-to-left are reversed run by run, right aligned, and get their bullet, number or quote bar on the right. Bold, italic, inline code, links, numbers and paths keep their style, and inline code and paths stay left to right as one piece.
- The base direction is the dominant language by word count, so an English sentence with a few Hebrew words stays on the left and only those words flip.
- A table that is mostly right-to-left is mirrored and right aligned: its first column sits on the right. An English table with a Hebrew cell or two stays as it was.
- Right-to-left paragraphs, list items, quotes and alerts wrap at the terminal width in reading order before they are reordered, so a long line no longer reads wrong after the terminal wraps it.
- In code blocks only the text after a `#` or `//` comment marker is reordered. The code itself, and so a copy, is unchanged.
- The demo reply has a Hebrew section, covered by the render snapshots.

### Known issues

- A long heading or table cell that the terminal wraps still reads wrong, and so does a single word wider than the terminal.
- The terminal font must contain Hebrew or Arabic glyphs (Warp's default JetBrains Mono does not; DejaVu Sans Mono does).

## [0.4.1] - 2026-10-04

### Added

- Bash and PowerShell calls in the expanded transcript (`ctrl+o`) show the command with the same shell colors as code blocks, and the output below it in a rounded box. Output is capped at 120 lines (`… +N lines`), empty output reads `(No output)`, and stderr uses the error color. Other tools still use Claude Code's own rows when expanded.

## [0.4.0] - 2026-10-04

### Added

- `/prismantis` is now a one-screen help: commands, all 16 themes, a tip, a flowchart and a bar chart. `/prismantis demo` shows the full showcase with every heading level, all five alerts, code, and flowchart, sequence and bar diagrams.
- Regression tests: render snapshots of the demo reply in three themes, parse and draw time budgets, linear-scaling checks, and half-streamed input (open fence, cut table, unclosed alert) that must still draw.
- `npm --prefix scripts run bench:check` compares timings and render-tree node counts to a committed baseline, and CI fails if node counts grow more than 10%.

### Changed

- `/prismantis` with no arguments prints the help instead of the bare theme list.

### Known issues

- Claude Code refuses any render tree over 20000 nodes and draws its own plain text. A highlighted code block costs about 39 nodes per line, so a block past roughly 500 lines loses prismantis styling. Tables hold to about 1000 rows.

## [0.3.8] - 2026-10-02

### Changed

- An alert's copy button sits beside its box instead of taking a row above it.
- The demo reply shows the boxed H1, an H2 rule and a tip alert, and the README screenshot shows 0.3.8.

### Fixed

- Bar and line charts widen to fit their category labels, so `Human`, `Pigeon` and `Shrimp` no longer run together.

## [0.3.7] - 2026-10-02

### Added

- GitHub alerts (`> [!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`) draw as colored boxes with a title, and the model note mentions them.
- Single-series bar charts print each value above its bar, color the tallest bar and mute the rest.

### Changed

- Headings default to `banner`: H1 sits in a heavy box, H2 gets a heavy rule in the heading color, H3 keeps the heading color and H4 and below drop to bold text. Set `headingStyle` to `bold` for the old look.
- Warm redraws of a reply with diagrams are about 2.5x faster (0.28ms to 0.11ms median for the demo on an M4 Pro): diagram colors are cached per theme. Reproduce with `npm --prefix scripts run bench`.

### Fixed

- Diagram lines no longer show through spaces in edge labels. The fix is applied at build time from the upstream PR (beautiful-mermaid#157) until it is merged.
- A mermaid block that opens with a `%%` comment line (as in `%% weekly deploys` before `xychart-beta`) now draws instead of staying as code.
- Quoted chart labels (`x-axis ["<5s", ">10s"]`) no longer keep their quotes.
- The model-only note now tells Claude prismantis is not a tool to call, so "show it with prismantis" gets markdown instead of a search for a CLI. The note grew to about 150 tokens per prompt.

## [0.3.6] - 2026-10-02

### Added

- `/prismantis theme <name>` switches the theme on the spot; `/prismantis` lists all 15.

## [0.3.5] - 2026-10-02

### Fixed

- Copying a quote gives its text without the `> ` markers, so a drafted message pastes straight into chat.
- The README says how to reach copy buttons from the keyboard, since copy-on-select terminals like Warp can turn a click into a text selection.

## [0.3.4] - 2026-10-02

### Added

- A contrast test keeps every theme readable on its own background, with floors every official palette passes as designed.

### Known issues

- A diagram line can show through the spaces of an edge label. Reported upstream as beautiful-mermaid#154 with a fix offered.

## [0.3.3] - 2026-10-02

### Fixed

- Diagram hints now reach the model. Claude Code's built-in `sec-default` policy skips installed plugins' system-prompt hooks, so the 0.3.2 hint never arrived. The note now rides along with each prompt you type as model-only context, about 100 tokens per prompt.
- Stadium, cylinder and arrow-joined diagram boxes get their own colors. Subgraph containers stay in the plain diagram color.
- Edge labels written with a space before them (`A --> |label| B`) no longer make the diagram drop the target node.

## [0.3.2] - 2026-10-02

### Added

- Collapsed tool groups draw one summary line, such as `Ran 3 commands, read 2 files`, with a status dot, a failure count and the last target.
- The turn footer keeps Claude Code's word and colors the duration: `✻ Baked for 6m 20s`.
- Slash-command output renders as markdown, copy buttons included. Errors keep Claude Code's own line.
- `diagramHints` (on by default) adds one short system-prompt section so Claude uses diagrams and charts when they help.

### Fixed

- Expanded tool groups show their inline output again: their rows draw with Claude Code's own look.
- CJK and emoji count as two columns in tables, heading rules and diagram fit checks.
- A continuation line joins the list item it is indented under, not the last nested child.
- Inline code spans can contain backticks when the delimiter is longer, as in ``a `b` c``.

## [0.3.1] - 2026-10-02

### Fixed

- Code blocks lost their frame, so selecting code with the mouse no longer picks up border characters, the label or the button.

## [0.3.0] - 2026-10-02

### Renamed

- The project is now prismantis (prism + mantis). The repo moved to NahumLitvin/prismantis; GitHub redirects the old URL. Reinstall with `/plugin install prismantis@prismantis`.

### Added

- 15 themes from MIT-licensed palettes: Catppuccin Mocha and Latte, Dracula, Nord, Tokyo Night, Gruvbox dark and light, Rosé Pine and Dawn, Everforest, GitHub dark and light, One Dark, Solarized dark and light.
- Compact tool rows: `Ran <command>` with shell colors, `Read`/`Edited <path>`, status dots. Toggle with `toolRows`.
- Colorful diagrams: each mermaid box, participant and bar gets its own theme color. Bar and line charts (`xychart-beta`) and sequence diagrams draw too.
- Back-to-back tables and diagrams share a row and wrap, so wide terminals fill up.
- Charts size themselves to the terminal width.
- Copy buttons on code blocks, tables, diagrams, lists and quotes. Toggle with `copyButtons`.
- Diagrams get two copy buttons, source and drawn art. Code blocks get a language header.
- Syntax highlighting in 24 languages through a bundled Prism 1.30 (MIT).

### Changed

- `midnight`, `daylight` and `solarized` are now `catppuccin-mocha`, `catppuccin-latte` and `solarized-dark`, named after their sources.
- `customTheme` is gone. Every one of the 20 color tokens has its own `<token>Color` option instead.

### Fixed

- Copy buttons copy the exact markdown of tables, lists and quotes.
- Fences of four or more backticks keep nested ``` examples inside.
- Tables never draw wider than the terminal, and link columns are sized for the URL they show.
- An escaped trailing pipe stays in its table cell.
- Replies and code are parsed and highlighted once, not on every redraw.

### Removed

- Mermaid image mode and its mermaid-cli dependency. Diagrams draw as box art only, so prismantis runs no external programs and writes no files.

## [0.2.0] - 2026-10-02

### Added

- Mermaid diagrams as colored box art, sized to the terminal, with an ASCII-only option.
- Mermaid image mode: real PNGs from mermaid-cli in terminals with the kitty graphics protocol, box art as the fallback.
- `diagram` and `diagramText` color tokens.

## [0.1.0] - 2026-10-02

### Added

- Themed rendering of assistant replies: headings, paragraphs, lists, quotes, rules, code blocks and tables.
- Tables with colored headers, aligned columns and rules, sized to the terminal width.
- Highlighting for numbers, versions, IDs, file paths, links and inline code.
- Shell code blocks color the command, flags, strings and comments.
- Themes `midnight`, `daylight`, `solarized` and `mono`, plus per-token color overrides and a JSON custom theme.
