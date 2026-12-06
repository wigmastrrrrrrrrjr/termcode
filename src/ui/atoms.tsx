// Small shared UI bits (badges, hints, truncation).
import { useState } from "react"
import type { ReactNode } from "react"
import { useAnimationTick } from "@opentui/react"
import type { Theme } from "../core/theme"

export type Tone = "blue" | "yellow" | "green" | "purple" | "orange" | "red" | "cyan" | "muted"

export function toneColor(theme: Theme, tone: Tone): string {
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
      return theme.fgFaint
  }
}

/** A keycap-ish chip for hint rows, used inside <text>. */
export function Kbd({
  theme,
  children,
  active = false,
}: {
  theme: Theme
  children: ReactNode
  active?: boolean
}) {
  return (
    <span bg={active ? theme.bgActive : theme.bgElevated} fg={active ? theme.fg : theme.fgMuted}>
      {` ${children} `}
    </span>
  )
}

/** A two-character file badge that works without a Nerd Font. */
export function FileBadge({
  theme,
  badge,
}: {
  theme: Theme
  badge: { text: string; tone: Tone }
}) {
  return (
    <span fg={toneColor(theme, badge.tone)} attributes={1}>
      {badge.text}
    </span>
  )
}

export function SectionLabel({ theme, children }: { theme: Theme; children: ReactNode }) {
  return (
    <text fg={theme.fgFaint}>
      <b>{children}</b>
    </text>
  )
}

export function spacing(count: number): string {
  return " ".repeat(Math.max(0, count))
}

export function truncateMiddle(value: string, max: number): string {
  if (value.length <= max) return value
  if (max <= 3) return value.slice(0, max)
  const head = Math.ceil((max - 1) / 2)
  const tail = Math.floor((max - 1) / 2)
  return `${value.slice(0, head)}…${value.slice(value.length - tail)}`
}

export function truncateEnd(value: string, max: number): string {
  if (max <= 0) return ""
  if (value.length <= max) return value
  if (max === 1) return "…"
  return value.slice(0, max - 1) + "…"
}

/**
 * Loading glyph sets. The palette rotates through these while work is in
 * progress, so a wait feels alive instead of stuck on one spinner forever.
 */
const SPINNER_SETS: readonly (readonly string[])[] = [
  ["⠁", "⠂", "⠄", "⡀", "⢀", "⠠", "⠐", "⠈"],
  ["⠋", "⠓", "⠙", "⠚", "⠒", "⠂", "⠂", "⠒", "⠲", "⠴", "⠦", "⠖", "⠒", "⠐", "⠐", "⠒", "⠓", "⠋"],
  ["⠁", "⠁", "⠉", "⠙", "⠚", "⠒", "⠂", "⠂", "⠒", "⠲", "⠴", "⠤", "⠄", "⠄", "⠤", "⠴", "⠲", "⠒", "⠂", "⠂", "⠒", "⠚", "⠙", "⠉", "⠁", "⠁"],
  ["◴", "◷", "◶", "◵"],
  ["◐", "◓", "◑", "◒"],
  ["○", "◔", "◑", "◕", "●"],
  ["·", "•", "●", "•", "·"],
  [".", "..", "...", "...."],
  ["▪", "▫", "▪", "▫"],
  ["⣾", "⣽", "⣻", "⢿", "⡿", "⣟", "⣯", "⣷"],
  ["|", "/", "-", "\\"],
  ["-", "\\", "|", "/"],
  [".", "o", "O", "@", "*"],
  ["←", "↖", "↑", "↗", "→", "↘", "↓", "↙"],
  ["▁", "▂", "▃", "▄", "▅", "▆", "▇", "█", "▇", "▆", "▅", "▄", "▃", "▂", "▁"],
]

/** Ticks spent on one glyph style before switching to the next set. */
const SPINNER_SET_TICKS = 18

export function Spinner({
  theme,
  label,
  hint,
  dim = false,
}: {
  theme: Theme
  label?: string
  hint?: string
  /** Use muted colors so the spinner sits on a "disabled" surface. */
  dim?: boolean
}) {
  const [tick, setTick] = useState(0)
  useAnimationTick(8, () => setTick((value) => value + 1))

  const set = SPINNER_SETS[Math.floor(tick / SPINNER_SET_TICKS) % SPINNER_SETS.length]!
  const glyph = set[tick % set.length]!

  return (
    <box flexDirection="column" alignItems="center" justifyContent="center">
      <text fg={dim ? theme.fgMuted : theme.accent}>
        <b>{` ${glyph} `}</b>
      </text>
      {label ? <box height={1} flexShrink={0} /> : null}
      {label ? <text fg={dim ? theme.fgFaint : theme.fgMuted}>{label}</text> : null}
      {hint ? <text fg={theme.fgFaint}>{hint}</text> : null}
    </box>
  )
}
