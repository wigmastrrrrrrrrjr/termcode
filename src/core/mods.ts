// termcode mod loader: reads ~/.termcode/mods and loads enabled mods
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "fs"
import { homedir } from "os"
import { basename, join } from "path"

export interface ModMeta {
  id: string
  name: string
  version: string
  author?: string
  description?: string
  entry?: string
  style?: string
  enabled?: boolean
}

export interface LoadedMod extends ModMeta {
  dir: string
  metaPath: string
}

export function modsDir(): string {
  return join(homedir(), ".termcode", "mods")
}

export function ensureModsDir(): string {
  const dir = modsDir()
  mkdirSync(dir, { recursive: true })
  return dir
}

function readMeta(path: string): ModMeta | null {
  try {
    const raw = JSON.parse(readFileSync(path, "utf8")) as Partial<ModMeta>
    const id = typeof raw.id === "string" && raw.id ? raw.id : basename(path, ".tcmd")
    const name = typeof raw.name === "string" && raw.name ? raw.name : id
    const version = typeof raw.version === "string" && raw.version ? raw.version : "0.0.0"
    return {
      id,
      name,
      version,
      author: typeof raw.author === "string" ? raw.author : undefined,
      description: typeof raw.description === "string" ? raw.description : undefined,
      entry: typeof raw.entry === "string" ? raw.entry : undefined,
      style: typeof raw.style === "string" ? raw.style : undefined,
      enabled: raw.enabled !== false,
    }
  } catch {
    return null
  }
}

export function listMods(): LoadedMod[] {
  const dir = ensureModsDir()
  const out: LoadedMod[] = []
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, name.name)
    if (name.isDirectory()) {
      const metaPath = join(full, "mod.tcmd")
      if (existsSync(metaPath)) {
        const meta = readMeta(metaPath)
        if (meta) out.push({ ...meta, dir: full, metaPath })
      }
    } else if (name.isFile() && name.name.endsWith(".tcmd")) {
      const meta = readMeta(full)
      if (meta) out.push({ ...meta, dir, metaPath: full })
    }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

export function setModEnabled(mod: LoadedMod, enabled: boolean): void {
  const meta = readMeta(mod.metaPath)
  if (!meta) return
  meta.enabled = enabled
  writeFileSync(mod.metaPath, JSON.stringify(meta, null, 2) + "\n", "utf8")
}

export function createExampleMod(): string {
  const dir = ensureModsDir()
  const exampleDir = join(dir, "example-mod")
  mkdirSync(exampleDir, { recursive: true })
  const metaPath = join(exampleDir, "mod.tcmd")
  if (!existsSync(metaPath)) {
    writeFileSync(metaPath, JSON.stringify({
      id: "example-mod",
      name: "Example Mod",
      version: "1.0.0",
      author: "you",
      description: "Example mod. Edit or replace this folder.",
      entry: "index.js",
      style: "style.css",
      enabled: false,
    }, null, 2) + "\n", "utf8")
  }
  const entry = join(exampleDir, "index.js")
  if (!existsSync(entry)) {
    writeFileSync(entry, `// termcode mod entry\n// This file runs when the mod is enabled.\nexport function activate(api) {\n  api.toast("Example mod loaded");\n}\n`, "utf8")
  }
  const css = join(exampleDir, "style.css")
  if (!existsSync(css)) {
    writeFileSync(css, `/* termcode mod style */\n`, "utf8")
  }
  return exampleDir
}
