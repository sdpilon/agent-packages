---
name: land
description: Use when a completed thread of work is ready to land on the default branch via a pull request — the user says "land this", "land changes", "ship it", or asks to open (and see through) the PR for finished work, in any git project with a GitHub remote.
---

# Land a completed thread of work

Take finished work from the working tree to a green, mergeable PR against the default branch (and merge it, only if the project authorizes that). Invoking this skill **is** the agreement to see CI through — don't separately ask whether to monitor the PR.

**Input:** optionally the name of the change/feature. If omitted, infer from the conversation; ask if ambiguous.

## Step 0: Gather project conventions

Before touching git, read what the project defines. Project instructions override every default below.

| Parameter | Where to look | Default if unspecified |
|---|---|---|
| Git conventions (remote, branch strategy, push policy) | `AGENTS.md`, `CLAUDE.md`, `CLAUDE.local.md`, project memory | **Ask** — don't assume (global rule) |
| Commit style / scopes | project instructions (`AGENTS.md`, `CLAUDE.md`) | Conventional Commits, single line; infer scope from changed area |
| Pre-PR steps (archive a spec change, changelog entry, version bump, codegen) | project instructions, project memory, project skills | None |
| Local checks | `.github/workflows/*` (mirror CI's commands exactly), project instructions, `package.json`/`Makefile`/`justfile` | Whatever CI runs |
| PR body format | `.github/PULL_REQUEST_TEMPLATE.md` (or `.github/PULL_REQUEST_TEMPLATE/`) | Summary + Test plan |
| `gh` auth wrapper (e.g. a per-project credential wrapper) | project instructions, project memory | Plain `gh` |
| Who merges, and merge method | project instructions, `CLAUDE.local.md` | **Hand off to the user** — the assistant does not merge |

The default branch is `git symbolic-ref --short refs/remotes/origin/HEAD` (strip `origin/`), not assumed to be `main`.

## Steps

1. **Branch.** If HEAD is already on a non-default topic branch (e.g. a worktree for this work), use it. Otherwise `git fetch origin` and branch off `origin/<default>` — **not** local `<default>`, which may carry unpushed unrelated commits.
2. **Stage only this thread's files.** Review `git status`; stage paths explicitly. Never `git add -A` / `git add .` — unrelated scratch or in-progress files must stay untouched.
3. **Commit** per the project's commit style and attribution rules.
4. **Integrate the default branch.** `git fetch origin && git merge origin/<default>`. On conflict: **stop**, list the conflicting files, ask. Never guess a resolution.
5. **Run project pre-PR steps** from Step 0, committing their output. These belong in this PR, not a follow-up.
6. **Doc-consistency sweep.** Check README / ARCHITECTURE / ROADMAP / CLAUDE.md / manifest files for statements this change made false; fix in place (snapshot, not changelog) and commit.
7. **Run local checks** — the same commands CI runs. All must pass. On failure, fix or report; never open a PR on a red local check.
8. **Verify the branch contents.** `git log --oneline origin/<default>..HEAD` must show only this thread's commits. If unrelated commits rode along: `git rebase --onto origin/<default> <old-base> <branch>` before pushing.
9. **Push and open the PR.** Confirm `gh auth status` (through the wrapper, if any) first; use the same wrapper for every `gh` call — batch consecutive wrapped calls into one script where the wrapper needs a physical approval per call. Write the body to a temp file following the PR template and pass `--body-file`. Title in commit style. Follow the user's footer/attribution rules.
10. **Wait for checks.** `gh pr checks <pr> --watch` until every required check settles; then `gh pr view <pr> --json mergeStateStatus,reviewDecision,mergeable`. Any failure, pending required review, or blocked state: **stop** and report the exact blocker (job name + link, or review requirement). Never re-run, skip, or bypass to force green.
11. **Merge — only if the project authorizes it.** If authorized: merge with the project's method (`gh pr merge <pr> --squash|--merge|--rebase --delete-branch`), `git fetch origin`, confirm the commit is on `origin/<default>`, switch back to the default branch, pull, delete the local branch/worktree. Otherwise: stop here and hand off — the PR is green and mergeable, the user merges.
12. **Report:** PR number + URL, CI status, and either the landed commit on `origin/<default>` or "ready for you to merge". If landing stopped early, the precise step and blocker instead. Real links, no placeholders.

## Red flags — stop

- About to resolve a merge conflict yourself.
- About to `git add -A`, or staging a file this thread didn't touch.
- About to open a PR with a failing or skipped local check.
- About to run `gh pr merge` without explicit project authorization.
- About to re-run, disable, or `--admin` past a failing check or required review.
- `git log origin/<default>..HEAD` shows commits you didn't make.
