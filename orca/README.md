# prismantis for Orca

[Orca](https://github.com/stablyai/orca) runs coding agents side by side. This plugin brings the prismantis palettes to all of it: 19 themes for the app, the chat view and the code editor, each with a terminal theme of the same name.

![The same Claude Code reply in six Orca terminals, each in a different theme](images/cover.png)

It holds colors only. It runs no code and asks for no access.

## Install

In Orca, open **Settings > Plugins**, search for **Prismantis** and press **Install**. From a copy of this repository:

```bash
git clone https://github.com/NahumLitvin/prismantis && orca plugin install ./prismantis/orca
```

Orca switches to Catppuccin Mocha, or to Catppuccin Latte in light mode. Pick another one in **Settings > Appearance**, once for the app and once for the terminal.

## The rest of prismantis in Orca

These themes color what Orca draws. To draw tables, diagrams, figures and tool rows in a Claude Code terminal, add the Claude Code mod too:

```bash
claude plugin marketplace add NahumLitvin/prismantis && claude plugin install prismantis@prismantis
```

Then run `/prismantis setup` in Claude Code and pick the theme you use in Orca. [What works in an Orca terminal](https://github.com/NahumLitvin/prismantis/blob/main/docs/compatibility.md#orca) lists the details.

## Themes

| Theme | Name in prismantis |
|---|---|
| Catppuccin Mocha | `catppuccin-mocha` |
| Catppuccin Latte | `catppuccin-latte` |
| Dracula | `dracula` |
| Nord | `nord` |
| Tokyo Night | `tokyo-night` |
| Gruvbox Dark | `gruvbox-dark` |
| Gruvbox Light | `gruvbox-light` |
| Rosé Pine | `rose-pine` |
| Rosé Pine Dawn | `rose-pine-dawn` |
| Everforest | `everforest` |
| GitHub Dark | `github-dark` |
| GitHub Light | `github-light` |
| One Dark | `one-dark` |
| Solarized Dark | `solarized-dark` |
| Solarized Light | `solarized-light` |
| Neon | `neon` |
| Kanagawa Wave | `kanagawa-wave` |
| Morning Haze | `morning-haze` |
| Bailu Light | `bailu-light` |

Orca drops a color that is hard to see on its background. Where a palette has one, this plugin makes it a little lighter or darker instead. Every palette is MIT licensed: see [the credits](https://github.com/NahumLitvin/prismantis/blob/main/plugin/THIRD_PARTY_NOTICES.md#color-palettes).

This folder is generated from the Claude Code source by `npm --prefix scripts run build:codex`. Edit the source, not these files.
