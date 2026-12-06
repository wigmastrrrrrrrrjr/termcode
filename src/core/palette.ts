// Palette item builders for files, commands, and themes.
import { rankByFuzzy } from "./fuzzy"
import { fileBadge } from "./languages"
import { loadTheme, availableThemes } from "./theme"
import { COMMANDS, type CommandDef } from "./commands"
import type { AppState } from "./store"

export type PaletteItem =
  | { kind: "file"; path: string; rel: string; badge: { text: string; tone: string } }
  | { kind: "command"; command: CommandDef }
  | { kind: "theme"; id: string; label: string; active: boolean }

export interface PaletteRow {
  item: PaletteItem
  indices: number[]
}

function itemLabel(item: PaletteItem): string {
  if (item.kind === "file") return item.rel
  if (item.kind === "command") return item.command.label
  return item.label
}

export function paletteItems(state: AppState, limit = 200): PaletteRow[] {
  if (state.overlay.kind === "none") return []
  const mode = state.overlay.kind === "palette" ? state.overlay.mode : "commands"
  const query = state.overlay.kind === "palette" ? state.overlay.query : ""

  if (mode === "commands") {
    const ranked = rankByFuzzy(COMMANDS, query, (command) => `${command.label} ${command.description ?? ""}`)
    return ranked.slice(0, limit).map(({ item, indices }) => ({ item: { kind: "command", command: item }, indices }))
  }

  if (mode === "theme") {
    const themes = availableThemes().map((id) => {
      const theme = loadTheme(id)
      return { id, label: theme.label, active: state.theme.id === id }
    })
    const ranked = rankByFuzzy(themes, query, (theme) => theme.label)
    return ranked.map(({ item, indices }) => ({
      item: { kind: "theme", id: item.id, label: item.label, active: item.active },
      indices,
    }))
  }

  if (!state.workspace) return []
  const files = state.workspace.files
  const recent = new Set(state.session.recentFiles.map((entry) => entry.path))

  if (!query.trim()) {
    const root = state.workspace.root.endsWith("/") ? state.workspace.root : state.workspace.root + "/"
    const ordered = [...files].sort((a, b) => {
      const aRecent = recent.has(root + a) ? 0 : 1
      const bRecent = recent.has(root + b) ? 0 : 1
      if (aRecent !== bRecent) return aRecent - bRecent
      return a.localeCompare(b)
    })
    return ordered.slice(0, limit).map((rel) => ({
      item: {
        kind: "file",
        path: root + rel,
        rel,
        badge: fileBadge(rel),
      },
      indices: [],
    }))
  }

  const ranked = rankByFuzzy(files, query, (file) => file)
  return ranked.slice(0, limit).map(({ item: rel, indices }) => ({
    item: {
      kind: "file",
      path: (state.workspace!.root.endsWith("/") ? state.workspace!.root : state.workspace!.root + "/") + rel,
      rel,
      badge: fileBadge(rel),
    },
    indices,
  }))
}
