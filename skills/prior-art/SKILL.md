---
name: prior-art
description: Research whether an idea, product, or piece of software already exists — closest existing tools, what they cover, and what's missing. Use when the user runs /prior-art or asks for prior-art research.
metadata:
  opencode/autoinvoke: false
---

# Prior Art

Research whether an idea or piece of software already exists, rank the closest
matches by substance, and report so the user can pick numbered entries and
lettered next actions.

## 1. Frame the idea

- Restate the idea in one sentence: the problem, target user, and form factor
  (web app, CLI, library, mobile app, etc.).
- Ask a clarifying question only if it is genuinely ambiguous what should count
  as "existing" (an exact product vs. an adjacent open-source tool). Otherwise
  proceed without interrogating.
- If no idea was given, ask what to research.

## 2. Build search angles

Cover several angles rather than one keyword query:

- Problem-first phrasing ("app that does X", "tool for Y workflow").
- Core mechanism plus domain.
- Audience plus task.
- Synonyms and adjacent category names.
- Each likely form factor: commercial SaaS, open-source repo/library/CLI,
  mobile app, self-hosted.
- Once there is a closest hit, also search "alternatives to X" and "X vs Y".

## 3. Search

Use TinyFish search and fetch for web queries; if unavailable, use the
environment's web search/fetch tools instead.

Sources to cover as relevant:

- General web queries across the angles above.
- GitHub: web search and `gh search repos` when `gh` is available; open the repo
  page for exact numbers.
- Package registries for libraries/CLIs: npm, PyPI, crates.io, Homebrew.
- Product communities and stores when relevant: Show HN, Reddit, Product Hunt,
  App Store / Play Store, awesome lists and category directories.

Open the actual repo or product page for every promising hit. Never rank a
candidate from a search snippet alone — verify it does the claimed thing and
is actually usable/downloadable.

## 4. Evaluate candidates

For each candidate record:

- **Overlap** — what it does that matches the idea.
- **Gap** — what it doesn't do, or how it differs.
- **Status** — last commit/release, maintenance activity, hosted vs.
  self-hosted.
- **Adoption signals** — GitHub stars, forks, contributors, repo age;
  registry/package downloads and dependents; app ratings; release cadence.
  Read stars alongside age, contributors, and releases, since stars alone
  reward old hype and can be inflated.
- **License / pricing.**
- **Suspected vibe-coded / low-substance** — flag with concrete reasons, never
  assert as fact:
  - very new repo with a sudden star spike;
  - big claims with thin or nonexistent implementation, or a landing
    page/waitlist with no downloadable artifact;
  - no tests, no releases, single contributor, or one giant initial commit;
  - README or commit history heavy with AI boilerplate / emoji marketing /
    "built in a weekend";
  - no license;
  - issues or PRs dominated by bots or AI-generated noise.

Do **not** demote a project merely because it is AI-assisted or popular — the
penalty targets flimsy, unverifiable signals only.

**Ranking:** real overlap plus verifiable activity/adoption first. Suspected
vibe-coded entries are pushed down and flagged with their reasons. Keep the 3–8
closest matches.

## 5. Report

Lead with a verdict:

- **Exists** — name the exact product(s).
- **Partially covered** — what exists and what the gap is.
- **No close match found** — state the angles covered and that absence from
  these searches does not prove novelty.

Then a numbered, ranked list. Entry numbers are stable across follow-up turns
in the same research thread: append new candidates as 5, 6, … and never
renumber.

```text
1. Name — one-line description [link]
   Overlap: … | Gap: … | Signals: 1.2k stars, 40 contributors, last release 2026-09 | Status: active | MIT
   [if flagged] Suspected low-substance: 2 weeks old, 1 contributor, marketing page only.
```

End with a one-line search-coverage/confidence note, then always print the
action menu:

```text
Reply with e.g. 2a 3b 4d, s to save
a deep dive · b find similar · c adopt vs. build · d drop · s save
```

## 6. Next actions

Replies may combine actions (`1c 3b 4d`), and `all a` applies one across every
entry. If a reply is ambiguous, ask.

- **`a` deep dive** — inspect that entry against the user's idea in detail:
  features, gaps, repo/code health, pricing and limits, self-host support.
  Append any new candidates found as the next numbers.
- **`b` find similar** — search for more tools like that entry; append new
  candidates as the next numbers, keeping existing numbering.
- **`c` adopt vs. build** — how far that entry covers the idea, and what the
  user would still have to build if they adopted it.
- **`d` drop** — mark it not relevant and exclude it from further
  consideration.
- **`s` save** — bare `s` saves the whole search; `Ns` saves/updates just that
  entry. Write to the standard store described in section 7, never to the
  current working directory. Report the saved path.

## 7. Saved research layout

All saved results live under one fixed root, independent of the current working
directory:

```text
~/.local/share/prior-art/
  <idea-slug>/
    search.md
    01-<entry-slug>.md
    02-<entry-slug>.md
    ...
```

- `<idea-slug>` is lowercase kebab-case derived from the idea (for example
  `agent-skill-package-manager`). `<entry-slug>` is the candidate name, slugged.
- `search.md` — idea (verbatim), date opened, date last updated, verdict,
  search-coverage/confidence note, and an index of entries: number, name, link,
  status, file. Dropped entries stay in the index marked dropped.
- `NN-<entry-slug>.md` — one file per entry: rank, name, link, Overlap / Gap /
  Signals / Status / License, any flags, then dated follow-up sections for `a`
  deep dive and `c` adopt vs. build.
- Numbers are stable and match the filename prefix. New candidates found by
  `a`/`b` append as the next number with a new file and an index row. `d` drop
  marks the entry in its file and in the index; it never deletes or renumbers.
- A follow-up turn on the same idea reuses the existing `<idea-slug>/` directory
  and updates files in place (append new follow-up sections, refresh the index)
  rather than asking to overwrite. Ask only if the slug is ambiguous or matches
  a different idea.
- `s` writes or updates `search.md` and every entry file; `Ns` writes or updates
  just that entry's file and its index row. Omit the action menu from saved
  files.
