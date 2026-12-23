# prismantis for OpenCode

OpenCode lets a plugin draw its own fenced blocks, so prismantis in OpenCode draws ```figure blocks in color and the mermaid kinds OpenCode leaves as source as ```chart blocks, gives OpenCode the same session note as Claude Code, so replies come back with tables, diagrams and figures, and ships 19 prismantis themes that color code and prose.

<img alt="prismantis in OpenCode drawing a line chart, a pie, a kanban board and a figure" src="../docs/opencode/demo.gif" width="800">

[▶ Watch it with sound](https://www.catchkill9.dev/video/prismantis-opencode.mp4) (22 seconds).

## Install

Needs OpenCode 2.2.5 or later.

```bash
opencode plugin add 'github:NahumLitvin/prismantis#v0.58.0::path:opencode'
```

Run `/prismantis-themes` to install the themes, and pick one in settings > Theme. `/prismantis` prints the demo.

## Update

Adding a new version does not replace the old one, and OpenCode keeps using the old one. Remove it first. On macOS and Linux:

```bash
grep -oh 'github:NahumLitvin/prismantis#[^"]*' ~/.config/opencode/opencode.json* | xargs -n1 opencode plugin remove
opencode plugin add 'github:NahumLitvin/prismantis#v0.58.0::path:opencode'
```

On Windows, copy the old source from `opencode plugin list`, run `opencode plugin remove` with it, then run the `add` line.

## What works

| Feature | OpenCode |
|---|---|
| The session note: tables, diagrams and figures in replies | ✓ |
| Code, headings, bold, italic, quotes, lists and links in the theme colors | ✓ |
| Figures drawn with their colors | ✓ |
| Mermaid flowchart, sequence, state, gantt, gitGraph and timeline (drawn by OpenCode) | ✓ |
| xychart bar and line charts, pie, quadrantChart, mindmap, journey, kanban, classDiagram and erDiagram (drawn by prismantis as ```chart) | ✓ |
| Copy buttons, tool rows, diff cards, prompt styles, alert boxes, footnotes, right-to-left text | |

This folder is generated from the Claude Code source by `npm --prefix scripts run build:codex`. Edit the source, not these files.
