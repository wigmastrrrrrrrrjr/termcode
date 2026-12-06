// Open file tabs.
import type { TermcodeStore, Tab } from "../core/store"
import type { Theme } from "../core/theme"

function isActive(tab: Tab, activeId: number | null): boolean {
  return tab.id === activeId
}

export function TabBar({
  theme,
  tabs,
  activeId,
  store,
}: {
  theme: Theme
  tabs: Tab[]
  activeId: number | null
  store: TermcodeStore
}) {
  return (
    <box
      height={1}
      flexShrink={0}
      flexDirection="row"
      alignItems="center"
      backgroundColor={theme.bgDeep}
      paddingLeft={1}
    >
      {tabs.map((tab) => {
        const active = isActive(tab, activeId)
        return (
          <box
            key={tab.id}
            flexDirection="row"
            height={1}
            backgroundColor={active ? theme.bg : theme.bgDeep}
          >
            <box
              flexDirection="row"
              height={1}
              paddingLeft={1}
              paddingRight={1}
              onMouseDown={() => store.activateTab(tab.id)}
            >
              <text fg={active ? theme.fg : theme.fgMuted}>
                {tab.dirty ? <span fg={theme.orange}>● </span> : null}
                {tab.name}
              </text>
            </box>
            <box
              height={1}
              paddingRight={1}
              onMouseDown={() => store.closeTab(tab.id)}
            >
              <text fg={active ? theme.fgMuted : theme.fgFaint}>×</text>
            </box>
          </box>
        )
      })}
      <box
        height={1}
        paddingLeft={1}
        paddingRight={1}
        onMouseDown={() => store.newTab()}
      >
        <text fg={theme.fgFaint}>+</text>
      </box>
      <box flexGrow={1} />
    </box>
  )
}
