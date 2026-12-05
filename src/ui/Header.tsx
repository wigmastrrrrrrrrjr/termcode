import type { Theme } from "../core/theme"
import { Kbd } from "./atoms"

export function Header({
  theme,
  project,
  width,
}: {
  theme: Theme
  project: string | null
  width: number
}) {
  const showFileHint = width >= 66
  const showHelpHint = width >= 86
  const showTheme = width >= 52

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
      <text fg={theme.accent}>◆ </text>
      <text fg={theme.fg}>
        <b>term</b>
      </text>
      <text fg={theme.accent}>
        <b>code</b>
      </text>
      <text fg={theme.fgFaint}>{"   "}</text>
      <text fg={project ? theme.fgMuted : theme.fgFaint}>{project ?? "no folder open"}</text>
      <box flexGrow={1} />
      {showFileHint ? (
        <text>
          <Kbd theme={theme}>ctrl p</Kbd>
          <span fg={theme.fgFaint}>{" files   "}</span>
        </text>
      ) : null}
      {showHelpHint ? (
        <text>
          <Kbd theme={theme}>F1</Kbd>
          <span fg={theme.fgFaint}>{" help   "}</span>
        </text>
      ) : null}
      {showTheme ? <text fg={theme.fgFaint}>{theme.label.toLowerCase()}</text> : null}
    </box>
  )
}
