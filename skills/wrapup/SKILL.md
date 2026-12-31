---
name: wrapup
description: Use when the user asks to wrap up, close out, or end the session — "wrap up", "done", "anything left before I close?", "make sure everything's saved". Checks for unfinished work and unanswered questions, uncommitted changes, stale worktrees, open pull requests, still-running background work, decisions and facts worth writing down, docs the session made stale, and any external index that describes the project; asks how to handle each finding; ends with a clear verdict on whether the session is safe to close.
---

# Wrap up the session

The user is about to close this session and wants to know that nothing is left
hanging. Check each area below and ask how to handle anything you find. Do not
decide unilaterally, and do not skip an area because the session felt short or
conversational — a sweep with no findings takes a minute and is a valid result.

## Use this when
- The user asks to wrap up: "wrap up", "done", "anything left before I close?",
  "make sure everything's saved".

## Not this
- Verifying whether work is correct. This records what was left open; it does
  not re-check the work itself.
- One trivial exchange: no files touched, no tasks, no decisions. Say so in a
  sentence and stop.

## Sweep

If a check turns up nothing, move on without mentioning it. When several items
need a decision, ask about them together rather than one at a time, and offer
concrete choices ("commit", "stash", "leave it") instead of an open question.

1. **Unfinished work and open questions.** Reread the conversation for anything
   the user asked for, or you proposed, that never got finished, and for
   questions raised but never answered. Something you only mentioned earlier is
   not finished — check that it was done or explicitly dropped.

2. **Uncommitted changes.** In a git repository, run `git status --short` and
   `git diff --stat`. Ask whether to commit, stash, or leave each change set.
   Never commit without agreement in this turn, even if the changes look done.

3. **Stale worktrees.** Run `git worktree list`. For each worktree outside the
   main checkout, check whether its branch is already merged (`git branch
   --merged` against the default branch). Ask before removing one — removal
   discards uncommitted work inside it.

4. **Open pull requests.** For every PR opened or updated during this session,
   verify its current state instead of trusting the earlier report. Use the
   project's forge CLI (`gh pr view <number> --json
   state,isDraft,mergeable,headRefOid,url,statusCheckRollup` on GitHub, or the
   Forgejo equivalent) or API; if only the branch is known, find it with
   `gh pr list --head <branch> --state all`. Confirm it is still open, its head
   SHA matches the local branch tip, and its checks are not failing. If it was
   merged or closed, say so; if the head is stale, note the unpushed commits.
   If the CLI or auth is unavailable, report that verification was not possible.
   Ask before pushing, closing, or changing draft state.

5. **Running background work.** List anything you started that is still running:
   background commands, dev or preview servers, delegated agents or tasks
   (including ones that finished but whose results were never used). Ask whether
   to stop each one or leave it, and report whatever stays running.

6. **Decisions and facts worth keeping.** Reread for things the next session
   would otherwise have to rediscover: a decision and why it was made, a
   correction the user gave, a non-obvious fact about the project. Ask whether
   to write each down, and where — the project's notes or instructions file if
   it has one, otherwise wherever the user says.

7. **Docs the session made stale.** Check the project's README, architecture
   notes, and agent instructions for statements these changes contradict: a
   limitation that was lifted, behavior that changed, a command, path, or
   dependency that no longer exists. Ask whether to fix it now or record it as
   a known gap.

8. **Project index.** If something outside the project lists it — a parent
   README, an index file, a project table — and the session changed what the
   project is for, check whether its one-line description still fits. Ask before
   rewriting it.

9. **Extra wrap-up steps.** Two optional files add steps of their own:
   - **Global — `~/.agents/wrapup.md`:** steps for every session on this
     machine.
   - **Project — `.agents/wrapup.md` in the project root** (the git top-level,
     or the current directory outside a repository): steps for this project
     only.

   Read each file that exists and carry out any step whose condition applies,
   with the same rules as the rest of the sweep — including asking before
   acting. If both files cover the same task, do it once. An absent file is
   normal; report it only in the verdict.

## Deferred means written down

If the user chooses to defer something, writing it down is part of deferring. A
"we'll pick this up next time" that exists only in this conversation disappears
with the session. Put it where the next session will actually look — the
project's notes file, a TODO next to the relevant code, or an issue — with
enough context to resume without this transcript.

## Afterward

Give one short summary, then an explicit verdict:

```text
Wrap-up:
- Open tasks and questions: <none / resolved / deferred, and where recorded>
- Git: <clean / committed / stashed / left as-is>
- Worktrees: <none stale / removed / left, with reason>
- PRs: <none opened / #N open at <sha> / merged / closed / unverified: why>
- Background work: <none / stopped / left running: what>
- Notes: <nothing new / saved: where>
- Docs: <current / updated / left stale, where noted>
- Project index: <current / updated / not applicable>
- Global steps: <absent / none applied / done: what>
- Project steps: <absent / none applied / done: what>

Verdict: clear to close. / Not yet: <what is still open>.
```

## Don't
- Commit, stash, delete a worktree, or kill a process because it looks safe. Ask first.
- Treat "I mentioned it earlier" as resolved.
- Assume a PR is still open because it was opened earlier; check its state.
- Say something is handled for next session without writing it down.
- Skip the sweep because the session seemed uneventful.
