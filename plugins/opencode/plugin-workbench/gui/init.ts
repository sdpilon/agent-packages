import plugin from "@opencode/plugin"
import ui from "@opencode/ui"

export default plugin.defineWindow((ctx) => {
  const Layout = ctx.GetService("Layout")
  const Popover = ctx.GetService("Popover")
  const Process = ctx.GetService("Process")
  const Toast = ctx.GetService("Toast")

  type Target = "local" | "public"

  function configured(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() ? value.trim() : undefined
  }

  async function homeDirectory(): Promise<string> {
    const out = await Process.RunAsync({ program: "sh", args: ["-c", 'printf %s "$HOME"'] })
    return out.ok ? out.stdout.trim() : ""
  }

  function expandHome(path: string, home: string): string {
    if (!home) return path
    if (path === "~") return home
    if (path.startsWith("~/")) return `${home}/${path.slice(2)}`
    return path
  }

  async function checkoutDirectory(name: string, home: string): Promise<string | undefined> {
    if (!home) return undefined
    const out = await Process.RunAsync({ program: "cat", args: [`${home}/.config/home-repo/checkouts.json`] })
    if (!out.ok) return undefined
    try {
      const parsed = JSON.parse(out.stdout)
      const dir = parsed?.checkouts?.[name]
      return typeof dir === "string" && dir.trim() ? expandHome(dir.trim(), home) : undefined
    } catch {
      return undefined
    }
  }

  async function directoryExists(path: string): Promise<boolean> {
    const out = await Process.RunAsync({ program: "test", args: ["-d", path] })
    return out.ok
  }

  async function resolveDirectory(target: Target, home: string): Promise<{ path?: string; error?: string }> {
    if (target === "local") {
      const configuredDir = configured(ctx.options.localDirectory)
      if (configuredDir) return { path: expandHome(configuredDir, home) }
      return home ? { path: `${home}/.config/opencode` } : { error: "Could not resolve $HOME" }
    }
    const configuredDir = configured(ctx.options.publicDirectory)
    if (configuredDir) return { path: expandHome(configuredDir, home) }
    const checkout = await checkoutDirectory("agent-packages", home)
    if (checkout) return { path: checkout }
    return {
      error:
        "Set publicDirectory in the plugin options, or register agent-packages in ~/.config/home-repo/checkouts.json",
    }
  }

  async function startPluginDraft(target: Target) {
    const home = await homeDirectory()
    const resolved = await resolveDirectory(target, home)
    if (!resolved.path) {
      Toast.Error("Could not resolve the plugin workspace", resolved.error)
      return
    }
    if (!(await directoryExists(resolved.path))) {
      Toast.Error("Plugin workspace not found", resolved.path)
      return
    }
    Layout.NewDraft(resolved.path, target === "local" ? "/local-plugin " : "/public-plugin ")
  }

  // Sidebar row colors, matching the app's own sidebar rows.
  const ROW_INK = "text-faint" as const
  const ROW_HOVER_INK = "text-chrome" as const

  ctx.AddPopover({
    id: "new-plugin",
    title: "New plugin session",
    width: 260,
    render: (view) =>
      view.Memo("new-plugin-menu", "", () => {
        const card = {
          gap: 2,
          w: 260,
          pad: 6,
          radius: 8,
          fill: "surface-1" as const,
          border: "border-weak" as const,
          borderWidth: 1,
          shadow: "floating" as const,
        }
        return ui.col(card, [
          ui.row(
            {
              key: "local-plugin",
              role: "button",
              label: "Local plugin",
              w: "full",
              px: 8,
              py: 6,
              gap: 10,
              align: "center",
              radius: 6,
              hoverGroup: true,
              hover: "surface-hover",
              press: "surface-press",
              cursor: "pointer",
              onPress: view.Handler(() => {
                Popover.Close()
                void startPluginDraft("local")
              }),
            },
            [
              ui.icon("folder", { size: 16, color: "text-weak", hoverGroupColor: "text-strong" }),
              ui.col({ gap: 1, grow: 1, minW: 0 }, [
                ui.text("Local plugin", { size: 13, color: "text-base", hoverGroupColor: "text-strong" }),
                ui.text("~/.config/opencode", {
                  size: 11,
                  color: "text-muted",
                  mono: true,
                  noWrap: true,
                  truncate: true,
                }),
              ]),
            ],
          ),
          ui.row(
            {
              key: "public-plugin",
              role: "button",
              label: "Public plugin",
              w: "full",
              px: 8,
              py: 6,
              gap: 10,
              align: "center",
              radius: 6,
              hoverGroup: true,
              hover: "surface-hover",
              press: "surface-press",
              cursor: "pointer",
              onPress: view.Handler(() => {
                Popover.Close()
                void startPluginDraft("public")
              }),
            },
            [
              ui.icon("github", { size: 16, color: "text-weak", hoverGroupColor: "text-strong" }),
              ui.col({ gap: 1, grow: 1, minW: 0 }, [
                ui.text("Public plugin", { size: 13, color: "text-base", hoverGroupColor: "text-strong" }),
                ui.text("agent-packages", {
                  size: 11,
                  color: "text-muted",
                  noWrap: true,
                  truncate: true,
                }),
              ]),
            ],
          ),
        ])
      }),
  })

  ctx.AddSlot({
    id: "utilities",
    at: "sidebar.section",
    render: (view) =>
      ui.row({ w: "full", gap: 4, align: "center" }, [
        ui.row(
          {
            key: "new-plugin-trigger",
            role: "button",
            label: "New plugin session",
            help: "New plugin session",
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
                id: "new-plugin",
                anchorKey: "new-plugin-trigger",
                triggerKey: "new-plugin-trigger",
                side: "bottom",
                align: "start",
                gap: 6,
              }),
            ),
          },
          [
            ui.icon("plus", { size: 16, color: ROW_INK, hoverGroupColor: ROW_HOVER_INK }),
            ui.text("New plugin session", {
              size: 13,
              color: ROW_INK,
              hoverGroupColor: ROW_HOVER_INK,
              noWrap: true,
              truncate: true,
              shrink: true,
            }),
          ],
        ),
      ]),
  })
})
