// Bottom status bar: cursor, language, messages.
import type { AppState } from "../core/store"
import type { Theme } from "../core/theme"
import { spacing } from "./atoms"

function indentLabel(tab: { indentUnit: string } | null): string {
  if (!tab) return ""
  if (tab.indentUnit === "\t") return "Tabs"
  return `Spaces: ${tab.indentUnit.length}`
}

export function StatusBar({
  theme,
  state,
  width,
}: {
  theme: Theme
  state: AppState
  width: number
}) {
  const tab = state.tabs.find((item) => item.id === state.activeId) ?? null
  const project = state.workspace?.name ?? "welcome"
  const showDetail = width >= 62
  const showEncoding = width >= 82
  const status = state.workspace?.indexing ? "indexing" : project

  return (
    <box
      height={1}
      flexShrink={0}
      flexDirection="row"
      alignItems="center"
      backgroundColor={theme.bgPanel}
      paddingLeft={1}
      paddingRight={1}
    >
      <text fg={theme.accent}>●</text>
      <text fg={theme.fgFaint}> </text>
      <text fg={theme.fgMuted}>{status}</text>
      <box flexGrow={1} />
      {tab ? (
        <text>
          {tab.dirty ? <span fg={theme.orange}>unsaved{spacing(2)}</span> : null}
          <span fg={theme.fgMuted}>{tab.language.label}</span>
          {showDetail ? <span fg={theme.fgFaint}>{`${spacing(2)}${indentLabel(tab)}`}</span> : null}
          {showEncoding ? (
            <span fg={theme.fgFaint}>{`${spacing(2)}UTF-8${spacing(2)}${tab.eol === "\r\n" ? "CRLF" : "LF"}`}</span>
          ) : null}
          {tab.large ? <span fg={theme.orange}>{`${spacing(2)}windowed ${tab.large.startLine + 1}-${tab.large.endLine}/${tab.large.totalLines}`}</span> : null}
          <span fg={theme.fgFaint}>{`${spacing(2)}Ln ${tab.large ? tab.large.startLine + state.cursor.line : state.cursor.line}, Col ${state.cursor.col}`}</span>
        </text>
      ) : (
        <text fg={theme.fgFaint}>{`Ctrl+P open · F1 help`}</text>
      )}
    </box>
  )
}
