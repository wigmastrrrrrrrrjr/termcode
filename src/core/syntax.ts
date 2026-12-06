// Syntax highlighting via Shiki with a small line cache.
import { bundledLanguages, createHighlighter } from "shiki"
import type { SyntaxStyle, TextareaRenderable } from "@opentui/core"
import { availableThemes, loadTheme, makeShikiTheme, type Theme } from "./theme"
import { rowAtOffset, splitLineOffsets, type Match } from "./text"

export interface TokenSegment {
  start: number
  end: number
  color: string
  fontStyle: number
}

export interface HighlightDoc {
  lang: string
  text: string
  lineStarts: number[]
  lines: TokenSegment[][]
}

// Very large files freeze tokenization/rendering in a terminal. Skip highlights.
const MAX_HIGHLIGHT_CHARS = 200_000
const MAX_HIGHLIGHT_LINES = 4_000

function tooLargeForHighlight(text: string): boolean {
  if (text.length > MAX_HIGHLIGHT_CHARS) return true
  // Cheap line-count guard without scanning the whole string when possible.
  let lines = 1
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      lines++
      if (lines > MAX_HIGHLIGHT_LINES) return true
    }
  }
  return false
}

export const SYNTAX_REF = 11
export const LINE_REF = 12
export const FIND_REF = 13
export const FIND_CURRENT_REF = 14

type Highlighter = Awaited<ReturnType<typeof createHighlighter>>

let highlighterPromise: Promise<Highlighter> | null = null
let highlighterInstance: Highlighter | null = null
const loadedLanguages = new Set<string>()
const languageLoads = new Map<string, Promise<boolean>>()
let loadQueue: Promise<unknown> = Promise.resolve()
const styleIds = new WeakMap<SyntaxStyle, Map<string, number>>()

/**
 * Shiki 4.6 paints the very first line of the very first tokenisation with the
 * wrong default colour, so run one throwaway pass after the highlighter is
 * built. Verified to fix every language and theme, not just the one warmed.
 */
function warmUp(instance: Highlighter): void {
  const theme = `termcode-${availableThemes()[0] ?? "midnight"}`
  try {
    instance.codeToTokens("const warm = 1", { lang: "typescript" as any, theme })
  } catch {
    // A warm-up failure is harmless: the next real tokenisation retries.
  }
}

/** Load a grammar once, serialised so parallel loads cannot corrupt Shiki. */
function ensureLanguage(instance: Highlighter, id: string): Promise<boolean> {
  if (id in loadedLanguages) return Promise.resolve(true)
  if (!(id in bundledLanguages)) return Promise.resolve(false)
  const existing = languageLoads.get(id)
  if (existing) return existing

  const job = loadQueue.then(async () => {
    if (id in loadedLanguages) return true
    try {
      await instance.loadLanguage(id as any)
      loadedLanguages.add(id)
      return true
    } catch {
      return false
    }
  })
  languageLoads.set(id, job)
  loadQueue = job.catch(() => {})
  return job
}

function highlighter() {
  if (!highlighterPromise) {
    const themes = availableThemes().map((id) => makeShikiTheme(loadTheme(id))) as any[]
    highlighterPromise = createHighlighter({
      themes,
      langs: [],
    }).then(async (instance) => {
      highlighterInstance = instance
      await ensureLanguage(instance, "typescript")
      warmUp(instance)
      const ready = ["javascript", "tsx", "jsx", "json", "html", "css", "markdown", "bash", "python"]
      for (const id of ready) void ensureLanguage(instance, id)
      return instance
    })
  }
  return highlighterPromise
}

export async function preloadLanguages(ids: string[]): Promise<void> {
  const hl = await highlighter()
  for (const id of ids) {
    await ensureLanguage(hl, id)
  }
}

export async function tokenize(
  text: string,
  lang: string | null,
  theme: Theme,
): Promise<HighlightDoc | null> {
  if (!lang || lang === "text" || text.length === 0) return null
  if (!(lang in bundledLanguages)) return null
  if (tooLargeForHighlight(text)) return null
  const hl = await highlighter()
  if (!(await ensureLanguage(hl, lang))) return null
  return buildDoc(hl, text, lang, theme)
}

/**
 * Tokenise without awaiting. Returns null until the highlighter and grammar are
 * ready, which lets the view paint immediately on every keystroke.
 */
export function tokenizeSync(
  text: string,
  lang: string | null,
  theme: Theme,
): HighlightDoc | null {
  if (!highlighterInstance || !lang || lang === "text" || text.length === 0) return null
  if (!loadedLanguages.has(lang) || !(lang in bundledLanguages)) return null
  if (tooLargeForHighlight(text)) return null
  return buildDoc(highlighterInstance, text, lang, theme)
}

function buildDoc(hl: Highlighter, text: string, lang: string, theme: Theme): HighlightDoc | null {
  let result
  try {
    result = hl.codeToTokens(text, { lang: lang as any, theme: `termcode-${theme.id}` })
  } catch {
    return null
  }

  const lineStarts = splitLineOffsets(text)
  const lines: TokenSegment[][] = lineStarts.map(() => [])

  for (let row = 0; row < result.tokens.length; row++) {
    const line = result.tokens[row]!
    const target = lines[row]
    if (!target) continue
    for (const token of line) {
      const raw = token.content
      if (!raw) continue
      const color = token.color || theme.fg
      const fontStyle = token.fontStyle ?? 0
      const start = token.offset - lineStarts[row]!
      let end = start + raw.length
      if (raw.includes("\n")) {
        const newline = raw.indexOf("\n")
        end = start + newline
      }
      if (end <= start) continue
      const previous = target[target.length - 1]
      if (previous && previous.end === start && previous.color === color && previous.fontStyle === fontStyle) {
        previous.end = end
      } else {
        target.push({ start, end, color, fontStyle })
      }
    }
  }

  return { lang, text, lineStarts, lines }
}

function getStyleId(syntaxStyle: SyntaxStyle, color: string, fontStyle: number): number {
  let cache = styleIds.get(syntaxStyle)
  if (!cache) {
    cache = new Map()
    styleIds.set(syntaxStyle, cache)
  }
  const key = `${color}:${fontStyle}`
  const hit = cache.get(key)
  if (hit !== undefined) return hit

  const name = `tc.tok.${key}`
  const existing = syntaxStyle.getStyleId(name)
  if (existing !== null) {
    cache.set(key, existing)
    return existing
  }
  const id = syntaxStyle.registerStyle(name, {
    fg: color,
    italic: (fontStyle & 1) !== 0,
    bold: (fontStyle & 2) !== 0,
    underline: (fontStyle & 4) !== 0,
    strikethrough: (fontStyle & 8) !== 0,
  })
  cache.set(key, id)
  return id
}

export function clearSyntaxHighlights(editor: TextareaRenderable): void {
  editor.removeHighlightsByRef(SYNTAX_REF)
}

/**
 * Paint only the rows near the viewport. Tokenising is cached by the caller,
 * so scrolling re-uses the same document and stays cheap.
 */
export function applySyntax(
  editor: TextareaRenderable,
  doc: HighlightDoc,
  syntaxStyle: SyntaxStyle,
  firstRow: number,
  lastRow: number,
): void {
  clearSyntaxHighlights(editor)
  const buffer = editor.editBuffer
  const total = doc.lines.length
  const start = Math.max(0, firstRow)
  const end = Math.min(total - 1, lastRow)
  if (process.env.TC_DEBUG_SYNTAX) {
    console.error(
      `[syntax] h=${editor.height} scroll=${editor.scrollY} rows=${start}..${end} lines=${total}`,
    )
  }
  if (end < start) return

  for (let row = start; row <= end; row++) {
    const segments = doc.lines[row]
    if (!segments || segments.length === 0) continue
    const lineStartIndex = doc.lineStarts[row]!
    const docStart = buffer.stringIndexToCellOffset(lineStartIndex)
    for (const segment of segments) {
      const from = buffer.stringIndexToCellOffset(lineStartIndex + segment.start) - docStart
      const to = buffer.stringIndexToCellOffset(lineStartIndex + segment.end) - docStart
      if (to <= from) continue
      editor.addHighlight(row, {
        start: from,
        end: to,
        styleId: getStyleId(syntaxStyle, segment.color, segment.fontStyle),
        hlRef: SYNTAX_REF,
        priority: 1,
      })
    }
  }
}

export function applyCurrentLine(
  editor: TextareaRenderable,
  row: number,
  syntaxStyle: SyntaxStyle,
): void {
  editor.removeHighlightsByRef(LINE_REF)
  const styleId = syntaxStyle.getStyleId("tc.line")
  if (styleId === null) return
  editor.addHighlight(Math.max(0, row), {
    start: 0,
    end: 100000,
    styleId,
    hlRef: LINE_REF,
    priority: 0,
  })
}

export function applyFindHighlights(
  editor: TextareaRenderable,
  text: string,
  matches: Match[],
  current: number,
  syntaxStyle: SyntaxStyle,
): void {
  editor.removeHighlightsByRef(FIND_REF)
  editor.removeHighlightsByRef(FIND_CURRENT_REF)
  if (matches.length === 0) return
  const normal = syntaxStyle.getStyleId("tc.find")
  const active = syntaxStyle.getStyleId("tc.find.current")
  if (normal === null || active === null) return

  const lineStarts = splitLineOffsets(text)
  const buffer = editor.editBuffer
  const shown = matches.slice(0, 300)
  for (let i = 0; i < shown.length; i++) {
    const match = shown[i]!
    const row = rowAtOffset(text, match.start, lineStarts)
    const isCurrent = i === current
    const lineStart = buffer.getLineStartOffset(row)
    const start = buffer.stringIndexToCellOffset(match.start) - lineStart
    const end = buffer.stringIndexToCellOffset(match.end) - lineStart
    editor.addHighlightByCharRange({
      start,
      end,
      styleId: isCurrent ? active : normal,
      hlRef: isCurrent ? FIND_CURRENT_REF : FIND_REF,
      priority: 20,
    })
  }
}

export function clearFindHighlights(editor: TextareaRenderable): void {
  editor.removeHighlightsByRef(FIND_REF)
  editor.removeHighlightsByRef(FIND_CURRENT_REF)
}

/** Logical rows showing in the editor viewport, accounting for word wrap. */
export function visibleLogicalRows(
  editor: TextareaRenderable,
  margin = 24,
): { first: number; last: number } {
  const info = editor.lineInfo
  const scroll = Math.max(0, Math.floor(editor.scrollY))
  const height = Math.max(1, Math.floor(editor.height))
  const sources = info.lineSources
  if (sources.length === 0) return { first: 0, last: Math.max(0, height - 1) }
  const lastVisual = Math.min(sources.length - 1, scroll + height - 1)
  const first = sources[Math.min(scroll, sources.length - 1)] ?? 0
  const last = sources[lastVisual] ?? first
  return {
    first: Math.max(0, first - margin),
    last: Math.max(first, last) + margin,
  }
}
