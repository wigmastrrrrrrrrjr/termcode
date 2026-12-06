// File system helpers: tree loading, session, read/write utilities.
import { promises as fsp, readFileSync, writeFileSync, existsSync, statSync, mkdirSync } from "fs"
import { homedir } from "os"
import { basename, dirname, isAbsolute, join, relative, resolve } from "path"

export interface TreeNode {
  name: string
  path: string
  rel: string
  dir: boolean
  children?: TreeNode[]
  loaded: boolean
}

export const IGNORED_DIRS = new Set([
  ".git",
  ".hg",
  ".svn",
  "node_modules",
  "bower_components",
  ".pnpm-store",
  "dist",
  "build",
  "out",
  ".next",
  ".nuxt",
  ".svelte-kit",
  ".turbo",
  ".cache",
  "coverage",
  "target",
  "vendor",
  ".venv",
  "venv",
  "__pycache__",
  ".pytest_cache",
  ".mypy_cache",
  ".gradle",
  ".idea",
  "Pods",
  "DerivedData",
  ".terraform",
])

function ignored(name: string): boolean {
  return IGNORED_DIRS.has(name) || name === ".DS_Store" || name === "Thumbs.db"
}

export function displayPath(path: string): string {
  const home = homedir()
  if (path === home) return "~"
  if (path.startsWith(home + "/")) return "~" + path.slice(home.length)
  return path
}

export function relativeTo(root: string, path: string): string {
  const rel = relative(root, path)
  return rel === "" ? "." : rel.split("\\").join("/")
}

export function inside(root: string, path: string): boolean {
  const rel = relative(root, path)
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel))
}

export function expandHome(path: string): string {
  if (path === "~") return homedir()
  if (path.startsWith("~/")) return join(homedir(), path.slice(2))
  return path
}

export async function loadChildren(root: string, dir = root): Promise<TreeNode[]> {
  let entries
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true })
  } catch {
    return []
  }

  const nodes: TreeNode[] = []
  for (const entry of entries) {
    if (ignored(entry.name)) continue
    const full = join(dir, entry.name)
    const isDir = entry.isDirectory()
    if (!isDir && !entry.isFile()) continue
    nodes.push({
      name: entry.name,
      path: full,
      rel: relativeTo(root, full),
      dir: isDir,
      loaded: !isDir,
    })
  }

  nodes.sort((a, b) => {
    if (a.dir !== b.dir) return a.dir ? -1 : 1
    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  })
  return nodes
}

export async function buildFileIndex(root: string, limit = 20000): Promise<string[]> {
  const files: string[] = []

  async function walk(dir: string): Promise<void> {
    if (files.length >= limit) return
    let entries
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    entries.sort((a, b) => {
      if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1
      return a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
    })
    for (const entry of entries) {
      if (files.length >= limit) return
      if (ignored(entry.name)) continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        await walk(full)
      } else if (entry.isFile()) {
        files.push(relativeTo(root, full))
      }
    }
  }

  await walk(root)
  files.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
  return files
}

export function updateTree(
  node: TreeNode,
  target: string,
  update: (node: TreeNode) => TreeNode,
): TreeNode {
  if (node.path === target) return update(node)
  if (!node.children) return node
  let changed = false
  const children = node.children.map((child) => {
    const next = updateTree(child, target, update)
    if (next !== child) changed = true
    return next
  })
  return changed ? { ...node, children } : node
}

export interface FlatRow {
  node: TreeNode
  depth: number
}

export function flattenTree(children: TreeNode[] | undefined, expanded: Set<string>, depth = 0): FlatRow[] {
  const rows: FlatRow[] = []
  for (const child of children ?? []) {
    rows.push({ node: child, depth })
    if (child.dir && expanded.has(child.path)) {
      rows.push(...flattenTree(child.children, expanded, depth + 1))
    }
  }
  return rows
}

export function findNode(node: TreeNode, target: string): TreeNode | null {
  if (node.path === target) return node
  for (const child of node.children ?? []) {
    const found = findNode(child, target)
    if (found) return found
  }
  return null
}

/** Expand the ancestors of a path so the explorer can reveal a file. */
export function ancestorsOf(root: string, path: string): string[] {
  const result: string[] = []
  let current = dirname(path)
  while (inside(root, current) && current !== root) {
    result.push(current)
    const parent = dirname(current)
    if (parent === current) break
    current = parent
  }
  return result
}

export interface ReadResult {
  text: string
  eol: "\n" | "\r\n"
  size: number
  binary: boolean
  tooLarge: boolean
}

const MAX_FILE_SIZE = 8 * 1024 * 1024

export async function readTextFile(path: string): Promise<ReadResult> {
  const stat = await fsp.stat(path)
  const size = stat.size
  if (size > MAX_FILE_SIZE) {
    return { text: "", eol: "\n", size, binary: false, tooLarge: true }
  }
  const buffer = await fsp.readFile(path)
  const sample = buffer.subarray(0, Math.min(buffer.length, 8000))
  let binary = false
  for (const byte of sample) {
    if (byte === 0) {
      binary = true
      break
    }
  }
  if (binary) return { text: "", eol: "\n", size, binary: true, tooLarge: false }
  const text = buffer.toString("utf8")
  const eol = text.includes("\r\n") ? "\r\n" : "\n"
  return { text: text.replace(/\r\n/g, "\n"), eol, size, binary: false, tooLarge: false }
}

export async function writeTextFile(path: string, text: string, eol: "\n" | "\r\n"): Promise<void> {
  await fsp.mkdir(dirname(path), { recursive: true })
  const out = eol === "\r\n" ? text.replace(/\n/g, "\r\n") : text
  await fsp.writeFile(path, out, "utf8")
}

export async function pathExists(path: string): Promise<boolean> {
  try {
    await fsp.access(path)
    return true
  } catch {
    return false
  }
}

export async function isDirectory(path: string): Promise<boolean> {
  try {
    const stat = await fsp.stat(path)
    return stat.isDirectory()
  } catch {
    return false
  }
}

export async function isFile(path: string): Promise<boolean> {
  try {
    const stat = await fsp.stat(path)
    return stat.isFile()
  } catch {
    return false
  }
}

export function isDirectorySync(path: string): boolean {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

export function projectName(root: string): string {
  return basename(resolve(root)) || root
}

// ---------------------------------------------------------------------------
// Session memory (recent folders and files)
// ---------------------------------------------------------------------------

export interface RecentEntry {
  path: string
  at: number
}

export interface SessionData {
  recentWorkspaces: RecentEntry[]
  recentFiles: RecentEntry[]
  theme: string
  keybindings?: Record<string, string>
}

function configDir(): string {
  const base = process.env.XDG_CONFIG_HOME || join(homedir(), ".config")
  return join(base, "termcode")
}

function sessionPath(): string {
  return join(configDir(), "session.json")
}

export function loadSession(): SessionData {
  const empty: SessionData = { recentWorkspaces: [], recentFiles: [], theme: "midnight", keybindings: {} }
  try {
    const raw = JSON.parse(readFileSync(sessionPath(), "utf8")) as Partial<SessionData>
    const keybindings =
      raw.keybindings && typeof raw.keybindings === "object" && !Array.isArray(raw.keybindings)
        ? (raw.keybindings as Record<string, string>)
        : {}
    return {
      recentWorkspaces: Array.isArray(raw.recentWorkspaces) ? raw.recentWorkspaces.slice(0, 12) : [],
      recentFiles: Array.isArray(raw.recentFiles) ? raw.recentFiles.slice(0, 30) : [],
      theme: typeof raw.theme === "string" ? raw.theme : "midnight",
      keybindings,
    }
  } catch {
    return empty
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null
let pendingSession: SessionData | null = null

function writeSessionNow(data: SessionData): void {
  try {
    mkdirSync(configDir(), { recursive: true })
    writeFileSync(sessionPath(), JSON.stringify(data, null, 2) + "\n", "utf8")
  } catch {
    // Session memory is a convenience; never block the editor for it.
  }
}

export function saveSession(data: SessionData): void {
  pendingSession = data
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    const pending = pendingSession
    pendingSession = null
    if (pending) writeSessionNow(pending)
  }, 180)
}

/** Write pending session memory immediately, e.g. just before quit. */
export function flushSession(): void {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = null
  }
  const pending = pendingSession
  pendingSession = null
  if (pending) writeSessionNow(pending)
}

export function rememberWorkspace(session: SessionData, path: string): SessionData {
  const now = Date.now()
  const next = session.recentWorkspaces.filter((entry) => entry.path !== path)
  next.unshift({ path, at: now })
  return { ...session, recentWorkspaces: next.slice(0, 12) }
}

export function rememberFile(session: SessionData, path: string): SessionData {
  const now = Date.now()
  const next = session.recentFiles.filter((entry) => entry.path !== path)
  next.unshift({ path, at: now })
  return { ...session, recentFiles: next.slice(0, 30) }
}

export function recentWorkspacesExisting(session: SessionData): RecentEntry[] {
  return session.recentWorkspaces.filter((entry) => existsSync(entry.path))
}

export function recentFilesExisting(session: SessionData, workspace: string | null): RecentEntry[] {
  return session.recentFiles.filter(
    (entry) => existsSync(entry.path) && (!workspace || inside(workspace, entry.path)),
  )
}
