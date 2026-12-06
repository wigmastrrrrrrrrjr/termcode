// Theme loader: reads CSS theme files into UI colors.
import { existsSync, readFileSync, readdirSync } from "fs"
import { join } from "path"

/**
 * termcode keeps its entire look in real CSS files under themes/.
 * Every colour below is a CSS custom property, parsed at startup.
 *
 * OpenTUI paints terminal cells rather than a DOM, so JSX describes the
 * markup and these design tokens describe the "stylesheet".
 */
export type ThemeType = "dark" | "light"

export interface SyntaxColors {
  comment: string
  keyword: string
  string: string
  number: string
  function: string
  type: string
  variable: string
  constant: string
  operator: string
  punctuation: string
  property: string
  tag: string
  attribute: string
  regex: string
  escape: string
  invalid: string
  heading: string
  link: string
  inserted: string
  deleted: string
  raw: string
  key: string
}

export interface Theme {
  id: string
  label: string
  type: ThemeType
  bg: string
  bgDeep: string
  bgPanel: string
  bgElevated: string
  bgHover: string
  bgActive: string
  bgLine: string
  border: string
  borderStrong: string
  fg: string
  fgMuted: string
  fgFaint: string
  accent: string
  accentStrong: string
  accentDim: string
  blue: string
  purple: string
  green: string
  yellow: string
  orange: string
  red: string
  cyan: string
  selection: string
  cursor: string
  find: string
  findCurrent: string
  syn: SyntaxColors
}

const THEME_DIR = join(import.meta.dir, "..", "..", "themes")
const cache = new Map<string, Theme>()

export const THEME_IDS = ["midnight", "ember", "paper"] as const
export type ThemeId = (typeof THEME_IDS)[number]

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "")
}

function parseVariables(css: string): Record<string, string> {
  const vars: Record<string, string> = {}
  const re = /--([a-zA-Z0-9-]+)\s*:\s*([^;]+);/g
  let match: RegExpExecArray | null
  while ((match = re.exec(stripComments(css)))) {
    vars[match[1]!] = match[2]!.trim().replace(/^['"]|['"]$/g, "")
  }
  return vars
}

function readTheme(id: string): Record<string, string> {
  try {
    return parseVariables(readFileSync(join(THEME_DIR, `${id}.css`), "utf8"))
  } catch {
    return {}
  }
}

function token(vars: Record<string, string>, key: string, fallback: string): string {
  const value = vars[key]
  if (!value) return fallback
  if (/^(#[0-9a-fA-F]{3,8}|rgba?\(|transparent$)/.test(value)) return value
  return fallback
}

const base: Record<string, string> = {
  bg: "#0a0e17",
  "bg-deep": "#070a11",
  "bg-panel": "#0c111b",
  "bg-elevated": "#111827",
  "bg-hover": "#151f2e",
  "bg-active": "#18283c",
  "bg-line": "#0f1622",
  border: "#1b2637",
  "border-strong": "#2b3b55",
  fg: "#c7d2e3",
  "fg-muted": "#7d8ca3",
  "fg-faint": "#4f5d73",
  accent: "#7dd3b0",
  "accent-strong": "#a7f3d0",
  "accent-dim": "#24483f",
  blue: "#7aa2f7",
  purple: "#bb9af7",
  green: "#9ece6a",
  yellow: "#e0c080",
  orange: "#ff9e64",
  red: "#f7768e",
  cyan: "#7dcfff",
  selection: "#213b5e",
  cursor: "#a7f3d0",
  find: "#3a321f",
  "find-current": "#5c4a22",
  "syn-comment": "#5c6b82",
  "syn-keyword": "#bb9af7",
  "syn-string": "#9ece6a",
  "syn-number": "#ff9e64",
  "syn-function": "#7aa2f7",
  "syn-type": "#e0c080",
  "syn-variable": "#c7d2e3",
  "syn-constant": "#ff9e64",
  "syn-operator": "#89ddff",
  "syn-punctuation": "#6f7f96",
  "syn-property": "#7dd3b0",
  "syn-tag": "#f7768e",
  "syn-attribute": "#e0c080",
  "syn-regex": "#b4f9c8",
  "syn-escape": "#89ddff",
  "syn-invalid": "#ff5370",
  "syn-heading": "#7dd3b0",
  "syn-link": "#7aa2f7",
  "syn-inserted": "#9ece6a",
  "syn-deleted": "#f7768e",
  "syn-raw": "#9ece6a",
  "syn-key": "#7aa2f7",
}

export function loadTheme(id: string): Theme {
  const known =
    (THEME_IDS as readonly string[]).includes(id) ||
    (/^[a-zA-Z0-9_-]+$/.test(id) && existsSync(join(THEME_DIR, `${id}.css`)))
      ? id
      : "midnight"
  const hit = cache.get(known)
  if (hit) return hit

  const vars = readTheme(known)
  const get = (key: string) => token(vars, key, base[key]!)
  const themed: Theme = {
    id: known,
    label: vars["theme-name"] || known.charAt(0).toUpperCase() + known.slice(1),
    type: vars["theme-type"] === "light" ? "light" : "dark",
    bg: get("bg"),
    bgDeep: get("bg-deep"),
    bgPanel: get("bg-panel"),
    bgElevated: get("bg-elevated"),
    bgHover: get("bg-hover"),
    bgActive: get("bg-active"),
    bgLine: get("bg-line"),
    border: get("border"),
    borderStrong: get("border-strong"),
    fg: get("fg"),
    fgMuted: get("fg-muted"),
    fgFaint: get("fg-faint"),
    accent: get("accent"),
    accentStrong: get("accent-strong"),
    accentDim: get("accent-dim"),
    blue: get("blue"),
    purple: get("purple"),
    green: get("green"),
    yellow: get("yellow"),
    orange: get("orange"),
    red: get("red"),
    cyan: get("cyan"),
    selection: get("selection"),
    cursor: get("cursor"),
    find: get("find"),
    findCurrent: get("find-current"),
    syn: {
      comment: get("syn-comment"),
      keyword: get("syn-keyword"),
      string: get("syn-string"),
      number: get("syn-number"),
      function: get("syn-function"),
      type: get("syn-type"),
      variable: get("syn-variable"),
      constant: get("syn-constant"),
      operator: get("syn-operator"),
      punctuation: get("syn-punctuation"),
      property: get("syn-property"),
      tag: get("syn-tag"),
      attribute: get("syn-attribute"),
      regex: get("syn-regex"),
      escape: get("syn-escape"),
      invalid: get("syn-invalid"),
      heading: get("syn-heading"),
      link: get("syn-link"),
      inserted: get("syn-inserted"),
      deleted: get("syn-deleted"),
      raw: get("syn-raw"),
      key: get("syn-key"),
    },
  }
  cache.set(known, themed)
  return themed
}

/** Discover any extra CSS themes a user drops into themes/. */
export function availableThemes(): string[] {
  const ids = new Set<string>(THEME_IDS)
  try {
    for (const file of readdirSync(THEME_DIR)) {
      if (!file.endsWith(".css")) continue
      const id = file.slice(0, -4)
      if (/^[a-zA-Z0-9_-]+$/.test(id) && !id.startsWith("_")) ids.add(id)
    }
  } catch {
    // Keep the built-ins.
  }
  return [...ids]
}

/** Pick a theme for a dark/light mode, preferring a remembered id. */
export function themeForMode(mode: ThemeType, preferred?: string): string {
  const ids = availableThemes()
  if (preferred && ids.includes(preferred as ThemeId)) {
    const t = loadTheme(preferred)
    if (t.type === mode) return preferred
  }
  const found = ids.find((id) => loadTheme(id).type === mode)
  return found ?? (mode === "light" ? "paper" : "midnight")
}

export function oppositeMode(mode: ThemeType): ThemeType {
  return mode === "dark" ? "light" : "dark"
}

/** Build a TextMate/Shiki theme from the CSS syntax tokens. */
export function makeShikiTheme(theme: Theme) {
  const s = theme.syn
  return {
    name: `termcode-${theme.id}`,
    type: theme.type,
    colors: {
      "editor.background": theme.bg,
      "editor.foreground": theme.fg,
      "editor.selectionBackground": theme.selection,
      "editorCursor.foreground": theme.cursor,
      "terminal.background": theme.bg,
    },
    tokenColors: [
      // No catch-all `source`/`text` rule here: Shiki already falls back to
      // `editor.foreground`, and a broad `text` scope makes the matcher
      // colour entire lines instead of the tokens inside them.
      {
        scope: ["comment", "punctuation.definition.comment", "markup.quote"],
        settings: { foreground: s.comment, fontStyle: "italic" },
      },
      { scope: ["string", "markup.inline.raw", "markup.fenced_code"], settings: { foreground: s.string } },
      { scope: ["string.regexp", "regexp"], settings: { foreground: s.regex } },
      {
        scope: ["constant.character.escape", "punctuation.definition.template-expression"],
        settings: { foreground: s.escape },
      },
      {
        scope: ["constant.numeric", "constant.language", "constant.other", "support.constant"],
        settings: { foreground: s.constant },
      },
      { scope: ["keyword", "storage", "storage.type", "storage.modifier"], settings: { foreground: s.keyword } },
      {
        scope: ["keyword.operator", "keyword.operator.new", "punctuation.operator", "meta.arrow"],
        settings: { foreground: s.operator },
      },
      {
        scope: [
          "entity.name.function",
          "support.function",
          "variable.function",
          "meta.function-call",
          "entity.name.method",
        ],
        settings: { foreground: s.function },
      },
      {
        scope: [
          "entity.name.type",
          "entity.name.class",
          "entity.name.interface",
          "entity.name.enum",
          "entity.name.namespace",
          "support.type",
          "support.class",
          "support.interface",
          "storage.type.primitive",
          "meta.type.annotation",
          "entity.name.tag.tsx",
          "entity.name.tag.jsx",
        ],
        settings: { foreground: s.type },
      },
      {
        scope: ["entity.name.tag", "meta.tag", "punctuation.definition.tag"],
        settings: { foreground: s.tag },
      },
      { scope: ["entity.other.attribute-name", "meta.attribute"], settings: { foreground: s.attribute } },
      {
        scope: [
          "variable.other.property",
          "meta.object-literal.key",
          "support.type.property-name",
          "string.key.json",
          "entity.name.tag.yaml",
        ],
        settings: { foreground: s.key },
      },
      {
        scope: ["variable", "variable.other", "variable.parameter", "meta.definition.variable"],
        settings: { foreground: s.variable },
      },
      {
        scope: ["constant.other.color", "support.constant.property-value", "support.constant.color", "entity.name.constant"],
        settings: { foreground: s.property },
      },
      {
        scope: ["punctuation", "meta.brace", "meta.delimiter", "punctuation.separator", "punctuation.terminator"],
        settings: { foreground: s.punctuation },
      },
      { scope: ["invalid", "invalid.illegal", "message.error"], settings: { foreground: s.invalid } },
      { scope: ["markup.heading", "entity.name.section"], settings: { foreground: s.heading, fontStyle: "bold" } },
      {
        scope: ["markup.link", "markup.underline.link", "string.other.link", "constant.other.reference.link"],
        settings: { foreground: s.link, fontStyle: "underline" },
      },
      { scope: ["markup.inserted", "meta.diff.header.to-file"], settings: { foreground: s.inserted } },
      { scope: ["markup.deleted", "meta.diff.header.from-file"], settings: { foreground: s.deleted } },
      { scope: ["markup.bold"], settings: { fontStyle: "bold" } },
      { scope: ["markup.italic"], settings: { fontStyle: "italic" } },
      { scope: ["markup.raw", "markup.raw.block"], settings: { foreground: s.raw } },
    ],
  }
}
