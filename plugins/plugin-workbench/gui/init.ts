import plugin from "@opencode/plugin"
import ui from "@opencode/ui"

export default plugin.defineWindow((ctx) => {
  const App = ctx.GetService("App")
  const Process = ctx.GetService("Process")
  const Server = ctx.GetService("Server")
  const Toast = ctx.GetService("Toast")

  // The folder new sessions open in: `options.pluginDirectory`, else ~/.config/opencode.
  async function targetDirectory(): Promise<string> {
    const configured = ctx.options.pluginDirectory
    if (typeof configured === "string" && configured.trim()) return configured.trim()
    const out = await Process.RunAsync({ program: "sh", args: ["-c", 'printf %s "$HOME/.config/opencode"'] })
    return out.ok ? out.stdout.trim() : ""
  }

  async function startPluginSession() {
    const directory = await targetDirectory()
    if (!directory) {
      Toast.Error("Could not resolve the plugin workspace", "Set pluginDirectory in the plugin options")
      return
    }
    const res = await Server.RequestAsync(
      "POST",
      "/api/session",
      { title: "Build an OpenCode plugin", location: { directory } },
      { server: "local" },
    )
    const info = res.ok ? (res.json?.data ?? res.json) : undefined
    const id: string | undefined = info?.id
    if (!id) {
      Toast.Error("Could not start the plugin session", res.error ?? `HTTP ${res.status}`)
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
    render: (view) =>
      ui.row({ w: "full", gap: 4, align: "center" }, [
        ui.button({
          text: "New plugin session",
          icon: "plus",
          size: "small",
          variant: "ghost",
          onPress: view.Handler(async () => {
            await startPluginSession()
          }),
        }),
      ]),
  })
})
