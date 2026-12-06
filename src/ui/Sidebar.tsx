// File explorer sidebar.
import type { AppState, TermcodeStore } from "../core/store"
import type { Theme } from "../core/theme"
import { fileBadge } from "../core/languages"
import { truncateEnd } from "./atoms"

function selectedPath(state: AppState): string | null {
  const workspace = state.workspace
  if (!workspace) return null
  if (workspace.selected) return workspace.selected
  const tab = state.tabs.find((item) => item.id === state.activeId)
  return tab?.path ?? workspace.root
}

export function Sidebar({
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
  const workspace = state.workspace
  if (!workspace) {
    return (
      <box
        width={width}
        height="100%"
        flexShrink={0}
        flexDirection="column"
        backgroundColor={theme.bgPanel}
        paddingLeft={1}
        paddingRight={1}
      >
        <text fg={theme.fgFaint}>
          <b>EXPLORER</b>
        </text>
        <box height={1} />
        <text fg={theme.fgMuted}>No folder open.</text>
        <text fg={theme.fgFaint}>Press ctrl o to start.</text>
      </box>
    )
  }

  const showFooter = height >= 9
  const rows = store.sidebarRows()
  const listHeight = Math.max(1, height - 2 - (showFooter ? 1 : 0))
  const selected = selectedPath(state)
  const selectedIndex = rows.findIndex((row) => row.node.path === selected)
  const centered = selectedIndex === -1 ? 0 : selectedIndex - Math.floor(listHeight / 2)
  const start = Math.max(0, Math.min(centered, Math.max(0, rows.length - listHeight)))
  const windowRows = rows.slice(start, start + listHeight)
  const selectedRel =
    selected && selected !== workspace.root
      ? selected.slice(workspace.root.length).replace(/^[/\\]/, "")
      : workspace.name

  const action = (label: string, hint: string, run: () => void) => (
    <box
      key={hint}
      height={1}
      paddingLeft={1}
      paddingRight={1}
      onMouseDown={run}
      flexShrink={0}
    >
      <text fg={theme.fgFaint}>{label}</text>
    </box>
  )

  return (
    <box
      width={width}
      height="100%"
      flexShrink={0}
      flexDirection="column"
      backgroundColor={theme.bgPanel}
    >
      <box
        height={1}
        flexShrink={0}
        flexDirection="row"
        alignItems="center"
        paddingLeft={1}
        paddingRight={1}
        backgroundColor={theme.bgDeep}
      >
        <text fg={theme.fgFaint}>
          <b>EXPLORER</b>
        </text>
        <box flexGrow={1} />
        {width >= 26 ? action("+", "new-file", () => store.newTab()) : null}
        {action("⟳", "refresh", () => void store.refreshWorkspace())}
        {width >= 24 ? action("…", "open-folder", () => store.openFolderDialog()) : null}
      </box>

      <box
        height={1}
        flexShrink={0}
        flexDirection="row"
        alignItems="center"
        paddingLeft={1}
        paddingRight={1}
        backgroundColor={selected === workspace.root ? theme.bgActive : theme.bgPanel}
        onMouseDown={() => store.selectTree(workspace.root)}
      >
        <text fg={theme.accent}>▾ </text>
        <text fg={selected === workspace.root ? theme.fg : theme.fgMuted}>
          <b>{truncateEnd(workspace.name, Math.max(4, width - 4))}</b>
        </text>
      </box>

      <box flexGrow={1} flexDirection="column" overflow="hidden">
        {windowRows.map(({ node, depth }) => {
          const isSelected = node.path === selected
          const badge = fileBadge(node.name)
          const indent = 1 + depth * 2
          const nameWidth = Math.max(4, width - indent - 5)
          return (
            <box
              key={node.path}
              height={1}
              flexShrink={0}
              flexDirection="row"
              alignItems="center"
              backgroundColor={isSelected ? theme.bgActive : undefined}
              paddingLeft={indent}
              paddingRight={1}
              onMouseDown={() => {
                store.selectTree(node.path)
                if (node.dir) void store.toggleDir(node.path)
                else void store.openFile(node.path)
              }}
            >
              {isSelected ? <text fg={theme.accent}>▏</text> : <text> </text>}
              {node.dir ? (
                <text fg={workspace.expanded.has(node.path) ? theme.accent : theme.fgFaint}>
                  {workspace.expanded.has(node.path) ? "▾ " : "▸ "}
                </text>
              ) : (
                <text fg={toneOf(theme, badge.tone)} attributes={1}>
                  {badge.text + " "}
                </text>
              )}
              <text fg={isSelected ? theme.fg : node.dir ? theme.fgMuted : theme.fg}>
                {truncateEnd(node.name, nameWidth)}
              </text>
            </box>
          )
        })}
        {rows.length === 0 ? (
          <box height={1} paddingLeft={1}>
            <text fg={theme.fgFaint}>empty folder</text>
          </box>
        ) : null}
      </box>

      {showFooter ? (
        <box
          height={1}
          flexShrink={0}
          flexDirection="row"
          alignItems="center"
          paddingLeft={1}
          paddingRight={1}
          backgroundColor={theme.bgDeep}
        >
          <text fg={theme.fgFaint}>{truncateEnd(selectedRel, Math.max(4, width - 9))}</text>
          <box flexGrow={1} />
          <text fg={workspace.indexing ? theme.accent : theme.fgFaint}>
            {workspace.indexing ? "●" : String(workspace.files.length)}
          </text>
        </box>
      ) : null}
    </box>
  )
}

function toneOf(theme: Theme, tone: string): string {
  switch (tone) {
    case "blue":
      return theme.blue
    case "yellow":
      return theme.yellow
    case "green":
      return theme.green
    case "purple":
      return theme.purple
    case "orange":
      return theme.orange
    case "red":
      return theme.red
    case "cyan":
      return theme.cyan
    default:
      return theme.fgMuted
  }
}
