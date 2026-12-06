// termcode config: reads/writes ~/.termcode/appdata/config.json
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs"
import { homedir } from "os"
import { join } from "path"

export interface TermcodeConfig {
  updateServer?: string
  autoCheckUpdates?: boolean
  autoSave?: boolean
  developerUpdates?: boolean
  developerUpdatesPrompted?: boolean
  githubIntegration?: { enabled: boolean; connected: boolean; note?: string }
  /** Remembered theme ids for dark/light mode switching. */
  lastDarkTheme?: string
  lastLightTheme?: string
}

function configDir(): string {
  return join(homedir(), ".termcode", "appdata")
}

export function configPath(): string {
  return join(configDir(), "config.json")
}

export function readConfig(): TermcodeConfig {
  try {
    return JSON.parse(readFileSync(configPath(), "utf8")) as TermcodeConfig
  } catch {
    return {}
  }
}

export function writeConfig(patch: Partial<TermcodeConfig>): TermcodeConfig {
  const current = readConfig()
  const next = { ...current, ...patch }
  mkdirSync(configDir(), { recursive: true })
  writeFileSync(configPath(), JSON.stringify(next, null, 2) + "\n", "utf8")
  return next
}

export function ensureConfig(): TermcodeConfig {
  const current = readConfig()
  const defaults: TermcodeConfig = {
    autoSave: current.autoSave ?? true,
    autoCheckUpdates: current.autoCheckUpdates ?? true,
    developerUpdates: current.developerUpdates ?? false,
    githubIntegration: current.githubIntegration ?? { enabled: false, connected: false, note: "Placeholder. Coming later." },
  }
  const next = { ...defaults, ...current }
  mkdirSync(configDir(), { recursive: true })
  writeFileSync(configPath(), JSON.stringify(next, null, 2) + "\n", "utf8")
  return next
}
