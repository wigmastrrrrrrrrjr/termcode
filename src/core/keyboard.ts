// Global keyboard handler: routes keys before the editor buffer.
import type { KeyEvent } from "@opentui/core"
import type { TermcodeStore } from "./store"
import { bindingFor, eventToBinding, matchesBinding } from "./keymap"

function isReturn(key: KeyEvent): boolean {
  return key.name === "return" || key.name === "enter" || key.name === "linefeed"
}

function isTypingBinding(key: KeyEvent): boolean {
  // Ignore plain characters and shift-modified characters.
  if (key.ctrl || key.meta || key.option) return false
  return key.name.length === 1 || key.sequence.length === 1
}

/**
 * One keyboard contract for the whole app. It runs before the focused
 * Textarea, so shortcuts can claim a key without leaking a character into
 * the buffer.
 */
export function handleKey(store: TermcodeStore, key: KeyEvent): void {
  if (key.eventType === "release") return
  const state = store.state
  const name = key.name.toLowerCase()
  const shift = key.shift
  const overlay = state.overlay
  const keymap = state.keymap

  const match = (id: string): boolean => matchesBinding(key, bindingFor(keymap, id))

  // -------------------------------------------------------------------------
  // Shortcuts overlay (editable keybindings).
  // -------------------------------------------------------------------------
  if (overlay.kind === "shortcuts") {
    if (overlay.editing) {
      if (name === "escape") {
        key.preventDefault()
        store.cancelShortcutEdit()
        return
      }
      if (isReturn(key)) {
        key.preventDefault()
        store.cancelShortcutEdit()
        return
      }
      // Capture the new binding (ignore bare modifiers).
      if (["ctrl", "shift", "alt", "meta", "option"].includes(name)) return
      const binding = eventToBinding(key)
      key.preventDefault()
      store.setShortcut(binding)
      return
    }

    if (name === "escape" || match("help")) {
      key.preventDefault()
      store.closeOverlay()
      return
    }
    if (name === "up" || (key.ctrl && name === "k")) {
      key.preventDefault()
      store.moveShortcuts(-1)
      return
    }
    if (name === "down" || (key.ctrl && name === "j")) {
      key.preventDefault()
      store.moveShortcuts(1)
      return
    }
    if (isReturn(key) || name === "e") {
      key.preventDefault()
      store.beginShortcutEdit()
      return
    }
    if (name === "r" || name === "delete" || name === "backspace") {
      key.preventDefault()
      store.resetShortcut()
      return
    }
    return
  }

  // -------------------------------------------------------------------------
  // Dialogs and palettes are modal.
  // -------------------------------------------------------------------------
  if (
    overlay.kind === "palette" ||
    overlay.kind === "goto" ||
    overlay.kind === "open-folder" ||
    overlay.kind === "save-as"
  ) {
    if (name === "escape") {
      key.preventDefault()
      store.closeOverlay()
      return
    }
    if (overlay.kind === "palette") {
      if (name === "up") {
        key.preventDefault()
        store.overlayMove(-1)
        return
      }
      if (name === "down") {
        key.preventDefault()
        store.overlayMove(1)
        return
      }
      if (name === "pageup") {
        key.preventDefault()
        store.overlayMove(-8)
        return
      }
      if (name === "pagedown") {
        key.preventDefault()
        store.overlayMove(8)
        return
      }
      if (isReturn(key)) {
        key.preventDefault()
        store.overlayAccept()
        return
      }
    } else if (isReturn(key)) {
      key.preventDefault()
      store.overlayAccept()
      return
    }
    return
  }

  if (overlay.kind === "confirm-close") {
    if (name === "escape") {
      key.preventDefault()
      store.closeOverlay()
    } else if (name === "d") {
      key.preventDefault()
      store.confirmCloseDiscard()
    } else if (name === "s" || isReturn(key)) {
      key.preventDefault()
      store.confirmCloseSave()
    }
    return
  }

  if (overlay.kind === "confirm-quit") {
    if (name === "escape") {
      key.preventDefault()
      store.closeOverlay()
    } else if (name === "d") {
      key.preventDefault()
      store.confirmQuitDiscard()
    } else if (name === "s" || isReturn(key)) {
      key.preventDefault()
      void store.saveAllAndQuit()
    }
    return
  }

  if (overlay.kind === "confirm-dev-updates") {
    if (name === "escape" || name === "n") {
      key.preventDefault()
      store.declineDeveloperUpdates()
    } else if (name === "y" || isReturn(key)) {
      key.preventDefault()
      store.confirmDeveloperUpdates()
    }
    return
  }

  if (overlay.kind === "mods") {
    if (name === "escape") {
      key.preventDefault()
      store.closeOverlay()
      return
    }
    const mods = store.modsList()
    if (name === "up" || (key.ctrl && name === "k")) {
      key.preventDefault()
      const next = Math.max(0, overlay.index - 1)
      store.setOverlay({ kind: "mods", index: next })
      return
    }
    if (name === "down" || (key.ctrl && name === "j")) {
      key.preventDefault()
      const next = Math.min(Math.max(0, mods.length - 1), overlay.index + 1)
      store.setOverlay({ kind: "mods", index: next })
      return
    }
    if (isReturn(key) || name === "space") {
      key.preventDefault()
      store.toggleModAt(overlay.index)
      return
    }
    if (name === "n") {
      key.preventDefault()
      store.createExampleMod()
      return
    }
    return
  }

  if (overlay.kind === "confirm-update") {
    if (name === "escape" || name === "n") {
      key.preventDefault()
      store.dismissUpdate()
    } else if (name === "y" || isReturn(key)) {
      key.preventDefault()
      void store.acceptUpdate()
    }
    return
  }

  if (overlay.kind === "help") {
    if (name === "escape" || name === "f1" || isReturn(key) || name === "q" || match("help")) {
      key.preventDefault()
      store.closeOverlay()
    }
    return
  }

  if (overlay.kind === "run-output") {
    if (name === "escape" || isReturn(key) || name === "q") {
      key.preventDefault()
      store.closeOverlay()
    }
    if (match("run-file")) {
      key.preventDefault()
      store.closeOverlay()
      void store.runActiveFile()
    }
    return
  }

  if (overlay.kind === "find") {
    if (name === "escape") {
      key.preventDefault()
      store.closeOverlay()
      return
    }
    if (isReturn(key)) {
      key.preventDefault()
      store.findNext(shift ? -1 : 1)
      return
    }
    if (name === "up") {
      key.preventDefault()
      store.findNext(-1)
      return
    }
    if (name === "down") {
      key.preventDefault()
      store.findNext(1)
      return
    }
    return
  }

  // -------------------------------------------------------------------------
  // Global shortcuts (configurable).
  // -------------------------------------------------------------------------
  if (match("command-palette") || (key.ctrl && key.shift && name === "p")) {
    key.preventDefault()
    store.openCommandCenter()
    return
  }
  if (match("quick-open")) {
    key.preventDefault()
    store.openPalette("files")
    return
  }
  if (match("save-as")) {
    key.preventDefault()
    store.saveAsDialog()
    return
  }
  if (match("save")) {
    key.preventDefault()
    void store.saveActive()
    return
  }
  if (match("toggle-sidebar")) {
    key.preventDefault()
    store.toggleSidebar()
    return
  }
  if (match("close-tab")) {
    key.preventDefault()
    store.closeActiveTab()
    return
  }
  if (match("new-file")) {
    key.preventDefault()
    store.newTab()
    return
  }
  if (match("open-folder")) {
    key.preventDefault()
    store.openFolderDialog()
    return
  }
  if (match("find")) {
    key.preventDefault()
    store.openFind()
    return
  }
  if (match("goto-line")) {
    key.preventDefault()
    store.openGoto()
    return
  }
  if (match("toggle-comment")) {
    key.preventDefault()
    store.toggleComment()
    return
  }
  if (match("run-file")) {
    key.preventDefault()
    void store.runActiveFile()
    return
  }
  if (match("quit")) {
    key.preventDefault()
    store.requestQuit()
    return
  }
  if (match("help") || name === "f1" || (key.ctrl && name === "h")) {
    key.preventDefault()
    store.openShortcuts()
    return
  }
  if (match("toggle-wrap")) {
    key.preventDefault()
    store.toggleWrap()
    return
  }

  // Ctrl+C: copy if selection, else quit (friendly default).
  if (key.ctrl && !key.shift && name === "c") {
    if (store.editor?.hasSelection()) return
    key.preventDefault()
    store.requestQuit()
    return
  }

  // -------------------------------------------------------------------------
  // Sidebar focus.
  // -------------------------------------------------------------------------
  if (state.focus === "sidebar") {
    if (name === "down" || (key.ctrl && name === "j")) {
      key.preventDefault()
      store.moveSidebar(1)
      return
    }
    if (name === "up" || (key.ctrl && name === "k")) {
      key.preventDefault()
      store.moveSidebar(-1)
      return
    }
    if (name === "right" || name === "l") {
      key.preventDefault()
      store.sidebarRight()
      return
    }
    if (name === "left" || name === "h") {
      key.preventDefault()
      store.sidebarLeft()
      return
    }
    if (isReturn(key) || name === "space") {
      key.preventDefault()
      if (state.workspace) store.sidebarEnter()
      else store.openFolderDialog()
      return
    }
    if (name === "tab") {
      key.preventDefault()
      if (state.activeId !== null) store.focusEditor()
      return
    }
    if (name === "escape") {
      key.preventDefault()
      if (state.activeId !== null) store.focusEditor()
      return
    }
    return
  }

  // -------------------------------------------------------------------------
  // Editor focus.
  // -------------------------------------------------------------------------
  if (!state.activeId) return

  if (name === "tab") {
    key.preventDefault()
    if (shift) store.outdent()
    else store.indent()
    return
  }

  if (isReturn(key)) {
    key.preventDefault()
    store.smartNewline()
    return
  }

  if (name === "escape") {
    if (store.editor?.hasSelection()) {
      key.preventDefault()
      store.editor.clearSelection()
    }
    return
  }

  if (!key.ctrl && !key.meta && key.sequence.length === 1) {
    const char = key.sequence
    if (char === "(" || char === "[" || char === "{" || char === '"' || char === "'" || char === "`") {
      key.preventDefault()
      store.insertPair(char)
      return
    }
  }
}
