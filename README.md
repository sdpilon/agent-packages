# agent-packages

Shared agent skills packaged as an [APM](https://microsoft.github.io/apm/)
package.

## Install

Install a skill into a project with APM:

```bash
apm install sdpilon/agent-packages#v0.1.0 --skill land
```

`--skill` persists the selection in the project's `apm.yml` and
`apm.lock.yaml`; later `apm install` runs restore that pinned skill for each
target harness declared by the project. Omit `--skill` to install the whole
package.

Skills live under `skills/<name>/SKILL.md` and follow the
[Agent Skills](https://agentskills.io) format.

## Skills

| Skill | What it does |
|---|---|
| [`land`](skills/land/SKILL.md) | Takes finished work to a green, mergeable pull request, and merges only when the project authorizes it. |
| [`playwright-automation`](skills/playwright-automation/SKILL.md) | Playwright/Chromium gotchas: reusing an installed browser and resolving stacked file choosers. |
| [`request-install`](skills/request-install/SKILL.md) | Ask for approval before installing new software instead of installing it directly. |
| [`show-me`](skills/show-me/SKILL.md) | Explain topics visually with concise diagrams, sketches, and focused HTML artifacts. |
| [`wrapup`](skills/wrapup/SKILL.md) | Sweep for unfinished work, uncommitted changes, stale docs, and other loose ends before closing a session. |
| [`prior-art`](skills/prior-art/SKILL.md) | Research whether an idea or tool already exists; rank closest matches and report the gaps. |
| [`writing-opencode-skills`](skills/writing-opencode-skills/SKILL.md) | Write, adapt, and troubleshoot OpenCode skills. |
| [`herdr-app`](skills/herdr-app/SKILL.md) | Change a Herdr app setup: layouts, themes, keybindings, panels, and mods. |

## Plugins

OpenCode plugins live under `plugins/opencode/<name>/`.

- [`info-tweaks`](plugins/opencode/info-tweaks) — OpenCode Desktop GUI plugin. Shows the workspace folder and git branch in the composer toolbar and an OpenCode Go usage pill (5-hour, weekly, and monthly windows) in the sidebar footer, with an **Info Tweaks** settings page to toggle each item.
- [`plugin-workbench`](plugins/opencode/plugin-workbench) — OpenCode server + Desktop GUI plugin. Adds a **New plugin session** sidebar row whose popover offers **Local plugin** (`~/.config/opencode`) and **Public plugin** (the `agent-packages` checkout), each opening a new-session draft prefilled with `/local-plugin ` or `/public-plugin `. The commands wrap your plugin idea with the conventions for a machine-local plugin (`~/.config/opencode/plugins/<name>/`) or a public one in this repo (`plugins/opencode/<name>/`).
- [`icebox`](plugins/opencode/icebox) — OpenCode server plugin. A low-friction personal idea backlog: say an idea is for the "icebox" (e.g. "icebox this") and it is appended to a Markdown file; `/icebox` shows the list and `/icebox <idea>` adds one.
- [`pr-walkthrough`](plugins/opencode/pr-walkthrough) — OpenCode server plugin. Adds `/walkthrough` to visually walk through a PR, branch, or diff one stop at a time with rendered Mermaid diagrams, change maps, and plain-English explanations.

Install one with the CLI, or point a `plugins` entry at the directory:

```bash
opencode plugin add 'github:sdpilon/agent-packages#main::path:plugins/opencode/info-tweaks'
opencode plugin add 'github:sdpilon/agent-packages#main::path:plugins/opencode/plugin-workbench'
opencode plugin add 'github:sdpilon/agent-packages#main::path:plugins/opencode/icebox'
opencode plugin add 'github:sdpilon/agent-packages#main::path:plugins/opencode/pr-walkthrough'
```

Plugin `icebox` stores ideas in the Markdown file at `options.file` (default `~/icebox.md`); set it in the plugin's `plugins` entry, e.g. `{ "package": "…/plugins/opencode/icebox", "options": { "file": "/path/to/icebox.md" } }`.

Plugin `info-tweaks` reads a read-only OpenCode Go key from `opencode-go.key` in its own plugin data directory (the pill menu shows the exact path when the key is missing). Its settings page in Settings → Info Tweaks toggles the composer status, workspace folder, git branch, and Go usage pill.

Plugin `plugin-workbench` opens its public draft in the `agent-packages` checkout registered in `~/.config/home-repo/checkouts.json`; set `options.localDirectory` or `options.publicDirectory` to override either folder. Its commands are also usable directly: `/local-plugin <idea>` and `/public-plugin <idea>`.

## Releases

Releases are immutable git tags (`vMAJOR.MINOR.PATCH`) whose version matches
`version:` in `apm.yml`. Consumers pin an exact tag and update deliberately.

## License

MIT — see [LICENSE](LICENSE).
