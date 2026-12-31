import { appendFile, mkdir, readFile } from "node:fs/promises"
import { homedir } from "node:os"
import path from "node:path"
import { Plugin } from "@opencode/plugin"

const HEADER = "# Icebox\n\nIdeas for things to build, parked for later.\n"

const ENTRY_RE = /^## (IB-\d+)\s+—\s+(.+)$/gm

interface Entry {
  id: string
  title: string
  added?: string
  source?: string
  details: string
}

function expandHome(p: string): string {
  if (p === "~") return homedir()
  if (p.startsWith("~/")) return path.join(homedir(), p.slice(2))
  return p
}

function today(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function nextId(content: string): string {
  const re = /^## (IB-(\d+))\s+—/gm
  let max = 0
  let match: RegExpExecArray | null
  while ((match = re.exec(content))) max = Math.max(max, Number(match[2]))
  return `IB-${String(max + 1).padStart(3, "0")}`
}

function parseEntries(content: string): Entry[] {
  const re = new RegExp(ENTRY_RE.source, "gm")
  const matches: { id: string; title: string; bodyStart: number }[] = []
  let match: RegExpExecArray | null
  while ((match = re.exec(content))) {
    matches.push({ id: match[1], title: match[2].trim(), bodyStart: match.index + match[0].length })
  }
  return matches.map((m, i) => {
    const body = content.slice(m.bodyStart, i + 1 < matches.length ? matches[i + 1].bodyStart : content.length)
    let added: string | undefined
    let source: string | undefined
    const rest: string[] = []
    for (const line of body.trim().split("\n")) {
      const trimmed = line.trim()
      const a = /^- added:\s*(.+)$/i.exec(trimmed)
      const s = /^- source:\s*(.+)$/i.exec(trimmed)
      if (a && !added) added = a[1].trim()
      else if (s && !source) source = s[1].trim()
      else rest.push(line)
    }
    return { id: m.id, title: m.title, added, source, details: rest.join("\n").trim() }
  })
}

function compactList(entries: Entry[]): string {
  if (entries.length === 0) return "Icebox is empty."
  const lines = [`Icebox — ${entries.length} idea${entries.length === 1 ? "" : "s"}:`]
  for (const e of [...entries].reverse()) {
    const meta = [e.added, e.source].filter(Boolean).join(", ")
    lines.push(`- ${e.id} — ${e.title}${meta ? ` (${meta})` : ""}`)
  }
  return lines.join("\n")
}

async function readBacklog(file: string): Promise<string> {
  try {
    return await readFile(file, "utf8")
  } catch (err: any) {
    if (err?.code === "ENOENT") return ""
    throw err
  }
}

async function addEntry(
  file: string,
  input: { title: string; details?: string },
  source?: string,
): Promise<{ id: string; title: string }> {
  const title = input.title.replace(/\s+/g, " ").trim()
  if (!title) throw new Error("An icebox idea needs a non-empty title.")
  const details = (input.details ?? "").replace(/\r\n/g, "\n").trim()

  await mkdir(path.dirname(file), { recursive: true })
  let content = await readBacklog(file)
  if (!content.trim()) content = HEADER
  const id = nextId(content)

  const meta = [`- added: ${today()}`]
  if (source) meta.push(`- source: ${source}`)
  const block = `\n## ${id} — ${title}\n\n${meta.join("\n")}\n\n${details ? `${details}\n` : ""}`
  await appendFile(file, content.endsWith("\n") ? block : `\n${block}`, "utf8")
  return { id, title }
}

export default Plugin.define({
  id: "icebox",
  async setup(ctx) {
    const configured = ctx.options?.file
    const file =
      typeof configured === "string" && configured.trim()
        ? expandHome(configured.trim())
        : path.join(homedir(), "icebox.md")

    let queue: Promise<unknown> = Promise.resolve()
    function serialize<T>(fn: () => Promise<T>): Promise<T> {
      const run = queue.then(fn, fn)
      queue = run.then(
        () => undefined,
        () => undefined,
      )
      return run
    }

    await ctx.tool.transform((editor) => {
      editor.add({
        name: "icebox_add",
        description:
          "Add an idea to the user's personal Icebox backlog (ideas for things to build later). Use this whenever the user says an idea is for the icebox, e.g. \"icebox this\", \"put this in the icebox\", \"add that to the icebox\". Provide a concise title and a details field capturing the idea in the user's words plus the useful specifics from the conversation. After the call, reply with one short line: Iced: <title> (<id>).",
        input: {
          type: "object",
          properties: {
            title: { type: "string", description: "Short, specific title for the idea." },
            details: {
              type: "string",
              description:
                "The idea in the user's words plus any useful specifics from the conversation, written so it still makes sense later.",
            },
          },
          required: ["title"],
          additionalProperties: false,
        },
        options: { codemode: true },
        execute: async (raw, context) => {
          const input = raw as { title?: unknown; details?: unknown }
          const title = typeof input?.title === "string" ? input.title : ""
          if (!title.trim()) return { content: "icebox_add requires a non-empty title." }
          const details = typeof input?.details === "string" ? input.details : undefined

          let source: string | undefined
          try {
            const session = await ctx.session.get({ sessionID: context.sessionID })
            const dir = session.location?.directory
            if (dir) source = path.basename(dir)
          } catch {
            source = undefined
          }

          try {
            const added = await serialize(() => addEntry(file, { title, details }, source))
            return { content: `Added ${added.id}: ${added.title}` }
          } catch (err: any) {
            return { content: `Could not write the icebox file (${file}): ${err?.message ?? String(err)}` }
          }
        },
      })

      editor.add({
        name: "icebox_list",
        description:
          "Show the user's personal Icebox backlog (ideas captured for things to build later). Use when the user asks to see their icebox/backlog. Returns each idea with its full details by default; set full to false for one compact line per idea.",
        input: {
          type: "object",
          properties: {
            full: {
              type: "boolean",
              description: "Include each idea's full details (default true). Set to false for one compact line per idea.",
            },
          },
          additionalProperties: false,
        },
        options: { codemode: true },
        execute: async (raw) => {
          const full = (raw as { full?: unknown } | undefined)?.full !== false
          try {
            const content = (await readBacklog(file)).trim()
            const entries = parseEntries(content)
            if (entries.length === 0) return { content: "Icebox is empty." }
            return { content: full ? content : compactList(entries) }
          } catch (err: any) {
            return { content: `Could not read the icebox file (${file}): ${err?.message ?? String(err)}` }
          }
        },
      })
    })

    await ctx.command.transform((editor) => {
      editor.add({
        name: "icebox",
        description: "Show the Icebox backlog, or add an idea: /icebox <idea>",
        execute: async ({ sessionID, prompt, delivery }) => {
          const arg = (prompt.text ?? "").trim()
          const text = arg
            ? `Add this to my icebox: ${arg}`
            : "Show me my icebox backlog: call the icebox_list tool, then print the returned text exactly as-is, with no commentary or reformatting."
          await ctx.session.prompt({ ...prompt, sessionID, text, delivery })
        },
      })
    })

    await ctx.session.hook("context", (event) => {
      event.system.push({ type: "text", text: ICEBOX_INSTRUCTION(file) })
    })
  },
})

function ICEBOX_INSTRUCTION(file: string): string {
  return `## Icebox (personal build backlog)

The user keeps an "Icebox": a personal backlog of ideas for things to build later, stored at ${file}. Access it through the icebox_add and icebox_list tools rather than editing the file directly.

When the user mentions an idea and says it is for the icebox — e.g. "icebox this", "put this in the icebox", "add that to the icebox", "this is for the icebox" — capture it immediately: call icebox_add with a short title and details containing the idea in the user's words plus the useful specifics from the conversation. Do not ask clarifying questions, do not confirm first, and do not offer next steps. After the tool returns, reply with one short line only: \`Iced: <title> (<id>).\` Then stop and let the user get back to what they were doing.

Only add to the icebox when the user indicates the idea belongs there. When the user asks to see their icebox/backlog, call icebox_list and show the result.`
}
