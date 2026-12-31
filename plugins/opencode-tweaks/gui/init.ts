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
  const Sessions = ctx.GetService("Sessions")
  const Store = ctx.GetService("Store")
  const System = ctx.GetService("System")

  // Settings, edited on the OpenCode Tweaks settings page and saved with the app.
  const showComposer = Store.Value("composer.show", true)
  const showDirectory = Store.Value("composer.directory", true)
  const showBranch = Store.Value("composer.branch", true)
  const showGoUsage = Store.Value("goUsage.show", true)

  const tick = ctx.CreateSignal() // composer status redraws
  const usageTick = ctx.CreateSignal() // OpenCode Go usage redraws
  const settingsTick = ctx.CreateSignal() // settings page redraws

  let stopped = false
  ctx.Disposing.Connect(() => {
    stopped = true
  })

  showComposer.Changed.Connect(() => settingsTick.Fire())
  showDirectory.Changed.Connect(() => settingsTick.Fire())
  showBranch.Changed.Connect(() => settingsTick.Fire())
  showGoUsage.Changed.Connect(() => {
    settingsTick.Fire()
    if (showGoUsage.Get()) {
      if (!stopped) void loadUsage(true)
    } else {
      Popover.Close()
    }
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
      const composerEnabled = showComposer.Get()
      const directoryEnabled = showDirectory.Get()
      const branchEnabled = showBranch.Get()
      if (!dir || !composerEnabled || (!directoryEnabled && !branchEnabled)) return null
      const sessionId = props.sessionId
      const session = sessionId ? Sessions.Get(sessionId) : null
      const branch = sessionId ? branches.get(sessionId) : undefined
      const version = `${dir}:${sessionId ?? "draft"}:${session?.version ?? 0}:${branch ?? "-"}:${settingsTick.Version()}:${tick.Version()}`

      const folder = directoryEnabled
        ? [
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
          ]
        : []

      const branchBadge =
        !branchEnabled || branch === undefined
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

      return view.Memo("opencode-tweaks-composer-status", version, () =>
        ui.frame({ direction: "row", gap: 6, align: "center", px: 4 }, [...folder, ...branchBadge]),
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
      if (showGoUsage.Get()) await loadUsage(true)
      await task.wait(60)
    }
  })()
  ctx.FocusChanged.Connect((focused) => {
    if (focused && !stopped && showGoUsage.Get()) void loadUsage(true)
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
    render: (view) => {
      if (!showGoUsage.Get()) return null
      return view.Memo("go-usage-pill", `${usageTick.Version()}:${settingsTick.Version()}`, () => {
        const pill = pillState()
        // Match the sidebar's top action rows: faint text and icon that brighten on hover,
        // with no fill or border until hovered. Warning and danger keep their status colors.
        const ink = pill.tone === "danger" ? "status-danger" : pill.tone === "warning" ? "status-warning" : "text-faint"
        const hoverInk = ink === "text-faint" ? "text-chrome" : ink
        return ui.row({ w: "full", align: "center" }, [
          ui.row(
            {
              key: "go-usage-trigger",
              role: "button",
              label: pill.help,
              help: pill.help,
              w: "full",
              h: 28,
              px: 8,
              gap: 8,
              align: "center",
              radius: 6,
              hoverGroup: true,
              hover: "surface-hover",
              press: "surface-press",
              cursor: "pointer",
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
              ui.icon("opencode-go", { size: 16, color: ink, hoverGroupColor: hoverInk }),
              ui.text(pill.text, {
                size: 13,
                color: ink,
                hoverGroupColor: hoverInk,
                noWrap: true,
                truncate: true,
                shrink: true,
              }),
            ],
          ),
        ])
      })
    },
  })

  // ---------------------------------------------------------------- settings
  const settingsEntries = [
    {
      id: "opencode-tweaks.composer-status",
      title: "Show composer status",
      description: "Workspace folder and git branch in the composer toolbar.",
      keywords: "composer toolbar workspace folder git branch",
    },
    {
      id: "opencode-tweaks.workspace-folder",
      title: "Show workspace folder",
      description: "The session's workspace directory in the composer toolbar.",
      keywords: "composer directory path folder",
    },
    {
      id: "opencode-tweaks.git-branch",
      title: "Show git branch",
      description: "The current git branch of the session workspace in the composer toolbar.",
      keywords: "composer git branch head",
    },
    {
      id: "opencode-tweaks.go-usage",
      title: "Show OpenCode Go usage",
      description: "5-hour, weekly, and monthly usage in the sidebar footer.",
      keywords: "go usage limits sidebar pill quota",
    },
  ]

  ctx.AddSettingsPage({
    id: "opencode-tweaks",
    title: "OpenCode Tweaks",
    description: "What the OpenCode Tweaks plugin shows.",
    entries: settingsEntries,
    render: (view) =>
      view.Memo("opencode-tweaks-settings", `${settingsTick.Version()}`, () => {
        const composer = showComposer.Get()
        return ui.col({ gap: 16, w: "full" }, [
          ui.settingsList({ title: "Composer toolbar" }, [
            ui.settingsRow(
              {
                id: "opencode-tweaks.composer-status",
                title: "Show composer status",
                description: "Workspace folder and git branch in the composer toolbar.",
              },
              ui.switch({
                checked: composer,
                onChange: view.Handler((event) => {
                  showComposer.Set(event.checked === true)
                }),
              }),
            ),
            ui.settingsRow(
              {
                id: "opencode-tweaks.workspace-folder",
                title: "Show workspace folder",
                description: "The session's workspace directory in the composer toolbar.",
              },
              ui.switch({
                checked: showDirectory.Get(),
                disabled: !composer,
                onChange: view.Handler((event) => {
                  showDirectory.Set(event.checked === true)
                }),
              }),
            ),
            ui.settingsRow(
              {
                id: "opencode-tweaks.git-branch",
                title: "Show git branch",
                description: "The current git branch of the session workspace in the composer toolbar.",
              },
              ui.switch({
                checked: showBranch.Get(),
                disabled: !composer,
                onChange: view.Handler((event) => {
                  showBranch.Set(event.checked === true)
                }),
              }),
            ),
          ]),
          ui.settingsList({ title: "Sidebar" }, [
            ui.settingsRow(
              {
                id: "opencode-tweaks.go-usage",
                title: "Show OpenCode Go usage",
                description: "5-hour, weekly, and monthly usage in the sidebar footer.",
              },
              ui.switch({
                checked: showGoUsage.Get(),
                onChange: view.Handler((event) => {
                  showGoUsage.Set(event.checked === true)
                }),
              }),
            ),
          ]),
        ])
      }),
  })
})
