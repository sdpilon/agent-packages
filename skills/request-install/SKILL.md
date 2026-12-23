---
name: request-install
description: Use before installing or running any program/package/CLI/binary that isn't already present on this machine and hasn't been approved earlier in this session — brew/apt/npm -g/pip/pipx/cargo installs, downloaded binaries, new MCP servers, new system daemons, etc. Instead of installing directly, produce a short formal request (what it is, what it's for, why needed, risks of skipping it, risks/benefits of installing, alternatives) and wait for the user to approve before running any install command.
---

# Request before installing

The user wants a deliberate checkpoint before new software lands on their machine. If a task calls for a program, package, CLI, library-with-native-deps, or binary that is **not already installed and has not already been approved earlier in this same conversation**, do not install it directly — write up a short request and let the user decide.

This applies to anything that changes what's on the machine outside the project directory: `brew install`, `apt`/`apt-get`, `npm install -g`, `pip install`/`pipx install`, `cargo install`, `gem install`, downloading and running a standalone binary, adding a new MCP server, installing a system daemon/service, etc.

It does **not** apply to:
- Project-local dependencies already declared in the repo's lockfile/manifest (`npm install` with no `-g` against an existing `package.json`, `pip install -r requirements.txt`, etc.) — those are the project's own stated dependencies, not new software choices.
- Tools already confirmed present (checked via `which`/`--version`) — no need to ask again.
- Something the user already explicitly told you to install in this conversation ("install ffmpeg and use it to...") — that instruction *is* the approval, don't loop back and ask again for the same thing.
- Anything covered by a project's own skill/CLAUDE.md that names required tools as prerequisites (e.g. a project skill that says "Typst must be installed") — that's already-scoped context, not a fresh ask.

## What to do instead of installing

1. Check first whether it's actually needed and actually missing (`which <tool>`, `<tool> --version`, or equivalent). Don't ask about something already on `PATH`.
2. If missing, stop before running any install command. Write a short, plain request covering:

   - **What it is** — one line, plain language, no marketing.
   - **What it's for** — the concrete capability it adds.
   - **Why it's needed here** — tie it to the specific step in the current task that's blocked without it. If there's a workaround that avoids installing anything (even a clunkier one), say so explicitly — that's often the real decision being made.
   - **Risk of not installing it** — what stays blocked or has to be done manually/worse instead.
   - **Risk of installing it** — new attack surface, maintenance burden, license terms, daemons/background processes it starts, network access it needs, how well-maintained/popular it is if that's known.
   - **Benefit of installing it** — what gets easier/better beyond just this one task, if anything.
   - **How it'd be installed** — the exact command(s) you'd run, so the user can see precisely what will happen and revise scope if needed.

3. Present that writeup with `AskUserQuestion` (options like "Install it" / "Skip, find another way" / "Skip, stop here" — plus any workaround as its own option if one exists) rather than a wall of text ending in an implicit assumption of yes. Wait for the answer before touching the system.
4. If approved, run the install command, confirm it worked (`--version` or equivalent), and continue the task. If declined, proceed with the workaround the user picked, or stop and explain what's now blocked — don't silently substitute your own workaround without saying so.

## Format for the request

Keep it tight — a few lines per section, not an essay:

```
I'd need to install **<name>** to do this.

- What it is: <one line>
- What it's for: <one line>
- Why here: <the specific blocked step>
- If skipped: <what breaks / manual alternative>
- Install risk: <attack surface / maintenance / license / network>
- Install benefit: <what it unlocks beyond this task, if anything>
- Command: `<exact install command>`
```

Then ask via `AskUserQuestion`, don't just append "should I proceed?" as prose.
