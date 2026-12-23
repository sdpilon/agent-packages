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

## Releases

Releases are immutable git tags (`vMAJOR.MINOR.PATCH`) whose version matches
`version:` in `apm.yml`. Consumers pin an exact tag and update deliberately.

## License

MIT — see [LICENSE](LICENSE).
