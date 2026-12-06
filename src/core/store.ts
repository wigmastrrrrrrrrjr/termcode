// Central app state and actions (the brain of Tcode).
import type { TextareaRenderable } from "@opentui/core"
import { existsSync, mkdirSync, writeFileSync } from "fs"
import { homedir } from "os"
import { basename, dirname, isAbsolute, join, resolve } from "path"
import {
  ancestorsOf,
  buildFileIndex,
  displayPath,
  expandHome,
  findNode,
  flattenTree,
  flushSession,
  inside,
  isDirectory,
  isFile,
  loadChildren,
  loadSession,
  pathExists,
  projectName,
  readTextFile,
  relativeTo,
  rememberFile,
  rememberWorkspace,
  saveSession,
  updateTree,
  writeTextFile,
  type FlatRow,
  type SessionData,
  type TreeNode,
} from "./fs"
import { detectEol, detectIndentUnit, languageForFile, type LanguageInfo } from "./languages"
import { paletteItems } from "./palette"
import { findCommand, runCommand } from "./commands"
import { loadTheme, oppositeMode, themeForMode, type Theme } from "./theme"
import {
  cursorStringIndex,
  findMatches,
  indentRows,
  smartNewline,
  smartPair,
  toggleComment as toggleCommentText,
  type Match,
} from "./text"
import {
  bindingFor,
  DEFAULT_KEYMAP,
  displayBinding,
  KEYBINDINGS,
  mergeKeymap,
  normalizeBinding,
  type Keymap,
} from "./keymap"
import { indexLines, readWindow, totalLines, type LineIndex } from "./largefile"
import { planRun, runFile } from "./run"
import { ensureConfig, readConfig, writeConfig, type TermcodeConfig } from "./config"
import { createExampleMod, listMods, setModEnabled, type LoadedMod } from "./mods"

export type FocusArea = "editor" | "sidebar"
export type PaletteMode = "files" | "commands" | "theme"

export interface Tab {
  id: number
  path: string | null
  name: string
  rel: string
  text: string
  savedText: string
  dirty: boolean
  cursor: number
  eol: "\n" | "\r\n"
  language: LanguageInfo
  indentUnit: string
  wrap: boolean
  untitled: boolean
  /** Windowed large-file mode: only a slice of the file is loaded in memory. */
  large?: {
    startLine: number
    endLine: number
    totalLines: number
    size: number
    index: LineIndex
    windowLines: number
  } | null
}

export interface Workspace {
  root: string
  name: string
  tree: TreeNode
  files: string[]
  indexing: boolean
  expanded: Set<string>
  selected: string | null
}

export type Overlay =
  | { kind: "none" }
  | { kind: "palette"; mode: PaletteMode; query: string; index: number }
  | { kind: "goto"; query: string }
  | { kind: "open-folder"; value: string; error: string | null }
  | { kind: "save-as"; value: string; error: string | null; tabId: number; intent: "close" | "quit" | null }
  | { kind: "confirm-close"; tabId: number }
  | { kind: "confirm-quit" }
  | { kind: "confirm-update"; version: string; notes: string; core: boolean }
  | { kind: "find"; query: string; index: number; matches: Match[] }
  | { kind: "help" }
  | { kind: "shortcuts"; index: number; editing: boolean; error: string | null }
  | { kind: "run-output"; title: string; output: string; ok: boolean; code: number | null; durationMs: number }
  | { kind: "confirm-dev-updates" }
  | { kind: "mods"; index: number }

export interface Toast {
  id: number
  message: string
  tone: "info" | "ok" | "error"
}

export interface AppState {
  ready: boolean
  quitting: boolean
  workspace: Workspace | null
  tabs: Tab[]
  activeId: number | null
  focus: FocusArea
  sidebarOpen: boolean
  overlay: Overlay
  theme: Theme
  session: SessionData
  cursor: { line: number; col: number }
  toast: Toast | null
  /** A file currently being read from disk; shown as a loading placeholder. */
  loadingFile: { name: string; path: string } | null
  keymap: Keymap
  pendingUpdate: { version: string; notes: string; core: boolean; accepted?: boolean; manifest: { version: string; notes?: string; core?: string[]; files?: Array<{ path: string; sha256?: string }> } } | null
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

function resolveUserPath(value: string, base: string): string {
  const expanded = expandHome(value.trim())
  return isAbsolute(expanded) ? resolve(expanded) : resolve(base, expanded)
}

export function uniqueTabName(tabs: Pick<Tab, "name">[], draftsDir: string): string {
  let index = 1
  const names = new Set(tabs.map((tab) => tab.name))
  while (names.has(`Untitled-${index}`) || existsSync(join(draftsDir, `Untitled-${index}.txt`))) index++
  return `Untitled-${index}`
}

export class TermcodeStore {
  state: AppState
  editor: TextareaRenderable | null = null
  onQuit: (() => void) | null = null

  private listeners = new Set<() => void>()
  private saveQueues = new Map<number, Promise<void>>()
  private nextTabId = 1
  private toastId = 0
  private toastTimer: ReturnType<typeof setTimeout> | null = null
  private applying = false

  constructor() {
    const session = loadSession()
    this.state = {
      ready: false,
      quitting: false,
      workspace: null,
      tabs: [],
      activeId: null,
      focus: "sidebar",
      sidebarOpen: true,
      overlay: { kind: "none" },
      theme: loadTheme(session.theme),
      session,
      cursor: { line: 1, col: 1 },
      toast: null,
      loadingFile: null,
      keymap: mergeKeymap(session.keybindings),
      pendingUpdate: null,
    }
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getSnapshot = (): AppState => this.state

  private emit(): void {
    for (const listener of this.listeners) listener()
  }

  private set(patch: Partial<AppState>): void {
    this.state = { ...this.state, ...patch }
    this.emit()
  }

  private persistSession(): void {
    saveSession(this.state.session)
  }

  get activeTab(): Tab | null {
    return this.state.tabs.find((tab) => tab.id === this.state.activeId) ?? null
  }

  async init(initialPath?: string): Promise<void> {
    const cfg = ensureConfig()
    void this.loadEnabledMods()

    let target: string | null = initialPath ? resolve(expandHome(initialPath)) : null
    if (!target) {
      const cwd = process.cwd()
      const home = homedir()
      if (cwd !== home) target = cwd
    }

    if (target) {
      try {
        await this.openTarget(target, { initial: true })
      } catch (error) {
        this.toast(errorText(error), "error")
      }
    }

    this.set({ ready: true, focus: this.state.activeId ? "editor" : "sidebar" })

    // Dev builds can opt into developer updates. Ask once.
    const version = this.localVersionString()
    if (version.includes("-dev") && !cfg.developerUpdatesPrompted) {
      writeConfig({ developerUpdatesPrompted: true })
      this.setOverlay({ kind: "confirm-dev-updates" })
      return
    }

    // Non-blocking update check (reads remote manifest from Tcode server).
    void this.checkForUpdates()
  }

  private localVersionString(): string {
    try {
      const { readFileSync } = require("fs") as typeof import("fs")
      const { resolve } = require("path") as typeof import("path")
      // store.ts lives in src/core
      return String(readFileSync(resolve(import.meta.dir, "../../VERSION"), "utf8")).trim()
    } catch {
      return "0.0.0"
    }
  }

  private async loadEnabledMods(): Promise<void> {
    try {
      const mods = listMods().filter((m) => m.enabled && m.entry)
      for (const mod of mods) {
        const entry = resolve(mod.dir, mod.entry!)
        if (!(await isFile(entry))) continue
        try {
          const modApi = {
            version: this.localVersionString(),
            toast: (msg: string) => this.toast(`[${mod.name}] ${msg}`, "info"),
            configDir: join(homedir(), ".termcode"),
            workspaceRoot: () => this.state.workspace?.root ?? null,
          }
          const loaded = await import(entry)
          if (typeof loaded.activate === "function") await loaded.activate(modApi)
        } catch (err) {
          this.toast(`Mod '${mod.name}' failed: ${errorText(err)}`, "error")
        }
      }
    } catch {
      // mods are optional
    }
  }

  // -------------------------------------------------------------------------
  // Notifications
  // -------------------------------------------------------------------------

  toast(message: string, tone: Toast["tone"] = "info"): void {
    const id = ++this.toastId
    this.set({ toast: { id, message, tone } })
    if (this.toastTimer) clearTimeout(this.toastTimer)
    this.toastTimer = setTimeout(() => {
      if (this.state.toast?.id === id) this.set({ toast: null })
    }, tone === "error" ? 8000 : 3500)
    this.toastTimer.unref?.()
  }

  // -------------------------------------------------------------------------
  // Workspace
  // -------------------------------------------------------------------------

  async openTarget(path: string, options: { initial?: boolean } = {}): Promise<boolean> {
    const target = resolve(expandHome(path))
    if (await isDirectory(target)) return this.openWorkspace(target)
    if (await isFile(target)) {
      await this.openWorkspace(dirname(target))
      await this.openFile(target)
      return true
    }
    throw new Error(`Folder not found: ${displayPath(target)}`)
  }

  async openWorkspace(path: string): Promise<boolean> {
    const root = resolve(expandHome(path))
    if (!(await isDirectory(root))) {
      this.toast(`Not a folder: ${displayPath(root)}`, "error")
      return false
    }

    const children = await loadChildren(root, root)
    const tree: TreeNode = {
      name: projectName(root),
      path: root,
      rel: ".",
      dir: true,
      children,
      loaded: true,
    }
    const workspace: Workspace = {
      root,
      name: projectName(root),
      tree,
      files: [],
      indexing: true,
      expanded: new Set([root]),
      selected: null,
    }

    const session = rememberWorkspace(this.state.session, root)
    this.set({
      workspace,
      session,
      sidebarOpen: true,
      overlay: { kind: "none" },
      focus: this.state.tabs.length > 0 ? "editor" : "sidebar",
    })
    this.persistSession()
    void this.indexWorkspace(root)
    return true
  }

  private async indexWorkspace(root: string): Promise<void> {
    const files = await buildFileIndex(root)
    const workspace = this.state.workspace
    if (!workspace || workspace.root !== root) return
    this.set({ workspace: { ...workspace, files, indexing: false } })
  }

  async refreshWorkspace(): Promise<void> {
    const workspace = this.state.workspace
    if (!workspace) return
    const root = workspace.root
    const files = await buildFileIndex(root)
    const children = await loadChildren(root, root)
    const current = this.state.workspace
    if (!current || current.root !== root) return
    this.set({
      workspace: { ...current, files, tree: { ...current.tree, children, loaded: true } },
    })
    this.toast("Explorer refreshed", "info")
  }

  private async revealInTree(path: string): Promise<void> {
    const workspace = this.state.workspace
    if (!workspace || !inside(workspace.root, path)) return
    const dir = dirname(path)
    const rel = relativeTo(workspace.root, dir)
    if (rel !== ".") {
      const segments = rel.split("/")
      let tree = workspace.tree
      const expanded = new Set(workspace.expanded)
      let current = workspace.root
      for (const segment of segments) {
        current = join(current, segment)
        let node = findNode(tree, current)
        if (!node) break
        expanded.add(current)
        if (node.dir && !node.loaded) {
          const children = await loadChildren(workspace.root, current)
          const loaded: TreeNode = { ...node, children, loaded: true }
          node = loaded
          tree = updateTree(tree, current, () => loaded)
        }
      }
      const latest = this.state.workspace
      if (!latest || latest.root !== workspace.root) return
      this.set({ workspace: { ...latest, tree, expanded, selected: path } })
    } else {
      this.set({ workspace: { ...workspace, selected: path } })
    }
  }

  async toggleDir(path: string): Promise<void> {
    const workspace = this.state.workspace
    if (!workspace) return
    let node = findNode(workspace.tree, path)
    if (!node || !node.dir) return

    let tree = workspace.tree
    if (!node.loaded) {
      const children = await loadChildren(workspace.root, path)
      const loaded: TreeNode = { ...node, children, loaded: true }
      node = loaded
      tree = updateTree(tree, path, () => loaded)
    }

    const latest = this.state.workspace
    if (!latest) return
    const expanded = new Set(latest.expanded)
    if (expanded.has(path)) expanded.delete(path)
    else expanded.add(path)
    this.set({
      workspace: { ...latest, tree: latest === workspace ? tree : latest.tree, expanded, selected: path },
      focus: "sidebar",
    })
  }

  selectTree(path: string): void {
    const workspace = this.state.workspace
    if (!workspace) return
    this.set({ workspace: { ...workspace, selected: path }, focus: "sidebar" })
  }

  sidebarRows(): FlatRow[] {
    const workspace = this.state.workspace
    if (!workspace) return []
    return flattenTree(workspace.tree.children, workspace.expanded)
  }

  moveSidebar(delta: number): void {
    const workspace = this.state.workspace
    if (!workspace) return
    const rows = this.sidebarRows()
    if (rows.length === 0) return
    const selected = workspace.selected ?? this.activeTab?.path ?? null
    let index = rows.findIndex((row) => row.node.path === selected)
    if (index === -1) index = delta > 0 ? -1 : 0
    const next = Math.max(0, Math.min(rows.length - 1, index + delta))
    this.set({ workspace: { ...workspace, selected: rows[next]!.node.path }, focus: "sidebar" })
  }

  sidebarRight(): void {
    const workspace = this.state.workspace
    if (!workspace) return
    const node = workspace.selected ? findNode(workspace.tree, workspace.selected) : null
    if (!node) {
      this.moveSidebar(1)
      return
    }
    if (node.dir) {
      if (!workspace.expanded.has(node.path)) {
        void this.toggleDir(node.path)
      } else {
        const rows = this.sidebarRows()
        const index = rows.findIndex((row) => row.node.path === node.path)
        const child = rows[index + 1]
        if (child && child.depth > (rows[index]?.depth ?? 0)) {
          this.set({ workspace: { ...workspace, selected: child.node.path } })
        }
      }
    }
  }

  sidebarLeft(): void {
    const workspace = this.state.workspace
    if (!workspace) return
    const node = workspace.selected ? findNode(workspace.tree, workspace.selected) : null
    if (!node) return
    if (node.dir && workspace.expanded.has(node.path)) {
      void this.toggleDir(node.path)
      return
    }
    if (node.path === workspace.root) return
    const parent = dirname(node.path)
    if (inside(workspace.root, parent)) {
      this.set({ workspace: { ...workspace, selected: parent } })
    }
  }

  sidebarEnter(): void {
    const workspace = this.state.workspace
    if (!workspace?.selected) return
    const node = findNode(workspace.tree, workspace.selected)
    if (!node) return
    if (node.dir) void this.toggleDir(node.path)
    else void this.openFile(node.path)
  }

  focusExplorer(): void {
    if (!this.state.workspace) {
      this.toast("Open a folder to browse files.", "info")
      return
    }
    this.set({ sidebarOpen: true, focus: "sidebar" })
    this.editor?.blur()
  }

  toggleSidebar(): void {
    const open = !this.state.sidebarOpen
    this.set({ sidebarOpen: open, focus: open ? "sidebar" : "editor" })
    if (open) this.editor?.blur()
    else this.focusEditorSoon()
  }

  focusEditor(): void {
    this.set({ focus: "editor" })
    this.editor?.focus()
  }

  focusEditorSoon(): void {
    if (this.state.focus !== "editor") return
    queueMicrotask(() => {
      if (this.state.focus === "editor" && this.state.overlay.kind === "none") this.editor?.focus()
    })
  }

  // -------------------------------------------------------------------------
  // Tabs and files
  // -------------------------------------------------------------------------

  attachEditor(editor: TextareaRenderable): void {
    this.editor = editor
    this.loadActiveTab()
  }

  detachEditor(editor: TextareaRenderable): void {
    if (this.editor === editor) this.editor = null
  }

  private loadActiveTab(): void {
    const editor = this.editor
    const tab = this.activeTab
    if (!editor) return
    this.applying = true
    try {
      editor.setText(tab?.text ?? "")
      if (tab) {
        editor.editBuffer.setTabWidth(tab.indentUnit === "\t" ? 4 : Math.max(2, tab.indentUnit.length))
        editor.editBuffer.setCursorByOffset(tab.cursor)
        editor.wrapMode = tab.wrap ? "word" : "none"
      }
    } finally {
      this.applying = false
    }
    if (tab) {
      const logical = editor.logicalCursor
      this.set({ cursor: { line: logical.row + 1, col: logical.col + 1 } })
    }
  }

  async openFile(path: string, options: { reveal?: boolean } = {}): Promise<void> {
    const target = resolve(expandHome(path))
    const existing = this.state.tabs.find((tab) => tab.path === target)
    if (existing) {
      this.set({ overlay: { kind: "none" }, loadingFile: null })
      this.activateTab(existing.id)
      return
    }

    if (!(await isFile(target))) {
      this.toast(`File not found: ${displayPath(target)}`, "error")
      return
    }

    if (!this.state.workspace) {
      await this.openWorkspace(dirname(target))
    }

    // Show a loading placeholder in the editor area while the file is read.
    const name = basename(target)
    const started = Date.now()
    this.set({
      loadingFile: { name, path: target },
      overlay: { kind: "none" },
      focus: "editor",
    })
    // Let the UI paint the loading state before the read/parse work.
    await new Promise<void>((resolveDelay) => setTimeout(resolveDelay, 0))

    let statSize = 0
    try {
      statSize = (await Bun.file(target).size)
    } catch {}

    // Large files: windowed mode (load only a slice of lines, not the whole file).
    const LARGE_FILE_BYTES = 2 * 1024 * 1024
    if (statSize > LARGE_FILE_BYTES) {
      try {
        const idx = await indexLines(target)
        const windowLines = 800
        const win = await readWindow(target, idx, 0, windowLines)
        const elapsed = Date.now() - started
        const minVisible = 450
        if (elapsed < minVisible) await new Promise<void>((r) => setTimeout(r, minVisible - elapsed))

        const workspace = this.state.workspace
        const language = languageForFile(target)
        const tab: Tab = {
          id: this.nextTabId++,
          path: target,
          name,
          rel: workspace && inside(workspace.root, target) ? relativeTo(workspace.root, target) : displayPath(target),
          text: win.text,
          savedText: win.text,
          dirty: false,
          cursor: 0,
          eol: "\n",
          language,
          indentUnit: "  ",
          wrap: false,
          untitled: false,
          large: { startLine: win.startLine, endLine: win.endLine, totalLines: totalLines(idx), size: statSize, index: idx, windowLines },
        }
        const session = rememberFile(this.state.session, target)
        const loading = this.state.loadingFile
        if (loading && loading.path !== target) return
        this.set({
          tabs: [...this.state.tabs, tab],
          activeId: tab.id,
          overlay: { kind: "none" },
          focus: "editor",
          session,
          cursor: { line: 1, col: 1 },
          loadingFile: null,
        })
        this.persistSession()
        this.loadActiveTab()
        this.focusEditorSoon()
        this.toast(`Large file: showing lines 1-${win.endLine} of ${tab.large!.totalLines.toLocaleString()} (windowed mode)`, "info")
        if (options.reveal !== false) await this.revealInTree(target)
        return
      } catch (error) {
        this.set({ loadingFile: null })
        this.toast(`Could not open large file: ${errorText(error)}`, "error")
        return
      }
    }

    let result
    try {
      result = await readTextFile(target)
    } catch (error) {
      this.set({ loadingFile: null })
      this.toast(`Could not open file: ${errorText(error)}`, "error")
      return
    }

    const elapsed = Date.now() - started
    const minVisible = 450
    if (elapsed < minVisible) {
      await new Promise<void>((resolveDelay) => setTimeout(resolveDelay, minVisible - elapsed))
    }
    if (result.binary) {
      this.set({ loadingFile: null })
      this.toast("That looks like a binary file - Tcode edits text.", "error")
      return
    }
    if (result.tooLarge) {
      this.set({ loadingFile: null })
      this.toast("That file is too large to open (limit 8 MB).", "error")
      return
    }

    const workspace = this.state.workspace
    const language = languageForFile(target)
    const tab: Tab = {
      id: this.nextTabId++,
      path: target,
      name: basename(target),
      rel: workspace && inside(workspace.root, target) ? relativeTo(workspace.root, target) : displayPath(target),
      text: result.text,
      savedText: result.text,
      dirty: false,
      cursor: 0,
      eol: result.eol,
      language,
      indentUnit: detectIndentUnit(result.text),
      wrap: false,
      untitled: false,
    }

    const session = rememberFile(this.state.session, target)
    const loading = this.state.loadingFile
    if (loading && loading.path !== target) return

    this.set({
      tabs: [...this.state.tabs, tab],
      activeId: tab.id,
      overlay: { kind: "none" },
      focus: "editor",
      session,
      cursor: { line: 1, col: 1 },
      loadingFile: null,
    })
    this.persistSession()
    this.loadActiveTab()
    this.focusEditorSoon()
    if (options.reveal !== false) await this.revealInTree(target)
  }

  newTab(): void {
    const drafts = join(homedir(), ".termcode", "drafts")
    try { mkdirSync(drafts, { recursive: true }) } catch {}
    const name = uniqueTabName(this.state.tabs, drafts)
    const draftPath = join(drafts, `${name}.txt`)
    const tab: Tab = {
      id: this.nextTabId++,
      path: draftPath,
      name,
      rel: "",
      text: "",
      savedText: "",
      dirty: false,
      cursor: 0,
      eol: "\n",
      language: { id: null, label: "Plain Text", comment: null },
      indentUnit: "  ",
      wrap: false,
      untitled: true,
    }
    try { writeFileSync(draftPath, "", "utf8") } catch {}
    this.set({
      tabs: [...this.state.tabs, tab],
      activeId: tab.id,
      overlay: { kind: "none" },
      focus: "editor",
      cursor: { line: 1, col: 1 },
    })
    this.loadActiveTab()
    this.focusEditorSoon()
  }

  activateTab(id: number): void {
    if (this.state.activeId === id) {
      this.focusEditor()
      return
    }
    this.syncActive()
    this.set({ activeId: id, overlay: { kind: "none" }, focus: "editor" })
    this.loadActiveTab()
    this.focusEditorSoon()
  }

  closeActiveTab(): void {
    if (this.state.activeId !== null) this.closeTab(this.state.activeId)
  }

  closeTab(id: number): void {
    const tab = this.state.tabs.find((item) => item.id === id)
    if (!tab) return
    if (tab.dirty) {
      this.setOverlay({ kind: "confirm-close", tabId: id })
      return
    }
    this.removeTab(id)
  }

  private removeTab(id: number): void {
    const tabs = this.state.tabs
    const index = tabs.findIndex((tab) => tab.id === id)
    if (index === -1) return
    const remaining = tabs.filter((tab) => tab.id !== id)
    let activeId = this.state.activeId
    if (activeId === id) {
      const next = remaining[Math.min(index, remaining.length - 1)]
      activeId = next?.id ?? null
    }
    this.set({
      tabs: remaining,
      activeId,
      overlay: { kind: "none" },
      focus: activeId === null ? "sidebar" : this.state.focus,
    })
    if (activeId !== null) {
      this.loadActiveTab()
      this.focusEditorSoon()
    } else {
      this.editor?.blur()
    }
  }

  syncActive(): void {
    const tab = this.activeTab
    const editor = this.editor
    if (!tab || !editor) return
    const text = editor.plainText
    const cursor = editor.cursorOffset
    if (text === tab.text && cursor === tab.cursor) return
    const logical = editor.logicalCursor
    this.set({
      tabs: this.state.tabs.map((item) =>
        item.id === tab.id ? { ...item, text, dirty: text !== item.savedText, cursor } : item,
      ),
      cursor: { line: logical.row + 1, col: logical.col + 1 },
    })
  }

  private autoSaveTimer: ReturnType<typeof setTimeout> | null = null

  private async writeTabFile(tabId: number, path: string, text: string, eol: "\n" | "\r\n"): Promise<void> {
    const previousSave = this.saveQueues.get(tabId) ?? Promise.resolve()
    const save = previousSave.catch(() => {}).then(() => writeTextFile(path, text, eol))
    this.saveQueues.set(tabId, save)
    try {
      await save
    } finally {
      if (this.saveQueues.get(tabId) === save) this.saveQueues.delete(tabId)
    }
  }

  private scheduleAutoSave(tabId: number): void {
    const cfg = readConfig()
    if (cfg.autoSave === false) return
    if (this.autoSaveTimer) clearTimeout(this.autoSaveTimer)
    this.autoSaveTimer = setTimeout(() => {
      this.autoSaveTimer = null
      const current = this.state.tabs.find((item) => item.id === tabId)
      if (!current || !current.path || !current.dirty || current.large) return
      // Untitled tabs autosave to their draft path; normal tabs autosave in place.
      void this.writeTab({ ...current }, { silent: true })
    }, 500)
  }

  onEditorContent(): void {
    if (this.applying) return
    const tab = this.activeTab
    const editor = this.editor
    if (!tab || !editor) return
    const text = editor.plainText
    const logical = editor.logicalCursor
    this.set({
      tabs: this.state.tabs.map((item) =>
        item.id === tab.id
          ? { ...item, text, dirty: text !== item.savedText, cursor: editor.cursorOffset }
          : item,
      ),
      cursor: { line: logical.row + 1, col: logical.col + 1 },
    })
    this.scheduleAutoSave(tab.id)
  }

  onEditorCursor(): void {
    if (this.applying) return
    const tab = this.activeTab
    const editor = this.editor
    if (!tab || !editor) return
    const logical = editor.logicalCursor
    const offset = editor.cursorOffset
    if (
      this.state.cursor.line === logical.row + 1 &&
      this.state.cursor.col === logical.col + 1 &&
      tab.cursor === offset
    ) {
      return
    }
    this.set({
      tabs: this.state.tabs.map((item) => (item.id === tab.id ? { ...item, cursor: offset } : item)),
      cursor: { line: logical.row + 1, col: logical.col + 1 },
    })

    // Windowed large-file mode: reload when cursor nears window edge.
    this.maybeShiftLargeWindow(tab, logical.row)
  }

  private maybeShiftLargeWindow(tab: Tab, lineInWindow: number): void {
    if (!tab.large || !tab.path) return
    const margin = 200
    const total = tab.large.totalLines
    const windowSize = tab.large.endLine - tab.large.startLine
    if (lineInWindow < margin && tab.large.startLine > 0) {
      const newStart = Math.max(0, tab.large.startLine - Math.floor(tab.large.windowLines / 2))
      if (newStart !== tab.large.startLine) void this.loadLargeWindow(tab.id, newStart, lineInWindow + (tab.large.startLine - newStart))
    } else if (lineInWindow > windowSize - margin && tab.large.endLine < total) {
      const newStart = Math.min(Math.max(0, total - tab.large.windowLines), tab.large.startLine + Math.floor(tab.large.windowLines / 2))
      if (newStart !== tab.large.startLine) void this.loadLargeWindow(tab.id, newStart, lineInWindow - (newStart - tab.large.startLine))
    }
  }

  async runActiveFile(): Promise<void> {
    this.syncActive()
    const tab = this.activeTab
    if (!tab) {
      this.toast("No file to run.", "error")
      return
    }
    if (tab.large) {
      this.toast("Can't run a large windowed file.", "error")
      return
    }
    if (!tab.path) {
      this.toast("Save the file first so it can be run.", "info")
      this.saveAsDialog()
      return
    }
    if (tab.dirty) {
      const saved = await this.writeTab({ ...tab }, { silent: true })
      if (!saved) return
      if (this.state.tabs.some((item) => item.id === tab.id && item.dirty)) {
        this.toast("File changed while saving. Save it again before running.", "error")
        return
      }
    }

    const planned = planRun(tab.path, tab.language.id)
    if (!planned.plan) {
      this.toast(`Can't run: ${planned.missing ?? "no runner found"}.`, "error")
      return
    }
    if (!Bun.which(planned.plan.command[0]!)) {
      this.toast(`'${planned.plan.command[0]}' is not installed.`, "error")
      return
    }

    this.toast(`Running ${planned.plan.label}…`, "info")
    try {
      const result = await runFile(planned.plan)
      const output = [result.stdout, result.stderr].filter(Boolean).join(result.stdout && result.stderr ? "\n" : "")
      this.setOverlay({
        kind: "run-output",
        title: `Run: ${tab.name} (${planned.plan.label})`,
        output: output || "(no output)",
        ok: result.ok,
        code: result.code,
        durationMs: result.durationMs,
      })
    } catch (error) {
      this.toast(`Run failed: ${errorText(error)}`, "error")
    }
  }

  async saveActive(): Promise<void> {
    if (!this.activeTab) return
    this.syncActive()
    const tab = this.activeTab
    if (!tab) return
    if (tab.large) {
      this.toast("Large-file mode is windowed/read-only for now (saving would overwrite only the loaded window).", "error")
      return
    }
    if (!tab.path) {
      this.saveAsDialog()
      return
    }
    await this.writeTab(tab)
  }

  private async writeTab(tab: Tab, opts: { silent?: boolean } = {}): Promise<boolean> {
    if (!tab.path) return false
    if (tab.large) {
      this.toast("Large-file mode is windowed/read-only for now.", "error")
      return false
    }
    const path = tab.path
    try {
      await this.writeTabFile(tab.id, path, tab.text, tab.eol)
      // Draft autosaves keep the tab untitled; real files are remembered in session.
      const session = tab.untitled ? this.state.session : rememberFile(this.state.session, path)
      this.set({
        tabs: this.state.tabs.map((item) =>
          item.id === tab.id
            ? { ...item, savedText: tab.text, dirty: item.text !== tab.text }
            : item,
        ),
        session,
      })
      this.persistSession()
      if (!opts.silent) this.toast(`Saved ${tab.rel || tab.name}`, "ok")
      return true
    } catch (error) {
      this.toast(`Could not save: ${errorText(error)}`, "error")
      return false
    }
  }

  saveAsDialog(intent: "close" | "quit" | null = null, tabId = this.state.activeId): void {
    if (tabId === null) return
    this.syncActive()
    const tab = this.state.tabs.find((item) => item.id === tabId)
    if (!tab) return
    const base = this.state.workspace?.root ?? process.cwd()
    const fallback = tab.name.startsWith("Untitled") ? `${tab.name.toLowerCase()}.txt` : tab.name
    const value = tab.untitled ? join(base, fallback) : (tab.path ?? join(base, fallback))
    this.setOverlay({ kind: "save-as", value, error: null, tabId, intent })
  }

  private async acceptSaveAs(value: string, tabId: number, intent: "close" | "quit" | null): Promise<void> {
    const tab = this.state.tabs.find((item) => item.id === tabId)
    if (!tab) return
    const base = this.state.workspace?.root ?? process.cwd()
    const target = resolveUserPath(value, base)
    if (!value.trim()) {
      this.setOverlay({ kind: "save-as", value, error: "Type a file name.", tabId, intent })
      return
    }
    if (tab.path !== target && (await pathExists(target))) {
      this.setOverlay({
        kind: "save-as",
        value,
        error: "That file already exists. Pick another name.",
        tabId,
        intent,
      })
      return
    }

    const text = tab.text
    try {
      await this.writeTabFile(tabId, target, text, tab.eol)
    } catch (error) {
      this.setOverlay({ kind: "save-as", value, error: errorText(error), tabId, intent })
      return
    }

    const workspace = this.state.workspace
    const language = languageForFile(target)
    const rel = workspace && inside(workspace.root, target) ? relativeTo(workspace.root, target) : displayPath(target)
    // If this was an untitled draft, remove the draft file after promoting it.
    if (tab.untitled && tab.path && tab.path !== target) {
      try { const { rmSync } = require("fs") as typeof import("fs"); rmSync(tab.path, { force: true }) } catch {}
    }

    const session = rememberFile(this.state.session, target)
    let files = workspace?.files ?? []
    if (workspace && inside(workspace.root, target)) {
      const entry = relativeTo(workspace.root, target)
      if (!files.includes(entry)) files = [...files, entry].sort()
    }

    this.set({
      tabs: this.state.tabs.map((item) =>
        item.id === tabId
          ? {
              ...item,
              path: target,
              name: basename(target),
              rel,
              language,
              savedText: text,
              dirty: item.text !== text,
              untitled: false,
            }
          : item,
      ),
      session,
      overlay: { kind: "none" },
      workspace: workspace ? { ...workspace, files } : workspace,
    })
    this.persistSession()
    this.toast(`Saved ${rel}`, "ok")
    if (workspace) await this.refreshDirectory(dirname(target))
    if (intent === "close") {
      const savedTab = this.state.tabs.find((item) => item.id === tabId)
      if (savedTab && !savedTab.dirty) this.removeTab(tabId)
      else this.toast("File changed while saving. Save it again before closing.", "error")
    } else if (intent === "quit") {
      await this.saveAllAndQuit()
    } else {
      this.focusEditorSoon()
    }
  }

  private async refreshDirectory(path: string): Promise<void> {
    const workspace = this.state.workspace
    if (!workspace) return
    const node = findNode(workspace.tree, path)
    if (!node || !node.dir) return
    const fresh = await loadChildren(workspace.root, path)
    const old = new Map((node.children ?? []).map((child) => [child.path, child]))
    const merged = fresh.map((child) => old.get(child.path) ?? child)
    const latest = this.state.workspace
    if (!latest) return
    const tree = updateTree(latest.tree, path, (item) => ({ ...item, children: merged, loaded: true }))
    this.set({ workspace: { ...latest, tree } })
  }

  async reloadActive(): Promise<void> {
    const tab = this.activeTab
    if (!tab?.path) return
    if (tab.dirty) {
      this.toast("Reload skipped  -  this file has unsaved changes.", "info")
      return
    }
    try {
      const result = await readTextFile(tab.path)
      if (result.binary || result.tooLarge) {
        this.toast("Could not reload this file.", "error")
        return
      }
      this.set({
        tabs: this.state.tabs.map((item) =>
          item.id === tab.id
            ? { ...item, text: result.text, savedText: result.text, dirty: false, eol: result.eol }
            : item,
        ),
      })
      if (this.state.activeId === tab.id) this.loadActiveTab()
      this.toast("Reloaded from disk", "ok")
    } catch (error) {
      this.toast(`Could not reload: ${errorText(error)}`, "error")
    }
  }

  // -------------------------------------------------------------------------
  // Editing helpers
  // -------------------------------------------------------------------------

  indent(): void {
    const tab = this.activeTab
    const editor = this.editor
    if (!tab || !editor) return
    indentRows(editor, tab.indentUnit, false)
  }

  outdent(): void {
    const tab = this.activeTab
    const editor = this.editor
    if (!tab || !editor) return
    indentRows(editor, tab.indentUnit, true)
  }

  smartNewline(): void {
    const tab = this.activeTab
    const editor = this.editor
    if (!tab || !editor) return
    smartNewline(editor, tab.indentUnit, tab.language.id)
  }

  insertPair(char: string): void {
    const editor = this.editor
    if (!editor) return
    smartPair(editor, char)
  }

  toggleComment(): void {
    const tab = this.activeTab
    const editor = this.editor
    if (!tab || !editor) return
    if (!tab.language.comment) {
      this.toast(`${tab.language.label} uses no line comments.`, "info")
      return
    }
    const ok = toggleCommentText(editor, tab.language)
    if (!ok) this.toast("Could not toggle comments", "error")
  }

  toggleWrap(): void {
    const tab = this.activeTab
    if (!tab) return
    const wrap = !tab.wrap
    this.set({
      tabs: this.state.tabs.map((item) => (item.id === tab.id ? { ...item, wrap } : item)),
    })
    if (this.editor && this.state.activeId === tab.id) this.editor.wrapMode = wrap ? "word" : "none"
    this.toast(wrap ? "Word wrap on" : "Word wrap off", "info")
  }

  setCursorLine(row: number): void {
    const tab = this.activeTab
    const editor = this.editor
    if (!editor || !tab) return
    if (tab.large && tab.path) {
      const target = Math.max(0, Math.min(tab.large.totalLines - 1, row))
      const startLine = Math.max(0, target - Math.floor(tab.large.windowLines / 2))
      void this.loadLargeWindow(tab.id, startLine, target - startLine)
      return
    }
    const line = Math.max(0, Math.min(editor.editBuffer.getLineCount() - 1, row))
    editor.setCursor(line, 0)
    editor.focus()
  }

  private async loadLargeWindow(tabId: number, startLine: number, cursorLineInWindow = 0): Promise<void> {
    const tab = this.state.tabs.find((t) => t.id === tabId)
    if (!tab?.large || !tab.path) return
    const win = await readWindow(tab.path, tab.large.index, startLine, tab.large.windowLines)
    const next = this.state.tabs.map((item) =>
      item.id === tabId
        ? { ...item, text: win.text, savedText: item.dirty ? item.savedText : win.text, dirty: item.dirty, large: { ...item.large!, startLine: win.startLine, endLine: win.endLine } }
        : item,
    )
    this.set({ tabs: next })
    this.loadActiveTab()
    const editor = this.editor
    if (editor) {
      const line = Math.max(0, Math.min(editor.editBuffer.getLineCount() - 1, cursorLineInWindow))
      editor.setCursor(line, 0)
      editor.focus()
    }
  }

  // -------------------------------------------------------------------------
  // Find and go-to-line
  // -------------------------------------------------------------------------

  openFind(): void {
    const tab = this.activeTab
    const editor = this.editor
    if (!tab || !editor) return
    let query = ""
    if (editor.hasSelection()) {
      const selected = editor.getSelectedText()
      if (selected && !selected.includes("\n") && selected.length <= 80) query = selected
    }
    const matches = query ? findMatches(tab.text, query) : []
    const index = 0
    this.setOverlay({ kind: "find", query, index, matches })
    if (matches.length > 0) this.jumpToMatch(matches[index]!)
  }

  private updateFind(query: string): void {
    const tab = this.activeTab
    const editor = this.editor
    if (!tab || !editor) return
    const matches = findMatches(tab.text, query)
    let index = 0
    if (matches.length > 0) {
      const cursor = cursorStringIndex(editor)
      const found = matches.findIndex((match) => match.start >= cursor)
      index = found === -1 ? 0 : found
    }
    this.setOverlay({ kind: "find", query, index, matches })
    if (matches.length > 0) this.jumpToMatch(matches[index]!)
  }

  findNext(direction: 1 | -1): void {
    const overlay = this.state.overlay
    if (overlay.kind !== "find" || overlay.matches.length === 0) return
    const index = (overlay.index + direction + overlay.matches.length) % overlay.matches.length
    this.setOverlay({ ...overlay, index })
    this.jumpToMatch(overlay.matches[index]!)
  }

  private jumpToMatch(match: Match): void {
    const editor = this.editor
    if (!editor) return
    const cell = editor.editBuffer.stringIndexToCellOffset(match.start)
    editor.editBuffer.setCursorByOffset(cell)
  }

  openGoto(): void {
    if (!this.activeTab) return
    this.setOverlay({ kind: "goto", query: "" })
  }

  private acceptGoto(): void {
    const overlay = this.state.overlay
    if (overlay.kind !== "goto") return
    const line = Number.parseInt(overlay.query.trim(), 10)
    this.setOverlay({ kind: "none" })
    if (!Number.isFinite(line)) return
    this.setCursorLine(line - 1)
  }

  // -------------------------------------------------------------------------
  // Overlays
  // -------------------------------------------------------------------------

  setOverlay(overlay: Overlay): void {
    this.set({ overlay })
    if (overlay.kind === "none") {
      if (this.state.focus === "editor" && this.state.activeId !== null) this.focusEditorSoon()
    } else {
      this.editor?.blur()
    }
  }

  closeOverlay(): void {
    this.setOverlay({ kind: "none" })
  }

  openHelp(): void {
    this.setOverlay({ kind: "help" })
  }

  openShortcuts(index = 0): void {
    this.setOverlay({ kind: "shortcuts", index, editing: false, error: null })
  }

  moveShortcuts(delta: number): void {
    const overlay = this.state.overlay
    if (overlay.kind !== "shortcuts") return
    const max = KEYBINDINGS.length
    const index = (overlay.index + delta + max) % max
    this.setOverlay({ ...overlay, index, error: null })
  }

  beginShortcutEdit(): void {
    const overlay = this.state.overlay
    if (overlay.kind !== "shortcuts") return
    this.setOverlay({ ...overlay, editing: true, error: null })
  }

  cancelShortcutEdit(): void {
    const overlay = this.state.overlay
    if (overlay.kind !== "shortcuts") return
    this.setOverlay({ ...overlay, editing: false, error: null })
  }

  resetShortcut(): void {
    const overlay = this.state.overlay
    if (overlay.kind !== "shortcuts") return
    const def = KEYBINDINGS[overlay.index]
    if (!def) return
    const keybindings = { ...(this.state.session.keybindings ?? {}) }
    delete keybindings[def.id]
    const session = { ...this.state.session, keybindings }
    this.set({ session, keymap: mergeKeymap(keybindings) })
    this.persistSession()
    this.setOverlay({ ...overlay, editing: false, error: null })
    this.toast(`Reset ${def.label} to ${displayBinding(def.defaultKey)}`, "info")
  }

  setShortcut(binding: string): void {
    const overlay = this.state.overlay
    if (overlay.kind !== "shortcuts") return
    const def = KEYBINDINGS[overlay.index]
    if (!def) return
    const normalized = normalizeBinding(binding)
    if (!normalized) return

    // Prevent conflicts: same key used by another action.
    const conflict = KEYBINDINGS.find((item) => {
      if (item.id === def.id) return false
      return bindingFor(this.state.keymap, item.id) === normalized
    })
    if (conflict) {
      this.setOverlay({
        ...overlay,
        editing: true,
        error: `${displayBinding(normalized)} is already used by “${conflict.label}”.`,
      })
      return
    }

    const keybindings = { ...(this.state.session.keybindings ?? {}), [def.id]: normalized }
    const session = { ...this.state.session, keybindings }
    this.set({ session, keymap: mergeKeymap(keybindings) })
    this.persistSession()
    this.setOverlay({ ...overlay, editing: false, error: null })
    this.toast(`${def.label}: ${displayBinding(normalized)}`, "ok")
  }

  openFolderDialog(): void {
    this.setOverlay({
      kind: "open-folder",
      value: this.state.workspace?.root ?? process.cwd(),
      error: null,
    })
  }

  openPalette(mode: PaletteMode): void {
    if (mode === "files" && !this.state.workspace) {
      this.toast("Open a folder first  -  then Ctrl+P searches it.", "info")
      this.openFolderDialog()
      return
    }
    this.setOverlay({ kind: "palette", mode, query: "", index: 0 })
  }

  overlayMove(delta: number): void {
    const overlay = this.state.overlay
    if (overlay.kind !== "palette") return
    const rows = paletteItems(this.state)
    if (rows.length === 0) return
    const index = (overlay.index + delta + rows.length) % rows.length
    this.setOverlay({ ...overlay, index })
  }

  overlayChoose(index: number): void {
    const overlay = this.state.overlay
    if (overlay.kind !== "palette") return
    this.setOverlay({ ...overlay, index })
    this.overlayAccept()
  }

  overlayAccept(): void {
    const overlay = this.state.overlay
    if (overlay.kind === "palette") {
      const row = paletteItems(this.state)[overlay.index]
      if (!row) return
      this.setOverlay({ kind: "none" })
      if (row.item.kind === "file") {
        void this.openFile(row.item.path)
      } else if (row.item.kind === "theme") {
        this.setTheme(row.item.id)
      } else {
        void runCommand(this, row.item.command.id)
      }
      return
    }
    if (overlay.kind === "goto") {
      this.acceptGoto()
      return
    }
    if (overlay.kind === "open-folder") {
      this.acceptOpenFolder(overlay.value)
      return
    }
    if (overlay.kind === "save-as") {
      void this.acceptSaveAs(overlay.value, overlay.tabId, overlay.intent)
      return
    }
    if (overlay.kind === "confirm-close") {
      this.confirmCloseSave()
      return
    }
    if (overlay.kind === "confirm-quit") {
      void this.saveAllAndQuit()
      return
    }
  }

  updateOverlayInput(value: string): void {
    const overlay = this.state.overlay
    if (overlay.kind === "palette") {
      this.setOverlay({ ...overlay, query: value, index: 0 })
    } else if (overlay.kind === "goto") {
      this.setOverlay({ ...overlay, query: value })
    } else if (overlay.kind === "open-folder") {
      this.setOverlay({ ...overlay, value, error: null })
    } else if (overlay.kind === "save-as") {
      this.setOverlay({ ...overlay, value, error: null })
    } else if (overlay.kind === "find") {
      this.updateFind(value)
    }
  }

  private async acceptOpenFolder(value: string): Promise<void> {
    const target = value.trim()
      ? resolveUserPath(value, this.state.workspace?.root ?? process.cwd())
      : process.cwd()
    try {
      await this.openTarget(target)
      if (this.state.overlay.kind === "open-folder") this.setOverlay({ kind: "none" })
      this.focusEditorSoon()
    } catch (error) {
      this.setOverlay({ kind: "open-folder", value, error: errorText(error) })
    }
  }

  confirmCloseSave(): void {
    const overlay = this.state.overlay
    if (overlay.kind !== "confirm-close") return
    const tab = this.state.tabs.find((item) => item.id === overlay.tabId)
    if (!tab) return
    if (!tab.path) {
      this.saveAsDialog("close", tab.id)
      return
    }
    void (async () => {
      this.syncActive()
      const fresh = this.state.tabs.find((item) => item.id === tab.id) ?? tab
      const ok = await this.writeTab(fresh)
      if (ok) {
        const savedTab = this.state.tabs.find((item) => item.id === fresh.id)
        if (savedTab && !savedTab.dirty) this.removeTab(fresh.id)
        else this.toast("File changed while saving. Save it again before closing.", "error")
      }
    })()
  }

  confirmCloseDiscard(): void {
    const overlay = this.state.overlay
    if (overlay.kind !== "confirm-close") return
    this.removeTab(overlay.tabId)
  }

  confirmQuitDiscard(): void {
    this.quit()
  }

  async saveAllAndQuit(): Promise<void> {
    this.syncActive()
    const dirty = this.state.tabs.filter((tab) => tab.dirty)
    for (const tab of dirty) {
      if (!tab.path) {
        this.saveAsDialog("quit", tab.id)
        return
      }
    }
    for (const tab of dirty) {
      const ok = await this.writeTab(tab)
      if (!ok) return
    }
    this.syncActive()
    if (this.state.tabs.some((tab) => tab.dirty)) {
      this.toast("Files changed while saving. Save again before quitting.", "error")
      return
    }
    this.quit()
  }

  quit(): void {
    flushSession()
    // If an update was accepted, schedule it to run after the editor exits.
    if (this.state.pendingUpdate?.accepted) {
      void this.scheduleBackgroundUpdate()
    }
    this.set({ quitting: true })
    this.onQuit?.()
  }

  requestQuit(): void {
    if (this.state.tabs.some((tab) => tab.dirty)) {
      this.setOverlay({ kind: "confirm-quit" })
      return
    }
    this.quit()
  }

  // -------------------------------------------------------------------------
  // Updates
  // -------------------------------------------------------------------------

  dismissUpdate(): void {
    this.set({ overlay: { kind: "none" }, pendingUpdate: null })
    this.toast("Update skipped for now.", "info")
  }

  async acceptUpdate(): Promise<void> {
    const pending = this.state.pendingUpdate
    if (!pending) {
      this.setOverlay({ kind: "none" })
      return
    }
    // Mark accepted; actual install happens in background when the editor closes.
    this.set({
      pendingUpdate: { ...pending, accepted: true },
      overlay: { kind: "none" },
    })
    this.toast("Update scheduled. It will run in the background when you close Tcode.", "ok")
  }

  toggleAutoSave(): void {
    const cfg = readConfig()
    const next = !(cfg.autoSave !== false)
    writeConfig({ autoSave: next })
    this.toast(next ? "Auto save enabled" : "Auto save disabled", "info")
  }

  requestDeveloperUpdates(): void {
    this.setOverlay({ kind: "confirm-dev-updates" })
  }

  confirmDeveloperUpdates(): void {
    writeConfig({ developerUpdates: true, autoCheckUpdates: true })
    this.setOverlay({ kind: "none" })
    this.toast("Developer updates enabled.", "ok")
    void this.checkForUpdates()
  }

  declineDeveloperUpdates(): void {
    writeConfig({ developerUpdates: false })
    this.setOverlay({ kind: "none" })
    this.toast("Developer updates remain off.", "info")
  }

  openMods(): void {
    this.setOverlay({ kind: "mods", index: 0 })
  }

  modsList(): LoadedMod[] {
    return listMods()
  }

  toggleModAt(index: number): void {
    const mods = listMods()
    const mod = mods[index]
    if (!mod) return
    setModEnabled(mod, !mod.enabled)
    this.toast(`${mod.name} ${mod.enabled ? "disabled" : "enabled"}. Restart to fully apply JS mods.`, "ok")
    this.setOverlay({ kind: "mods", index })
  }

  createExampleMod(): void {
    const dir = createExampleMod()
    this.toast(`Created example mod at ${displayPath(dir)}`, "ok")
    this.setOverlay({ kind: "mods", index: 0 })
  }

  async checkForUpdates(): Promise<void> {
    try {
      const { checkForUpdate } = await import("./update")
      const result = await checkForUpdate()
      if (!result) return
      this.set({ pendingUpdate: result })
      this.setOverlay({
        kind: "confirm-update",
        version: result.version,
        notes: result.notes,
        core: result.core,
      })
    } catch {
      // Update checks are best-effort; never disturb editing.
    }
  }

  private async scheduleBackgroundUpdate(): Promise<void> {
    const pending = this.state.pendingUpdate
    if (!pending || !pending.accepted) return
    try {
      const { scheduleBackgroundUpdate } = await import("./update")
      await scheduleBackgroundUpdate(pending)
    } catch {
      // Best-effort; the next launch can try again.
    }
  }

  setTheme(id: string): void {
    const theme = loadTheme(id)
    const session = { ...this.state.session, theme: theme.id }
    this.set({ theme, session, overlay: { kind: "none" } })
    this.persistSession()
    // Remember last theme used for this color mode so toggling feels natural.
    if (theme.type === "dark") writeConfig({ lastDarkTheme: theme.id })
    else writeConfig({ lastLightTheme: theme.id })
    this.toast(`Theme: ${theme.label}`, "info")
    this.focusEditorSoon()
  }

  toggleColorMode(): void {
    const current = this.state.theme
    const targetMode = oppositeMode(current.type)
    const cfg = readConfig()
    const preferred = targetMode === "dark" ? cfg.lastDarkTheme : cfg.lastLightTheme
    const nextId = themeForMode(targetMode, preferred)
    const theme = loadTheme(nextId)
    const session = { ...this.state.session, theme: theme.id }
    this.set({ theme, session, overlay: { kind: "none" } })
    this.persistSession()
    if (theme.type === "dark") writeConfig({ lastDarkTheme: theme.id })
    else writeConfig({ lastLightTheme: theme.id })
    this.toast(`${targetMode === "dark" ? "Dark" : "Light"} mode: ${theme.label}`, "info")
    this.focusEditorSoon()
  }

  // -------------------------------------------------------------------------
  // Commands used by the keyboard layer
  // -------------------------------------------------------------------------

  openCommandCenter(): void {
    this.openPalette("commands")
  }

  runCommandById(id: string): void {
    void runCommand(this, id)
  }

  hasCommand(id: string): boolean {
    return Boolean(findCommand(id))
  }

  // -------------------------------------------------------------------------
  // Debug / test helpers
  // -------------------------------------------------------------------------

  flushForTests(): Promise<void> {
    return Promise.resolve()
  }
}
