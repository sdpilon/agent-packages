import plugin from "@opencode/plugin"
import ui from "@opencode/ui"

const LOCAL_PROMPT =
  "Build a machine-local OpenCode plugin under ~/.config/opencode/plugins/<name>/. " +
  "OpenCode auto-discovers plugin directories there globally, so no opencode.jsonc entry is needed " +
  "unless the plugin takes options."

const PUBLIC_PROMPT =
  "Build a public OpenCode plugin in this agent-packages repo under plugins/opencode/<name>/. " +
  "Add it to README.md (the Plugins list and the opencode plugin add commands), and register it in " +
  "~/.config/opencode/opencode.jsonc (home-repo: .config/opencode/opencode.jsonc) as " +
  "github:sdpilon/agent-packages#main::path:plugins/opencode/<name>. " +
  "It only goes live after committing and pushing to main."

export default plugin.defineWindow((ctx) => {
  const Layout = ctx.GetService("Layout")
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
    Layout.NewDraft(resolved.path, target === "local" ? LOCAL_PROMPT : PUBLIC_PROMPT)
  }

  ctx.AddSlot({
    id: "utilities",
    at: "sidebar.section",
    render: (view) =>
      ui.row({ w: "full", gap: 4, align: "center" }, [
        ui.button({
          key: "new-local-plugin",
          text: "Local plugin",
          size: "small",
          variant: "ghost",
          grow: 1,
          help: "New machine-local OpenCode plugin draft",
          onPress: view.Handler(async () => {
            await startPluginDraft("local")
          }),
        }),
        ui.button({
          key: "new-public-plugin",
          text: "Public plugin",
          size: "small",
          variant: "ghost",
          grow: 1,
          help: "New public agent-packages OpenCode plugin draft",
          onPress: view.Handler(async () => {
            await startPluginDraft("public")
          }),
        }),
      ]),
  })
})
