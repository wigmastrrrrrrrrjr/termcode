// Entry point: boots the OpenTUI renderer and handles update-on-close.
import { createCliRenderer } from "@opentui/core"
import { createRoot } from "@opentui/react"
import { App } from "./App"
import { TermcodeStore } from "./core/store"
import { preloadLanguages } from "./core/syntax"

const store = new TermcodeStore()
const renderer = await createCliRenderer({
  exitOnCtrlC: false,
  useMouse: true,
  screenMode: "alternate-screen",
  clearOnShutdown: true,
})

const root = createRoot(renderer)
let quitting = false

store.onQuit = () => {
  if (quitting) return
  quitting = true
  const updating = Boolean(store.state.pendingUpdate?.accepted)
  try {
    root.unmount()
  } catch {
    // Ignore teardown races; the terminal still needs restoring.
  }
  renderer.destroy()
  void renderer.closed.then(() => {
    if (updating) {
      const msg1 = "updating if you have anything else important to do open another terminal."
      const msg2 = "DO NOT CLONE THIS UPDATE THIS IS A CRITICAL ONE AND COULD COMPLETELY BREAK YOUR TERMCODE."
      const width = Math.max(msg1.length, msg2.length) + 2
      const top = "┌" + "─".repeat(width) + "┐"
      const bottom = "└" + "─".repeat(width) + "┘"
      const pad = (s: string) => "│ " + s.padEnd(width - 1) + "│"
      process.stdout.write(["", top, pad(msg1), pad(msg2), bottom, ""].join("\n") + "\n")
    }
    process.exit(0)
  })
}

root.render(<App store={store} />)

try {
  await store.init(process.argv[2])
  const language = store.activeTab?.language.id
  if (language) void preloadLanguages([language])
} catch (error) {
  const message = error instanceof Error ? error.message : String(error)
  store.toast(message, "error")
}
