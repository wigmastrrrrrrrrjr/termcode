// Welcome screen shown when no file is open.
import { basename } from "path"
import type { AppState, TermcodeStore } from "../core/store"
import type { Theme } from "../core/theme"
import { recentFilesExisting, recentWorkspacesExisting, displayPath } from "../core/fs"
import { fileBadge } from "../core/languages"
import { Kbd, truncateEnd, truncateMiddle } from "./atoms"

export function Welcome({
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
  const showLogo = width >= 58 && height >= 22
  const showRecents = height >= 20
  const panelWidth = Math.min(Math.max(38, width - 14), 64)

  const actions: { label: string; key: string; run: () => void }[] = workspace
    ? [
        { label: "Quick open a file", key: "ctrl p", run: () => store.openPalette("files") },
        { label: "New untitled file", key: "ctrl n", run: () => store.newTab() },
        { label: "Command palette", key: "ctrl ⇧ p", run: () => store.openCommandCenter() },
        { label: "Open another folder", key: "ctrl o", run: () => store.openFolderDialog() },
      ]
    : [
        { label: "Open a folder", key: "ctrl o", run: () => store.openFolderDialog() },
        { label: "New untitled file", key: "ctrl n", run: () => store.newTab() },
        { label: "Command palette", key: "ctrl ⇧ p", run: () => store.openCommandCenter() },
      ]

  const recentWorkspaces = recentWorkspacesExisting(state.session)
    .filter((entry) => entry.path !== workspace?.root)
    .slice(0, showRecents ? 3 : 0)
  const recentFiles = recentFilesExisting(state.session, workspace?.root ?? null).slice(
    0,
    showRecents ? 4 : 0,
  )

  return (
    <box
      flexGrow={1}
      width="100%"
      height="100%"
      flexDirection="column"
      alignItems="center"
      justifyContent="center"
      backgroundColor={theme.bg}
      paddingLeft={2}
      paddingRight={2}
      overflow="hidden"
    >
      {showLogo ? (
        <ascii-font
          text="Tcode"
          font="tiny"
          color={[theme.accent, theme.accentStrong, theme.blue]}
          backgroundColor={theme.bg}
        />
      ) : (
        <text>
          <span fg={theme.accent} attributes={1}>
            term
          </span>
          <span fg={theme.accentStrong} attributes={1}>
            code
          </span>
        </text>
      )}
      <text fg={theme.fgMuted}>Tcode. a tiny terminal code editor</text>
      {workspace ? (
        <text fg={theme.fgFaint}>
          {"project  "}
          <span fg={theme.fgMuted}>{workspace.name}</span>
          {`  ·  ${workspace.files.length} files`}
        </text>
      ) : (
        <text fg={theme.fgFaint}>Open a folder or create a file to start.</text>
      )}
      <box height={1} />

      <box
        width={panelWidth}
        flexShrink={0}
        flexDirection="column"
        border
        borderStyle="rounded"
        borderColor={theme.border}
        backgroundColor={theme.bgPanel}
        paddingBottom={1}
      >
        <box height={1} paddingLeft={1} paddingRight={1} paddingTop={0}>
          <text fg={theme.fgFaint}>
            <b>GET STARTED</b>
          </text>
        </box>
        {actions.map((action) => (
          <box
            key={action.key}
            height={1}
            flexShrink={0}
            flexDirection="row"
            alignItems="center"
            paddingLeft={1}
            paddingRight={1}
            onMouseDown={action.run}
          >
            <text fg={theme.accent}>› </text>
            <text fg={theme.fg}>{action.label}</text>
            <box flexGrow={1} />
            <text>
              <Kbd theme={theme}>{action.key}</Kbd>
            </text>
          </box>
        ))}
      </box>

      {recentWorkspaces.length > 0 || recentFiles.length > 0 ? (
        <>
          <box height={1} />
          <box width={panelWidth} flexShrink={0} flexDirection="column">
            <box height={1} paddingLeft={1}>
              <text fg={theme.fgFaint}>
                <b>RECENT</b>
              </text>
            </box>
            {recentWorkspaces.map((entry) => (
              <box
                key={entry.path}
                height={1}
                flexDirection="row"
                alignItems="center"
                paddingLeft={1}
                paddingRight={1}
                onMouseDown={() => void store.openTarget(entry.path)}
              >
                <text fg={theme.yellow}>▸ </text>
                <text fg={theme.fg}>{truncateEnd(basename(entry.path), 28)}</text>
                <text fg={theme.fgFaint}>{`  ${truncateMiddle(displayPath(entry.path), Math.max(8, panelWidth - 34))}`}</text>
              </box>
            ))}
            {recentFiles.map((entry) => {
              const badge = fileBadge(entry.path)
              return (
                <box
                  key={entry.path}
                  height={1}
                  flexDirection="row"
                  alignItems="center"
                  paddingLeft={1}
                  paddingRight={1}
                  onMouseDown={() => void store.openFile(entry.path)}
                >
                  <text fg={badgeColor(theme, badge.tone)} attributes={1}>
                    {badge.text + " "}
                  </text>
                  <text fg={theme.fg}>{truncateEnd(basename(entry.path), 26)}</text>
                  <text fg={theme.fgFaint}>
                    {`  ${truncateMiddle(displayPath(entry.path), Math.max(8, panelWidth - 36))}`}
                  </text>
                </box>
              )
            })}
          </box>
        </>
      ) : null}

      {height >= 16 ? (
        <box height={1} flexShrink={0} marginTop={1}>
          <text fg={theme.fgFaint}>
            <span fg={theme.fgMuted}>F1</span> shortcuts
            {"   "}
            <span fg={theme.fgMuted}>ctrl p</span> files
            {"   "}
            <span fg={theme.fgMuted}>ctrl q</span> quit
          </text>
        </box>
      ) : null}
    </box>
  )
}

function badgeColor(theme: Theme, tone: string): string {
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
