// Modal overlays: palette, prompts, help, shortcuts, mods.
import { useEffect, useRef } from "react"
import type { ReactNode } from "react"
import type { InputRenderable } from "@opentui/core"
import type { AppState, TermcodeStore } from "../core/store"
import { loadTheme, type Theme } from "../core/theme"
import { paletteItems } from "../core/palette"
import { fileBadge } from "../core/languages"
import { bindingFor, displayBinding, KEYBINDINGS } from "../core/keymap"
import { Kbd, toneColor, truncateEnd, truncateMiddle, type Tone } from "./atoms"

const MODE_LABEL: Record<string, string> = {
  files: "Quick open",
  commands: "Command palette",
  theme: "Color theme",
}

const MODE_FOOTER: Record<string, string> = {
  files: "files",
  commands: "commands",
  theme: "themes",
}

export function OverlayHost({
  theme,
  state,
  store,
  width,
  height,
}: {
  theme: Theme
  state: AppState
  store: TermcodeStore
  width: number
  height: number
}) {
  const overlay = state.overlay
  const modal =
    overlay.kind !== "none" && overlay.kind !== "find" ? (
      <box
        position="absolute"
        top={0}
        left={0}
        width="100%"
        height="100%"
        alignItems="center"
        justifyContent="center"
      >
        {overlay.kind === "palette" ? (
          <PalettePanel theme={theme} state={state} store={store} width={width} height={height} />
        ) : null}
        {overlay.kind === "goto" ? (
          <PromptPanel
            theme={theme}
            title="Go to line"
            helper="Jump to a line in this file"
            value={overlay.query}
            placeholder="line number"
            footer="⏎ go   esc cancel"
            width={width}
            onInput={(value) => store.updateOverlayInput(value)}
          />
        ) : null}
        {overlay.kind === "open-folder" ? (
          <PromptPanel
            theme={theme}
            title="Open folder"
            helper="Type a folder path  -  blank means this directory"
            value={overlay.value}
            placeholder="/path/to/folder"
            error={overlay.error}
            footer="⏎ open   esc cancel"
            width={width}
            onInput={(value) => store.updateOverlayInput(value)}
          />
        ) : null}
        {overlay.kind === "save-as" ? (
          <PromptPanel
            theme={theme}
            title="Save as"
            helper="Choose where to save this buffer"
            value={overlay.value}
            placeholder="path/to/file.ts"
            error={overlay.error}
            footer="⏎ save   esc cancel"
            width={width}
            onInput={(value) => store.updateOverlayInput(value)}
          />
        ) : null}
        {overlay.kind === "confirm-close" ? (
          <ConfirmPanel
            theme={theme}
            store={store}
            state={state}
            tabId={overlay.tabId}
            width={width}
          />
        ) : null}
        {overlay.kind === "confirm-quit" ? (
          <QuitPanel theme={theme} store={store} state={state} width={width} />
        ) : null}
        {overlay.kind === "help" ? (
          <HelpPanel theme={theme} store={store} width={width} height={height} />
        ) : null}
        {overlay.kind === "shortcuts" ? (
          <ShortcutsPanel theme={theme} state={state} store={store} width={width} height={height} />
        ) : null}
        {overlay.kind === "confirm-update" ? (
          <UpdatePanel theme={theme} overlay={overlay} width={width} />
        ) : null}
        {overlay.kind === "run-output" ? (
          <RunOutputPanel theme={theme} overlay={overlay} width={width} height={height} />
        ) : null}
        {overlay.kind === "confirm-dev-updates" ? (
          <DevUpdatesPanel theme={theme} width={width} />
        ) : null}
        {overlay.kind === "mods" ? (
          <ModsPanel theme={theme} store={store} index={overlay.index} width={width} height={height} />
        ) : null}
      </box>
    ) : null

  return (
    <>
      {modal}
      {state.toast ? <Toast theme={theme} toast={state.toast} width={width} /> : null}
    </>
  )
}

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------

function PalettePanel({
  theme,
  state,
  store,
  width,
  height,
}: {
  theme: Theme
  state: AppState
  store: TermcodeStore
  width: number
  height: number
}) {
  const overlay = state.overlay
  const rows = paletteItems(state)
  const mode = overlay.kind === "palette" ? overlay.mode : "files"
  const index = overlay.kind === "palette" ? overlay.index : 0
  const query = overlay.kind === "palette" ? overlay.query : ""

  const panelWidth = Math.max(28, Math.min(width - 6, 78))
  const panelHeight = Math.max(7, Math.min(height - 4, 18))
  const capacity = Math.max(1, panelHeight - 4)
  let start = Math.max(0, index - capacity + 1)
  start = Math.min(start, Math.max(0, rows.length - capacity))
  const visible = rows.slice(start, start + capacity)

  return (
    <box
      width={panelWidth}
      height={panelHeight}
      flexDirection="column"
      border
      borderStyle="rounded"
      borderColor={theme.borderStrong}
      backgroundColor={theme.bgPanel}
      title={` ${MODE_LABEL[mode] ?? "Search"} `}
      titleColor={theme.fgFaint}
      titleAlignment="left"
      paddingLeft={1}
      paddingRight={1}
      overflow="hidden"
    >
      <box height={1} flexShrink={0} flexDirection="row" alignItems="center" backgroundColor={theme.bgDeep}>
        <text fg={theme.accent}>❯ </text>
        <box flexGrow={1} height={1}>
          <OverlayInput
            key={mode}
            theme={theme}
            initial={query}
            placeholder={mode === "files" ? "type a file name…" : "type a command…"}
            onInput={(value) => store.updateOverlayInput(value)}
          />
        </box>
      </box>

      <box flexGrow={1} flexDirection="column" overflow="hidden">
        {visible.length === 0 ? (
          <box height={1} paddingLeft={1} paddingTop={1}>
            <text fg={theme.fgFaint}>no matches</text>
          </box>
        ) : null}
        {visible.map((row, offset) => {
          const selected = start + offset === index
          const onPress = () => store.overlayChoose(start + offset)
          if (row.item.kind === "file") {
            const name = row.item.rel.split("/").pop() ?? row.item.rel
            const dir = row.item.rel.slice(0, Math.max(0, row.item.rel.length - name.length - 1))
            const nameStart = row.item.rel.length - name.length
            const local = row.indices.filter((value) => value >= nameStart).map((value) => value - nameStart)
            return (
              <box
                key={row.item.path}
                height={1}
                flexShrink={0}
                flexDirection="row"
                alignItems="center"
                backgroundColor={selected ? theme.bgActive : undefined}
                onMouseDown={onPress}
              >
                <PaletteCursor theme={theme} selected={selected} />
                <text fg={toneColor(theme, row.item.badge.tone as Tone)} attributes={1}>
                  {row.item.badge.text}
                </text>
                <text fg={theme.fgFaint}>{"  "}</text>
                <text fg={selected ? theme.fg : theme.fgMuted}>
                  <MatchText text={name} indices={local} base={selected ? theme.fg : theme.fgMuted} hit={theme.accent} />
                </text>
                {dir && panelWidth >= 54 ? (
                  <text fg={theme.fgFaint}>{`   ${truncateMiddle(dir, Math.max(6, panelWidth - name.length - 14))}`}</text>
                ) : null}
              </box>
            )
          }
          if (row.item.kind === "theme") {
            const preview = loadTheme(row.item.id)
            return (
              <box
                key={`theme-${row.item.id}`}
                height={1}
                flexShrink={0}
                flexDirection="row"
                alignItems="center"
                backgroundColor={selected ? theme.bgActive : undefined}
                onMouseDown={onPress}
              >
                <PaletteCursor theme={theme} selected={selected} />
                <text>
                  <span bg={preview.bg}>{"  "}</span>
                  <span bg={preview.fgMuted}>{"  "}</span>
                  <span bg={preview.accent}>{"  "}</span>
                  <span bg={preview.orange}>{"  "}</span>
                  {"  "}
                </text>
                <text fg={selected ? theme.fg : theme.fgMuted}>
                  <MatchText
                    text={row.item.label}
                    indices={row.indices}
                    base={selected ? theme.fg : theme.fgMuted}
                    hit={theme.accent}
                  />
                </text>
                <box flexGrow={1} />
                {row.item.active ? <text fg={theme.accent}>active</text> : null}
              </box>
            )
          }
          const command = row.item.command
          return (
            <box
              key={command.id}
              height={1}
              flexShrink={0}
              flexDirection="row"
              alignItems="center"
              backgroundColor={selected ? theme.bgActive : undefined}
              onMouseDown={onPress}
            >
              <PaletteCursor theme={theme} selected={selected} />
              <text fg={selected ? theme.accent : theme.fgFaint}>❯ </text>
              <text fg={selected ? theme.fg : theme.fgMuted}>
                <MatchText
                  text={command.label}
                  indices={row.indices.filter((value) => value < command.label.length)}
                  base={selected ? theme.fg : theme.fgMuted}
                  hit={theme.accent}
                />
              </text>
              <box flexGrow={1} />
              {command.shortcut && panelWidth >= 52 ? (
                <text fg={theme.fgFaint}>{`${command.shortcut}  `}</text>
              ) : null}
            </box>
          )
        })}
      </box>

      <box height={1} flexShrink={0} flexDirection="row" alignItems="center" backgroundColor={theme.bgDeep}>
        <text fg={theme.fgFaint}>{"↑↓ move   ⏎ open   esc close"}</text>
        <box flexGrow={1} />
        <text fg={theme.fgFaint}>{`${rows.length} ${MODE_FOOTER[mode] ?? ""}  `}</text>
      </box>
    </box>
  )
}

function PaletteCursor({ theme, selected }: { theme: Theme; selected: boolean }) {
  return <text fg={theme.accent}>{selected ? "▏" : " "}</text>
}

function MatchText({
  text,
  indices,
  base,
  hit,
}: {
  text: string
  indices: number[]
  base: string
  hit: string
}) {
  if (indices.length === 0) return <span fg={base}>{text}</span>
  const marks = new Set(indices.filter((value) => value >= 0 && value < text.length))
  const parts: ReactNode[] = []
  let buffer = ""
  let highlighted = false
  let key = 0
  const flush = () => {
    if (!buffer) return
    parts.push(
      <span key={key++} fg={highlighted ? hit : base} attributes={highlighted ? 1 : 0}>
        {buffer}
      </span>,
    )
    buffer = ""
  }
  for (let i = 0; i < text.length; i++) {
    const now = marks.has(i)
    if (now !== highlighted) {
      flush()
      highlighted = now
    }
    buffer += text[i]
  }
  flush()
  return <>{parts}</>
}

// ---------------------------------------------------------------------------
// Prompts
// ---------------------------------------------------------------------------

function PromptPanel({
  theme,
  title,
  helper,
  value,
  placeholder,
  error,
  footer,
  width,
  onInput,
}: {
  theme: Theme
  title: string
  helper: string
  value: string
  placeholder: string
  error?: string | null
  footer: string
  width: number
  onInput: (value: string) => void
}) {
  const panelWidth = Math.max(30, Math.min(width - 8, 68))
  const height = error ? 7 : 6

  return (
    <box
      width={panelWidth}
      height={height}
      flexDirection="column"
      border
      borderStyle="rounded"
      borderColor={theme.borderStrong}
      backgroundColor={theme.bgPanel}
      title={` ${title} `}
      titleColor={theme.accent}
      titleAlignment="left"
      paddingLeft={1}
      paddingRight={1}
      overflow="hidden"
    >
      <box height={1} flexShrink={0}>
        <text fg={theme.fgFaint}>{truncateEnd(helper, panelWidth - 4)}</text>
      </box>
      <box
        height={1}
        flexShrink={0}
        flexDirection="row"
        alignItems="center"
        backgroundColor={theme.bgDeep}
      >
        <text fg={theme.accent}>❯ </text>
        <box flexGrow={1} height={1}>
          <OverlayInput theme={theme} initial={value} placeholder={placeholder} onInput={onInput} />
        </box>
      </box>
      {error ? (
        <box height={1} flexShrink={0}>
          <text fg={theme.red}>{truncateEnd(error, panelWidth - 4)}</text>
        </box>
      ) : (
        <box height={1} flexShrink={0} />
      )}
      <box height={1} flexShrink={0}>
        <text fg={theme.fgFaint}>{footer}</text>
      </box>
    </box>
  )
}

function OverlayInput({
  theme,
  initial,
  placeholder,
  onInput,
}: {
  theme: Theme
  initial: string
  placeholder: string
  onInput: (value: string) => void
}) {
  const ref = useRef<InputRenderable | null>(null)
  useEffect(() => {
    const input = ref.current
    if (!input) return
    input.editBuffer.setCursorByOffset(input.plainText.length)
  }, [])
  return (
    <input
      ref={ref}
      width="100%"
      focused
      value={initial}
      placeholder={placeholder}
      backgroundColor={theme.bgDeep}
      focusedBackgroundColor={theme.bgDeep}
      textColor={theme.fg}
      focusedTextColor={theme.fg}
      cursorColor={theme.accent}
      placeholderColor={theme.fgFaint}
      onInput={onInput}
    />
  )
}

// ---------------------------------------------------------------------------
// Confirmations
// ---------------------------------------------------------------------------

function ConfirmPanel({
  theme,
  state,
  store,
  tabId,
  width,
}: {
  theme: Theme
  state: AppState
  store: TermcodeStore
  tabId: number
  width: number
}) {
  const tab = state.tabs.find((item) => item.id === tabId)
  const panelWidth = Math.max(34, Math.min(width - 8, 58))

  return (
    <box
      width={panelWidth}
      height={7}
      flexDirection="column"
      border
      borderStyle="rounded"
      borderColor={theme.orange}
      backgroundColor={theme.bgPanel}
      title=" Unsaved changes "
      titleColor={theme.orange}
      titleAlignment="left"
      paddingLeft={2}
      paddingRight={2}
      overflow="hidden"
    >
      <box height={1} flexShrink={0} />
      <box height={1} flexShrink={0}>
        <text fg={theme.fg}>
          {truncateEnd(tab ? `Save changes to ${tab.name}?` : "Save changes?", panelWidth - 6)}
        </text>
      </box>
      <box height={1} flexShrink={0}>
        <text fg={theme.fgFaint}>
          {truncateEnd(tab?.rel || "This file", panelWidth - 6)} · unsaved
        </text>
      </box>
      <box height={1} flexShrink={0} />
      <box height={1} flexShrink={0} flexDirection="row" alignItems="center">
        <Choice theme={theme} kbd="S" label="save" tone={theme.accent} onPress={() => store.confirmCloseSave()} />
        <text>{"  "}</text>
        <Choice theme={theme} kbd="D" label="discard" tone={theme.red} onPress={() => store.confirmCloseDiscard()} />
        <text>{"  "}</text>
        <Choice theme={theme} kbd="esc" label="cancel" tone={theme.fgMuted} onPress={() => store.closeOverlay()} />
      </box>
    </box>
  )
}

function QuitPanel({
  theme,
  state,
  store,
  width,
}: {
  theme: Theme
  state: AppState
  store: TermcodeStore
  width: number
}) {
  const dirty = state.tabs.filter((tab) => tab.dirty).length
  const panelWidth = Math.max(34, Math.min(width - 8, 60))

  return (
    <box
      width={panelWidth}
      height={7}
      flexDirection="column"
      border
      borderStyle="rounded"
      borderColor={theme.orange}
      backgroundColor={theme.bgPanel}
      title=" Quit termcode? "
      titleColor={theme.orange}
      titleAlignment="left"
      paddingLeft={2}
      paddingRight={2}
      overflow="hidden"
    >
      <box height={1} flexShrink={0} />
      <box height={1} flexShrink={0}>
        <text fg={theme.fg}>
          {dirty === 1 ? "One file has unsaved changes." : `${dirty} files have unsaved changes.`}
        </text>
      </box>
      <box height={1} flexShrink={0}>
        <text fg={theme.fgFaint}>Save everything before leaving?</text>
      </box>
      <box height={1} flexShrink={0} />
      <box height={1} flexShrink={0} flexDirection="row" alignItems="center">
        <Choice theme={theme} kbd="S" label="save all" tone={theme.accent} onPress={() => void store.saveAllAndQuit()} />
        <text>{"  "}</text>
        <Choice theme={theme} kbd="D" label="discard" tone={theme.red} onPress={() => store.confirmQuitDiscard()} />
        <text>{"  "}</text>
        <Choice theme={theme} kbd="esc" label="cancel" tone={theme.fgMuted} onPress={() => store.closeOverlay()} />
      </box>
    </box>
  )
}

function Choice({
  theme,
  kbd,
  label,
  tone,
  onPress,
}: {
  theme: Theme
  kbd: string
  label: string
  tone: string
  onPress: () => void
}) {
  return (
    <box height={1} flexDirection="row" alignItems="center" onMouseDown={onPress}>
      <text>
        <Kbd theme={theme}>{kbd}</Kbd>
      </text>
      <text fg={tone}>{` ${label}`}</text>
    </box>
  )
}

// ---------------------------------------------------------------------------
// Help
// ---------------------------------------------------------------------------

const HELP_GROUPS: { title: string; items: [string, string][] }[] = [
  {
    title: "NAVIGATE",
    items: [
      ["Ctrl P", "Quick open file"],
      ["Ctrl ⇧ P", "Command palette"],
      ["Ctrl B", "Toggle sidebar"],
      ["Ctrl G", "Go to line"],
      ["F1", "This help"],
    ],
  },
  {
    title: "EDIT",
    items: [
      ["Ctrl S", "Save"],
      ["Ctrl ⇧ S", "Save as"],
      ["Ctrl F", "Find in file"],
      ["Ctrl /", "Toggle comment"],
      ["Alt Z", "Word wrap"],
      ["Tab", "Indent selection"],
      ["Shift Tab", "Outdent selection"],
    ],
  },
  {
    title: "FILES",
    items: [
      ["Ctrl N", "New file"],
      ["Ctrl W", "Close tab"],
      ["Ctrl O", "Open folder"],
      ["Ctrl Q", "Quit"],
      ["Esc", "Close dialogs"],
    ],
  },
  {
    title: "EDITOR",
    items: [
      ["Ctrl Z", "Undo"],
      ["Ctrl ⇧ Z", "Redo"],
      ["Ctrl C", "Copy"],
      ["Ctrl V", "Paste"],
      ["Ctrl A", "Select all"],
    ],
  },
]

function HelpPanel({
  theme,
  store,
  width,
  height,
}: {
  theme: Theme
  store: TermcodeStore
  width: number
  height: number
}) {
  const panelWidth = Math.max(44, Math.min(width - 6, 94))
  const panelHeight = Math.max(10, Math.min(height - 4, 23))
  const twoColumns = panelWidth >= 80 && panelHeight >= 14

  return (
    <box
      width={panelWidth}
      height={panelHeight}
      flexDirection="column"
      border
      borderStyle="rounded"
      borderColor={theme.borderStrong}
      backgroundColor={theme.bgPanel}
      title=" Keyboard shortcuts "
      titleColor={theme.accent}
      titleAlignment="left"
      paddingLeft={2}
      paddingRight={2}
      paddingTop={1}
      overflow="hidden"
    >
      <box flexGrow={1} flexDirection={twoColumns ? "row" : "column"} columnGap={twoColumns ? 4 : 0} overflow="hidden">
        {(twoColumns ? [HELP_GROUPS.slice(0, 2), HELP_GROUPS.slice(2)] : [HELP_GROUPS]).map(
          (column, columnIndex) => (
            <box key={columnIndex} flexDirection="column" flexGrow={1} overflow="hidden">
              {column.map((group, groupIndex) => (
                <box key={group.title} flexDirection="column" flexShrink={0} marginTop={groupIndex === 0 ? 0 : 1}>
                  <box height={1} flexShrink={0}>
                    <text fg={theme.fgFaint}>
                      <b>{group.title}</b>
                    </text>
                  </box>
                  {group.items.map(([keys, description]) => (
                    <box key={keys} height={1} flexShrink={0} flexDirection="row">
                      <box width={13} flexShrink={0}>
                        <text fg={theme.accent}>{keys}</text>
                      </box>
                      <text fg={theme.fgMuted}>{description}</text>
                    </box>
                  ))}
                </box>
              ))}
            </box>
          ),
        )}
      </box>
      <box height={1} flexShrink={0} flexDirection="row">
        <text fg={theme.fgFaint}>Esc or F1 closes this panel</text>
        <box flexGrow={1} />
        <box onMouseDown={() => store.closeOverlay()}>
          <text fg={theme.fgMuted}>close</text>
        </box>
      </box>
    </box>
  )
}

// ---------------------------------------------------------------------------
// Shortcuts / keybindings editor
// ---------------------------------------------------------------------------

function ShortcutsPanel({
  theme,
  state,
  store,
  width,
  height,
}: {
  theme: Theme
  state: AppState
  store: TermcodeStore
  width: number
  height: number
}) {
  const overlay = state.overlay
  if (overlay.kind !== "shortcuts") return null
  const panelWidth = Math.max(44, Math.min(width - 6, 92))
  const panelHeight = Math.max(10, Math.min(height - 4, 24))
  const visibleRows = Math.max(1, panelHeight - 7)
  const start = Math.max(0, Math.min(overlay.index - Math.floor(visibleRows / 2), Math.max(0, KEYBINDINGS.length - visibleRows)))
  const rows = KEYBINDINGS.slice(start, start + visibleRows)

  return (
    <box width={panelWidth} height={panelHeight} flexDirection="column" border borderStyle="rounded" borderColor={theme.borderStrong} backgroundColor={theme.bgPanel} title=" Shortcuts " titleColor={theme.accent} titleAlignment="left" paddingLeft={1} paddingRight={1} overflow="hidden">
      <box height={1} flexShrink={0} flexDirection="row" paddingLeft={1}>
        <text fg={theme.fgFaint}>{overlay.editing ? "Press a new key combo… (Esc cancels)" : "Enter edit   R reset   Esc close"}</text>
      </box>
      <box height={1} flexShrink={0} />
      <box flexGrow={1} flexDirection="column" overflow="hidden">
        {rows.map((def, i) => {
          const index = start + i
          const selected = index === overlay.index
          const key = displayBinding(bindingFor(state.keymap, def.id))
          return (
            <box key={def.id} height={1} flexShrink={0} flexDirection="row" alignItems="center" backgroundColor={selected ? theme.bgActive : undefined} onMouseDown={() => store.openShortcuts(index)}>
              <text fg={theme.accent}>{selected ? "▏" : " "}</text>
              <box width={Math.max(16, Math.floor(panelWidth * 0.45))} flexShrink={0}>
                <text fg={selected ? theme.fg : theme.fgMuted}>{truncateEnd(def.label, Math.max(10, Math.floor(panelWidth * 0.45) - 1))}</text>
              </box>
              <box width={16} flexShrink={0}>
                <text fg={overlay.editing && selected ? theme.orange : theme.accent}>{overlay.editing && selected ? "press keys…" : key}</text>
              </box>
              <text fg={theme.fgFaint}>{truncateEnd(def.category, Math.max(4, panelWidth - Math.floor(panelWidth * 0.45) - 22))}</text>
            </box>
          )
        })}
      </box>
      {overlay.error ? (
        <box height={1} flexShrink={0} paddingLeft={1}><text fg={theme.red}>{truncateEnd(overlay.error, panelWidth - 4)}</text></box>
      ) : (
        <box height={1} flexShrink={0} paddingLeft={1}><text fg={theme.fgFaint}>Bindings are saved in ~/.config/termcode/session.json</text></box>
      )}
    </box>
  )
}

function UpdatePanel({
  theme,
  overlay,
  width,
}: {
  theme: Theme
  overlay: { version: string; notes: string; core: boolean }
  width: number
}) {
  const panelWidth = Math.max(44, Math.min(width - 8, 72))
  return (
    <box width={panelWidth} height={10} flexDirection="column" border borderStyle="rounded" borderColor={theme.orange} backgroundColor={theme.bgPanel} title=" Update available " titleColor={theme.orange} titleAlignment="left" paddingLeft={2} paddingRight={2} overflow="hidden">
      <box height={1} />
      <text fg={theme.fg}>hey there's an update. would you wanna update your termcode to the latest version?</text>
      <text fg={theme.fgMuted}>{`Version ${overlay.version}${overlay.core ? " (includes core files)" : ""}`}</text>
      <text fg={theme.fgFaint}>{truncateEnd(overlay.notes, panelWidth - 6)}</text>
      <box height={1} />
      <text fg={theme.fgFaint}><span fg={theme.green}>Y/Enter</span><span fg={theme.fgFaint}> update on close   </span><span fg={theme.red}>N/Esc</span><span fg={theme.fgFaint}> not now</span></text>
      <text fg={theme.fgFaint}>when you close the editor the update will run in the background.</text>
    </box>
  )
}

function ModsPanel({ theme, store, index, width, height }: { theme: Theme; store: TermcodeStore; index: number; width: number; height: number }) {
  const mods = store.modsList()
  const panelWidth = Math.max(44, Math.min(width - 8, 86))
  const panelHeight = Math.max(10, Math.min(height - 6, 18))
  const visible = Math.max(1, panelHeight - 7)
  const start = Math.max(0, Math.min(index - Math.floor(visible / 2), Math.max(0, mods.length - visible)))
  const rows = mods.slice(start, start + visible)
  return (
    <box width={panelWidth} height={panelHeight} flexDirection="column" border borderStyle="rounded" borderColor={theme.borderStrong} backgroundColor={theme.bgPanel} title=" Mods " titleColor={theme.accent} titleAlignment="left" paddingLeft={1} paddingRight={1} overflow="hidden">
      <box height={1} flexShrink={0}><text fg={theme.fgFaint}>Drop mod folders or .tcmd files in ~/.termcode/mods</text></box>
      <box height={1} flexShrink={0} />
      {rows.length === 0 ? <box height={1}><text fg={theme.fgFaint}>No mods found. Press n to create an example mod.</text></box> : null}
      {rows.map((mod, i) => {
        const real = start + i
        const active = real === index
        const marker = mod.enabled ? "●" : "○"
        const color = mod.enabled ? theme.green : theme.fgFaint
        return (
          <box key={mod.metaPath} height={1} flexDirection="row" backgroundColor={active ? theme.bgActive : undefined}>
            <text fg={active ? theme.accent : theme.fgFaint}>{active ? "› " : "  "}</text>
            <text fg={color}>{marker} </text>
            <text fg={active ? theme.fg : theme.fgMuted}>{truncateEnd(mod.name, 24)}</text>
            <text fg={theme.fgFaint}> {truncateEnd(mod.version, 10)}</text>
            <text fg={theme.fgFaint}>  {truncateEnd(mod.description ?? mod.dir, panelWidth - 44)}</text>
          </box>
        )
      })}
      <box flexGrow={1} />
      <box height={1} flexShrink={0}><text fg={theme.fgFaint}><span fg={theme.green}>Enter/Space</span> toggle   <span fg={theme.green}>n</span> new example   <span fg={theme.red}>Esc</span> close</text></box>
    </box>
  )
}

function DevUpdatesPanel({ theme, width }: { theme: Theme; width: number }) {
  const panelWidth = Math.max(44, Math.min(width - 8, 76))
  return (
    <box width={panelWidth} height={8} flexDirection="column" border borderStyle="rounded" borderColor={theme.orange} backgroundColor={theme.bgPanel} title=" Developer updates " titleColor={theme.orange} titleAlignment="left" paddingLeft={2} paddingRight={2} overflow="hidden">
      <box height={1} />
      <text fg={theme.fg}>are you sure you want to opt into developer updates. this could be potentially dangerous or damaging to your project files.</text>
      <box height={1} />
      <text fg={theme.fgFaint}><span fg={theme.green}>Y/Enter</span><span fg={theme.fgFaint}> opt in   </span><span fg={theme.red}>N/Esc</span><span fg={theme.fgFaint}> keep off</span></text>
    </box>
  )
}

function RunOutputPanel({
  theme,
  overlay,
  width,
  height,
}: {
  theme: Theme
  overlay: { title: string; output: string; ok: boolean; code: number | null; durationMs: number }
  width: number
  height: number
}) {
  const panelWidth = Math.max(40, Math.min(width - 6, 100))
  const panelHeight = Math.max(8, Math.min(height - 4, 24))
  const lines = overlay.output.replace(/\r\n/g, "\n").split("\n")
  const maxLines = Math.max(1, panelHeight - 5)
  const shown = lines.slice(0, maxLines)
  return (
    <box width={panelWidth} height={panelHeight} flexDirection="column" border borderStyle="rounded" borderColor={overlay.ok ? theme.green : theme.red} backgroundColor={theme.bgPanel} title={` ${truncateEnd(overlay.title, panelWidth - 4)} `} titleColor={overlay.ok ? theme.green : theme.red} titleAlignment="left" paddingLeft={1} paddingRight={1} overflow="hidden">
      <box height={1} flexShrink={0} flexDirection="row">
        <text fg={overlay.ok ? theme.green : theme.red}>{overlay.ok ? "exit 0" : `exit ${overlay.code ?? "?"}`}</text>
        <text fg={theme.fgFaint}>{`  ${overlay.durationMs}ms`}</text>
        <box flexGrow={1} />
        <text fg={theme.fgFaint}>Esc close   Ctrl+R rerun</text>
      </box>
      <box flexGrow={1} flexDirection="column" overflow="hidden">
        {shown.map((line, i) => (
          <text key={i} fg={theme.fgMuted}>{truncateEnd(line || " ", panelWidth - 4)}</text>
        ))}
        {lines.length > shown.length ? <text fg={theme.fgFaint}>{`… ${lines.length - shown.length} more lines`}</text> : null}
      </box>
    </box>
  )
}

// ---------------------------------------------------------------------------
// Toast
// ---------------------------------------------------------------------------

function Toast({
  theme,
  toast,
  width,
}: {
  theme: Theme
  toast: AppState["toast"]
  width: number
}) {
  if (!toast) return null
  const color = toast.tone === "ok" ? theme.green : toast.tone === "error" ? theme.red : theme.blue
  const boxWidth = Math.min(Math.max(14, toast.message.length + 5), Math.max(14, width - 2))
  return (
    <box
      position="absolute"
      bottom={1}
      right={1}
      width={boxWidth}
      height={1}
      backgroundColor={theme.bgElevated}
      paddingLeft={1}
      paddingRight={1}
      flexDirection="row"
      alignItems="center"
      overflow="hidden"
    >
      <text fg={color}>● </text>
      <text fg={theme.fg}>{truncateEnd(toast.message, boxWidth - 5)}</text>
    </box>
  )
}
