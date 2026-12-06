// Command palette definitions (labels, shortcuts, actions).
import type { TermcodeStore } from "./store"

export interface CommandDef {
  id: string
  label: string
  description?: string
  shortcut?: string
  run: (store: TermcodeStore) => void | Promise<void>
}

export const COMMANDS: CommandDef[] = [
  {
    id: "quick-open",
    label: "Go to file…",
    description: "Jump to any file in the project",
    shortcut: "Ctrl+P",
    run: (s) => s.openPalette("files"),
  },
  {
    id: "open-folder",
    label: "Open folder…",
    description: "Switch to another project",
    shortcut: "Ctrl+O",
    run: (s) => s.openFolderDialog(),
  },
  {
    id: "new-file",
    label: "New file",
    description: "Start an untitled buffer",
    shortcut: "Ctrl+N",
    run: (s) => s.newTab(),
  },
  {
    id: "save",
    label: "Save file",
    shortcut: "Ctrl+S",
    run: (s) => s.saveActive(),
  },
  {
    id: "save-as",
    label: "Save as…",
    shortcut: "Ctrl+Shift+S",
    run: (s) => s.saveAsDialog(),
  },
  {
    id: "run-file",
    label: "Run file",
    description: "Run the current file (detects installed runtime)",
    shortcut: "Ctrl+R",
    run: (s) => void s.runActiveFile(),
  },
  {
    id: "toggle-autosave",
    label: "Toggle auto save",
    description: "Enable or disable automatic saving",
    run: (s) => s.toggleAutoSave(),
  },
  {
    id: "developer-updates",
    label: "Developer updates (opt-in)",
    description: "Opt into developer update channel",
    run: (s) => s.requestDeveloperUpdates(),
  },
  {
    id: "mods",
    label: "Mod menu",
    description: "Load or unload mods (.tcmd)",
    run: (s) => s.openMods(),
  },
  {
    id: "github",
    label: "Connect GitHub (placeholder)",
    description: "Integration coming later",
    run: (s) => s.toast("GitHub integration is a placeholder for now. Coming later.", "info"),
  },
  {
    id: "find",
    label: "Find in file…",
    shortcut: "Ctrl+F",
    run: (s) => s.openFind(),
  },
  {
    id: "goto",
    label: "Go to line…",
    shortcut: "Ctrl+G",
    run: (s) => s.openGoto(),
  },
  {
    id: "toggle-sidebar",
    label: "Toggle sidebar",
    shortcut: "Ctrl+B",
    run: (s) => s.toggleSidebar(),
  },
  {
    id: "focus-explorer",
    label: "Focus file explorer",
    shortcut: "Ctrl+Shift+E",
    run: (s) => s.focusExplorer(),
  },
  {
    id: "toggle-wrap",
    label: "Toggle word wrap",
    shortcut: "Alt+Z",
    run: (s) => s.toggleWrap(),
  },
  {
    id: "comment",
    label: "Toggle line comment",
    shortcut: "Ctrl+/",
    run: (s) => s.toggleComment(),
  },
  {
    id: "theme",
    label: "Change color theme…",
    description: "Midnight, Ember, Paper, or your own CSS",
    run: (s) => s.openPalette("theme"),
  },
  {
    id: "toggle-color-mode",
    label: "Toggle dark/light mode",
    description: "Switch between a dark and a light theme",
    run: (s) => s.toggleColorMode(),
  },
  {
    id: "reload",
    label: "Reload file from disk",
    run: (s) => s.reloadActive(),
  },
  {
    id: "close-tab",
    label: "Close tab",
    shortcut: "Ctrl+W",
    run: (s) => s.closeActiveTab(),
  },
  {
    id: "help",
    label: "Keyboard shortcuts & help",
    shortcut: "F1",
    run: (s) => s.openShortcuts(),
  },
  {
    id: "quit",
    label: "Quit termcode",
    shortcut: "Ctrl+Q",
    run: (s) => s.requestQuit(),
  },
]

export function findCommand(id: string): CommandDef | undefined {
  return COMMANDS.find((command) => command.id === id)
}

export async function runCommand(store: TermcodeStore, id: string): Promise<void> {
  const command = findCommand(id)
  if (!command) return
  await command.run(store)
}
