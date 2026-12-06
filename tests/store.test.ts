import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { paletteItems } from "../src/core/palette"
import { TermcodeStore, uniqueTabName } from "../src/core/store"
import { loadSession, type SessionData } from "../src/core/fs"

let root: string
let configHome: string
let previousConfig: string | undefined

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "termcode-store-"))
  configHome = mkdtempSync(join(tmpdir(), "termcode-config-"))
  previousConfig = process.env.XDG_CONFIG_HOME
  process.env.XDG_CONFIG_HOME = configHome
  mkdirSync(join(root, "src"), { recursive: true })
  writeFileSync(join(root, "README.md"), "# demo\n")
  writeFileSync(join(root, "src", "app.ts"), "export const answer = 42\n")
  writeFileSync(join(root, "src", "util.ts"), "export const twice = (n: number) => n * 2\n")
})

afterAll(() => {
  if (previousConfig === undefined) delete process.env.XDG_CONFIG_HOME
  else process.env.XDG_CONFIG_HOME = previousConfig
  rmSync(root, { recursive: true, force: true })
  rmSync(configHome, { recursive: true, force: true })
})

async function settle(store: TermcodeStore): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (!store.state.workspace?.indexing) return
    await Bun.sleep(10)
  }
}

describe("TermcodeStore", () => {
  test("opens a workspace and indexes its files", async () => {
    const store = new TermcodeStore()
    expect(await store.openWorkspace(root)).toBe(true)
    await settle(store)
    expect(store.state.workspace?.root).toBe(root)
    expect(store.state.workspace?.files).toContain("src/app.ts")
    expect(store.state.workspace?.files).not.toContain("node_modules")
    expect(store.state.focus).toBe("sidebar")
  })

  test("opens a file into a tab with language detection", async () => {
    const store = new TermcodeStore()
    await store.openWorkspace(root)
    await settle(store)
    await store.openFile(join(root, "src", "app.ts"))
    expect(store.state.tabs).toHaveLength(1)
    const tab = store.activeTab!
    expect(tab.name).toBe("app.ts")
    expect(tab.rel).toBe("src/app.ts")
    expect(tab.language.id).toBe("typescript")
    expect(tab.text).toContain("answer = 42")
    expect(store.state.focus).toBe("editor")
    expect(store.state.workspace?.expanded.has(join(root, "src"))).toBe(true)
  })

  test("reuses an already-open file", async () => {
    const store = new TermcodeStore()
    await store.openWorkspace(root)
    await settle(store)
    await store.openFile(join(root, "src", "app.ts"))
    const id = store.state.activeId
    await store.openFile(join(root, "src", "app.ts"))
    expect(store.state.tabs).toHaveLength(1)
    expect(store.state.activeId).toBe(id)
  })

  test("creates uniquely named untitled tabs and closes them", () => {
    const store = new TermcodeStore()
    const draftPaths: string[] = []
    try {
      store.newTab()
      store.newTab()
      expect(new Set(store.state.tabs.map((tab) => tab.name)).size).toBe(2)
      draftPaths.push(
        ...store.state.tabs.map((tab) => tab.path).filter((value): value is string => value !== null),
      )
      const firstName = store.state.tabs[0]!.name
      const last = store.state.tabs[1]!
      store.closeTab(last.id)
      expect(store.state.tabs.map((tab) => tab.name)).toEqual([firstName])
    } finally {
      for (const path of draftPaths) rmSync(path, { force: true })
    }
  })

  test("does not overwrite a draft left from an earlier session", () => {
    const drafts = join(root, "drafts")
    mkdirSync(drafts, { recursive: true })
    const existing = join(drafts, "Untitled-1.txt")
    writeFileSync(existing, "keep this draft\n")

    try {
      expect(uniqueTabName([], drafts)).toBe("Untitled-2")
      expect(uniqueTabName([{ name: "Untitled-2" }], drafts)).toBe("Untitled-3")
      expect(readFileSync(existing, "utf8")).toBe("keep this draft\n")
    } finally {
      rmSync(drafts, { recursive: true, force: true })
    }
  })

  test("asks before closing a dirty tab", async () => {
    const store = new TermcodeStore()
    await store.openWorkspace(root)
    await settle(store)
    await store.openFile(join(root, "src", "util.ts"))
    const tab = store.activeTab!
    store.state.tabs = store.state.tabs.map((item) =>
      item.id === tab.id ? { ...item, dirty: true } : item,
    )
    store.closeTab(tab.id)
    expect(store.state.overlay.kind).toBe("confirm-close")
    store.confirmCloseDiscard()
    expect(store.state.tabs).toHaveLength(0)
  })

  test("quick open ranks files and filters them", async () => {
    const store = new TermcodeStore()
    await store.openWorkspace(root)
    await settle(store)
    store.openPalette("files")
    expect(store.state.overlay.kind).toBe("palette")
    store.updateOverlayInput("app")
    const rows = paletteItems(store.state)
    expect(rows.length).toBeGreaterThan(0)
    expect(rows[0]!.item.kind).toBe("file")
    if (rows[0]!.item.kind === "file") {
      expect(rows[0]!.item.rel).toBe("src/app.ts")
      expect(rows[0]!.item.badge.text).toBe("ts")
    }
  })

  test("switches themes and remembers the choice", () => {
    const store = new TermcodeStore()
    store.setTheme("paper")
    expect(store.state.theme.id).toBe("paper")
    expect(store.state.session.theme).toBe("paper")
  })

  test("writes pending session memory when quitting", async () => {
    const store = new TermcodeStore()
    store.onQuit = () => {}
    await store.openWorkspace(root)
    await settle(store)
    store.quit()
    expect(store.state.quitting).toBe(true)
    const file = join(configHome, "termcode", "session.json")
    expect(existsSync(file)).toBe(true)
    const session = JSON.parse(readFileSync(file, "utf8")) as SessionData
    expect(session.recentWorkspaces[0]!.path).toBe(root)
    expect(loadSession().recentWorkspaces[0]!.path).toBe(root)
  })

  test("does not quit or mark newer edits saved when a save is in flight", async () => {
    const path = join(root, "save-race.txt")
    writeFileSync(path, "initial\n")
    const store = new TermcodeStore()
    await store.openFile(path)
    const tab = store.activeTab!

    store.state.tabs = store.state.tabs.map((item) =>
      item.id === tab.id ? { ...item, text: "saved snapshot\n", dirty: true } : item,
    )
    const saving = store.saveAllAndQuit()
    store.state.tabs = store.state.tabs.map((item) =>
      item.id === tab.id ? { ...item, text: "newer edit\n", dirty: true } : item,
    )

    await saving

    expect(readFileSync(path, "utf8")).toBe("saved snapshot\n")
    expect(store.state.tabs.find((item) => item.id === tab.id)).toMatchObject({
      savedText: "saved snapshot\n",
      text: "newer edit\n",
      dirty: true,
    })
    expect(store.state.quitting).toBe(false)
  })
})
