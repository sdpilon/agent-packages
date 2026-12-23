# Adapting an existing skill to OpenCode

Use this when an existing skill was written for another agent harness (Claude Code, Codex, Cursor, or another tool) or is harness-agnostic, and the result must be an OpenCode-specific skill. Read `opencode-v2.md` for the target platform's exact fields, locations, and behavior.

Do not rely on remembered behavior of the source harness. Inspect the source files and verify any harness-specific claim before carrying it over.

## 1. Decide the result and destination

- Confirm whether to fork an OpenCode-specific copy or rewrite the source in place when it is only used by OpenCode. When the source must keep serving another harness, create a separate OpenCode skill directory and ID rather than editing the shared copy.
- Do not bolt an OpenCode section onto a multi-harness skill that already contains conflicting branches. For an OpenCode-specific result, either split out the harness-neutral workflow and write a new OpenCode version, or fork and delete the other harnesses' instructions.
- Choose a lowercase kebab-case directory ID that does not collide with the source or another installed skill. OpenCode derives the skill ID from the destination path; frontmatter `name` is only a display label.
- If the source depends on a slash command, hook, plugin manifest, or client-specific config, decide separately whether that becomes an OpenCode command/config or must be replaced with in-skill steps. Do not leave setup requirements implicit.

## 2. Audit the source before rewriting

Read `SKILL.md` and every supporting file, then mark each instruction as **keep**, **translate**, or **remove/replace**.

### Frontmatter and invocation

- List every frontmatter field and what it controlled in the source harness. OpenCode only acts on `name`, `description`, `metadata.opencode/autoinvoke`, and the compatibility alias `disable-model-invocation` for skills; other fields are ignored unless OpenCode documents them.
- Preserve explicit-only behavior deliberately: if the source hid the skill from automatic selection, set `metadata.opencode/autoinvoke: false`; otherwise keep it advertised. Do not blindly carry hiding flags.
- If the source was invoked as a command with argument placeholders or shell interpolation, a skill is not a drop-in replacement. OpenCode skills are instructions loaded by ID; argument expansion belongs in an OpenCode command or in plain instructions that ask for the needed input.

### Tools, agents, and interaction

- Map every named tool or action to OpenCode's tool vocabulary or a concrete outcome. Typical translations: shell execution → `shell`; asking the user → `question`; child agents → `subagent`; file operations → `read`, `edit`, `write`, `grep`, `glob`; web access → `webfetch`, `websearch`.
- If the source names a tool or capability OpenCode does not have, rewrite the step around an available tool or make it an explicit prerequisite/fallback. Never leave phantom tool names in the OpenCode copy.
- OpenCode subagents run in fresh context, always in the background, and report back when idle; nesting depth defaults to one. Delegation prompts must include all needed context, and named subagents must exist in OpenCode. Remove assumptions about synchronous inline child agents or recursive spawning.
- Check whether the source assumes hooks, automatic scripts, custom output modes, or model-specific prompt conventions. Translate them into explicit instructions, OpenCode config/permissions, or a documented setup step; a skill cannot enforce them by itself.

### Paths, scripts, and environment

- Find path variables, plugin-root variables, home-directory assumptions, and relative paths that assume the skill directory is the working directory. OpenCode provides the skill's base directory, but shell commands run in the workspace unless told otherwise.
- Check scripts for source-harness environment variables, plugin layout, Python/Node/runtime versions, executable bits, and stdin/argument conventions. Rewrite the invocation or script so it resolves assets from its own directory.
- Supporting files are not loaded automatically in OpenCode. Every needed reference or script must have an explicit instruction for when and how to read or run it.

### Description and stale prose

- Identify trigger words, examples, and boundaries that belong to the source harness rather than the task. Remove harness names and branch instructions from an OpenCode-specific description unless the task itself concerns them.
- Note instructions that tell the model what it is ("You are Claude..."), reference another harness's features, or narrate the porting history. Rewrite as direct OpenCode instructions; keep only content that changes behavior.
- If moving a skill changes its job, split it or narrow its description rather than keeping unrelated workflows in one file.

## 3. Rewrite as an OpenCode skill

Use this frontmatter shape unless the skill intentionally needs explicit-only loading:

```yaml
---
name: deploy-service
description: Use when deploying or rolling back the service; not for local builds or tests.
---
```

- Put the skill in `deploy-service/SKILL.md` so its ID is `deploy-service`. Add `metadata.opencode/autoinvoke: false` only when the source was explicit-only or you intentionally want manual `@deploy-service` loading.
- Rewrite the description for OpenCode's advertised list: concrete triggers, user vocabulary, and a boundary if needed. Keep the original intent, not the original harness wording.
- Keep the source's useful sequence, constraints, and verification, but express each mechanic through OpenCode tools and permissions. Use imperative steps and preserve supporting scripts only after they pass the portability checks above.
- Point to references conditionally (`Read references/rollback.md only when the deploy fails`) and give script paths relative to the skill base directory. Do not paste reference contents into `SKILL.md`.
- Remove duplicated or conflicting source branches, dead tool instructions, and porting commentary. The result should read as a native OpenCode skill, not a diff against the old one.

## 4. Check packaging and setup

- Use directory form (`<id>/SKILL.md`) whenever the skill has references, scripts, or templates. Flat skills receive no supporting-file list.
- Keep references, scripts, and templates beside `SKILL.md`; update relative links and script arguments after any file moves.
- If the original shipped command files, hooks, plugin manifests, or install steps, translate only the parts OpenCode supports and tell the user what remains as external setup. Do not claim a hook or plugin feature is active just because the source harness had it.
- Installing under `.claude/skills` or `.agents/skills` only makes discovery work; it does not make Claude- or agent-specific frontmatter or tools work in OpenCode. Apply the same OpenCode rewrite regardless of the discovery path.
- Keep license or attribution files when required by the source, even though OpenCode does not interpret frontmatter `license`.

## 5. Validate the adapted skill

- Run fresh-subagent trigger tests: adapted-skill prompts should invoke it; nearby unrelated or explicitly excluded tasks should not. If `autoinvoke: false`, verify the model does not advertise/select it and that the user can still invoke `@<id>`.
- Exercise the actual workflow once from an unrelated working directory, including every referenced script and supporting file. Confirm no command assumes the old harness's cwd, env vars, or tool names.
- Search the adapted bundle for leftover source-harness names, tool names, slash-command placeholders, plugin variables, and stale `if <harness>` branches. Remove anything the model could follow by mistake.
- Check tool and permission assumptions for the intended OpenCode agent. Skills do not grant tools; if the workflow needs shell, edits, subagents, or network access, state the requirement and confirm the agent has it.
- Confirm the description, ID, placement, and explicit-only setting match the intended discovery behavior. If the adapted workflow no longer fits one skill, split it rather than inflating the description.
