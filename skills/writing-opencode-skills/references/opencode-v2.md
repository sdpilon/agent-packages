# OpenCode V2 skill reference

Lookup companion for `writing-opencode-skills`. It reflects the OpenCode V2 documentation at <https://opencode.ai/docs/skills/> (checked 2026-12-19 against OpenCode `v2.6.4`). Older articles and V1 docs differ in important ways; prefer V2 docs and the installed version.

## Discovery

Default sources, from lowest to highest precedence:

1. Built-in skills
2. `.claude/skills` (global, then project ancestors from farthest to current)
3. `.agents/skills` (same order)
4. `~/.config/opencode/skills`
5. Project `.opencode/skills` (farthest ancestor toward current)
6. Explicit `skills` config entries, in config priority and array order

Project sources are searched from the current directory toward the filesystem root, checking matching skill directories at every level.

Within any source root:

- A Markdown file at the root, such as `skills/review.md`, is one skill.
- A nested file named exactly `SKILL.md` is one skill. `skills/git-release/SKILL.md` and `skills/teams/release/SKILL.md` both work.
- A directory containing `SKILL.md` is a leaf: OpenCode does not search inside it for more skills.
- Hidden files/directories and `node_modules` are skipped.
- Search stops six directories below the source root.

## File forms and IDs

The file path determines the ID; the frontmatter `name` is only a display label.

| File | ID |
| --- | --- |
| `<source>/git-release.md` | `git-release` |
| `<source>/git-release/SKILL.md` | `git-release` |
| `<source>/teams/release/SKILL.md` | `release` |

IDs are exact and case-sensitive. For portable skills, use a unique lowercase kebab-case ID matching the directory name, 1–64 characters:

```text
^[a-z0-9]+(-[a-z0-9]+)*$
```

V2 currently does not enforce that pattern, the length limit, the `name`/directory match, or a maximum description length.

Directory skills receive a sample of up to ten supporting file paths when loaded. Flat Markdown skills do not receive a neighboring file list.

## Frontmatter

All frontmatter is optional at runtime. Add a description whenever the model should discover the skill.

```yaml
---
name: Git Release
description: Prepare release notes, version bumps, and GitHub releases
metadata:
  opencode/autoinvoke: false
---
```

| Field | Behavior |
| --- | --- |
| `name` | Display label; defaults to the path-derived ID. Does not change the ID or invocation key. |
| `description` | Summary shown with the ID and name in the model's skill list. Skills without one are not advertised. |
| `metadata.opencode/autoinvoke` | Set to `false` to omit the skill from the model's advertised list. It stays registered and loadable by explicit ID. |
| `disable-model-invocation` | Compatibility alias: `true` has the same hiding effect. If both are set, `opencode/autoinvoke` wins. |
| `license`, `compatibility` | Accepted for portability, but not interpreted by V2. |

No other frontmatter field changes OpenCode skill behavior in the documented model. Put OpenCode-specific metadata in `metadata`, not in invented top-level fields.

## Loading and invocation

- At each model step, OpenCode advertises permitted skills that have a description and do not set `opencode/autoinvoke: false`. Only ID, name, and description are shown.
- The model loads a skill by calling the `skill` tool with `{ "id": "<skill-id>" }`.
- A user can load a skill by mentioning `@<skill-id>`.
- OpenCode selects the current definition for that ID, checks the selected agent's `skill` permission, injects the Markdown body without frontmatter, and adds the base directory plus the supporting-file sample.
- Supporting files are never read automatically; the agent must open them explicitly.
- MCP servers offering skills expose them as `<server>:<skill>`. Versioned MCP skills are also checked as `<id>@sha256:<hash>` so a permission rule can ask again when the version changes.

## Permissions

Skill permissions use the `skill` action and the skill ID as the resource. Rules run in order and the last match wins:

```jsonc
{
  "permissions": [
    { "action": "skill", "resource": "*", "effect": "allow" },
    { "action": "skill", "resource": "internal-*", "effect": "deny" },
    { "action": "skill", "resource": "experimental-*", "effect": "ask" }
  ]
}
```

| Effect | Behavior |
| --- | --- |
| `allow` | Advertises and loads without approval. |
| `ask` | Advertises and asks before each load. |
| `deny` | Hides from the model and rejects loading, including explicit mentions. |

Put rules under `agents.<id>.permissions` to apply them to one agent. Permissions are a user preference: a user's agent rule can override a managed `ask` rule; use a managed `skill.use` policy for non-overridable blocks on MCP skills.

Skills do not add tools or permissions. A workflow that needs shell, edits, web access, or subagents still needs those tools allowed for the selected agent.

## Config `skills` and HTTP catalogs

Add local directories or HTTP catalogs in any `opencode.json(c)`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "skills": [
    "./team-skills",
    "~/shared/opencode-skills",
    "/opt/company-skills",
    "https://example.com/opencode/skills/"
  ]
}
```

- Relative paths resolve from the active OpenCode working directory, not the config file.
- Every discovered config contributes entries; arrays are combined.
- Explicit entries have the highest discovery precedence.

An HTTP catalog serves `<base-url>/index.json`:

```json
{
  "skills": [
    {
      "name": "git-release",
      "version": "3",
      "files": ["git-release.md", "references/release-policy.md"]
    }
  ]
}
```

Files download from `<base-url>/<name>/<file>`. Paths must be safe, relative, and same-origin. The entry file must be `SKILL.md` or `<name>.md`. Increment `version` whenever catalog files change so clients refresh their cache.

## Base directories and scripts

OpenCode's loaded-skill header exposes a base directory and states that relative paths in the skill are relative to it. That does not change the shell tool's working directory: commands run in the active workspace unless a `workdir` is supplied.

When writing instructions:

- Refer to files through the base directory, not bare relative paths that assume cwd.
- For scripts, either pass the resolved path or set the shell tool's `workdir` to the skill directory.
- Test the script from an unrelated project directory to catch assumptions.

## Troubleshooting

### Skill is missing or not advertised

1. Check the form: root-level `*.md`, or a nested file named exactly `SKILL.md`. Case matters.
2. Compute the path-derived ID and compare it to what you are using. Do not use the frontmatter display name.
3. Confirm a `description` exists.
4. Check `metadata.opencode/autoinvoke` and `disable-model-invocation`; either can hide it from the model.
5. Check `skill` permissions for the selected agent; `deny` hides it.
6. Look for another source defining the same ID later in precedence order.
7. For HTTP catalogs, verify `index.json`, safe same-origin file paths, and an incremented `version`.
8. Confirm the discovery depth limit and skipped hidden/`node_modules` directories are not excluding it. If a just-created skill still does not appear, force a reload with `/reload`.

### Wrong content loads

- Another source with the same ID is shadowing it. Check the precedence list and both files.
- Confirm the frontmatter `name` is not being mistaken for the ID.
- Remember that frontmatter is stripped from the loaded body.

### Explicit load fails

- Check exact, case-sensitive ID spelling.
- Check that a `deny` rule does not match the ID.
- Check that the path still exists and is readable.
- For MCP skills, check whether the version-specific rule is asking or denying.

### Supporting file paths are missing

- Directory-form skill: OpenCode samples up to ten supporting paths, not all files. Mention important files explicitly in the body.
- Flat skill: no file sample is provided; list the file paths manually or convert to directory form.
- The agent reads file contents only when instructed to do so; include the read step and why it is needed.

### Skill is discovered but not used

- The description is too vague or omits the user's vocabulary/symptoms.
- An adjacent task triggers it too often, or a needed boundary is missing.
- An `autoinvoke: false` skill cannot be chosen by the model; the user must invoke it explicitly.
- The workflow asks for tools the agent does not have or permissions deny.
- Run fresh-subagent positive and negative trigger tests before changing the body.

## Related V2 docs

- Skills: <https://opencode.ai/docs/skills/>
- Agents and permissions: <https://opencode.ai/docs/agents/>
- Tools: <https://opencode.ai/docs/tools/>
- Configuration: <https://opencode.ai/docs/config/>
- Instructions: <https://opencode.ai/docs/instructions/>
