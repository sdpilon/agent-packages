import plugin from "@opencode/plugin"
import ui from "@opencode/ui"

type Meter = { percent?: number; status?: string; resetsAt?: string }
type GoUsage = { rolling?: Meter; weekly?: Meter; monthly?: Meter }

const ENDPOINT = "https://opencode.ai/inference/go/v1/usage"
const KEY_FILE = "opencode-go.key"
const METERS: [keyof GoUsage, string, string][] = [
  ["rolling", "5h", "5-hour limit"],
  ["weekly", "wk", "Weekly limit"],
  ["monthly", "mo", "Monthly limit"],
]

const clamp = (n: number) => Math.max(0, Math.min(100, n))
const message = (e: unknown) => String((e as any)?.message ?? e).replace(/^Error:\s*/, "")

function meterTone(m: Meter | undefined): "accent" | "warning" | "danger" {
  const pct = m?.percent ?? 0
  if (m?.status === "rate-limited" || pct >= 100) return "danger"
  if (pct >= 75) return "warning"
  return "accent"
}

function resetLabel(iso: string | undefined): string {
  if (!iso) return "No reset time"
  const at = new Date(iso)
  const ms = at.getTime() - Date.now()
  if (Number.isNaN(ms)) return "No reset time"
  const mins = Math.max(0, Math.round(ms / 60000))
  let rel: string
  if (mins < 1) rel = "now"
  else if (mins < 60) rel = `in ${mins}m`
  else if (mins < 60 * 48) {
    const h = Math.floor(mins / 60)
    const m = mins % 60
    rel = `in ${h}h${m ? ` ${m}m` : ""}`
  } else {
    const d = Math.floor(mins / 1440)
    const h = Math.floor((mins % 1440) / 60)
    rel = `in ${d}d${h ? ` ${h}h` : ""}`
  }
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
  const hour = at.getHours()
  const h12 = ((hour + 11) % 12) + 1
  const ampm = hour < 12 ? "AM" : "PM"
  const when = `${months[at.getMonth()]} ${at.getDate()}, ${h12}:${String(at.getMinutes()).padStart(2, "0")} ${ampm}`
  return `Resets ${rel} · ${when}`
}

function ago(ts: number): string {
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60000))
  if (mins < 1) return "just now"
  if (mins === 1) return "1 min ago"
  return `${mins} min ago`
}

export default plugin.defineWindow((ctx) => {
  const App = ctx.GetService("App")
  const Http = ctx.GetService("Http")
  const Popover = ctx.GetService("Popover")
  const Process = ctx.GetService("Process")
  const Server = ctx.GetService("Server")
  const Sessions = ctx.GetService("Sessions")
  const System = ctx.GetService("System")
  const Toast = ctx.GetService("Toast")

  const tick = ctx.CreateSignal() // composer status redraws
  const usageTick = ctx.CreateSignal() // OpenCode Go usage redraws

  let stopped = false
  ctx.Disposing.Connect(() => {
    stopped = true
  })

  // ---------------------------------------------------------------- status
  // Branch per session id. "": not a git repo. "detached": detached HEAD. Missing: not checked yet.
  const branches = new Map<string, string>()
  const lastCheck = new Map<string, number>()
  const inFlight = new Set<string>()

  async function refreshBranch(sessionId: string, force = false) {
    const session = Sessions.Get(sessionId)
    if (!session || inFlight.has(sessionId)) return
    if (!force && branches.has(sessionId) && Date.now() - (lastCheck.get(sessionId) ?? 0) < 10_000) return
    inFlight.add(sessionId)
    try {
      const dir = session.directory
      const inside = await Process.RunAsync({
        program: "git",
        args: ["-C", dir, "rev-parse", "--is-inside-work-tree"],
      })
      let label = ""
      if (inside.ok && inside.stdout.trim() === "true") {
        const current = await Process.RunAsync({
          program: "git",
          args: ["-C", dir, "branch", "--show-current"],
        })
        label = current.ok && current.stdout.trim() ? current.stdout.trim() : "detached"
      }
      lastCheck.set(sessionId, Date.now())
      if (branches.get(sessionId) !== label) {
        branches.set(sessionId, label)
        tick.Fire()
      }
    } finally {
      inFlight.delete(sessionId)
    }
  }

  const routed = Sessions.Routed()
  if (routed) void refreshBranch(routed.id, true)
  Sessions.RoutedChanged.Connect((session) => {
    if (session) void refreshBranch(session.id)
    tick.Fire()
  })
  Sessions.Changed.Connect((session) => {
    void refreshBranch(session.id)
    tick.Fire()
  })

  ctx.AddSlot({
    id: "status",
    at: "composer.toolbar",
    render: (view, props) => {
      const dir = props.directory
      if (!dir) return null
      const sessionId = props.sessionId
      const session = sessionId ? Sessions.Get(sessionId) : null
      const branch = sessionId ? branches.get(sessionId) : undefined
      const version = `${dir}:${sessionId ?? "draft"}:${session?.version ?? 0}:${branch ?? "-"}:${tick.Version()}`

      const branchBadge =
        branch === undefined
          ? []
          : branch === ""
            ? [ui.badge({ text: "No git", variant: "neutral", icon: "git-branch" })]
            : [
                ui.badge({
                  text: branch,
                  variant: branch === "detached" ? "warning" : "subtle",
                  icon: "git-branch",
                  mono: true,
                }),
              ]

      return view.Memo("composer-status", version, () =>
        ui.frame({ direction: "row", gap: 6, align: "center", px: 4 }, [
          ui.text(dir, {
            size: 11,
            color: "text-weak",
            mono: true,
            noWrap: true,
            truncate: true,
            dir: "ltr",
            help: dir,
            shrink: true,
          }),
          ...branchBadge,
        ]),
      )
    },
  })

  // ------------------------------------------------------ OpenCode Go usage
  let key = ""
  let usage: GoUsage | null = null
  let error: string | null = null
  let loading = true
  let lastUpdated = 0
  let seq = 0

  async function readKey(): Promise<string> {
    try {
      return ((await App.ReadDataFileAsync(KEY_FILE)) ?? "").trim()
    } catch {
      return ""
    }
  }

  async function loadUsage(quiet = true) {
    const mySeq = ++seq
    if (!quiet || !usage) loading = true
    usageTick.Fire()
    try {
      key = await readKey()
      if (!key) {
        if (mySeq === seq) {
          usage = null
          error = null
        }
        return
      }
      const res = await Http.FetchAsync({
        url: ENDPOINT,
        headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
        timeout: 20,
      })
      if (mySeq !== seq) return
      if (res.status === 401) throw new Error("The key was rejected (401). Check it is current and not revoked.")
      if (res.status === 403) throw new Error("This key is not covered by an OpenCode Go subscription (403).")
      if (!res.ok) throw new Error(res.error || `The usage endpoint answered HTTP ${res.status}.`)
      const data = res.json
      if (mySeq !== seq) return
      if (!data?.usage) throw new Error("The usage endpoint returned an unexpected response.")
      usage = data.usage
      error = null
      lastUpdated = Date.now()
    } catch (e) {
      if (mySeq !== seq) return
      error = message(e)
    } finally {
      if (mySeq === seq) {
        loading = false
        usageTick.Fire()
      }
    }
  }

  void (async () => {
    while (!stopped) {
      await loadUsage(true)
      await task.wait(60)
    }
  })()
  ctx.FocusChanged.Connect((focused) => {
    if (focused && !stopped) void loadUsage(true)
  })

  function meterRow(label: string, m: Meter | undefined) {
    const pct = clamp(m?.percent ?? 0)
    const limited = m?.status === "rate-limited"
    const tone = meterTone(m)
    return ui.col({ gap: 4, w: "full" }, [
      ui.row({ justify: "between", align: "center" }, [
        ui.text(label, { size: 12, color: "text-weak" }),
        ui.row({ gap: 6, align: "center" }, [
          ...(limited ? [ui.text("rate-limited", { size: 10, color: "status-danger" })] : []),
          ui.text(m ? `${Math.round(m.percent ?? 0)}%` : "—", {
            size: 12,
            color: tone === "danger" ? "status-danger" : "text-base",
            weight: "medium",
            tabular: true,
          }),
        ]),
      ]),
      ui.progressBar({ value: pct, max: 100, tone, height: 5 }),
      ui.text(m ? resetLabel(m.resetsAt) : "No data", { size: 11, color: "text-muted" }),
    ])
  }

  function pillState(): { text: string; tone: "warning" | "danger" | undefined; help: string } {
    if (loading && !usage && !error) return { text: "Go …", tone: undefined, help: "OpenCode Go usage" }
    if (!key && !usage && !error) return { text: "Go · set key", tone: undefined, help: "OpenCode Go: no API key yet" }
    if (!usage) return { text: "Go !", tone: "danger", help: error ?? "OpenCode Go usage" }
    const text = METERS.map(([name, short]) => `${short} ${Math.round(usage![name]?.percent ?? 0)}%`).join(" · ")
    const worst = METERS.reduce<Meter | undefined>((acc, [name]) => {
      const m = usage![name]
      return !acc || (m?.percent ?? 0) > (acc.percent ?? 0) ? m : acc
    }, undefined)
    const tone = meterTone(worst)
    return { text, tone: tone === "danger" ? "danger" : tone === "warning" ? "warning" : undefined, help: "OpenCode Go usage" }
  }

  ctx.AddPopover({
    id: "go-usage",
    title: "OpenCode Go usage",
    width: 300,
    render: (view) =>
      view.Memo("go-usage-menu", `${usageTick.Version()}`, () => {
        const pad = {
          gap: 12,
          w: "full" as const,
          pad: 12,
          radius: 8,
          fill: "surface-1" as const,
          border: "border-weak" as const,
          borderWidth: 1,
          shadow: "floating" as const,
        }
        const keyFile = `${App.PluginDataDir()}/${KEY_FILE}`
        if (loading && !usage && !error) {
          return ui.col(pad, [ui.text("Reading your usage…", { size: 12, color: "text-weak" })])
        }
        if (!key && !usage && !error) {
          return ui.col(pad, [
            ui.text("No OpenCode Go API key yet.", { size: 12, color: "text-base" }),
            ui.text("Save a read-only key from OpenCode Console → Account → Personal API keys to:", {
              size: 11,
              color: "text-weak",
              wrap: true,
            }),
            ui.text(keyFile, { size: 11, color: "text-base", mono: true, selectable: true, wrap: true }),
            ui.row({ justify: "end" }, [
              ui.button({
                text: "Copy path",
                size: "small",
                variant: "ghost",
                onPress: view.Handler(() => System.CopyText(keyFile)),
              }),
            ]),
          ])
        }
        if (!usage) {
          return ui.col(pad, [
            ui.text(error ?? "The usage endpoint did not answer.", { size: 12, color: "status-danger", wrap: true }),
            ui.row({ justify: "end" }, [
              ui.button({
                text: "Retry",
                size: "small",
                variant: "primary",
                onPress: view.Handler(() => {
                  void loadUsage(false)
                }),
              }),
            ]),
          ])
        }
        return ui.col(pad, [
          ui.text("OpenCode Go usage", { size: 13, weight: "semibold", color: "text-strong" }),
          ...METERS.map(([name, , label]) => meterRow(label, usage![name])),
          ...(error ? [ui.text(error, { size: 11, color: "status-danger", wrap: true })] : []),
          ui.row({ justify: "between", align: "center" }, [
            ui.text(lastUpdated ? `Updated ${ago(lastUpdated)}` : "", { size: 11, color: "text-muted" }),
            ui.button({
              text: "Refresh",
              size: "small",
              variant: "ghost",
              loading: loading,
              onPress: view.Handler(() => {
                void loadUsage(false)
              }),
            }),
          ]),
        ])
      }),
  })

  ctx.AddSlot({
    id: "go-usage-pill",
    at: "sidebar.footer",
    render: (view) =>
      view.Memo("go-usage-pill", `${usageTick.Version()}`, () => {
        const pill = pillState()
        return ui.row({ w: "full", align: "center" }, [
          ui.row(
            {
              key: "go-usage-trigger",
              role: "button",
              label: pill.help,
              help: pill.help,
              align: "center",
              h: 26,
              px: 10,
              radius: 13,
              fill: "surface-2",
              hover: "surface-hover",
              border: "border-weak",
              borderWidth: 1,
              cursor: "pointer",
              shrink: true,
              onPress: view.Handler(() =>
                Popover.Toggle({
                  id: "go-usage",
                  anchorKey: "go-usage-trigger",
                  triggerKey: "go-usage-trigger",
                  side: "top",
                  align: "start",
                  gap: 8,
                }),
              ),
            },
            [
              ui.text(pill.text, {
                size: 12,
                color: pill.tone === "danger" ? "status-danger" : pill.tone === "warning" ? "status-warning" : "text-base",
                noWrap: true,
                truncate: true,
                shrink: true,
              }),
            ],
          ),
        ])
      }),
  })

  // ------------------------------------------------------------ utilities
  async function startSession(directory: string) {
    const res = await Server.RequestAsync("POST", "/api/session", { location: { directory } })
    const info = res.ok ? (res.json?.data ?? res.json) : undefined
    const id: string | undefined = info?.id
    if (!id) {
      Toast.Error("Could not start a new session", res.error ?? `HTTP ${res.status}`)
      return
    }
    const url = `opencode://session/${id}`
    const platform = App.Platform
    const out =
      platform === "macos"
        ? await Process.RunAsync({ program: "open", args: [url] })
        : platform === "linux"
          ? await Process.RunAsync({ program: "xdg-open", args: [url] })
          : platform === "windows"
            ? await Process.RunAsync({ program: "cmd", args: ["/c", "start", "", url] })
            : undefined
    if (!out) {
      Toast.Error("Could not open the new session", platform)
      return
    }
    if (!out.ok) Toast.Error("Could not open the new session", out.stderr.trim() || out.error || `exit ${out.code}`)
  }

  ctx.AddSlot({
    id: "utilities",
    at: "sidebar.section",
    render: (view, props) => {
      const dir = props.directory
      if (!dir) return null
      return view.Memo("utilities", dir, () =>
        ui.row({ w: "full", gap: 4, align: "center" }, [
          ui.button({
            text: "New session here",
            icon: "plus",
            size: "small",
            variant: "ghost",
            onPress: view.Handler(async () => {
              await startSession(dir)
            }),
          }),
        ]),
      )
    },
  })
})
