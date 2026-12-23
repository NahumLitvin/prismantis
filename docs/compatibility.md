# Compatibility

prismantis is one Claude Code plugin and three ports generated from the same session note, figure hint and themes by `npm --prefix scripts run build:codex`. The same build writes a theme plugin for [Orca](#orca), the app that runs these tools side by side. This page puts the four surfaces side by side; each port's README has its install steps and the issue it waits on for parity.

| | Claude Code | Codex | OpenCode | Antigravity |
|---|---|---|---|---|
| Who draws the reply | prismantis | Codex | OpenCode | Antigravity |
| Tables, headings, lists, links and fenced code | prismantis, in the theme colors | Codex, in the theme colors from 0.164.0 | OpenCode, in the theme colors | Antigravity, in its own colors |
| Mermaid | every kind prismantis draws | flowchart, sequenceDiagram, stateDiagram-v2, classDiagram and erDiagram, and any other kind as a figure | flowchart, sequenceDiagram, stateDiagram-v2, gantt, gitGraph and timeline, and prismantis draws xychart-beta, pie, quadrantChart, mindmap, journey, kanban, classDiagram and erDiagram from a ```chart block | flowchart and sequenceDiagram, and any other kind as a figure |
| Figures | drawn with their role colors | as the text picture they are | drawn with their role colors | as the text picture they are |
| Themes | every theme in `/prismantis setup` | one `.tmTheme` per theme | one theme per theme that has a code color | none, Antigravity keeps its own colors |
| `/prismantis demo` | yes | yes | yes | yes |
| Copy buttons, tool rows, diff cards, prompt styles, alert boxes, footnotes, right-to-left text | yes | not yet, waiting on Codex to let plugins draw its interface | not yet | not in Antigravity |

## What it looks like

![prismantis in OpenCode drawing a line chart, a pie, a kanban board and a figure](opencode/demo.gif)

![Antigravity drawing a table, a flowchart and a figure from a prismantis reply](compare/antigravity.png)

## Orca

prismantis has two parts here: the Claude Code mod draws replies in Orca's terminals, and [a plugin for Orca](../orca/README.md) colors Orca itself. The plugin holds the 19 themes for the app, the chat view and the code editor, each with a terminal theme of the same name, so the window and the replies share one palette. It runs no code.

![Orca and a prismantis reply in the same theme](../orca/images/cover.png)

[Orca](https://github.com/stablyai/orca) runs Claude Code in its own terminal, which is built on the same engine as the VS Code terminal. prismantis finds it by `TERM_PROGRAM=Orca`, so there is nothing to set. It also knows Orca's Agent Teams panes, which look like tmux.

| In an Orca terminal | |
|---|---|
| Tables, headings, code, diagrams, figures, tool rows, themes | as in any truecolor terminal |
| Images, LaTeX math, round pies | drawn as pictures while Orca's Inline Images setting is on, its default. Off, they draw as text. If you start Claude Code through your own `claude` alias or function, set `CLAUDE_CODE_FORCE_TERMINAL_IMAGES=1` yourself; `/prismantis` says so when it is missing. After Orca reloads its window, press Ctrl+L to bring the pictures back |
| Web links, paths and `file://` links | a click opens Orca's menu, Cmd+click opens the link at once. A path with a line, like `src/app.ts:12`, opens Orca's editor at that line. Over SSH, paths and `file://` links stay text, as in every terminal |
| Editor, Obsidian and Slack app links | Orca opens only web and file links. Outside fullscreen, editor and Obsidian links show their address as text, and `slackTeams` links keep their web address |
| Hebrew and Arabic | right to left with `rtl: auto`. Over SSH the terminal's name may not arrive, so set `rtl` to `orca` there |
| Chat UI | Orca draws that view itself and a mod cannot draw in it. Use the terminal view for prismantis. The Orca plugin gives this view the theme's bold, code, link and diff colors. A figure from an earlier terminal reply shows its color marks there, like `{warn:full}` |
| Light mode | `themeLight` follows macOS, not Orca. With a light Orca on a dark Mac, set `theme` to a light one |
| Agent Teams native panes | run as tmux, so fills are gray, as in tmux |

Checked inside Orca 1.4.321 on macOS with replayed sessions: every element of `/prismantis demo` and `demo-rtl`, light and dark, copy buttons, folds, message arrows, setup, split panes and narrow panes. SSH, WSL and real tmux inside Orca come from its source only. Codex, OpenCode and Antigravity in an Orca terminal use their ports, as in the table above.

## The same session note

Every surface sends the model the same note, built in `plugin/hooks/help.ts` and `plugin/hooks/figure.ts`. A short paragraph before it names the surface and says what that surface draws itself, so the note asks for a table, a diagram or a figure the same way everywhere, and a port never keeps its own copy to fall behind.

Codex sends the note through a session hook, Antigravity as its rules file and OpenCode as session context. The Claude Code plugin applies it through its own hint, so the four surfaces start from one text.

## Themes

The Claude Code themes come from `plugin/hooks/presets.ts`. Codex gets one syntax theme per preset, so code, inline code, table headers and mermaid take the colors. OpenCode gets one theme per preset that sets a code color, since its theme format reads the rest from the editor; `mono`, which has no colors, has no OpenCode theme. Orca gets an app theme and a terminal theme for each of the same presets. It drops a color that is hard to see on its background, so the build makes such a color a little lighter or darker. Antigravity has no theme format, so it keeps its own palette and the note leaves the `{role:text}` markup out.

## What this page checks

`npm --prefix scripts run compat:check`, also a step in CI, reads the folders the build writes and fails when:

- a version or an install pin disagrees across the Claude Code manifest, `.agents`, `opencode`, `antigravity` and `orca`, or the version in `codex` is newer than theirs;
- a port points at a file it does not ship;
- an OpenCode theme has no Codex twin, or the two disagree on the code color;
- Orca's themes differ from OpenCode's, or their main text, links, buttons, file marks or terminal colors are too faint;
- the theme count in a port's manifest, skill or README does not match its folder;
- the note Codex and Antigravity send differs from one another, names the wrong surface or loses the figure hint;
- the mermaid kinds a port names in its note, its demo, its README and this page disagree;
- a generated folder has lost the line that says it is generated.
