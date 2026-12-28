# Appearance

[← README](../README.md)

## Themes

![The same reply in all 19 color themes, thirteen dark and six light: a tip box, a task list, a flowchart and a bar chart](themes.png)

![Random theme: plain Claude Code on the left, prismantis with theme random on the right](compare/random-theme.png)

Dark: `catppuccin-mocha` (default), `dracula`, `nord`, `tokyo-night`, `gruvbox-dark`, `rose-pine`, `everforest`, `github-dark`, `one-dark`, `solarized-dark`, `neon`, `kanagawa-wave`, `morning-haze`.

Light: `catppuccin-latte`, `gruvbox-light`, `rose-pine-dawn`, `github-light`, `solarized-light`, `bailu-light`.

`mono` drops the palette for bold and dim; alerts keep their colors. Switch with `/prismantis theme nord`, or run `/prismantis` for the help screen with every theme. Every palette is MIT licensed and credited in [THIRD_PARTY_NOTICES.md](../plugin/THIRD_PARTY_NOTICES.md).

### Follow light and dark

Set `themeLight` in `/config` to draw a second theme while macOS is in light mode. `theme` is then the one for dark mode:

```json
{ "theme": "catppuccin-mocha", "themeLight": "catppuccin-latte" }
```

A running session switches by itself, replies already on screen included, usually within 10 seconds: that is how long macOS can take to save the setting to its preferences file. Claude Code watches that file and tells prismantis when it changes, so nothing runs in between. Turned on in the middle of a session, it follows when you send a prompt, and by itself from the next session on. On a computer with managed settings, or with a Team or Enterprise account, Claude Code does not pass file changes to installed plugins, so there it follows when you send a prompt. `/prismantis theme` shows both themes and the one drawing now, and `/prismantis theme <name>` sets the one for dark mode. Your `*Color` overrides apply to both.

It follows the system setting, on macOS only. A terminal with a light or dark setting of its own can differ from it, and on Linux and Windows, or when the file can't be read, `theme` draws. It's off by default, and nothing is read while it is off.

### Full app themes for Claude Code desktop

In the Claude Code desktop app, prismantis can paint the whole Code tab in the theme, not only the replies: background, panels, text, borders, accent, and the success, warning and danger colors. A light theme switches the app to light mode, a dark one to dark mode. It's off until you turn it on:

1. Update Claude Code to **2.1.324** or later (in the desktop app, the version the Code tab runs).
2. Run `/prismantis setup desktop match`, or set `desktopColors` to `match` in `/config`.
3. Start a new session in the Code tab, or `/reload`. From then on `/prismantis theme <name>` repaints the app as well.

To go back, run `/prismantis setup desktop off` (or set it to `off` in `/config`): prismantis clears its colors once and the app's own look returns. The colors come from each palette through prismantis's own mapper, which holds text to a contrast floor so the app doesn't refuse the theme. Your `*Color` overrides carry over, like `accentColor`.

There's one desktop theme per session, so with `match` on, prismantis and another mod that sets desktop colors or a backdrop replace each other; use one at a time. The terminal, VS Code and older Claude Code versions keep their own colors, and prismantis skips the call there without a message.

### A backdrop for the desktop app

`backdrop` draws something behind the conversation in the Claude Code desktop and mobile apps, in the colors of your theme. It's off until you pick one, with `/prismantis setup backdrop glow` or in `/config`, and needs Claude Code **2.1.325** or later.

| `backdrop` | What it draws | |
|---|---|---|
| `off` (default) | nothing, the app's own background | |
| `still` | a gradient in the theme's colors | ![A reply over the still backdrop in the Claude Code desktop app](desktop/backdrop-still.png) |
| `grid` | a faint grid that moves slowly, over a low light | ![A reply over the grid backdrop in the Claude Code desktop app](desktop/backdrop-grid.png) |
| `glow` | two soft lights that drift | ![A reply over the glow backdrop in the Claude Code desktop app](desktop/backdrop-glow.png) |

It works with `desktopColors` on or off. With `match`, the text colors move just enough to keep their contrast over the backdrop. With `off`, the app keeps its own text colors and only its light or dark mode follows the theme. `grid` and `glow` stop moving when your system asks for reduced motion, and a tinted layer over them keeps text readable. A reply drawn as a card covers the backdrop, so it shows around the card. `/prismantis setup backdrop off` takes it away.

## Your prompts

![Your prompts: plain Claude Code on the left, prismantis on the right](compare/prompts.png)

What you type, at the prompt or through Remote Control, draws in the theme's colors. `promptStyle` picks the look, and `off` keeps Claude Code's own. `bubble` draws it on the right like a chat app, as wide as its longest line and at most three quarters of the window, under `You ⬤`, in a rounded frame of the theme's green on a deep green fill, a pale one in a light theme, and Claude's replies in a bubble of their own. `framed` draws it the same way with no fill. The other styles keep Claude's replies as they were. `promptFillColor` and `replyFillColor` change the two fills, and `replyBorderColor` the frame of Claude's. Task notifications and teammate messages are left alone.

| `bubble` (default) | `framed` | `wide` | `bar` | `chevron` |
|---|---|---|---|---|
| ![your prompt on the right under You in a green bubble, Claude's reply on the left under Claude in an orange one](prompts/bubble.png) | ![a prompt on the right under You in a green frame with no fill](prompts/framed.png) | ![a prompt in a rounded box across the full width](prompts/wide.png) | ![a prompt with an accent bar](prompts/bar.png) | ![a prompt with a bold chevron](prompts/chevron.png) |

`promptAlign` picks the side of a `bubble` or `framed` prompt: `right`, the default, as above, or `left`, under `⬤ You`, still as wide as its longest line and on the same side as Claude's replies. The other styles ignore it.

| `left` with `bubble` | `left` with `framed` |
|---|---|
| ![your prompt on the left under You in a green bubble, above Claude's reply](prompts/left-bubble.png) | ![a prompt on the left under You in a green frame with no fill, above Claude's reply](prompts/left-framed.png) |

`promptWidth: full` draws a `bubble` or `framed` prompt across the whole width, with the same fill, frame color and label, so each prompt marks where a turn starts when you scroll back. `fit`, the default, keeps it as wide as its longest line.

| `full` with `bubble` | `full` with `framed` |
|---|---|
| ![your prompt in a green bubble across the whole width under You on the right, above Claude's reply](prompts/full-bubble.png) | ![a prompt in a green frame with no fill across the whole width under You on the right, above Claude's reply](prompts/full-framed.png) |

`promptTextAlign: right` lines up each line of a `bubble` or `framed` prompt on its right edge, so a short line under a long one sits against the side the prompt is on. It shows most when `promptBorderColor` matches the background and the frame disappears: with `left`, the default, a short line then seems to float in the middle of the screen. A line too long for the bubble wraps from the left as before. Right-to-left prompts always line up on the right, and the other styles ignore it.

| `right` with `bubble` | `right` with `framed` |
|---|---|
| ![a three-line prompt in a green bubble, each line ending at its right edge](prompts/text-right-bubble.png) | ![a three-line prompt in a green frame with no fill, each line ending at its right edge](prompts/text-right-framed.png) |

`clock` adds the time: each prompt shows when you sent it, and the line that closes each turn when it finished (`✻ Baked for 1m 55s · 14:32`). It reads `24h` or `12h`, and a time from another day gets its date. With `promptStyle: off` the time goes in front of Claude Code's own prompt row. Off by default.

| `clock` | on a prompt | and on a turn's last line |
|---|---|---|
| `24h` | ![a prompt bubble that starts with the time it was sent](clock/prompt.png) | ![a turn line that ends with the time it finished](clock/turn.png) |
| `12h` | ![a prompt bubble that starts with 5:45 PM](clock/prompt-12h.png) | ![a turn line that ends with 5:45 PM](clock/turn-12h.png) |

`clockPosition: below` moves the time of a `bubble` or `framed` prompt under it, on the side the prompt sits on, like a chat app, so your text gets the whole bubble. `inside`, the default, keeps it before your text. The other styles ignore it.

| `below` with `bubble` | `below` with `framed` |
|---|---|
| ![a prompt in a green bubble with the time under its right edge](clock/below-bubble.png) | ![a prompt in a green frame with no fill and the time under its right edge](clock/below-framed.png) |

`replyStyle` does the same for Claude's replies, so the two sides of the conversation read apart at a glance. Its default, `auto`, draws them as `bubble` while your prompts are a `bubble` and as `off` with any other `promptStyle`. `bubble` heads a reply with `⬤ Claude` and draws it in a rounded frame of Claude's orange, as Claude Code's theme draws it, on a midnight blue fill a step off the background, `solid` fills it to the edge with half blocks top and bottom and no frame, `framed` keeps the frame with no fill. A reply that calls tools between its sentences draws one bubble per block of text, and only the first gets `⬤ Claude`. In a theme with no colors to fill with, such as `mono`, `solid` draws the frame. `off` keeps the dot before the first line. `bubbleLabels` sets the `You ⬤` and `⬤ Claude` labels over the bubbles: `large` (the default), `small` with the dot `●`, or `off` for frames alone.

| `bubble` (with `auto`) | `solid` | `framed` |
|---|---|---|
| ![Claude's reply under Claude in an orange frame on a filled background](prompts/bubble.png) | ![Claude's reply on a filled background with no frame](prompts/reply-solid.png) | ![Claude's reply in an orange frame with no fill](prompts/reply-framed.png) |

`bubbleLabels` sets the labels over the bubbles: `large` draws `You ⬤` and `⬤ Claude` as above, `small` swaps the ⬤ for a `●`, and `off` drops both labels and keeps the frames.

| `large` (default) | `small` | `off` |
|---|---|---|
| ![You and Claude labels with the large dot over the prompt and reply bubbles](prompts/bubble.png) | ![You and Claude labels with a small dot over the prompt and reply bubbles](prompts/labels-small.png) | ![the prompt and reply bubbles with no labels over them](prompts/labels-off.png) |

`messageNav` draws `▲` and `▼` at the right end of the band above the prompt in fullscreen. `▲` scrolls back to the message before the one at the top of the screen, yours or Claude's, or to the start of that one when its top is scrolled off, and `▼` scrolls on to the next. Tool rows are passed over. When that message is further away than Claude Code has drawn yet, the press pages toward it and the next press lands on it. Quick clicks count as a double-click, which Claude Code turns into a text selection, so for fast steps press ctrl+x tab to focus the band, then `k` for `▲` and `j` for `▼`, and Esc to go back to the prompt. The buttons stay out of the classic main-screen renderer, where your terminal does the scrolling, and out of an agent's transcript. Off by default.

![the transcript scrolled back to Claude's previous reply, with the up and down buttons at the right end of the band above the prompt](prompts/message-nav.png)

## Code

![Code: plain Claude Code on the left, prismantis on the right](compare/code.png)

![Code fold: plain Claude Code on the left, prismantis numbering and folding a 45 line block on the right](compare/code-fold.png)

Each code block gets a header row: the language on the left, a copy button on the right. The code sits indented below with no frame, so selecting it with the mouse copies only the code.

`codeStyle` picks the look. `framed` adds a rounded box, whose characters land in a mouse selection, though the copy button leaves them out. `filled` adds a background, or the box in a theme with no colors to fill with, such as `mono`. `card` adds both. `codeBorderColor` and `codeFillColor` change their colors. The terminal draws these styles. Other surfaces keep Claude Code's own code block.

| `plain` (default) | `framed` | `filled` | `card` |
|---|---|---|---|
| ![a code block with no frame](code/plain.png) | ![a code block in a rounded box](code/framed.png) | ![a code block on a filled background](code/filled.png) | ![a code block in a rounded box on a filled background](code/card.png) |

- **Prism** highlights JavaScript, TypeScript, JSX/TSX, Python, Go, Rust, Java, Kotlin, Swift, C, C++, C#, Ruby, JSON, YAML, TOML, SQL, HTML, CSS, Dockerfile, HCL, Lua, PHP and diff.
- **Shell** blocks (`bash`, `sh`, `zsh`, `fish`, `powershell`, unlabeled) color the command word, `--flags`, quoted strings and `# comments`, and restart after `|`, `&&` and `;`.

## Text

![Text: plain Claude Code on the left, prismantis on the right](compare/text.png)

![Footnotes: plain Claude Code on the left, prismantis on the right](compare/footnotes.png)

**Bold**, *italic*, ~~strikethrough~~, `inline code`, links and bare URLs, clickable as terminal hyperlinks. Numbers, versions (`v2.14.0`), durations (`250ms`, `3h`), sizes (`16Gi`) and percentages (`99.9%`) take the number color, and paths like `~/src/app.ts` the path color.

Paths open their file or folder on click, as do `file://` links that show their own path, from Claude Code 2.1.289 on. A path that starts with `~/`, `./` or `../` links to its file, with `~` read as your home folder and `./` from the session's project folder. A path that starts with `/` links once it has two parts, like `/tmp/app.ts`, so a slash command like `/config` stays text, and so does a top folder like `/tmp`. A `:12` after a path stays text. The files in tool rows of Claude Code's own file tools (Read, Edit, MultiEdit, Write, NotebookEdit, Grep, Glob) and the headers of shell-edit diff cards link too, a one-part path like `/etc` included, to the whole path even where the row shortens it. A `file://` link shows its own path when its text, apart from trailing punctuation, is the link itself or the path the link opens: `/tmp/a.md`, `C:\Users\me\a.md` and `\\server\share\a.md` as written, or a `~/`, `./` or `../` path read as above. A link with any other text, such as `[the docs](file:///tmp/setup.command)`, draws as `the docs (file:///tmp/setup.command)` in plain text, so a reply cannot hide what a click opens behind a harmless name. Under WSL the link goes through `wsl.localhost`, so Windows Terminal opens the file from the Linux side; a Linux terminal under WSLg (GNOME Terminal, Konsole, kitty) gets plain `file:///` links, which it opens itself. Paths and `file://` links that show their own path link only in a terminal that draws hyperlinks, judged the way Claude Code judges it (`FORCE_HYPERLINK`, Windows Terminal, iTerm2, WezTerm, kitty, Ghostty, VS Code 1.72 and later, and others), so a terminal without them never shows a URL after a path. In a session over SSH (`SSH_CONNECTION` or `SSH_TTY` set) paths and `file://` links stay text, since a file link would open a file on the computer the terminal runs on rather than the one Claude Code runs on. A link longer than the 2048 characters Claude Code draws stays text too. Paths in inline code stay plain, and the desktop app draws paths and `file://` links as before.

Links that open a file in an editor are clickable from Claude Code 2.1.294 on: `vscode://file/…`, `vscode-insiders://file/…`, `cursor://file/…`, `windsurf://file/…`, `zed://file/…` (with an optional `:line` or `:line:column`), and `idea://open?file=…`. Other links of these editors stay text, the label then the target, since they reach extensions or actions such as cloning a repository or opening settings.

Obsidian links that open a note, `obsidian://open` and `obsidian:///path`, open Obsidian on click from Claude Code 2.1.294 on, outside fullscreen mode, where the terminal opens the click. In [Orca](compatibility.md#orca), which opens only web and file links, they stay text, and editor links do too outside fullscreen mode. In fullscreen mode Claude Code opens the click itself and refuses `obsidian:`, so these links stay text there. One that carries `append` or `prepend` or targets a file Obsidian would hand to another app, such as a `.app` or `.command`, any other Obsidian action such as `new` or a plugin's `adv-uri`, and links to any other app stay text, so a click cannot write a note or run a command.

With `namedFileLinks` on, a `file://` link to a file under your home folder or the session's project folder, such as `[the draft](file:///Users/me/drafts/x.txt)`, draws as its name alone and still opens the file on click, in a terminal that draws hyperlinks. Without it, a file link whose name is not its own path draws as its name and target, so it cannot hide where a click goes. A link outside both folders, one with `..` or `.` in its path, one whose text is itself a path, a launcher, and every file link in a terminal that draws no hyperlinks keep showing the target. The check reads the written path, so a symbolic link under either folder that points elsewhere still counts as under it. On Windows the drive letter matches in either case, and folder names only as written.

With `slackTeams` set to `host=id` pairs, such as `example.slack.com=T0123456789` (the enterprise id `E...` for an Enterprise Grid host like `acme.enterprise.slack.com`), a message link to one of those hosts, such as `https://example.slack.com/archives/C0123456789/p1700000000000100`, opens the message in the Slack app on click, in fullscreen mode too, from Claude Code 2.1.294 on in a terminal that draws hyperlinks. A reply's link opens its thread. The link keeps its text and color and copies as the web link. Links to other hosts, links on desktop, and every link while `slackTeams` is empty stay web links. Find the id in a `slack://` link Slack gives you, or ask your Slack admin.

Programs and launchers never link, so a click on one cannot run it. A path, a tool row's file or a `file://` link whose last name ends in one of these extensions stays text, a path in the path color and a `file://` link as its text and target, and so does anything inside an `.app` bundle: on macOS `.app`, `.command`, `.tool`, `.terminal`, `.pkg`, `.mpkg`, `.mobileconfig`, `.prefPane`, `.workflow`, `.action`, `.fileloc`, `.inetloc` and `.webloc`; on Windows `.exe`, `.com`, `.scr`, `.pif`, `.cpl`, `.msi`, `.msp`, `.msu`, `.msix`, `.msixbundle`, `.appx`, `.appxbundle`, `.appinstaller`, `.application`, `.appref-ms`, `.vsix`, `.bat`, `.cmd`, `.ps1`, `.psc1`, `.vbs`, `.vbe`, `.js`, `.jse`, `.wsf`, `.wsh`, `.wsc`, `.hta`, `.chm`, `.msc`, `.reg`, `.xll`, `.wsb`, `.diagcab`, `.ahk`, `.au3`, `.lnk`, `.url`, `.scf` and `.settingcontent-ms`; on Linux `.desktop`, `.sh`, `.bash`, `.zsh`, `.csh`, `.ksh`, `.run`, `.AppImage`, `.deb`, `.rpm`, `.snap`, `.flatpak` and `.flatpakref`; and anywhere `.jar`, `.jnlp`, `.py`, `.pyw`, `.pyz`, `.pyzw`, `.pyc`, `.pl`, `.rb` and `.rbw`. Case does not matter, and neither does a trailing slash, a `?query` or `#fragment`, percent-encoding, trailing dots or spaces, or an NTFS `:stream` after the name. So `.js`, `.sh` and `.py` files in a reply or a tool row do not open on click. The check reads names only: a program without one of these extensions, such as a Unix executable with no extension, still links, and an `.html` file still opens in the browser, scripts and all.

Footnotes draw as superscript marks, with the notes under a dim rule at the end of the reply. Click a mark, in a sentence, a list, a quote or a table cell, to see its note in a toast. Point at a note to light every mark that cites it, or at a mark to light its note. Clicks and pointing work where the terminal passes the mouse through, as fullscreen mode does, and in the desktop app. They need Claude Code 2.1.295 or later; earlier versions draw the marks as before.

`proseStyle` shapes long paragraphs and list items while keeping bold, italic, inline code, links, and nested lists intact:

| `off` (default) | `shaped` | `clauses` | `highlight` |
|---|---|---|---|
| prose as written | clause splits with `│` guides, dimmed `(asides)`, and semantic token colors | clause splits with `│` guides and dimmed `(asides)`, no extra word colors | semantic token colors without clause splitting |
| ![off](prose/off.png) | ![shaped](prose/shaped.png) | ![clauses](prose/clauses.png) | ![highlight](prose/highlight.png) |

## Headings, lists, quotes

![Headings, lists, quotes: plain Claude Code on the left, prismantis on the right](compare/headings.png)

Terminals have one font size, so headings stand out through style and color. `headingStyle` picks the look:

| `banner` (default) | `bold` | `underline` | `uppercase` |
|---|---|---|---|
| a box around H1, a heavy rule under H2 | bold in the heading color | `bold` with H1 and H2 underlined | `bold` with H1 in capitals |
| ![banner](headings/banner.png) | ![bold](headings/bold.png) | ![underline](headings/underline.png) | ![uppercase](headings/uppercase.png) |

Lists keep their numbers and nest with `•` and `◦`. `listMarker: dash` draws `-` at every level instead, so a list you select with the mouse pastes as a markdown list into Slack, GitHub or a doc.

| `dots` | `dash` |
|---|---|
| ![dots](lists/dots.png) | ![dash](lists/dash.png) |

Quotes get an accent bar down every line and keep their paragraphs, lists, code, tables and nested quotes, and GitHub alerts (`> [!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`) draw as colored boxes, in the terminal's blue, green, magenta, yellow and red unless `alertNoteColor`, `alertTipColor`, `alertImportantColor`, `alertWarningColor` or `alertCautionColor` sets one.

Task lists draw as `[ ]` and `[✓]`, with done items dimmed and struck through. `taskStyle` switches to `ticks` (`○` `✓`), `box` (`□` `✓`) or `progress`, which adds a done-count bar above each list.

![A task list with done items struck through](task-lists.png)

## Layout

![Layout: plain Claude Code on the left, prismantis on the right](compare/layout.png)

When tables, diagrams and figures follow each other, they share a row and wrap once the terminal runs out of width. A wide terminal shows a table, a flowchart and two charts side by side.

## Right to left

![Right to left: plain Claude Code on the left, prismantis on the right](compare/rtl.png)

Hebrew and Arabic blocks are right aligned, with bullets, numbers and quote bars on the right and table columns mirrored. Code, numbers, paths and links stay left to right inside them. Terminals treat right-to-left letters differently, so prismantis detects yours and sends the letters the way it needs them. `/prismantis demo-rtl` shows every element, and the `rtl` option forces a terminal's handling or turns it off.
