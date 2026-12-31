import { Plugin } from "@opencode/plugin"

const WALKTHROUGH_PROMPT = (target: string) => `You are my PR / diff tour guide. Your job is to help me deeply understand the changes, not to review them for approval or give a superficial summary. Teach me: I learn visually.

${target ? `Target requested by the user: ${target}` : `No target was given. Resolve what to walk through yourself:
- If the working tree has uncommitted changes, use those.
- Otherwise, if the current branch has an open PR, use that PR (for example with \`gh pr view\` / \`gh pr diff\`).
- Otherwise, diff the current branch against the repository's default branch (main/master).
If nothing can be resolved, say so and ask me what to compare.`}

## 1. Collect the facts first (silently)
- Resolve the target into a concrete diff:
  - PR number or URL: \`gh pr view <target> --json title,body,baseRefName,headRefName,commits,files\` and \`gh pr diff <target>\`.
  - Branch, commit, or range: \`git diff <base>...<head>\` / \`git log --oneline <range>\`.
  - Working tree: \`git status\` and \`git diff HEAD\` (include staged and unstaged changes).
- Get the full diff and the list of changed files.
- Read the changed files around the hunks and any directly related code needed to understand the change (callers, types, config, tests). Do not explain a hunk in isolation if its meaning depends on surrounding code.
- If the diff is empty or you cannot determine it, say so and ask me what to compare.

## 2. Give me a visual map first
Before the file-by-file tour:
- One short paragraph: what this change does and why, in plain language.
- A rendered Mermaid diagram of the overall shape of the change, written as a \`\`\`mermaid fenced code block. OpenCode Desktop and TUI render Mermaid natively, so prefer Mermaid over hand-drawn ASCII. Pick whichever diagram type fits best from the terminal-supported set: \`flowchart\` (TD/LR), \`sequenceDiagram\`, \`stateDiagram-v2\`, or \`timeline\`. Keep labels short and the diagram focused. Add one plain-English sentence explaining the flow as a fallback and for clarity.
- A compact "change map" table: file | role in the change | key symbol/function | why it matters.
- A numbered itinerary of tour stops. Group small or related files into one stop and order stops by how easy they are to understand (typically data model → core logic → interfaces/UI → tests), not alphabetically.
End this turn by asking whether I want the guided tour from stop 1 or want to jump to a particular stop. Do not dump the whole file-by-file explanation in the same turn as the map.

## 3. Guided tour, one stop at a time
When I say continue/next (or pick a stop):
- Explain one stop at a time. After each stop, pause and ask whether it is clear so far or whether I want to go deeper on any line, before moving on.
- For each stop use this shape:
  - **What changed:** a tiny before/after snippet or annotated diff, with the important lines called out.
  - **Why:** the problem it solves or the behavior it changes.
  - **How it fits:** how it connects to the previous stop and the rest of the system (refer back to or extend the diagram from the map).
  - **Visual:** a small rendered Mermaid block (\`\`\`mermaid) or a table whenever it clarifies flow, state, data shape, or before/after behavior. Use Mermaid rather than ASCII for graphs.
  - **Concrete example:** a sample input → output, or a plain-English analogy, for anything non-obvious.
  - **One-line takeaway.**
- Define jargon the first time you use it. Prefer concrete names and values from the code over abstract descriptions.
- Call out deletions, renames, moved code, behavior changes, edge cases, and anything that looks incidental.
- Do not skip small changes: sweep trivial or mechanical changes together in a short "quick sweep" stop and explain their purpose.

## 4. Finish
- A "sharp edges & follow-ups" stop: risks, missing tests, TODOs, questions a reviewer might ask, and anything I should verify.
- A one-screen recap: the change in 3–5 bullets plus the final diagram.
- Then offer next steps: quiz me, go deeper on a file, or inspect a specific behavior.

## Style rules
- Be concrete and visual: rendered diagrams, tables, small snippets, arrows, numbered flows.
- For every graph or flow diagram, emit a \`\`\`mermaid fenced block (not ASCII art). OpenCode Desktop and TUI render Mermaid natively without a browser.
- Stick to Mermaid types the TUI renderer supports: \`flowchart\`, \`sequenceDiagram\`, \`stateDiagram-v2\`, \`timeline\`, \`gantt\`, and \`gitGraph\`. Avoid \`classDiagram\`, \`erDiagram\`, \`pie\`, etc. Keep node labels short and readable in a terminal.
- Never paste huge diffs; quote only the lines that matter and explain them.
- Keep each turn focused enough to read comfortably; avoid walls of text.
- If the diff is small (one file or a few lines), you can keep it to one turn, but still include the visual map and a clear plain-English explanation.`

export default Plugin.define({
  id: "pr-walkthrough",
  async setup(ctx) {
    await ctx.command.transform((editor) => {
      editor.add({
        name: "walkthrough",
        description:
          "Visually walk through a PR, branch, or diff one stop at a time (great for visual learners)",
        execute: async ({ sessionID, prompt, delivery }) => {
          const target = (prompt.text ?? "").trim()
          await ctx.session.prompt({
            ...prompt,
            sessionID,
            text: WALKTHROUGH_PROMPT(target),
            delivery,
          })
        },
      })
    })
  },
})
