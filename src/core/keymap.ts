// Keybinding model: defaults, normalization, matching, persistence.
export interface KeyBindingDef {
  id: string
  label: string
  category: "File" | "Edit" | "Find" | "View" | "Navigation" | "Help"
  defaultKey: string
}

export interface Keymap {
  [actionId: string]: string
}

export const KEYBINDINGS: KeyBindingDef[] = [
  { id: "command-palette", label: "Command palette", category: "Navigation", defaultKey: "ctrl+shift+p" },
  { id: "quick-open", label: "Quick open file", category: "Navigation", defaultKey: "ctrl+p" },
  { id: "open-folder", label: "Open folder", category: "File", defaultKey: "ctrl+o" },
  { id: "new-file", label: "New file", category: "File", defaultKey: "ctrl+n" },
  { id: "save", label: "Save file", category: "File", defaultKey: "ctrl+s" },
  { id: "save-as", label: "Save as", category: "File", defaultKey: "ctrl+shift+s" },
  { id: "close-tab", label: "Close tab", category: "File", defaultKey: "ctrl+w" },
  { id: "quit", label: "Quit", category: "File", defaultKey: "ctrl+q" },
  { id: "find", label: "Find in file", category: "Find", defaultKey: "ctrl+f" },
  { id: "goto-line", label: "Go to line", category: "Navigation", defaultKey: "ctrl+g" },
  { id: "next-tab", label: "Next tab", category: "Navigation", defaultKey: "ctrl+tab" },
  { id: "prev-tab", label: "Previous tab", category: "Navigation", defaultKey: "ctrl+shift+tab" },
  { id: "toggle-sidebar", label: "Toggle sidebar", category: "View", defaultKey: "ctrl+b" },
  { id: "toggle-wrap", label: "Toggle word wrap", category: "View", defaultKey: "alt+z" },
  { id: "toggle-comment", label: "Toggle comment", category: "Edit", defaultKey: "ctrl+/" },
  { id: "run-file", label: "Run file", category: "File", defaultKey: "ctrl+r" },
  { id: "move-line-up", label: "Move line up", category: "Edit", defaultKey: "alt+up" },
  { id: "move-line-down", label: "Move line down", category: "Edit", defaultKey: "alt+down" },
  { id: "help", label: "Help / shortcuts", category: "Help", defaultKey: "f1" },
  { id: "escape", label: "Close / cancel", category: "Help", defaultKey: "escape" },
]

export const DEFAULT_KEYMAP: Keymap = Object.fromEntries(
  KEYBINDINGS.map((binding) => [binding.id, binding.defaultKey]),
)

export function normalizeBinding(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/cmd\+/g, "meta+")
    .replace(/command\+/g, "meta+")
    .replace(/option\+/g, "alt+")
    .replace(/control\+/g, "ctrl+")
    .replace(/esc$/, "escape")
    .replace(/return$/, "enter")
}

export function mergeKeymap(overrides: Record<string, string> | undefined | null): Keymap {
  const merged = { ...DEFAULT_KEYMAP }
  if (!overrides) return merged
  for (const [id, key] of Object.entries(overrides)) {
    if (typeof key === "string" && key.trim() && id in merged) {
      merged[id] = normalizeBinding(key)
    }
  }
  return merged
}

export function bindingFor(keymap: Keymap, id: string): string {
  return normalizeBinding(keymap[id] ?? DEFAULT_KEYMAP[id] ?? "")
}

export function eventToBinding(key: {
  name: string
  ctrl?: boolean
  shift?: boolean
  meta?: boolean
  option?: boolean
}): string {
  const parts: string[] = []
  if (key.ctrl) parts.push("ctrl")
  if (key.meta) parts.push("meta")
  if (key.option || key.name === "alt") parts.push("alt")
  if (key.shift) parts.push("shift")
  let name = key.name.toLowerCase()
  if (name === "return" || name === "linefeed") name = "enter"
  if (name === "esc") name = "escape"
  // Avoid duplicating modifier names.
  if (!["ctrl", "meta", "alt", "shift", "option"].includes(name)) {
    parts.push(name)
  }
  return parts.join("+")
}

export function matchesBinding(
  key: { name: string; ctrl?: boolean; shift?: boolean; meta?: boolean; option?: boolean },
  binding: string,
): boolean {
  const normalized = normalizeBinding(binding)
  if (!normalized) return false
  return eventToBinding(key) === normalized
}

export function displayBinding(binding: string): string {
  return normalizeBinding(binding)
    .split("+")
    .filter(Boolean)
    .map((part) => {
      if (part === "ctrl") return "Ctrl"
      if (part === "meta") return "Meta"
      if (part === "alt") return "Alt"
      if (part === "shift") return "Shift"
      if (part === "escape") return "Esc"
      if (part === "enter") return "Enter"
      if (part === "tab") return "Tab"
      if (part === "up") return "Up"
      if (part === "down") return "Down"
      if (part === "left") return "Left"
      if (part === "right") return "Right"
      if (part.length === 1) return part.toUpperCase()
      return part[0]!.toUpperCase() + part.slice(1)
    })
    .join("+")
}
