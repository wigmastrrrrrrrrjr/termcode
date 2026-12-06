// App shell: wires the store into the terminal UI layout.
import { useEffect, useMemo, useSyncExternalStore } from "react"
import { SyntaxStyle } from "@opentui/core"
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react"
import { handleKey } from "./core/keyboard"
import type { TermcodeStore } from "./core/store"
import type { Theme } from "./core/theme"
import { Header } from "./ui/Header"
import { TabBar } from "./ui/TabBar"
import { Sidebar } from "./ui/Sidebar"
import { EditorView } from "./ui/EditorView"
import { Welcome } from "./ui/Welcome"
import { StatusBar } from "./ui/StatusBar"
import { OverlayHost } from "./ui/Overlays"
import { Spinner } from "./ui/atoms"

export function App({ store }: { store: TermcodeStore }) {
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
  const renderer = useRenderer()
  const { width, height } = useTerminalDimensions()
  const theme = state.theme

  const syntaxStyle = useMemo(
    () =>
      SyntaxStyle.fromStyles(
        {
          "tc.line": { bg: theme.bgLine },
          "tc.find": { bg: theme.find },
          "tc.find.current": { bg: theme.findCurrent },
        },
        renderer.nativeScene,
      ),
    [theme.bgLine, theme.find, theme.findCurrent, renderer],
  )

  useEffect(() => {
    return () => {
      try {
        syntaxStyle.destroy()
      } catch {
        // The renderer may already be gone during shutdown.
      }
    }
  }, [syntaxStyle])

  useEffect(() => {
    try {
      renderer.setBackgroundColor(theme.bg)
      renderer.setTerminalTitle("termcode")
    } catch {
      // Test renderers have no terminal session to control.
    }
  }, [renderer, theme.bg])

  useKeyboard((key) => handleKey(store, key))

  const activeTab = state.tabs.find((tab) => tab.id === state.activeId) ?? null
  const showSidebar = state.sidebarOpen && Boolean(state.workspace) && width >= 56
  const sidebarWidth = Math.max(22, Math.min(36, Math.floor(width * 0.24)))
  const showTabs = state.tabs.length > 0
  const bodyHeight = Math.max(3, height - 1 - (showTabs ? 1 : 0) - 1)
  const editorFocused = state.focus === "editor" && state.overlay.kind === "none" && Boolean(activeTab)

  useEffect(() => {
    if (!showSidebar && state.focus === "sidebar" && activeTab) store.focusEditor()
  }, [showSidebar, state.focus, activeTab, store])

  return (
    <box width="100%" height="100%" flexDirection="column" backgroundColor={theme.bg}>
      <Header theme={theme} project={state.workspace?.name ?? null} width={width} />
      {showTabs ? (
        <TabBar theme={theme} tabs={state.tabs} activeId={state.activeId} store={store} />
      ) : null}

      <box flexGrow={1} width="100%" flexDirection="row" overflow="hidden">
        {showSidebar ? (
          <Sidebar
            theme={theme}
            state={state}
            store={store}
            width={sidebarWidth}
            height={bodyHeight}
          />
        ) : null}
        {showSidebar ? <box width={1} height="100%" backgroundColor={theme.border} flexShrink={0} /> : null}
        <box flexGrow={1} height="100%" flexDirection="column" overflow="hidden">
          {state.loadingFile ? (
            <LoadingPane
              theme={theme}
              name={state.loadingFile.name}
              path={state.loadingFile.path}
            />
          ) : activeTab ? (
            <EditorView
              key={activeTab.id}
              theme={theme}
              state={state}
              store={store}
              tab={activeTab}
              syntaxStyle={syntaxStyle}
              focused={editorFocused}
            />
          ) : (
            <Welcome
              theme={theme}
              state={state}
              store={store}
              width={width - (showSidebar ? sidebarWidth + 1 : 0)}
              height={bodyHeight}
            />
          )}
        </box>
      </box>

      <StatusBar theme={theme} state={state} width={width} />
      <OverlayHost theme={theme} state={state} store={store} width={width} height={height} />
    </box>
  )
}

function LoadingPane({
  theme,
  name,
  path,
}: {
  theme: Theme
  name: string
  path: string
}) {
  return (
    <box
      flexGrow={1}
      width="100%"
      height="100%"
      flexDirection="column"
      backgroundColor={theme.bgDeep}
      overflow="hidden"
    >
      <box height={1} flexShrink={0} flexDirection="row" backgroundColor={theme.bgPanel}>
        <text fg={theme.fgFaint}>{"  "}</text>
        <text fg={theme.fgFaint}>{name}</text>
        <box flexGrow={1} />
        <text fg={theme.fgFaint}>{"loading  "}</text>
      </box>
      <box flexGrow={1} flexDirection="row" overflow="hidden">
        <box width={5} flexShrink={0} backgroundColor={theme.bgPanel} />
        <box width={1} flexShrink={0} backgroundColor={theme.border} />
        <box flexGrow={1} alignItems="center" justifyContent="center" backgroundColor={theme.bgDeep}>
          <Spinner theme={theme} dim label={`Loading ${name}`} hint={path} />
        </box>
      </box>
    </box>
  )
}
