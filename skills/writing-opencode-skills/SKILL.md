---
name: writing-opencode-skills
description: Use when creating, adapting, reviewing, or troubleshooting OpenCode skills (`SKILL.md`) — including converting a skill written for another agent harness or a harness-agnostic skill into an OpenCode-specific one. Covers trigger descriptions, instruction and supporting-file structure, OpenCode V2 discovery/frontmatter/permissions behavior, and diagnosing skills that are missing or not loading. Not for Claude Code-only skill work or general prompt writing.
---

# Writing OpenCode Skills

An OpenCode skill is a lazily loaded instruction pack. Optimize first for being selected from one short description, then for loading only the instructions and files the task needs.

Read `references/opencode-v2.md` for exact discovery, frontmatter, precedence, and troubleshooting tables.

When adapting an existing skill from another harness or a harness-agnostic skill, start with `references/adapting-to-opencode.md`, then apply the authoring and validation rules below.

## How OpenCode loads a skill

- Before invocation, the model sees only the skill's **ID, display name, and description**. Put every trigger signal in `description`.
- The body loads when the model calls the `skill` tool or the user mentions `@<skill-id>`. Frontmatter is stripped.
- Supporting files never load automatically. OpenCode adds the skill's base directory and, for directory skills, a sample of up to ten file paths.
- Skills do not grant tools or permissions. Steps still run under the selected agent's tools and permissions.
- Resolve `references/...` and `scripts/...` against the skill's base directory. Shell commands start in the workspace, not necessarily in the skill directory.

## Write the description

- Start with `Use when` and name the concrete situations, symptoms, files, or artifacts that should trigger the skill.
- Add a short boundary (`Not for ...`) only where an adjacent task would otherwise trigger it wrongly.
- Describe when to use the skill, not its internal workflow. Keep it to 1–3 sentences so it scans well in the advertised list.
- A skill without a description is registered but not advertised to the model. A vague description is effectively undiscoverable.

## Structure the body

- Lead with the decisions, constraints, and required sequence. Cut background the model already knows.
- Use imperative, task-oriented language and short sections or lookup tables. Every line should change behavior.
- Keep routine steps in `SKILL.md`. Put conditional depth in `references/` and deterministic or repeated work in `scripts/`.
- Use directory form (`<id>/SKILL.md`) whenever supporting files matter. Flat skills (`<id>.md`) get no supporting-file list.
- Show how to locate supporting files from the base directory, and include a verification step that proves the task worked.
- If the skill grows past a few hundred lines of frequently needed guidance, split independent jobs into separate skills or move conditional detail behind references.

## OpenCode V2 syntax that matters

```yaml
---
name: writing-opencode-skills
description: Use when ...
---
```

- **ID is the path.** `.opencode/skills/writing-opencode-skills/SKILL.md` has ID `writing-opencode-skills`. Frontmatter `name` is only a display label. Use a lowercase kebab-case directory name and keep the two aligned.
- **Default locations.** Project: `.opencode/skills/`. Global: `~/.config/opencode/skills/`. `.claude/skills/` and `.agents/skills/` are compatibility sources. A `skills` array in config adds more directories or HTTP catalogs.
- **Hidden is not disabled.** `metadata.opencode/autoinvoke: false` (or `disable-model-invocation: true`) removes the skill from the model's list, but it remains registered and loadable by exact ID or `@id`. If both fields are set, `opencode/autoinvoke` wins.
- **Only listed fields do something.** `name`, `description`, and the autoinvoke fields shape OpenCode behavior. `license` and `compatibility` are accepted but ignored by V2; don't put behavior there.
- **Duplicates shadow silently.** The later, higher-precedence source wins when two sources share an ID. Check for collisions before debugging load failures.
- **Permissions gate loading.** The `skill` action supports `allow`, `ask`, and `deny`; `deny` hides the skill and rejects explicit loads too. Narrow rules belong under `agents.<id>.permissions`.
- **Use OpenCode tool names in OpenCode-specific skills:** `shell` (not `Bash`), `question` (not `AskUserQuestion`), `subagent` (not `Agent`), and `read`/`edit`/`write`/`grep`/`glob`. Neutral wording is better when the skill must stay portable.

## Common pitfalls

- **V1 advice is stale.** Current V2 uses path-derived IDs, `skill` input `{ "id": "..." }`, `permissions` rule arrays, and display-only `name`. Don't copy V1 patterns such as `skill({ name })`, `opencode/slash`, or name-as-ID.
- **Only the first level of discovery counts.** A root-level `*.md` or a nested file named exactly `SKILL.md` is discovered. Other Markdown filenames inside a skill directory are supporting files, not skills; hidden directories and `node_modules` are skipped, and search stops six levels below a source root.
- **Supporting files are lazy.** Writing a reference file does not put its contents in context. Say when to read it. A flat skill never gets a file-path sample.
- **Hidden skills need a user prompt.** The model cannot discover an `autoinvoke: false` skill; the user must mention `@<skill-id>` or name its ID explicitly.
- **Filesystem cwd is not the skill directory.** Commands like `python scripts/check.py` resolve from the workspace and often fail. Resolve scripts and references from the base directory OpenCode reports.

## Minimal template

```markdown
---
name: example-skill
description: Use when <concrete trigger>; not for <adjacent non-trigger>.
---

# Example Skill

1. Confirm <precondition>; stop and report if it does not hold.
2. Read `references/details.md` only when <condition>.
3. Run `<base-dir>/scripts/check.sh` from the workspace.
4. Verify <observable result> and report what changed.
```

## Validate before finishing

- Test triggers with fresh, context-free subagents: realistic positive prompts should invoke the skill, and nearby negative prompts should not. Tell testers to report only whether and why they invoked a skill, without doing the task.
- Confirm the path-derived ID is exact and lowercase, the description is present, and the skill is not hidden or denied for the intended agent.
- Exercise the workflow once, including every referenced script from a different working directory.
- Remove duplicated reference tables and stale or unverified claims; the skill should stay a concise operating guide.
