// ../plugin/hooks/markdown.ts
var FIGURE_ROLES = ["accent", "warn", "ok", "note", "dim", "strong"];
var ROLE_MARKUP = new RegExp(`\\{(?:${FIGURE_ROLES.join("|")}):([^{}]*)\\}`, "g");
var PATH = /(?<![\p{L}\p{M}\p{N}_/.:])((?:~|\.{1,2})?\/[\p{L}\p{M}\p{N}_.@+-]+(?:\/[\p{L}\p{M}\p{N}_.@+-]*)*)/gu;
var WHOLE_PATH = new RegExp(`^(?:${PATH.source})$`, PATH.flags.replace("g", ""));
var PART = String.raw`[\p{L}\p{N}_@+-]+`;
var NAME = String.raw`\.?${PART}(?:\.${PART})*`;
var DRIVE_PATH = new RegExp(String.raw`[A-Za-z]:[\\/](?:${NAME}[\\/])*(?:${NAME})?`, "gu");
var scriptMap = (from, to) => new Map(Array.from(from).map((c, i) => [c, Array.from(to)[i]]));
var SUP = scriptMap("0123456789+-\u2212=()niabcdefghjklmoprstuvwxyzABDEGHIJKLMNOPRTUVW", "\u2070\xB9\xB2\xB3\u2074\u2075\u2076\u2077\u2078\u2079\u207A\u207B\u207B\u207C\u207D\u207E\u207F\u2071\u1D43\u1D47\u1D9C\u1D48\u1D49\u1DA0\u1D4D\u02B0\u02B2\u1D4F\u02E1\u1D50\u1D52\u1D56\u02B3\u02E2\u1D57\u1D58\u1D5B\u02B7\u02E3\u02B8\u1DBB\u1D2C\u1D2E\u1D30\u1D31\u1D33\u1D34\u1D35\u1D36\u1D37\u1D38\u1D39\u1D3A\u1D3C\u1D3E\u1D3F\u1D40\u1D41\u2C7D\u1D42");
var SUB = scriptMap("0123456789+-\u2212=()aehijklmnoprstuvx", "\u2080\u2081\u2082\u2083\u2084\u2085\u2086\u2087\u2088\u2089\u208A\u208B\u208B\u208C\u208D\u208E\u2090\u2091\u2095\u1D62\u2C7C\u2096\u2097\u2098\u2099\u2092\u209A\u1D63\u209B\u209C\u1D64\u1D65\u2093");
var TINT_ON = { "2": "dim", "3": "italic", "90": "gray", "36": "cyan", "32": "green", "33": "yellow" };
var TINT_KEYS = Object.keys(TINT_ON);

// ../plugin/hooks/figure.tsx
var FIGURE_MAX_COLUMNS = 100;
var FIGURE_SAFE_COLUMNS = 74;
var RAW_MAX_LINE = FIGURE_MAX_COLUMNS * 4;
var FIGURE_GLYPHS = "\u2500\u2502\u250C\u2510\u2514\u2518\u251C\u2524\u252C\u2534\u253C\u2550\u2551\u2192\u2190\u25BA\u25C4\u25B2\u25BC\u2713\u2717\u25CF\u25CB\u2588\u258F\u25A0\u25A1\xB7";
var FIGURE_HINT = [
  "A fenced block whose opening line is exactly ```figure is drawn as a text picture, as written.",
  "Prefer one over mermaid when position carries meaning: durations racing on a time axis, a screen layout, phases, before/after; mermaid stays for plain flows and charts; none for short answers, code changes or reports. The prose never retells the picture.",
  "When asked to explain, compare or plan something and pictures would help, build the reply around them, with the core on the first screen as a picture or a sentence.",
  "Figures only: color as {warn:disk full}, not nested: accent for lines, warn for risk, ok for healthy, note for time, dim for asides, strong for emphasis.",
  `At most ${FIGURE_SAFE_COLUMNS} columns, glyphs one column wide such as ${FIGURE_GLYPHS}, no emoji or tabs; markup takes no columns, so align on the drawn text and pad box rows to the top border. CJK letters take two columns, count them twice. Draw a time axis with edge ticks like \u258F\u2500\u2500\u2500\u258F\u2500\u2500\u2500\u258F, not \u251C\u253C\u2524: \u2588 fills its cell, \u251C\u253C\u2524 sit mid-cell.`
].join(" ");
var MARKUP = new RegExp(`\\{(${FIGURE_ROLES.join("|")})(?::([^{}]*)\\}|\\}([^{}]*)\\{\\/\\1\\})`, "g");

// ../plugin/hooks/presets.ts
var PRESETS = {
  "catppuccin-mocha": {
    accent: "#cba6f7",
    heading: "#f9e2af",
    tableHeader: "#f9e2af",
    strong: "#ffffff",
    emphasis: "#f5c2e7",
    inlineCode: "#89dceb",
    codeText: "#cdd6f4",
    codeCommand: "#89b4fa",
    codeFlag: "#f38ba8",
    codeString: "#a6e3a1",
    codeComment: "#6c7086",
    link: "#89b4fa",
    path: "#89dceb",
    number: "#a6e3a1",
    quote: "#9399b2",
    rule: "#45475a",
    tableRule: "#585b70",
    bullet: "#cba6f7",
    diagram: "#89b4fa",
    diagramText: "#cdd6f4",
    diffAdded: "#a6e3a1",
    diffRemoved: "#f38ba8",
    alertNote: "#89b4fa",
    alertTip: "#a6e3a1",
    alertImportant: "#cba6f7",
    alertWarning: "#f9e2af",
    alertCaution: "#f38ba8"
  },
  "catppuccin-latte": {
    accent: "#8839ef",
    heading: "#df8e1d",
    tableHeader: "#df8e1d",
    strong: "#11111b",
    emphasis: "#ea76cb",
    inlineCode: "#04a5e5",
    codeText: "#4c4f69",
    codeCommand: "#1e66f5",
    codeFlag: "#d20f39",
    codeString: "#40a02b",
    codeComment: "#9ca0b0",
    link: "#1e66f5",
    path: "#209fb5",
    number: "#40a02b",
    quote: "#6c6f85",
    rule: "#bcc0cc",
    tableRule: "#acb0be",
    bullet: "#8839ef",
    diagram: "#1e66f5",
    diagramText: "#4c4f69",
    diffAdded: "#3f9e2b",
    diffRemoved: "#d20f39",
    alertNote: "#1e66f5",
    alertTip: "#40a02b",
    alertImportant: "#8839ef",
    alertWarning: "#df8e1d",
    alertCaution: "#d20f39"
  },
  dracula: {
    accent: "#bd93f9",
    heading: "#bd93f9",
    tableHeader: "#f1fa8c",
    strong: "#f8f8f2",
    emphasis: "#ff79c6",
    inlineCode: "#8be9fd",
    codeText: "#f8f8f2",
    codeCommand: "#50fa7b",
    codeFlag: "#ff79c6",
    codeString: "#f1fa8c",
    codeComment: "#6272a4",
    link: "#8be9fd",
    path: "#ffb86c",
    number: "#bd93f9",
    quote: "#6272a4",
    rule: "#44475a",
    tableRule: "#6272a4",
    bullet: "#ff79c6",
    diagram: "#bd93f9",
    diagramText: "#f8f8f2",
    diffAdded: "#50fa7b",
    diffRemoved: "#ff5555",
    alertNote: "#8be9fd",
    alertTip: "#50fa7b",
    alertImportant: "#bd93f9",
    alertWarning: "#f1fa8c",
    alertCaution: "#ff5555"
  },
  nord: {
    accent: "#88c0d0",
    heading: "#88c0d0",
    tableHeader: "#ebcb8b",
    strong: "#eceff4",
    emphasis: "#b48ead",
    inlineCode: "#8fbcbb",
    codeText: "#d8dee9",
    codeCommand: "#88c0d0",
    codeFlag: "#81a1c1",
    codeString: "#a3be8c",
    codeComment: "#4c566a",
    link: "#88c0d0",
    path: "#8fbcbb",
    number: "#b48ead",
    quote: "#81a1c1",
    rule: "#3b4252",
    tableRule: "#4c566a",
    bullet: "#88c0d0",
    diagram: "#81a1c1",
    diagramText: "#d8dee9",
    diffAdded: "#a3be8c",
    diffRemoved: "#bf616a",
    alertNote: "#81a1c1",
    alertTip: "#a3be8c",
    alertImportant: "#b48ead",
    alertWarning: "#ebcb8b",
    alertCaution: "#bf616a"
  },
  "tokyo-night": {
    accent: "#bb9af7",
    heading: "#7dcfff",
    tableHeader: "#e0af68",
    strong: "#c0caf5",
    emphasis: "#f7768e",
    inlineCode: "#7dcfff",
    codeText: "#a9b1d6",
    codeCommand: "#7aa2f7",
    codeFlag: "#bb9af7",
    codeString: "#9ece6a",
    codeComment: "#565f89",
    link: "#73daca",
    path: "#2ac3de",
    number: "#ff9e64",
    quote: "#9aa5ce",
    rule: "#414868",
    tableRule: "#565f89",
    bullet: "#bb9af7",
    diagram: "#7aa2f7",
    diagramText: "#c0caf5",
    diffAdded: "#9ece6a",
    diffRemoved: "#f7768e",
    alertNote: "#7aa2f7",
    alertTip: "#9ece6a",
    alertImportant: "#bb9af7",
    alertWarning: "#e0af68",
    alertCaution: "#f7768e"
  },
  "gruvbox-dark": {
    accent: "#d3869b",
    heading: "#fabd2f",
    tableHeader: "#fabd2f",
    strong: "#fbf1c7",
    emphasis: "#d3869b",
    inlineCode: "#8ec07c",
    codeText: "#ebdbb2",
    codeCommand: "#83a598",
    codeFlag: "#fe8019",
    codeString: "#b8bb26",
    codeComment: "#928374",
    link: "#83a598",
    path: "#8ec07c",
    number: "#d3869b",
    quote: "#a89984",
    rule: "#3c3836",
    tableRule: "#504945",
    bullet: "#fe8019",
    diagram: "#83a598",
    diagramText: "#ebdbb2",
    diffAdded: "#b8bb26",
    diffRemoved: "#fb4934",
    alertNote: "#83a598",
    alertTip: "#b8bb26",
    alertImportant: "#d3869b",
    alertWarning: "#fabd2f",
    alertCaution: "#fb4934"
  },
  "gruvbox-light": {
    accent: "#8f3f71",
    heading: "#b57614",
    tableHeader: "#b57614",
    strong: "#282828",
    emphasis: "#8f3f71",
    inlineCode: "#427b58",
    codeText: "#3c3836",
    codeCommand: "#076678",
    codeFlag: "#af3a03",
    codeString: "#79740e",
    codeComment: "#928374",
    link: "#076678",
    path: "#427b58",
    number: "#8f3f71",
    quote: "#7c6f64",
    rule: "#ebdbb2",
    tableRule: "#a89984",
    bullet: "#af3a03",
    diagram: "#076678",
    diagramText: "#3c3836",
    diffAdded: "#79740e",
    diffRemoved: "#9d0006",
    alertNote: "#076678",
    alertTip: "#79740e",
    alertImportant: "#8f3f71",
    alertWarning: "#b57614",
    alertCaution: "#9d0006"
  },
  "rose-pine": {
    accent: "#c4a7e7",
    heading: "#c4a7e7",
    tableHeader: "#f6c177",
    strong: "#e0def4",
    emphasis: "#ebbcba",
    inlineCode: "#9ccfd8",
    codeText: "#e0def4",
    codeCommand: "#9ccfd8",
    codeFlag: "#eb6f92",
    codeString: "#f6c177",
    codeComment: "#6e6a86",
    link: "#c4a7e7",
    path: "#9ccfd8",
    number: "#ebbcba",
    quote: "#908caa",
    rule: "#26233a",
    tableRule: "#6e6a86",
    bullet: "#eb6f92",
    diagram: "#c4a7e7",
    diagramText: "#e0def4",
    diffAdded: "#9ccfd8",
    diffRemoved: "#eb6f92",
    alertNote: "#9ccfd8",
    alertTip: "#31748f",
    alertImportant: "#c4a7e7",
    alertWarning: "#f6c177",
    alertCaution: "#eb6f92"
  },
  "rose-pine-dawn": {
    accent: "#907aa9",
    heading: "#907aa9",
    tableHeader: "#ea9d34",
    strong: "#464261",
    emphasis: "#d7827e",
    inlineCode: "#56949f",
    codeText: "#464261",
    codeCommand: "#56949f",
    codeFlag: "#b4637a",
    codeString: "#ea9d34",
    codeComment: "#9893a5",
    link: "#907aa9",
    path: "#286983",
    number: "#d7827e",
    quote: "#797593",
    rule: "#f2e9e1",
    tableRule: "#9893a5",
    bullet: "#b4637a",
    diagram: "#907aa9",
    diagramText: "#464261",
    diffAdded: "#56949f",
    diffRemoved: "#b4637a",
    alertNote: "#56949f",
    alertTip: "#286983",
    alertImportant: "#907aa9",
    alertWarning: "#ea9d34",
    alertCaution: "#b4637a"
  },
  everforest: {
    accent: "#a7c080",
    heading: "#e69875",
    tableHeader: "#dbbc7f",
    strong: "#d3c6aa",
    emphasis: "#d699b6",
    inlineCode: "#83c092",
    codeText: "#d3c6aa",
    codeCommand: "#7fbbb3",
    codeFlag: "#e67e80",
    codeString: "#a7c080",
    codeComment: "#859289",
    link: "#7fbbb3",
    path: "#83c092",
    number: "#d699b6",
    quote: "#9da9a0",
    rule: "#475258",
    tableRule: "#7a8478",
    bullet: "#e69875",
    diagram: "#7fbbb3",
    diagramText: "#d3c6aa",
    diffAdded: "#a7c080",
    diffRemoved: "#e67e80",
    alertNote: "#7fbbb3",
    alertTip: "#a7c080",
    alertImportant: "#d699b6",
    alertWarning: "#dbbc7f",
    alertCaution: "#e67e80"
  },
  "github-dark": {
    accent: "#d2a8ff",
    heading: "#79c0ff",
    tableHeader: "#ffa657",
    strong: "#e6edf3",
    emphasis: "#d2a8ff",
    inlineCode: "#79c0ff",
    codeText: "#e6edf3",
    codeCommand: "#d2a8ff",
    codeFlag: "#ff7b72",
    codeString: "#a5d6ff",
    codeComment: "#7d8590",
    link: "#58a6ff",
    path: "#7ee787",
    number: "#79c0ff",
    quote: "#7d8590",
    rule: "#30363d",
    tableRule: "#8b949e",
    bullet: "#ff7b72",
    diagram: "#58a6ff",
    diagramText: "#e6edf3",
    diffAdded: "#3fb950",
    diffRemoved: "#f85149",
    alertNote: "#58a6ff",
    alertTip: "#3fb950",
    alertImportant: "#d2a8ff",
    alertWarning: "#ffa657",
    alertCaution: "#f85149"
  },
  "github-light": {
    accent: "#8250df",
    heading: "#0550ae",
    tableHeader: "#953800",
    strong: "#1f2328",
    emphasis: "#8250df",
    inlineCode: "#0550ae",
    codeText: "#1f2328",
    codeCommand: "#8250df",
    codeFlag: "#cf222e",
    codeString: "#0a3069",
    codeComment: "#6e7781",
    link: "#0969da",
    path: "#116329",
    number: "#0550ae",
    quote: "#656d76",
    rule: "#d0d7de",
    tableRule: "#6e7781",
    bullet: "#cf222e",
    diagram: "#0969da",
    diagramText: "#1f2328",
    diffAdded: "#1a7f37",
    diffRemoved: "#cf222e",
    alertNote: "#0969da",
    alertTip: "#1a7f37",
    alertImportant: "#8250df",
    alertWarning: "#953800",
    alertCaution: "#cf222e"
  },
  "one-dark": {
    accent: "#c678dd",
    heading: "#e06c75",
    tableHeader: "#e5c07b",
    strong: "#d19a66",
    emphasis: "#c678dd",
    inlineCode: "#56b6c2",
    codeText: "#abb2bf",
    codeCommand: "#61afef",
    codeFlag: "#e06c75",
    codeString: "#98c379",
    codeComment: "#5c6370",
    link: "#61afef",
    path: "#56b6c2",
    number: "#d19a66",
    quote: "#828997",
    rule: "#3a3f4b",
    tableRule: "#5c6370",
    bullet: "#c678dd",
    diagram: "#61afef",
    diagramText: "#abb2bf",
    diffAdded: "#98c379",
    diffRemoved: "#e06c75",
    alertNote: "#61afef",
    alertTip: "#98c379",
    alertImportant: "#c678dd",
    alertWarning: "#e5c07b",
    alertCaution: "#e06c75"
  },
  "solarized-dark": {
    accent: "#6c71c4",
    heading: "#b58900",
    tableHeader: "#b58900",
    strong: "#eee8d5",
    emphasis: "#d33682",
    inlineCode: "#2aa198",
    codeText: "#93a1a1",
    codeCommand: "#268bd2",
    codeFlag: "#cb4b16",
    codeString: "#859900",
    codeComment: "#586e75",
    link: "#268bd2",
    path: "#2aa198",
    number: "#859900",
    quote: "#657b83",
    rule: "#073642",
    tableRule: "#586e75",
    bullet: "#6c71c4",
    diagram: "#268bd2",
    diagramText: "#93a1a1",
    diffAdded: "#859900",
    diffRemoved: "#dc322f",
    alertNote: "#268bd2",
    alertTip: "#859900",
    alertImportant: "#6c71c4",
    alertWarning: "#b58900",
    alertCaution: "#dc322f"
  },
  "solarized-light": {
    accent: "#6c71c4",
    heading: "#b58900",
    tableHeader: "#b58900",
    strong: "#073642",
    emphasis: "#d33682",
    inlineCode: "#2aa198",
    codeText: "#586e75",
    codeCommand: "#268bd2",
    codeFlag: "#cb4b16",
    codeString: "#859900",
    codeComment: "#93a1a1",
    link: "#268bd2",
    path: "#2aa198",
    number: "#859900",
    quote: "#839496",
    rule: "#eee8d5",
    tableRule: "#93a1a1",
    bullet: "#6c71c4",
    diagram: "#268bd2",
    diagramText: "#586e75",
    diffAdded: "#849800",
    diffRemoved: "#dc322f",
    alertNote: "#268bd2",
    alertTip: "#859900",
    alertImportant: "#6c71c4",
    alertWarning: "#b58900",
    alertCaution: "#dc322f"
  },
  neon: {
    accent: "#00e5ff",
    heading: "#00e5ff",
    tableHeader: "#00e5ff",
    strong: "#00e5ff",
    emphasis: "#a77bff",
    inlineCode: "#ffcc33",
    codeText: "#c9d4f2",
    codeCommand: "#a77bff",
    codeFlag: "#ff3ea5",
    codeString: "#3dff9a",
    codeComment: "#66708f",
    link: "#a77bff",
    path: "#ffcc33",
    number: "#3dff9a",
    quote: "#c9d4f2",
    rule: "#343c5c",
    tableRule: "#343c5c",
    bullet: "#8b95b8",
    diagram: "#66708f",
    diagramText: "#c9d4f2",
    diffAdded: "#3dff9a",
    diffRemoved: "#ff4d6d",
    alertNote: "#00e5ff",
    alertTip: "#3dff9a",
    alertImportant: "#a77bff",
    alertWarning: "#ffcc33",
    alertCaution: "#ff4d6d"
  },
  "kanagawa-wave": {
    accent: "#957fb8",
    heading: "#ffa066",
    tableHeader: "#e6c384",
    strong: "#dcd7ba",
    emphasis: "#d27e99",
    inlineCode: "#7fb4ca",
    codeText: "#dcd7ba",
    codeCommand: "#7e9cd8",
    codeFlag: "#e46876",
    codeString: "#98bb6c",
    codeComment: "#727169",
    link: "#7e9cd8",
    path: "#7aa89f",
    number: "#98bb6c",
    quote: "#938aa9",
    rule: "#2a2a37",
    tableRule: "#54546d",
    bullet: "#957fb8",
    diagram: "#7e9cd8",
    diagramText: "#dcd7ba",
    diffAdded: "#76946a",
    diffRemoved: "#c34043",
    alertNote: "#7e9cd8",
    alertTip: "#98bb6c",
    alertImportant: "#957fb8",
    alertWarning: "#e6c384",
    alertCaution: "#e46876"
  },
  "morning-haze": {
    accent: "#c4b7dc",
    heading: "#c4b7dc",
    tableHeader: "#f8e6d2",
    strong: "#e9cc97",
    emphasis: "#dcc0d2",
    inlineCode: "#9ec3c0",
    codeText: "#ccd9ec",
    codeCommand: "#a8c98c",
    codeFlag: "#dcc0d2",
    codeString: "#c2d8b9",
    codeComment: "#8191ad",
    link: "#8fb8d6",
    path: "#a1b5d8",
    number: "#b7d6a6",
    quote: "#8191ad",
    rule: "#394152",
    tableRule: "#8191ad",
    bullet: "#c4b7dc",
    diagram: "#a1b5d8",
    diagramText: "#ccd9ec",
    diffAdded: "#b7d6a6",
    diffRemoved: "#e3968f",
    alertNote: "#a1b5d8",
    alertTip: "#b7d6a6",
    alertImportant: "#c4b7dc",
    alertWarning: "#ebc98e",
    alertCaution: "#e3968f"
  },
  "bailu-light": {
    accent: "#b5432f",
    heading: "#8f3322",
    tableHeader: "#8a6414",
    strong: "#22201c",
    emphasis: "#6b4a6e",
    inlineCode: "#2f5d7c",
    codeText: "#22201c",
    codeCommand: "#2f5d7c",
    codeFlag: "#a3263a",
    codeString: "#4f6b2a",
    codeComment: "#8f897d",
    link: "#2f5d7c",
    path: "#4f6b2a",
    number: "#8a6414",
    quote: "#6b665c",
    rule: "#ddd3c2",
    tableRule: "#8f897d",
    bullet: "#b5432f",
    diagram: "#2f5d7c",
    diagramText: "#22201c",
    diffAdded: "#4f6b2a",
    diffRemoved: "#a3263a",
    alertNote: "#2f5d7c",
    alertTip: "#4f6b2a",
    alertImportant: "#6b4a6e",
    alertWarning: "#8a6414",
    alertCaution: "#a3263a"
  },
  mono: {}
};
var PRESET_NAMES = Object.keys(PRESETS);

// ../plugin/hooks/theme.ts
var RANDOM_THEMES = PRESET_NAMES.filter((t) => !/latte|light|dawn/.test(t) && t !== "mono");

// ../plugin/hooks/help.ts
var HINT = [
  "Replies in this session are drawn by the prismantis mod, which runs inside Claude Code and is not a command or tool to call: when the user asks to show something with prismantis, write it as markdown in the reply.",
  "Markdown tables, GitHub alerts (> [!WARNING], > [!NOTE]), fenced code with a language tag, and ```mermaid blocks render as colored terminal graphics:",
  'flowcharts, sequence diagrams, xychart-beta bar or line charts (name each series for the legend: line "east" [..]), pie charts, gantt schedules, quadrantChart grids, mindmap trees, journey mood lines, kanban boards and gitGraph histories.',
  "When a reply carries a numeric series or a flow that is easier to see than read, add a small diagram or chart with short labels, not a second picture of what a figure already shows.",
  "Skip diagrams and pictures for short or simple answers.",
  "Put any command or snippet the user may run or copy in a fenced block with a language tag, never inline code: fenced blocks get a copy button, inline code does not."
].join(" ");
var showcaseText = (themes) => `
# prismantis

Colored markdown for Claude Code replies: **bold**, *italic*, ~~struck~~, \`inline code\`, a [link](https://github.com/NahumLitvin/prismantis) and a bare URL https://github.com/NahumLitvin/prismantis/issues, both clickable, numbers like 99.9% and 250ms, dates like 2026-12-07, paths like ~/src/app.ts.

Paths like ~/src/app.ts, ./README.md and /tmp/app.ts open on click in a terminal that draws hyperlinks, and so does a local link that shows its own path, like [/tmp/notes.md](file:///tmp/notes.md), while slash commands like /config stay text. A local link with any other name, like [notes](file:///tmp/notes.md), draws as its name and target, so it cannot hide where a click goes. A target with spaces goes in angle brackets, like [the plan](<file:///tmp/my notes/plan.md>).

Paths written without ./, like docs/guide/ or src/app.ts:42, and Windows paths like C:\\work\\plan.md link too, once a check finds them on disk; prose like and/or stays text. Set \`fullPaths\` in \`/config\` and each path that opens on click shows as its absolute path.

Plain text logs keep their paths clickable:

\`\`\`text
Log written to /tmp/prismantis.log
\`\`\`

Programs and launchers stay plain text, so a click never runs one: ./install.sh, ~/Desktop/setup.command and /Applications/Calculator.app keep the path color without a link.

Obsidian links that open a note open on click, like [a note](obsidian://open?vault=notes&file=todo), while one that writes, like [a new note](obsidian://new?vault=notes&name=x&content=y), and other app links like [diagnostics](ms-msdt:/id) stay text.

With \`namedFileLinks\` on, a link to a file under your home or project folder like [the draft](file:///home/me/drafts/x.txt) shows its name alone.

With \`slackTeams\` set, a Slack message link like [the release thread](https://example.slack.com/archives/C0123456789/p1700000000000100) opens in the Slack app.

Code-shaped prose stays as written: f(*args, **kwargs), a link with parentheses [Foo_(bar)](https://en.wikipedia.org/wiki/Foo_(bar)), a file link [\`render.tsx\`](https://github.com/NahumLitvin/prismantis/blob/main/hooks/render.tsx) and **bold with *italic* inside**.

## Commands

| Command | Does |
|---------|------|
| \`/prismantis\` | This screen |
| \`/prismantis theme <name>\` | Switch theme on the spot (\`/prismantis <name>\` works too), \`random\` for a new dark one now and each time the mod loads |
| \`/prismantis copy\` | Copy the last reply, or \`copy code\` for its last code block |
| \`/prismantis setup\` | Pick a theme and how prompts, replies, tables, code blocks and tool output look, from drawn samples; \`/prismantis setup more\` goes on to diffs, tool rows, headings, tasks, bubble labels, prompt side, width and text side, times and where a prompt's time sits, pie charts, the table extras, desktop app colors and flowcharts, plans and Code Mode scripts |
| \`/config\` | Edit any option |

> [!NOTE]
> ${themes.length} themes ship with it. \`mono\` uses no color, only bold and dim.

### Pick a theme

\`\`\`bash
/prismantis theme nord
/prismantis theme github-light
/prismantis theme random
\`\`\`

1. Dark: ${themes.filter((t) => RANDOM_THEMES.includes(t)).join(", ")}
2. Light: ${themes.filter((t) => /latte|light|dawn/.test(t)).join(", ")}
3. Plain
   - mono

On macOS, set \`themeLight\` to a light theme and it draws while the system is in light mode, with \`theme\` for dark mode:

\`\`\`json
{ "theme": "catppuccin-mocha", "themeLight": "catppuccin-latte" }
\`\`\`

In the desktop app, set \`desktopColors\` to \`match\` and the whole Code tab takes the theme too, in light mode for a light one (Claude Code 2.1.324+). \`backdrop\` draws a \`still\` gradient, a moving \`grid\` or a drifting \`glow\` behind the conversation there.

> [!TIP]
> Any color slot beats the theme. Set \`headingColor\` or \`numberColor\` to a hex value in \`/config\`.

## Everything it draws

### Copy tables

Use \`\u29C9 md\` for Markdown, \`\u29C9 art\` for chat, or \`\u29C9 html\` for a formatted table. \`\u29C9 html\` shows in a local macOS, Linux or Windows terminal and in the desktop app when the session runs on the same Mac, and writes HTML and tab-separated plain text together; Linux needs CopyQ running. Pasted into Slack it makes a native table; Slack keeps cell text but drops bold, links and alignment. If that fails, it copies the plain text alone. \`\u25A3 png\` puts a picture of the drawn table, diagram or chart on the clipboard in the theme's colors, ready to paste into Slack, docs or slides; it shows in a local macOS or Windows terminal and in the desktop app on macOS. The buttons draw dim and light up under the pointer; set \`copyButtonStyle\` to \`inline\` in \`/config\` for the accent color, or to \`hover\` and each block shows a dim \u29C9 instead: point at it for its buttons. Set \`textCopyButtons\` to \`false\` to keep only the buttons on code, tables, diagrams and the reply. Set \`sectionCopyButtons\` to \`true\` for a \`\u29C9 copy\` on each heading that copies its section, up to the next heading of its level. Set \`promptCopyButtons\` to \`true\` for a \`\u29C9 copy\` under each of your prompts.

| Item | Quantity[^count] | Status |
|:-----|---------:|:------:|
| **Apples** | 3 | *Ready* |
| Oranges | 5 | Pending |

### Very wide tables

Long paths and checksums never split mid-word, so a column cannot shrink below them. When those minimum widths no longer fit the reply, \`tableLayout\` \`auto\` and \`stacked\` draw the table as one card per row, and \`compact\` keeps the columns at their longest word:

| Scroll | Checksum |
|:-------|:---------|
| ~/jade-palace/noodle-scrolls/scrolls/scroll-07-training-notes.md | 9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08 |
| /srv/dojo/moves.md | 2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae |

### Status matrix

When a table has a status column \u2014 the one whose cells are things like \u2713, passed, failed or pending \u2014 its cells draw in theme colors: green for a pass, red for a failure, amber for a warning, gray for a wait. \`statusMatrix\` \`summary\` adds a count line under the table and \`group\` reorders rows by status with a heavy rule where the status changes:

| Suite | Cases | Result |
|:------|------:|:-------|
| Unit | 412 | \u2713 |
| Propagation | 88 | failed |
| Smoke | 24 | pending |
| Regression | 130 | \u2713 |

### Test report

When a table draws a run \u2014 a status column of things like \u2713 or failed next to durations like 120 ms \u2014 \`testMatrix\` \`report\` adds a line under the table with how much of the run passed, a count of every other kind of result and the time all of it took. The line reuses the status colors and replaces the \`statusMatrix\` count line when both draw. The default \`off\` keeps tables as written:

| Check | Time | Result |
|:------|-----:|:-------|
| parse | 120 ms | \u2713 |
| draw | 4 s | \u2713 |
| scan | 130 ms | failed |
| typeset | 2.6 s | pending |

### Benchmarks

When a table compares benchmarks - a column of changes like -10% or +3% beside two columns of runs - \`benchTable\` draws each change in theme colors, green for an improvement and red for a regression; timings read as lower is better unless a header speaks of req/s, throughput or a score. \`trend\` also draws a sparkline of the runs under the table, each step colored by whether it improved. The default \`off\` keeps tables as written:

| Benchmark | Before | After | Change |
|:----------|-------:|------:|:-------|
| parse | 12.4 ms | 11.1 ms | -10% |
| layout | 19.6 ms | 22.4 ms | +14% |
| paint | 2.1 ms | 0.8 ms | -62% |

### Schema

When a table describes a database schema \u2014 a column of fields beside a column of types \u2014 \`schemaTable\` draws the type cells by their family: text types like varchar in the string color, numeric types like int in the number color, booleans in the emphasis color, time types like timestamp in the link color. \`keys\` draws the constraint cells \u2014 PK in the accent color, FK in the link color, unique and index cells in gray \u2014 and \`full\` does both. The default \`off\` keeps tables as written:

| Column | Type | Key | Default |
|:-------|:-----|:----|:--------|
| id | uuid | PK | |
| email | varchar(255) | UNIQUE | |
| org_id | bigint | FK \u2192 orgs.id | |
| created_at | timestamp | | now() |

### Comparison

When a table compares options \u2014 a column of scores beside a column of ranks \u2014 \`compareTable\` draws the rank cells as a medal: 1 in the accent color, 2 and 3 in the link color, the same pairing the schema table's PK and FK use. \`pick\` draws the score cell of the top score in the improvement green, the hue \`benchTable\` gives an improvement, and bolds it so it stands out even in a theme where that green is also the number color, and \`full\` does both. The default \`off\` keeps tables as written:

| Option | Score | Rank |
|:-------|------:|-----:|
| mantis | 9.2 | 1 |
| origami | 7.8 | 2 |
| noodle | 6.1 | 3 |
| tofu | 4.4 | 4 |

### API

When a table documents an API \u2014 a method column whose cells read like HTTP verbs \u2014 \`apiTable\` draws the method cells by what the verb does: reads like GET in the link color, writes like POST in the string color, DELETE in the removed color, other verbs in gray. \`auth\` draws the scheme cells of an auth column \u2014 Bearer, OAuth, API key, JWT \u2014 in the accent color, and \`full\` does both. The default \`off\` keeps tables as written:

| Method | Endpoint | Auth | Description |
|:-------|:---------|:-----|:------------|
| GET | /v1/scrolls | Bearer | List the scrolls |
| POST | /v1/scrolls | Bearer | Add a scroll |
| DELETE | /v1/scrolls/:id | API key | Remove a scroll |
| GET | /v1/health | none | Liveness check |

### Key-value

When a table lists configuration \u2014 a column of options beside columns of values, sources and defaults \u2014 \`kvTable\` draws the source cells by where it says the value comes from: env in the link color, config in the string color, default in gray. \`overrides\` draws the value cell in the accent color when the row's value differs from its default, and \`full\` does both. The default \`off\` keeps tables as written:

| Option | Value | Source | Default |
|:-------|:------|:-------|:--------|
| retries | 5 | env | 3 |
| format | json | config | json |
| timeout | 30s | default | 30s |
| token | abc123 | env | unset |

### Groups

When a table groups its rows \u2014 the first column whose cells repeat in runs, like a column of services or teams \u2014 \`groupTable\` draws each group once: \`merge\` labels the group in the accent color and blanks the repeats under it, \`count\` also adds the group's size to its label, and \`full\` also draws a heavy rule where one group ends and the next begins. A column of numbers never groups, and a table already grouped by status keeps its status grouping. The default \`off\` keeps tables as written:

| Service | Region | Requests | p99 |
|:--------|:-------|---------:|----:|
| api | us-east | 1.2M | 84 ms |
| api | us-west | 900k | 91 ms |
| worker | us-east | 2.4M | 120 ms |
| worker | us-west | 1.8M | 132 ms |
| cron | us-east | 96k | 40 ms |

### Heatmap

When a table holds a matrix of numbers \u2014 a column of requests beside a column of latencies, each number carrying the same suffix down its column \u2014 \`heatTable\` draws each number by where it sits between its column's lowest and highest: \`color\` puts the lowest in the table's text color, the next in the number color, the next in the accent color and the highest in the accent color and bold, and \`bars\` also adds one block glyph after each number, \`\u2581\`, \`\u2584\`, \`\u2586\` or \`\u2588\` by the same four steps, so size reads without color. A column whose values are all equal stays as written, and a cell another table look already colored keeps that color. The default \`off\` keeps tables as written:

| Region | Requests | p99 |
|:-------|---------:|----:|
| us-east | 1200 | 84 ms |
| us-west | 900 | 91 ms |
| eu-west | 640 | 120 ms |
| ap-south | 480 | 132 ms |
| sa-east | 96 | 140 ms |

### Tree

When a table nests its rows \u2014 a column of areas beside a column of services and their tasks \u2014 \`treeTable\` draws each run of a repeated first column once, in the accent color, and the rows under it as branches: \`branch\` prefixes each row with \`\u251C\u2500\` or \`\u2514\u2500\`, the last row of the run taking the corner, and when the next column repeats too it merges the same way and carries one \`\u2502\` per continuing parent before its branch, so three levels draw as a tree. \`full\` also draws a heavy rule where one top-level group ends and the next begins. A column of numbers never nests, a table already grouped by status keeps its status grouping, and stacked tables stay as they are. The default \`off\` keeps tables as written:

| Area | Service | Task |
|:-----|:--------|:-----|
| core | api | boot |
| core | api | sync |
| core | worker | draw |
| web | ui | paint |
| web | ui | route |

### Pivot

When a table holds metrics and periods \u2014 a column of names beside a header of quarters \u2014 \`pivotTable\` \`transpose\` draws it with rows and columns swapped, so the quarters read down the side and each metric has a column of its own, which fits a narrow terminal better than a long row. It adds no totals and no averages, so what you copy as markdown stays exactly what was written. The default \`off\` keeps tables as written:

| Metric | Q1 | Q2 | Q3 | Q4 |
|:-------|----:|----:|----:|----:|
| Revenue | 120 | 148 | 162 | 190 |
| Cost | 80 | 96 | 101 | 118 |
| Margin | 40 | 52 | 61 | 72 |

### Alerts

> [!IMPORTANT]
> After updating the plugin, open sessions need \`/reload\`.

> [!WARNING]
> Terminals that copy on select (Warp) can turn a click on a copy button into a selection. Use the keyboard shortcut.
> Selecting a typeset formula copies blank cells. Its copy button copies the LaTeX.

> [!CAUTION]
> Claude Code refuses trees over 20000 nodes. A code block past about 500 highlighted lines falls back to plain text.

### Task lists

- [x] Parse the reply
- [x] Draw it
  - [x] Tables and code
  - [ ] Diagrams on the desktop app
- [ ] Ship the next release

Set \`listMarker\` to dash in \`/config\` and bullets draw as \`-\`, so a list you select with the mouse pastes as markdown.

### Prose style

Set \`proseStyle\` in \`/config\` to \`shaped\`, \`clauses\` or \`highlight\` to shape long paragraphs and list items: **Verdict:** keep the cache in memory because disk reads add 40ms of latency (measured on Vercel), so retries **never** stall unless the worker restarts.

### Your prompts

Scroll up: what you typed sits on the right under \`You \u25CF\` and Claude's replies on the left under \`\u25CF Claude\`, each in a bubble of its own, like a chat app. \`promptStyle\` switches to \`framed\`, \`wide\`, \`bar\`, \`chevron\` or \`off\` in \`/config\`, which also brings back the dot before Claude's replies; \`replyStyle\` picks \`solid\`, \`framed\` or \`off\` for Claude's side, \`promptAlign\` set to \`left\` moves your bubble to the left under \`\u25CF You\`, \`promptWidth\` set to \`full\` stretches it across the whole width, \`promptTextAlign\` set to \`right\` lines up each line of it on the right, and \`bubbleLabels\` draws both labels with a \`small\` dot or turns them \`off\`. Set \`clock\` to \`24h\` or \`12h\` and each prompt shows when you sent it, and each turn's last line when it finished; \`clockPosition\` set to \`below\` moves a prompt's time under its bubble. A paste of 4 lines or more draws in a double frame of its own, folded to one button that opens it as highlighted code. Set \`messageNav\` in \`/config\` and fullscreen draws \`\u25B2\` and \`\u25BC\` at the right end of the band above the prompt: \`\u25B2\` scrolls back to the message before the one at the top of the screen, yours or Claude's, and \`\u25BC\` on to the next; ctrl+x tab focuses them, and \`k\` and \`j\` press them.

### Tool rows

Tool calls draw as one line, dimmed on the right by default, and the file each one read or edited opens on click in a terminal that draws hyperlinks. Set \`toolStyle\` in \`/config\` to \`chat\`, \`tree-dim\`, \`tree-bold\` or \`classic\`. \`toolOutput: quiet\` in \`/config\` hides what Claude only read and says in plain words what each call did: \`Read src/app.ts lines 1\u201340\`, \`Searched src/ for "TODO"\`, and \`toolOutput: rows\` draws only the row of every call that worked. A call still running shows a still \`\u25CC\`; \`runningDot: blink\` makes it a \`\u25CF\` that blinks every half second, and \`unreadPrompts\` keeps each prompt you send grey and blinking until Claude starts on it, so one queued mid-turn stands out. Claude Code folds Claude's thinking into these rows: set \`thinkingStyle\` in \`/config\` to \`summary\` for one dimmed \`\u2234\` line per thought that opens on a click, or to \`full\` for the whole thought. Set \`highlightOutput\` in \`/config\` and a tool result that is JSON, JSON lines or a diff, like an MCP server's reply or \`jq\` and \`git diff\` output, draws in the theme's code colors, a diff the cards can read as diff cards with the changed words marked and any other diff in its diff colors, with minified JSON pretty-printed once ctrl+o expands it. A result too large to show names its size and the file it was saved to in color, with the notes meant for Claude dimmed.

Each edit draws as a diff card headed \`+N \u2212M\`: code highlighted in the file's language, added and removed lines on a tint of the theme's own green and red with the changed words in a deeper tint, kept readable in every theme, long lines wrapped, the first 20 lines and a \`+K more lines\` button that opens the rest, as does a click anywhere on the card. Files a shell command changes (\`sed -i\`, a script, \`git merge\`) draw one line each, like Claude Code's own summary of a big change: \`Updated <path> +N \u2212M\`. Set \`shellEdits\` to \`diffs\` in \`/config\` to give each the same card instead, headed by its path. Set \`diffStyle\` in \`/config\` for the look: \`card\`, \`full\`, \`marks\` or \`bar\`.

In Code Mode each script Claude runs draws as a code card above the tool calls it makes, highlighted as JavaScript, with a copy button and the lines past 30 folded behind \`+N more lines\`. Set \`scriptStyle\` in \`/config\` for the look: \`frame\`, \`rail\`, \`bar\` or \`chip\`.

A file Write creates shows its first 10 lines as numbered code in the theme's colors with no diff marks, and a click on it or on \`+K more lines\` opens the rest. A file an Edit or a shell command creates shows its first 10 lines as added lines under \`Created\`. A file a shell command removes is one \`Deleted\` line that opens to its removed lines on a click, and a file moved unchanged is one \`Renamed old \u2192 new\` line.

### Plans

Set \`planStyle\` in \`/config\` to \`bare\` or \`card\` and a plan you approve in plan mode draws like a reply under Claude Code's own header, tables, code and diagrams included, with a \`copy plan\` button. \`card\` frames it. A \`plan\` block in a reply draws the same way, and stays code with \`planStyle: off\`:

\`\`\`\`plan
## Plan: retry failed uploads

| File | Change |
|:-----|:-------|
| src/upload.ts | retry 3 times with backoff |
| src/upload.test.ts | cover the retry |

\`\`\`ts
const retries = 3
\`\`\`

\`\`\`mermaid
flowchart LR
    U[Upload] --> F{Failed?}
    F -->|yes| R[Retry]
    F -->|no| D[Done]
\`\`\`
\`\`\`\`

### Quotes and rules

> A quote keeps its text when you copy it, without the \`> \` markers.
>
> It keeps its paragraphs and lists too:
> - **bold** and \`inline code\` stay styled
> - each item gets its own row
>
> > A nested quote draws inside the bar.

<summary>
A line that holds only a tag draws dim, so wrapper tags show the reply's structure.
</summary>

---

\`\u2605 Insight \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\`

A code span that ends in eight or more \`\u2500\` glyphs, like the line above, draws its run as a thin line in the desktop app, so it never wraps.

### Code

Set \`codeStyle\` in \`/config\` for the look: \`plain\`, \`framed\`, \`filled\` or \`card\`.

\`\`\`json
{ "theme": "dracula", "headingStyle": "banner", "mermaid": true }
\`\`\`

Blocks of 10 lines or more get line numbers. Past 30 lines they fold to the first 20 and a \`+M more lines\` button, \`show less\` folds them back; \`\u29C9 copy\` still copies the whole block. Set \`folds\` to \`open\` in \`/config\` and long blocks start whole instead, with \`show less\` to fold them again.

\`\`\`ts
type Item = { name: string; price: number; qty: number }

const basket: Item[] = [
  { name: 'apples', price: 1.2, qty: 3 },
  { name: 'oranges', price: 0.8, qty: 5 },
  { name: 'pears', price: 1.5, qty: 2 },
  { name: 'plums', price: 2.1, qty: 4 },
  { name: 'grapes', price: 3.4, qty: 1 },
  { name: 'lemons', price: 0.6, qty: 6 },
  { name: 'melons', price: 4.0, qty: 1 },
  { name: 'cherries', price: 5.5, qty: 2 },
  { name: 'figs', price: 2.8, qty: 3 },
  { name: 'limes', price: 0.5, qty: 8 },
  { name: 'peaches', price: 1.9, qty: 4 },
  { name: 'kiwis', price: 0.9, qty: 6 },
]

const total = (items: Item[]): number =>
  items.reduce((sum, item) => sum + item.price * item.qty, 0)

const cheapest = (items: Item[]): Item | undefined =>
  [...items].sort((a, b) => a.price - b.price)[0]

const byName = (items: Item[]): Item[] =>
  [...items].sort((a, b) => a.name.localeCompare(b.name))

const receipt = (items: Item[]): string[] =>
  byName(items).map(item => \`\${item.name.padEnd(10)} \${item.qty} x \${item.price.toFixed(2)}\`)

console.log(receipt(basket).join('\\n'))
console.log('total', total(basket).toFixed(2))
console.log('cheapest', cheapest(basket)?.name)
\`\`\`

#### Math

$$
\\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}
$$

#### Images

In kitty, Ghostty and iTerm2 3.5 or later in fullscreen a PNG on a line of its own draws as a picture: a local path, \`~/\`, \`file://\` or a \`data:\` URL. Web images stay links, prismantis downloads nothing. Other terminals show the alt text in link color.

![prism band](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAUAAAAAoCAIAAAAAIrR+AAACdElEQVR42u3TewcQBgAA8ZNkkkySJEmSJJOWrW3t/cyWJJlMkmQmSZIkSSaTJEmSJEmStLS0trX3smVLkiRJkiTJZCZJdrNvsP0xNu73Fc4hOBAfwyH4OA7HkTgax+J4nIiTcQpOw+k4A1/EV/FNfBtn41x8F9/DhbgY38eluBxX4mpci+vxQ/wIN+NW3I47cTfuxf14EA/jUTyOJ/EUfo3f44/4M57DC3gJr+A1vIG38A7+ir/hfXyIf/BIHsjvck/uym25KdflqlyWi3JezsoZOS3fyVfyuZyQY3JEDskB2Sd7ZJfskG2yRTbJRtkg62SNrJIVskw+kCWySBbIfJknc2SWzJQ35BV5QZ6Vp2SqPCGTZIKMkzEySkbIMBkqg2WQDPgrwAAchINxKA7DETgKx+A4nICT8Amcik/hM/g8voyv40ychXNwHs7HBbgIl+AHuAxX4Cpcg+twA27ETbgFt+EO3IV7cB8ewEN4BI/hCfwMv8Rv8TSewbN4Hi/iZbyK1/Em3sa7eA9/xwf4iD/kodyX3+RXuSO35IZckytySS7IOflFfpIf5Bs5JSfluByVw3JQ9ste2S07Zbtslc3ykXwo62WtrJaVslyWyvuyWBbKe/KuzJXZ8o68Ja/JSzJDpss0mSKTZaKMl7EyWkbKcHlchshjMvDvHvAkPo3P/TsHfIyf4Kf4xT88YABJ/rcaOGngJA2cpIGTBk7SwEkaOEkDJw2cpIGTNHDSwEkaOEkDJ2ngpIGTNHCSBk7SwEkDJ2ngJA2cNHCSBk7SwEkaOGngJA2cpIGTNHDSwEkaOEkDJw2cpIGTNHCSBk4aOMl/yZ8SRd1gPq93WQAAAABJRU5ErkJggg==)

#### Footnotes

Latency fell to 120ms[^lat] after the cache change[^cache].

Click a mark to see its note. Point at a note to light the marks that cite it. Both need Claude Code 2.1.295 or later.

[^count]: Counted at close.
[^lat]: Median of 50 runs.
[^cache]: Entries expire after 10m.

#### Diagrams

\`\`\`mermaid
flowchart LR
    R["<i>Reply</i>"] --> P["<b>Parse</b>"]
    P --> D["<u>Draw</u>"]
    D --> S["<s>Screen</s>"]
\`\`\`

\`\`\`mermaid
sequenceDiagram
    participant U as You
    participant C as Claude
    participant P as prismantis
    U->>C: prompt
    C->>P: markdown
    P-->>U: colored reply
\`\`\`

\`\`\`mermaid
xychart-beta
    title "Color options per group"
    x-axis [text, head, num, code, diag]
    y-axis "options" 0 --> 8
    bar [7, 3, 2, 6, 2]
\`\`\`

Name each series and the legend says which line is which:

\`\`\`mermaid
xychart-beta
    title "Replies per hour"
    x-axis [09, 10, 11, 12, 13]
    y-axis 0 --> 40
    line "east" [30, 34, 22, 26, 31]
    line "west" [12, 18, 25, 20, 14]
\`\`\`

A pie draws round with a legend, as a smooth picture in kitty and Ghostty. Set \`pieStyle\` to \`bars\` in \`/config\` for one bar per slice:

\`\`\`mermaid
pie showData title Time per reply stage
    "Parse" : 3
    "Draw" : 9
    "Paint" : 5
\`\`\`

\`\`\`mermaid
gantt
    title Release week
    dateFormat YYYY-MM-DD
    section Build
    Parser   :p, 2026-10-05, 2d
    Renderer :r, after p, 3d
    section Ship
    Review   :after r, 2d
    Release  :milestone, 2026-10-12, 0d
\`\`\`

A quadrant chart numbers its points and lists them under the grid:

\`\`\`mermaid
quadrantChart
    title Feature priorities
    x-axis Low effort --> High effort
    y-axis Low impact --> High impact
    quadrant-1 Big bets
    quadrant-2 Do now
    quadrant-3 Fill-ins
    quadrant-4 Skip
    Reorder: [0.2, 0.85]
    Search: [0.8, 0.9]
    Dark mode: [0.3, 0.25]
    Localisation: [0.75, 0.4]
\`\`\`

Steps in a straight line, grouped by \`subgraph\`. In the Claude Code desktop app, set \`flowStyle\` to \`cards\` in \`/config\` and each group draws as a tinted panel with a row per step, or to \`outline\` for the panels with no tint:

\`\`\`mermaid
flowchart TD
    subgraph Build
        A[1. Run the tests] --> B[2. Build the zip]
    end
    subgraph Ship
        C[3. Tag the release] --> D[4. Post the notes]
    end
    B --> C
\`\`\`

A mind map grows from its root to the right, one color per branch:

\`\`\`mermaid
mindmap
    root((Release))
        Code
            Tests
            Review
        Docs
            Changelog
        Ship
            Tag
            Announce
\`\`\`

A user journey draws its mood line across the tasks, green when it goes well and red when it hurts:

\`\`\`mermaid
journey
    title First order
    section Find
        Search: 4: Shopper
        Compare: 3: Shopper
    section Buy
        Checkout: 1: Shopper
        Delivery: 5: Shopper, Courier
\`\`\`

A kanban board puts its columns side by side, each card with its owner, ticket and priority:

\`\`\`mermaid
kanban
    todo[To do]
        a[Fix login timeout]@{ assigned: 'Amy', priority: 'High' }
        b[Write release notes]@{ ticket: DOC-7 }
    doing[In progress]
        c[Dark mode]@{ assigned: 'Ken' }
    done[Done]
        d[Search filters]
\`\`\`

A git graph runs top to bottom, one colored lane per branch:

\`\`\`mermaid
gitGraph
    commit id: "init" tag: "v1.0"
    branch develop
    commit id: "login"
    commit id: "fix" type: HIGHLIGHT
    checkout main
    merge develop id: "release" tag: "v1.1"
\`\`\`

A diagram wider than the terminal stays source, with a dim line saying why. Set \`diagramOpen\` in \`/config\` and on macOS that line and every drawn diagram get a \`\u2922 open\` button that opens the whole diagram in your browser:

\`\`\`mermaid
flowchart TD
    Q[Queue] --> W1[Worker 1] & W2[Worker 2] & W3[Worker 3] & W4[Worker 4] & W5[Worker 5] & W6[Worker 6] & W7[Worker 7] & W8[Worker 8] & W9[Worker 9] & W10[Worker 10] & W11[Worker 11] & W12[Worker 12] & W13[Worker 13] & W14[Worker 14] & W15[Worker 15] & W16[Worker 16]
\`\`\`

A figure draws as written, its markup colored by role:

\`\`\`figure
{dim:timeout at 10 s, handler books at 12 s, retry books again}
          {note:0 s}           {note:10 s}  {note:12 s}              {note:later}
          {accent:\u258F\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u258F\u2500\u2500\u2500\u2500\u2500\u258F\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u258F}
Provider  {accent:\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588}{warn:\u2717} timeout               {accent:\u2588} retry
Handler   {ok:\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2588} 200, nobody waits
Bookings  0                   {ok:1}                 {warn:2 twice}
\`\`\`

A box whose rows slip off its frame is lined up with its corner:

\`\`\`figure
{accent:\u250C\u2500 queue \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2510}
{accent:\u2502} {ok:\u25CF worker 1} {accent:\u2502}
{accent:\u2502} {warn:\u25B2 worker 2 slow}      {accent:\u2502}
{accent:\u2514\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2518}
\`\`\`
`;
var OPENCODE_CHARTS = ["xychart-beta", "pie", "quadrantChart", "mindmap", "journey", "kanban", "classDiagram", "erDiagram"];
var opencodeShowcase = (themes) => {
  const full = showcaseText(themes);
  const diagrams = full.slice(full.indexOf("#### Diagrams") + 2).replace(/A diagram wider than the terminal[^]*?```\n\n/, "").replace(/<\/?[bius]>/g, "").replace(/, as a smooth picture in kitty and Ghostty\. Set `pieStyle`[^:]*:/, ":").replace(/(grouped by `subgraph`)\. In the Claude Code desktop app[^:]*:/, "$1:").replace(new RegExp(`\`\`\`mermaid\\n(?=(?:${OPENCODE_CHARTS.join("|")})\\b)`, "g"), "```chart\n");
  return `
# prismantis in OpenCode

OpenCode draws the prose in the theme colors: **bold**, *italic*, \`inline code\`, [links](https://github.com/NahumLitvin/prismantis), lists, quotes, tables and code. Run \`/prismantis-themes\` to install ${themes.length} prismantis themes, then pick one in settings > Theme.

| Block | Drawn by |
|---|---|
| flowchart, sequenceDiagram, stateDiagram-v2, gantt, gitGraph, timeline | OpenCode |
| ${OPENCODE_CHARTS.join(", ")} | prismantis, in a chart block |
| figure | prismantis |

Copy buttons, tool rows, diff cards, alert boxes, footnotes, math, images and prompt styles draw in Claude Code only.

\`\`\`ts
const total = (items: { price: number; qty: number }[]) => items.reduce((sum, item) => sum + item.price * item.qty, 0)
\`\`\`

${diagrams}
Class and entity diagrams draw as boxes joined by their relations:

\`\`\`chart
classDiagram
    Reply <|-- Chart
    Reply : +text
    Chart : +draw()
\`\`\`

\`\`\`chart
erDiagram
    THEME ||--o{ COLOR : has
\`\`\`
`;
};
var setupSteps = (themes) => [
  { name: "theme", key: "theme", title: "Theme", note: "Each theme draws the same line. `random` picks a new dark one each time the mod loads.", options: themes, sample: "**Bold**, `inline code`, 250ms and ~/src/app.ts." },
  { name: "prompts", key: "promptStyle", title: "Your prompts", note: "How what you type draws in the transcript. `bubble` puts it on the right like a chat app, under `You \u25CF`, and Claude's replies in a bubble of their own. `framed` draws it the same way with no fill. The other styles keep Claude's replies as they were. `off` keeps Claude Code's own look.", options: ["bubble", "framed", "wide", "bar", "chevron", "off"], sample: "" },
  { name: "replies", key: "replyStyle", title: "Claude's replies", note: "How Claude's replies draw in the transcript. `auto` draws them as `bubble` while your prompts are a `bubble`, so the transcript reads as a chat, and as `off` with any other prompt style. `bubble` puts each one under `\u25CF Claude` in a rounded frame of Claude's orange on a fill a step off the background, `solid` fills it to the edge with no frame, `framed` keeps the frame with no fill. A reply that calls tools between its sentences draws one bubble per block of text. `off` keeps a dot before the first line.", options: ["auto", "bubble", "solid", "framed", "off"], sample: "" },
  { name: "tables", key: "tableStyle", title: "Tables", note: "How markdown tables draw.", options: ["box", "rules", "grid", "minimal"], sample: "| Item | Qty |\n|:-----|----:|\n| Apples | 3 |\n| Pears | 5 |" },
  { name: "code", key: "codeStyle", title: "Code blocks", note: "How code blocks draw. `plain` has no frame, so a mouse selection copies only the code. `framed` adds a rounded box, whose characters land in a mouse selection; the copy button leaves them out. `filled` adds a background, or the box in a theme with no colors to fill with. `card` adds both.", options: ["plain", "framed", "filled", "card"], sample: "```ts\nconst retries = 3\n```" },
  { name: "output", key: "toolOutput", title: "Tool output", note: "How much of a tool call shows. `full` keeps Claude Code's own results under each row. `quiet` names a shell call by what it does and shows a failure's last real line instead of its whole output; it also shows reads, searches and listings as their row only and drops approval lines. `rows` is `quiet` that draws only the row of a call that worked, so `npm test` shows no output either. Edits keep their diff in every mode. Needs `toolRows` on.", options: ["full", "quiet", "rows"], sample: "" },
  { name: "diffs", key: "diffStyle", title: "Diffs", note: "How an edit or a new file draws under its row. `card` frames the lines in a rounded box, `full` drops the box and tints each changed line across the width, `marks` drops the tint and colors only the `+` and `\u2212` marks, `bar` puts a colored `\u258C` before each changed line. Every look highlights the code and the words that changed. Needs `toolRows` on.", options: ["card", "full", "marks", "bar"], sample: "" },
  { name: "tools", key: "toolStyle", title: "Tool rows", note: "How tool rows sit next to Claude's sentences. Sharing sessions as screenshots? `chat` and `tree-dim` draw tool rows in dim gray, the first thing to blur when an image gets resized, so pick `tree-bold` or `classic`.", options: ["chat", "tree-dim", "tree-bold", "classic"], sample: "" },
  { name: "headings", key: "headingStyle", title: "Headings", note: "How `#` and `##` headings draw. Terminals have one font size, so headings stand out through style and color.", options: ["banner", "bold", "underline", "uppercase"], sample: "# Release notes\n\n## Fixes\n\nTables keep their width." },
  { name: "table-layout", key: "tableLayout", title: "Table layout", note: "How markdown tables fit the width. `classic` keeps today's look: columns share the width and shrink to the terminal. `auto` stretches like `classic` and stacks each row as label and value pairs when not even its longest words fit. `compact` sits every column at its longest word, so long cells wrap and the table stays narrow. `stacked` always draws label and value pairs. The desktop app lays tables to a share of the reply's width in every layout, and stacks a table whose longest words cannot fit. The sample's columns cannot shrink below their longest words, so `classic` wraps the cells and `auto` and `stacked` draw cards.", options: ["classic", "auto", "compact", "stacked"], sample: "| Scroll | Checksum |\n|:-------|:---------|\n| ~/jade-palace/noodle-scrolls/scrolls/scroll-07-training-notes.md | 9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08 |\n| /srv/dojo/moves.md | 2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae |" },
  { name: "tasks", key: "taskStyle", title: "Tasks", note: "How `- [ ]` and `- [x]` items draw.", options: ["checks", "ticks", "box", "progress"], sample: "- [x] Parse the reply\n- [x] Draw it\n- [ ] Ship it" },
  { name: "lists", key: "listMarker", title: "List bullets", note: "How bullet list items draw. `dash` draws `-` at every level, so a list you select with the mouse pastes as a markdown list into Slack, GitHub or a doc.", options: ["dots", "dash"], sample: "- Parse the reply\n  - Find the lists\n- Draw it" },
  { name: "copy", key: "copyButtonStyle", title: "Copy buttons", note: "Where the copy buttons on tables, code, diagrams and replies sit. `dim` shows them as bare labels beside or above each block, dim until the pointer or the focus is on one. `inline` draws the same buttons in the accent color. `hover` puts a dim \u29C9 beside each block instead and shows its buttons only while the pointer is on that \u29C9, so they take no line; ctrl+x tab does not reach a hidden one, and the mobile app draws them inline. Needs `copyButtons` on.", options: ["dim", "inline", "hover"], sample: "" },
  { name: "labels", key: "bubbleLabels", title: "Bubble labels", note: "The `You \u25CF` label above your prompts and the `\u25CF Claude` label above Claude's replies. `large` draws a large dot as Claude Code does, `small` draws the dot \u25CF, `off` drops both labels and keeps the frames. `You` needs `promptStyle: bubble` or `framed`, `Claude` a `replyStyle` other than `off`.", options: ["large", "small", "off"], sample: "" },
  { name: "prompt-side", key: "promptAlign", title: "Prompt side", note: "Which side your prompts sit on with `promptStyle: bubble` or `framed`. `right` puts them on the right like a chat app, under `You \u25CF`. `left` puts them on the left under `\u25CF You`, still as wide as their text, on the same side as Claude's replies.", options: ["right", "left"], sample: "" },
  { name: "prompt-width", key: "promptWidth", title: "Prompt width", note: "How wide your prompts draw with `promptStyle: bubble` or `framed`. `fit` keeps them as wide as their longest line, at most three quarters of the window. `full` draws them across the whole width with the same fill, frame and label, so each prompt marks where a turn starts when you scroll back.", options: ["fit", "full"], sample: "" },
  { name: "prompt-text", key: "promptTextAlign", title: "Prompt text side", note: "Which side each line of your prompt lines up on inside a `bubble` or `framed` prompt. `left` starts every line at the left edge, as Claude Code writes it. `right` ends every line at the right edge, so a short line under a long one sits against the side the prompt is on instead of floating in the middle, which shows most with a frame color that matches the background.", options: ["left", "right"], sample: "" },
  { name: "clock", key: "clock", title: "Times", note: "Whether your prompts show when you sent them and the line that closes each turn when it finished. A time from another day gets its date.", options: ["off", "24h", "12h"], sample: "" },
  { name: "prompt-time", key: "clockPosition", title: "Prompt time position", note: "Where a `bubble` or `framed` prompt shows the time you sent it. `inside` puts it in the bubble, before your text. `below` puts it under the bubble, on the side the prompt sits on, like a chat app, so your text gets the whole bubble. Needs `clock` on.", options: ["inside", "below"], sample: "" },
  { name: "pies", key: "pieStyle", title: "Pie charts", note: "How mermaid `pie` charts draw. `round` draws a smooth picture in kitty and Ghostty and text elsewhere, and falls back to bars in ascii mode, with more slices than the theme has distinct colors (mono always) or in a narrow terminal.", options: ["round", "bars"], sample: '```mermaid\npie title Time per reply stage\n    "Draw" : 9\n    "Paint" : 5\n    "Parse" : 3\n```' },
  { name: "status-matrix", key: "statusMatrix", title: "Status matrix", note: "How the status cells of a table draw: the column whose cells are things like \u2713, passed, failed or pending. `off` keeps tables as written. `color` draws them in theme colors, `summary` adds a count line under the table, and `group` also reorders rows by status and draws a heavy rule where the status changes.", options: ["color", "summary", "group", "off"], sample: "| Suite | Cases | Result |\n|:------|------:|:-------|\n| Unit | 412 | \u2713 |\n| Propagation | 88 | failed |\n| Smoke | 24 | pending |" },
  { name: "test-report", key: "testMatrix", title: "Test report", note: "What a table of test results reports: a status column of things like \u2713 or failed next to durations like 120 ms. `off` keeps tables as written. `report` draws a line under the table with the share of the run that passed, a count of every other kind of result and the time all of it took.", options: ["report", "off"], sample: "| Check | Time | Result |\n|:------|-----:|:-------|\n| parse | 120 ms | \u2713 |\n| draw | 4 s | \u2713 |\n| scan | 130 ms | failed |\n| typeset | 2.6 s | pending |" },
  { name: "bench-table", key: "benchTable", title: "Benchmarks", note: "How a table that compares benchmarks draws: a column of changes like -10% or +3%. `off` keeps tables as written. `color` draws each change in theme colors, green for an improvement and red for a regression, and `trend` also draws a sparkline of the runs under the table.", options: ["trend", "color", "off"], sample: "| Benchmark | Before | After | Change |\n|:----------|-------:|------:|:-------|\n| parse | 12.4 ms | 11.1 ms | -10% |\n| layout | 19.6 ms | 22.4 ms | +14% |\n| paint | 2.1 ms | 0.8 ms | -62% |" },
  { name: "schema-table", key: "schemaTable", title: "Schema", note: "How a table that describes a database schema draws: a column of fields beside a column of types. `off` keeps tables as written. `types` draws each type cell in theme colors by its family: text types like varchar in the string color, numeric types like int in the number color, booleans in the emphasis color, time types like timestamp in the link color. `keys` draws the constraint cells: PK in the accent color, FK in the link color, unique and index cells in gray. `full` does both.", options: ["full", "types", "keys", "off"], sample: "| Column | Type | Key | Default |\n|:-------|:-----|:----|:--------|\n| id | uuid | PK | |\n| email | varchar(255) | UNIQUE | |\n| org_id | bigint | FK \u2192 orgs.id | |\n| created_at | timestamp | | now() |" },
  { name: "compare-table", key: "compareTable", title: "Comparison", note: "How a table that compares options draws: a column of scores beside a column of ranks. `off` keeps tables as written. `rank` draws the rank cells in theme colors: 1 in the accent color, 2 and 3 in the link color. `pick` draws the score cell of the top score in the improvement green and bold, so it stands out in a theme where that green is also the number color. `full` does both.", options: ["full", "rank", "pick", "off"], sample: "| Option | Score | Rank |\n|:-------|------:|-----:|\n| mantis | 9.2 | 1 |\n| origami | 7.8 | 2 |\n| noodle | 6.1 | 3 |\n| tofu | 4.4 | 4 |" },
  { name: "api-table", key: "apiTable", title: "API reference", note: "How an API reference table draws: a method column whose cells read like HTTP verbs. `off` keeps tables as written. `verbs` draws each method cell by what the verb does: reads like GET in the link color, writes like POST in the string color, DELETE in the removed color, other verbs in gray. `auth` draws the scheme cells of an auth column: Bearer, OAuth, API key and JWT in the accent color. `full` does both.", options: ["full", "verbs", "auth", "off"], sample: "| Method | Endpoint | Auth | Description |\n|:-------|:---------|:-----|:------------|\n| GET | /v1/scrolls | Bearer | List the scrolls |\n| POST | /v1/scrolls | Bearer | Add a scroll |\n| DELETE | /v1/scrolls/:id | API key | Remove a scroll |\n| GET | /v1/health | none | Liveness check |" },
  { name: "kv-table", key: "kvTable", title: "Key-value", note: "How a table that lists configuration draws: a column of options beside columns of values, sources or defaults. `off` keeps tables as written. `sources` draws each source cell in theme colors by where it says the value comes from: env in the link color, config in the string color, default in gray. `overrides` draws the value cell in the accent color when the row's value differs from its default. `full` does both.", options: ["full", "sources", "overrides", "off"], sample: "| Option | Value | Source | Default |\n|:-------|:------|:-------|:--------|\n| retries | 5 | env | 3 |\n| format | json | config | json |\n| timeout | 30s | default | 30s |\n| token | abc123 | env | unset |" },
  { name: "group-table", key: "groupTable", title: "Groups", note: "How a table that groups its rows draws: the first column whose cells repeat in runs, like a column of services or teams. `off` keeps tables as written. `merge` labels the group once in the accent color and blanks the repeats under it, `count` also adds the group size to the label, and `full` also draws a heavy rule where one group ends and the next begins.", options: ["full", "count", "merge", "off"], sample: "| Service | Region | Requests | p99 |\n|:--------|:-------|---------:|----:|\n| api | us-east | 1.2M | 84 ms |\n| api | us-west | 900k | 91 ms |\n| worker | us-east | 2.4M | 120 ms |\n| worker | us-west | 1.8M | 132 ms |\n| cron | us-east | 96k | 40 ms |" },
  { name: "heat-table", key: "heatTable", title: "Heatmap", note: "How a table of numbers draws. `off` keeps tables as written. `color` draws each number by where it sits between its column's lowest and highest: the lowest in the table's text color, then the number color, then the accent color, the highest in the accent color and bold. `bars` also adds one block glyph after each number, `\u2581`, `\u2584`, `\u2586` or `\u2588` by the same four steps. A column whose values are all equal stays as written.", options: ["bars", "color", "off"], sample: "| Region | Requests | p99 |\n|:-------|---------:|----:|\n| us-east | 1200 | 84 ms |\n| us-west | 900 | 91 ms |\n| eu-west | 640 | 120 ms |\n| ap-south | 480 | 132 ms |\n| sa-east | 96 | 140 ms |" },
  { name: "tree-table", key: "treeTable", title: "Tree", note: "How a table that nests its rows draws: a column of areas beside a column of services and their tasks. `off` keeps tables as written. `branch` labels each run once in the accent color and prefixes the rows under it with `\u251C\u2500` or `\u2514\u2500`, the last row taking the corner; when the next column repeats too it merges the same way and carries one `\u2502` per continuing parent, so three levels draw as a tree. `full` also draws a heavy rule where one top-level group ends and the next begins.", options: ["full", "branch", "off"], sample: "| Area | Service | Task |\n|:-----|:--------|:-----|\n| core | api | boot |\n| core | api | sync |\n| core | worker | draw |\n| web | ui | paint |\n| web | ui | route |" },
  { name: "pivot-table", key: "pivotTable", title: "Pivot", note: "How a table of metrics and periods draws. `off` keeps tables as written. `transpose` swaps its rows and columns: a first column of metric labels beside a header of period labels, with at least 60% numbers and fewer rows than periods, draws with the periods as rows and the metrics as columns. It adds no totals and no averages, so a table copied as markdown keeps exactly what was written.", options: ["transpose", "off"], sample: "| Metric | Q1 | Q2 | Q3 | Q4 |\n|:-------|----:|----:|----:|----:|\n| Revenue | 120 | 148 | 162 | 190 |\n| Cost | 80 | 96 | 101 | 118 |\n| Margin | 40 | 52 | 61 | 72 |" },
  { name: "desktop", key: "desktopColors", title: "Desktop app colors", note: "Whether the Claude Code desktop app (Code tab) takes the theme too: its background, text, borders and accent. `match` paints it in the theme you picked, in light mode for a light theme, and needs Claude Code 2.1.324 or later. `off` leaves the app as it is, and going back to it restores the app's own look. The terminal and VS Code keep their colors either way.", options: ["match", "off"], sample: "**Bold**, `inline code` and a [link](https://example.com)." },
  { name: "backdrop", key: "backdrop", title: "Desktop app backdrop", note: "What the Claude Code desktop and mobile apps draw behind the conversation, in the theme you picked. `off` leaves the app as it is. `still` is a gradient from the theme's background toward its accent. `grid` is a faint grid that moves slowly, `glow` two soft lights that drift. Motion stops under Reduce Motion. Needs Claude Code 2.1.325 or later. The terminal and VS Code draw none.", options: ["glow", "grid", "still", "off"], sample: "**Bold**, `inline code` and a [link](https://example.com)." },
  { name: "flows", key: "flowStyle", title: "Desktop app flowcharts", note: "How a mermaid flowchart of three or more steps in one straight line draws in the Claude Code desktop app. `boxes` draws boxes and arrows in text, as in the terminal. `cards` draws one tinted panel per subgraph, with its title and a row per step. `outline` draws the same panels with a border and no tint. A flowchart that branches, joins or loops keeps its boxes, and so do the terminal and VS Code, so the samples differ only in the desktop app.", options: ["cards", "outline", "boxes"], sample: "```mermaid\nflowchart TD\n  subgraph Build\n    A[1. Run the tests] --> B[2. Build the zip]\n  end\n  subgraph Ship\n    C[3. Tag it]\n  end\n  B --> C\n```" },
  { name: "plans", key: "planStyle", title: "Plans", note: "How a plan you approve in plan mode draws in the transcript. `off` keeps Claude Code's own plain text. `bare` draws it like a reply under Claude Code's header and saved-path line, with tables, code and diagrams, and a `copy plan` button for the whole markdown. `card` draws the same in a rounded frame, so a plan stands apart from replies. The approval dialog keeps Claude Code's look.", options: ["off", "bare", "card"], sample: "````plan\n## Plan: retry failed uploads\n\n| File | Change |\n|:-----|:-------|\n| src/upload.ts | retry 3 times |\n\n```ts\nconst retries = 3\n```\n````" },
  { name: "scripts", key: "scriptStyle", title: "Code Mode scripts", note: "How a Code Mode script draws above the tool calls it makes. `frame` puts it in a rounded box with `Code \xB7 N lines` in the top border and the copy button at the top right. `rail` draws a colored `\u258C` before every line on a background. `bar` heads it with a filled strip that says whether it is running, done or failed. `chip` folds it to one line with its first line of code, which opens on a click. Needs `toolRows` on.", options: ["frame", "rail", "bar", "chip"], sample: "" },
  { name: "shell-edits", key: "shellEdits", title: "Shell command edits", note: "How the files a shell command changed (`sed -i`, a script, `git merge`) draw under its row. `list` draws one line per file, like Claude Code's own summary of a big change: `Updated <path> +N \u2212M`, `Created`, `Deleted` or `Renamed`, then up to 3 more changed paths. `diffs` draws a diff card per file, as an edit draws. Needs `toolRows` on.", options: ["list", "diffs"], sample: "" },
  { name: "prose", key: "proseStyle", title: "Prose style", note: "How paragraphs and list prose draw. `off` keeps prose as written. `shaped` splits long sentences on explicit joiners with `\u2502` indent guides, dims `(parenthetical asides)`, and colors semantic tokens. `clauses` splits clauses and dims asides without extra word colors. `highlight` colors semantic prose tokens without splitting clauses.", options: ["off", "shaped", "clauses", "highlight"], sample: "**Verdict:** Keep the cache in memory because disk reads add 40ms of latency (measured on Vercel), so retries **never** stall unless the worker restarts." },
  { name: "thinking", key: "thinkingStyle", title: "Thinking display", note: "How Claude's thinking blocks draw with tool groups. `native` leaves thinking rows to Claude Code. `summary` folds each thinking block to one dimmed italic line (`\u2234 <first sentence> \xB7 Thought for Ns`) that expands on click. `full` shows the full thinking text and collapses on click. Needs `toolRows` on.", options: ["native", "summary", "full"], sample: "" }
];
var ESSENTIAL_STEPS = 6;
var SETUP_ESSENTIALS_DONE = `Essentials set. \`/prismantis setup more\` walks ${setupSteps([]).length - ESSENTIAL_STEPS} more styles, from diffs and headings to tables of test results, and \`/config\` has every option.`;
var THEME_PREVIEW = [
  "#### Release notes",
  "",
  "**Bold**, `inline code`, 250ms and ~/src/app.ts.",
  "",
  "| Service | Status | p95 |",
  "|:--|:--|--:|",
  "| api | healthy | 120ms |",
  "| billing | degraded | 840ms |",
  "",
  "```ts",
  "const total = items.reduce((sum, item) => sum + item.qty, 0)",
  "```"
].join("\n");

// opencode/server.ts
var OPENCODE = [
  "This session runs in OpenCode, not Claude Code. The notes after this paragraph are what prismantis tells Claude in Claude Code; follow them with these OpenCode differences.",
  `OpenCode draws markdown tables, headings, lists, links and fenced code itself, and mermaid only for flowchart, sequenceDiagram, stateDiagram-v2, gantt, gitGraph and timeline. For ${OPENCODE_CHARTS.join(", ")}, open the block with \`\`\`chart instead of \`\`\`mermaid, keeping the same mermaid source: prismantis draws those.`,
  "Figure blocks are drawn with their role colors, written like {warn:disk full}. There are no copy buttons and GitHub alerts draw as plain quotes."
].join(" ");
var SYSTEM = `${OPENCODE}

${HINT}

${FIGURE_HINT}`;
var DEMO = `Reply with exactly the markdown between the START and END lines, nothing before or after it.

START
${opencodeShowcase(PRESET_NAMES.filter((name) => PRESETS[name].codeText))}END`;
var server_default = {
  id: "prismantis",
  async setup(ctx) {
    await ctx.session.hook("context", (event) => {
      event.system.push({ type: "text", text: SYSTEM });
    });
    await ctx.command.transform((editor) => {
      editor.add({
        name: "prismantis",
        description: "Show the prismantis demo",
        execute: ({ sessionID, prompt, delivery }) => ctx.session.prompt({ ...prompt, sessionID, text: DEMO, delivery })
      });
    });
  }
};
export {
  server_default as default
};
