// Update checks and background updater scheduling.
import { spawn } from "child_process"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs"
import { homedir } from "os"
import { dirname, join, resolve } from "path"
import { fileURLToPath } from "url"
import { readConfig } from "./config"

export interface UpdateManifest {
  version: string
  notes?: string
  /** Files considered "core"; if any changed, prompt the user before applying. */
  core?: string[]
  /** Files available to download (paths relative to project root). */
  files?: Array<{ path: string; sha256?: string }>
}

export interface PendingUpdate {
  version: string
  notes: string
  core: boolean
  accepted?: boolean
  manifest: UpdateManifest
}

const DEFAULT_SERVER = "https://termcode-updates.csomeone301.workers.dev"

function appDataDir(): string {
  return join(homedir(), ".termcode", "appdata", "core", "update_files")
}

function tmpDir(): string {
  return join(appDataDir(), "data", "tmp")
}

function localVersionPath(): string {
  // Project root version (source of truth for this checkout).
  const here = dirname(fileURLToPath(import.meta.url))
  return resolve(here, "../../VERSION")
}

export function readLocalVersion(): string {
  try {
    return readFileSync(localVersionPath(), "utf8").trim()
  } catch {
    return "0.1.0"
  }
}

export function isDevBuild(): boolean {
  return readLocalVersion().includes("-dev")
}

export function getUpdateServer(): string {
  return process.env.TCODE_UPDATE_SERVER || process.env.TERMCODE_UPDATE_SERVER || readConfig().updateServer || DEFAULT_SERVER
}

interface ParsedVersion {
  core: number[]
  prerelease: Array<number | string> | null
}

function parseVersion(value: string): ParsedVersion | null {
  const normalized = value.replace(/^v/, "").split("+", 1)[0]!
  const separator = normalized.indexOf("-")
  const coreText = separator < 0 ? normalized : normalized.slice(0, separator)
  const core = coreText.split(".").map((part) => (/^\d+$/.test(part) ? Number(part) : NaN))
  if (core.length !== 3 || core.some((part) => !Number.isSafeInteger(part))) return null

  if (separator < 0) return { core, prerelease: null }
  const identifiers = normalized.slice(separator + 1).split(".")
  if (identifiers.length === 0 || identifiers.some((part) => !/^[0-9A-Za-z-]+$/.test(part))) return null
  const prerelease = identifiers.map((part) =>
    /^\d+$/.test(part) ? Number(part) : part,
  )
  if (prerelease.some((part) => typeof part === "number" && !Number.isSafeInteger(part))) return null
  return { core, prerelease }
}

export function isNewerVersion(latest: string, current: string): boolean {
  const a = parseVersion(latest)
  const b = parseVersion(current)
  if (!a || !b) return false
  for (let i = 0; i < 3; i++) {
    const left = a.core[i]!
    const right = b.core[i]!
    if (left > right) return true
    if (left < right) return false
  }

  if (a.prerelease === null || b.prerelease === null) {
    return a.prerelease === null && b.prerelease !== null
  }
  for (let i = 0; i < Math.max(a.prerelease.length, b.prerelease.length); i++) {
    const left = a.prerelease[i]
    const right = b.prerelease[i]
    if (left === undefined) return false
    if (right === undefined) return true
    if (left === right) continue
    if (typeof left === "number" && typeof right === "string") return false
    if (typeof left === "string" && typeof right === "number") return true
    return left > right
  }
  return false
}

export async function checkForUpdate(): Promise<PendingUpdate | null> {
  const config = readConfig()
  if (config.autoCheckUpdates === false) return null
  // Developer updates are opt-in and only for dev builds.
  if (isDevBuild() && config.developerUpdates !== true) return null

  const server = getUpdateServer()
  if (!server || server.includes("example.workers.dev")) {
    // No real server configured yet; skip silently.
    return null
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 4000)
  try {
    const res = await fetch(`${server.replace(/\/$/, "")}/manifest.json`, {
      signal: controller.signal,
      headers: { "user-agent": "tcode-updater" },
    })
    if (!res.ok) return null
    const manifest = (await res.json()) as UpdateManifest
    if (!manifest.version) return null
    const current = readLocalVersion()
    if (!isNewerVersion(manifest.version, current)) return null

    const core = Array.isArray(manifest.core) && manifest.core.length > 0
    return {
      version: manifest.version,
      notes: manifest.notes || "A new Tcode update is available.",
      core,
      manifest,
    }
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
  }
}

export async function scheduleBackgroundUpdate(update: PendingUpdate): Promise<void> {
  const dir = appDataDir()
  const tmp = tmpDir()
  mkdirSync(tmp, { recursive: true })

  const payload = {
    server: getUpdateServer(),
    version: update.version,
    manifest: update.manifest,
    targetRoot: resolve(dirname(fileURLToPath(import.meta.url)), "../.."),
    tmpDir: tmp,
    requestedAt: new Date().toISOString(),
  }
  const payloadPath = join(tmp, "pending-update.json")
  writeFileSync(payloadPath, JSON.stringify(payload, null, 2) + "\n", "utf8")

  const updater = join(dir, "update.py")
  // Fall back to the checkout copy if the user hasn't installed the updater.
  const checkoutUpdater = resolve(dirname(fileURLToPath(import.meta.url)), "../../core/update.py")
  const script = existsSync(updater) ? updater : checkoutUpdater
  if (!existsSync(script)) return

  const child = spawn("python3", [script, "--apply", payloadPath], {
    detached: true,
    stdio: "ignore",
    env: { ...process.env, TCODE_UPDATE_SERVER: getUpdateServer(), TERMCODE_UPDATE_SERVER: getUpdateServer() },
  })
  child.unref()
}
