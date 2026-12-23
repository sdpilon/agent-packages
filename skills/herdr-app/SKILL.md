---
name: herdr-app
description: Use when changing a Herdr app setup — layouts, theme/colors/fonts/spacing, keybindings, the status bar, sidebar/agents/tabs panels, mods, notifications, programs/icons, sounds, or anything about how the Herdr window looks or behaves. Covers the live config in ~/.config/herdr-app, modification IDs, clone-before-edit rules, and the check/status/shot verification loop. Not for herdr-core terminal orchestration unless it is part of an app-setup change.
---

# Herdr app setup

The whole Herdr window is files in `~/.config/herdr-app/`, redrawn live
within a second of a save. The authoritative manual is
`~/.config/herdr-app/AGENTS.md`; Herdr rewrites it on every launch, so never
edit it. Read it (or grep the section you need) before changing anything, then
read `AGENTS.local.md` for personal setup notes and the modification index.

`herdr-app --skill` prints the window manual; `hc --skill` prints the core
manual. The type files `gpui-kit.d.ts` and `herdr.d.ts` in the config home are
the API truth for this version — grep them rather than guessing names.

## Modification IDs

Every user-requested change to the setup gets one short PascalCase ID:
`WideSidebar`, `ClockPanel`, `MyCustomPanel`. The ID is a conversational
handle, not a file name; files keep their names.

- One coherent modification = one ID. Reuse it for follow-ups to the same
  feature; give unrelated changes their own IDs. A request that bundles
  independent changes gets one ID per change, listed in the reply.
- Never recycle an ID. When a feature is removed, keep its row and mark it
  `retired YYYY-MM-DD`.
- Before assigning a new ID, look it up in `AGENTS.local.md` →
  `## Modification index`. Match case-insensitively; if a user-named ID has no
  match, ask instead of guessing.
- State the ID in your reply when you start, and use it in later references.
  If the user supplies a label, use it (normalize to PascalCase) unless it
  collides.
- Add or update the index row and the dated note for every change. The index
  is the source of truth; code comments are optional.
- This covers changes the user asks for, not Herdr updates, internal fixes,
  or edits the user makes themselves.

## Fast path for a change request

1. Assign or look up the modification ID, then pick the target file from the
   table below. Read the current file first; a clone can differ from the
   shipped version in ways the notes explain.
2. Make the smallest edit. Don't reformat or touch unrelated parts.
3. Verify:
   ```sh
   herdr-app status                        # errors should be empty or unchanged
   herdr-app check ~/.config/herdr-app/mods/<name>   # mod edits
   herdr-app shot /tmp/herdr-check.png     # inspect the PNG when the change is visual
   ```
4. Add or update the ID's row in `AGENTS.local.md` →
   `## Modification index`, and append or refresh its dated note: what
   changed, which files, and anything to diff after a Herdr update.
5. Report the ID, what changed, and the verification result. Don't leave a
   broken save: Herdr keeps the last good version, but `status` shows the
   error.

Edits apply while Herdr is running; if it is closed, they apply on next start.
`herdr-app status` and `herdr-app shot` need a running window.

## Where the change goes

| Request | File |
|---|---|
| Sidebar width/order/visibility, panels, pane frames, tab bar, layout structure | Your active layout file, `layouts/<name>.json` |
| A new layout | `layouts/<name>.json`; start from `layout.clone` of `main` or your active layout |
| Window-wide look: theme, accent, fonts, zoom, line height/cell width, ligatures, sounds, worktree dir | `settings.json` (or the layout root for layout-specific look) |
| Status bar content | The layout's status-bar mod, e.g. `mods/<name>/main.js` |
| A shipped panel's behavior | clone it first (`herdr-app do mod.clone ...`), then point the layout block's `content.mod` at the clone |
| A brand-new panel | new `mods/<name>/` with `main.js` + `mod.json`; add a block to the layout or open with `mod.open` |
| Keybinding | `keys.json` |
| Program name/icon/tile, agent launcher | `programs.json` |
| Terminal right-click menu, toast, link handling | clone `menu` / `toast` / a link-handler mod, then set the layout root's `terminal_menu` / `toast` / `link_handlers` |
| The Terminals layout | `layouts/terminals.json` is shipped; clone before editing |

Layout structure changes go to your active layout by default. `main`,
`terminals`, and `win98` are read-only: the next launch moves edits aside as
`*-edited` and restores Herdr's copy. A clone records `cloned_from` and is
never updated by Herdr.

## Hard rules

- Never edit `AGENTS.md`, `*.d.ts`, `frame/`, `layouts/.state/`, `view.json`,
  `shared.json`, `installed.json`, `data/`, `seen.json`, or `window*.json` —
  the app writes them.
- Clone before editing any shipped layout or mod
  (`layout.clone {name, as}` / `mod.clone {name, as}`). Point the layout at a
  cloned mod by changing that block's `content.mod` to the clone's folder name.
- Mods: no DOM/HTML/CSS, no `setTimeout`/`setInterval` (use `cx.timer`), no
  top-level `await` (use `cx.spawn`), never retain a `cx` past its callback,
  use `theme()` colors, and animate with `.frames` / `.spin` / `.loop` rather
  than a timer. Put host calls in `init`, not module scope. `herdr-app check`
  must pass before calling a mod done; `init()` runs for real during a check,
  so guard side effects with `if (checking()) return;`.
- Keys: any edit, even whitespace, keeps the whole file as the user's and new
  defaults no longer merge. Don't take plain ctrl+letters that terminal
  programs need, and don't rebind the escape hatch.
- `settings.json` is the fallback look; a layout's root look wins, and the
  theme picker overrides both. Only the root look applies today, so put
  theme/fonts at the root.
- A deliberate layout-file edit beats a click saved in `layouts/.state/`;
  don't edit `.state` by hand.
- Don't touch unrelated mods or files. One mod per idea.
- Escape hatch: `ctrl-alt-shift-escape` always works. It restores the stock
  `main` layout and sets the current layout and `keys.json` aside as
  `*.reset-<time>`. Nothing can rebind it; mention it if a change could leave
  the window hard to recover.

## Useful commands

```sh
herdr-app do layout.switch --name <layout>
herdr-app do layout.clone '{"name":"main","as":"my-layout"}'
herdr-app do mod.clone '{"name":"workspace-status","as":"my-status"}'
herdr-app do layout.toggle --id sidebar
herdr-app commands          # every command and its required args
herdr-app ls                # spaces, tabs, terminals
herdr-app do app.palette
```

`herdr-app do` prints what it created, or `{"error": ...}` and exits 1. Pass
every required argument yourself; commands never open a dialog for an agent.

## After a Herdr update

Shipped files change; clones don't. Use the active rows in the modification
index to find the clones to diff:

```sh
diff ~/.config/herdr-app/layouts/main.json ~/.config/herdr-app/layouts/<your-layout>.json
diff ~/.config/herdr-app/mods/workspace-status/main.js ~/.config/herdr-app/mods/<your-clone>/main.js
```

Expect the clone markers and your additions; port anything else upstream
changed in the areas the clone started from. Then re-run `herdr-app status`,
`herdr-app check` on personal mods, and take a shot. Update the `cloned_from`
version and the index/notes in `AGENTS.local.md` when done.

## References

- Full manual: `~/.config/herdr-app/AGENTS.md`
- Element/UI API: `~/.config/herdr-app/gpui-kit.d.ts`
- App data, commands, and mod API: `~/.config/herdr-app/herdr.d.ts`
- Modification index and personal setup notes: `~/.config/herdr-app/AGENTS.local.md`
