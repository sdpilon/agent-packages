import { Plugin } from "@opencode/plugin"

const LOCAL_PROMPT = (idea: string) =>
  `Build a machine-local OpenCode plugin under ~/.config/opencode/plugins/<name>/. ` +
  "OpenCode auto-discovers plugin directories there globally, so no opencode.jsonc entry is needed " +
  "unless the plugin takes options.\n\n" +
  (idea || "The plugin I want: (not described yet — ask me what it should do before starting.)")

const PUBLIC_PROMPT = (idea: string) =>
  "Build a public OpenCode plugin in this agent-packages repo under plugins/opencode/<name>/. " +
  "Add it to README.md (the Plugins list and the opencode plugin add commands), and register it in " +
  "~/.config/opencode/opencode.jsonc (home-repo: .config/opencode/opencode.jsonc) as " +
  "github:sdpilon/agent-packages#main::path:plugins/opencode/<name>. " +
  "It only goes live after committing and pushing to main.\n\n" +
  (idea || "The plugin I want: (not described yet — ask me what it should do before starting.)")

export default Plugin.define({
  id: "plugin-workbench",
  async setup(ctx) {
    await ctx.command.transform((editor) => {
      editor.add({
        name: "local-plugin",
        description: "Build a machine-local OpenCode plugin: /local-plugin <what it should do>",
        execute: async ({ sessionID, prompt, delivery }) => {
          const idea = (prompt.text ?? "").trim()
          await ctx.session.prompt({ ...prompt, sessionID, delivery, text: LOCAL_PROMPT(idea) })
        },
      })
      editor.add({
        name: "public-plugin",
        description: "Build a public OpenCode plugin in agent-packages: /public-plugin <what it should do>",
        execute: async ({ sessionID, prompt, delivery }) => {
          const idea = (prompt.text ?? "").trim()
          await ctx.session.prompt({ ...prompt, sessionID, delivery, text: PUBLIC_PROMPT(idea) })
        },
      })
    })
  },
})
