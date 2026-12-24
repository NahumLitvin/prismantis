# prismantis

A Claude Code mod that redraws Claude's replies in color: tables, headings, lists, quotes, highlighted code, numbers, paths and links, mermaid diagrams and charts, and tool rows, in 19 themes, with copy buttons. Run `/prismantis setup` to pick a look, or `/prismantis demo` to see everything it draws.

Screenshots, every option and the changelog are in the [full README](https://github.com/NahumLitvin/prismantis#readme).

## What it runs, reads and changes

Prismantis makes no network calls. Everything below stays on your machine.

- **Programs.** Clicking `⧉ html` or `▣ png` runs the clipboard helper with the copied table, diagram or figure on stdin: `osascript` on macOS (in the desktop app also to see whether this Mac's clipboard changed), `powershell.exe` on Windows (it reads `SystemRoot` to find it), or `copyq` on Linux. With `latex` on, it runs `ratex-render` from your `PATH` with the reply's formulas on stdin. With `diagramOpen` on, clicking `⤢ open` on macOS runs `/usr/bin/open` with the path of the page it wrote. It runs nothing else.
- **Files.** It reads a local PNG that a reply links as a Markdown image, up to 2 MB, to draw it in kitty, Ghostty, Orca or iTerm2. It reads back the PNGs `ratex-render` writes to `$TMPDIR/prismantis-latex-<session>-<id>`. Only while `themeLight` is set, it reads `~/Library/Preferences/.GlobalPreferences.plist` to see whether macOS is in light or dark mode: when a session starts, when Claude Code reports that the file changed, and when you send a prompt. It asks Claude Code to watch that file at session start; on a computer with managed settings, or with a Team or Enterprise account, Claude Code skips that, and only the reads at session start and on a prompt remain. Where the file can't be read, such as on Linux and Windows, it tries once and nothing is watched. With `diagramOpen` on, clicking `⤢ open` writes the diagram as a page to `$TMPDIR/prismantis-diagram-<hash>.html`, readable only by you, and leaves it there; the same diagram in the same theme reuses one file. It writes no other files itself.
- **Settings.** `/prismantis setup` and `/prismantis theme` save your pick through `/config`, only into prismantis's own options (`prismantis.theme`, `prismantis.tableStyle` and the other setup steps). Nothing else in your settings changes.
- **Desktop app colors.** Only while `desktopColors` is `match` or `backdrop` is on: at session start, on `/prismantis theme`, when `themeLight` switches the theme and when you change either option, it sets the desktop app's colors or backdrop for the session through `$.theme.set`, from the current palette. Turning both off calls `$.theme.clear()` once. It never clears at session start or on a reload.
- **Hooks.** It draws through `ui.render`, answers the `/prismantis` command through `command.run`, watches its own `desktopColors` and `backdrop` rows in `config.set`, adds the model-only [diagram hints](https://github.com/NahumLitvin/prismantis/blob/main/docs/model-hints.md#diagram-hints) note and, with `keyPointHint` on, the key points note in `prompt.submit`, watches the macOS preferences file through `classic.SessionStart` and `classic.FileChanged` while `themeLight` is set, and adds `$.prismantis.markdown` for [other mods](https://github.com/NahumLitvin/prismantis/blob/main/docs/development.md#other-mods) in `engine.create`. `prismantis.markdown` is that call's own event.

## License

[MIT](LICENSE), by Nahum Litvin. Bundled third-party code and palettes are credited in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
