// Editor view: line numbers, gutter, and the OpenTUI textarea.
import { useCallback, useEffect, useRef, useState } from "react"
import type { RefObject } from "react"
import type { InputRenderable, SyntaxStyle, TextareaRenderable } from "@opentui/core"
import { useAnimationTick } from "@opentui/react"
import type { AppState, TermcodeStore, Tab } from "../core/store"
import type { Theme } from "../core/theme"
import {
  applyCurrentLine,
  applyFindHighlights,
  applySyntax,
  clearFindHighlights,
  clearSyntaxHighlights,
  tokenize,
  tokenizeSync,
  visibleLogicalRows,
  type HighlightDoc,
} from "../core/syntax"

interface Snapshot {
  entries: (number | null)[]
  digits: number
  cursorRow: number
}

const EMPTY: Snapshot = { entries: [], digits: 2, cursorRow: 0 }

function findSignature(state: AppState): string {
  const overlay = state.overlay
  if (overlay.kind !== "find") return ""
  return `${overlay.query}\u0000${overlay.index}\u0000${overlay.matches.length}`
}

export function EditorView({
  theme,
  state,
  store,
  tab,
  syntaxStyle,
  focused,
}: {
  theme: Theme
  state: AppState
  store: TermcodeStore
  tab: Tab
  syntaxStyle: SyntaxStyle
  focused: boolean
}) {
  const editorRef = useRef<TextareaRenderable | null>(null)
  const docRef = useRef<HighlightDoc | null>(null)
  const docVersionRef = useRef(0)
  const signatureRef = useRef("")
  const [snapshot, setSnapshot] = useState<Snapshot>(EMPTY)

  const paint = useCallback(() => {
    const editor = editorRef.current
    if (!editor) return
    const doc = docRef.current
    if (doc && doc.text === editor.plainText) {
      const rows = visibleLogicalRows(editor)
      applySyntax(editor, doc, syntaxStyle, rows.first, rows.last)
    } else {
      clearSyntaxHighlights(editor)
    }
    applyCurrentLine(editor, editor.logicalCursor.row, syntaxStyle)

    const overlay = store.state.overlay
    if (overlay.kind === "find" && overlay.matches.length > 0) {
      applyFindHighlights(editor, editor.plainText, overlay.matches, overlay.index, syntaxStyle)
    } else {
      clearFindHighlights(editor)
    }
  }, [store, syntaxStyle])

  const sample = useCallback(() => {
    const editor = editorRef.current
    if (!editor) return
    const info = editor.lineInfo
    const scroll = Math.max(0, Math.floor(editor.scrollY))
    const height = Math.max(1, Math.floor(editor.height))
    const active = store.state.tabs.find((t) => t.id === store.state.activeId) ?? null
    const lineOffset = active?.large?.startLine ?? 0
    const count = active?.large?.totalLines ?? Math.max(1, editor.editBuffer.getLineCount())
    const digits = Math.max(2, String(count).length)
    const cursorRow = editor.logicalCursor.row
    const entries: (number | null)[] = []
    for (let visual = scroll; visual < scroll + height; visual++) {
      const source = info.lineSources[visual]
      if (source === undefined) {
        entries.push(null)
      } else {
        entries.push(info.lineWraps[visual] === 0 ? source + 1 + lineOffset : null)
      }
    }

    const signature = [
      scroll,
      height,
      digits,
      cursorRow,
      entries.join(","),
      docVersionRef.current,
      theme.id,
      findSignature(store.state),
    ].join("|")

    if (signature === signatureRef.current) return
    signatureRef.current = signature
    setSnapshot({ entries, digits, cursorRow })
    paint()
  }, [paint, store, theme.id])

  useAnimationTick(12, sample)

  useEffect(() => {
    const editor = editorRef.current
    if (!editor) return
    store.attachEditor(editor)
    if (focused) editor.focus()
    const timer = setTimeout(sample, 0)
    return () => {
      clearTimeout(timer)
      store.detachEditor(editor)
    }
    // The editor element is recreated for each tab.
  }, [tab.id])

  useEffect(() => {
    if (focused) editorRef.current?.focus()
  }, [focused])

  useEffect(() => {
    docRef.current = null
    docVersionRef.current++
    signatureRef.current = ""

    const immediate = tokenizeSync(tab.text, tab.language.id, theme)
    if (immediate) {
      docRef.current = immediate
      docVersionRef.current++
      signatureRef.current = ""
      paint()
      return
    }

    const editor = editorRef.current
    if (editor) clearSyntaxHighlights(editor)
    if (!tab.language.id || tab.language.id === "text") {
      paint()
      return
    }

    let cancelled = false
    const timer = setTimeout(async () => {
      const doc = await tokenize(tab.text, tab.language.id, theme)
      if (cancelled) return
      docRef.current = doc
      docVersionRef.current++
      signatureRef.current = ""
      paint()
    }, 40)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [tab.id, tab.text, tab.language.id, theme, syntaxStyle, paint])

  const gutterWidth = snapshot.digits + 2

  return (
    <box
      flexGrow={1}
      width="100%"
      height="100%"
      flexDirection="column"
      backgroundColor={theme.bg}
      overflow="hidden"
    >
      {state.overlay.kind === "find" ? (
        <FindBar theme={theme} state={state} store={store} />
      ) : null}
      <box flexGrow={1} flexDirection="row" width="100%" height="100%" overflow="hidden">
        <box
          width={gutterWidth}
          height="100%"
          flexShrink={0}
          flexDirection="column"
          backgroundColor={theme.bgDeep}
          overflow="hidden"
        >
          {snapshot.entries.map((value, index) => {
            const current = value !== null && value === snapshot.cursorRow + 1
            const label = value === null ? "" : String(value).padStart(snapshot.digits)
            return (
              <box
                key={index}
                height={1}
                flexShrink={0}
                backgroundColor={current ? theme.bgLine : undefined}
              >
                <text fg={current ? theme.accent : theme.fgFaint} attributes={current ? 1 : 0}>
                  {` ${label} `}
                </text>
              </box>
            )
          })}
        </box>
        <textarea
          ref={editorRef}
          flexGrow={1}
          height="100%"
          initialValue={tab.text}
          syntaxStyle={syntaxStyle}
          focused={focused}
          wrapMode={tab.wrap ? "word" : "none"}
          scrollMargin={3}
          textColor={theme.fg}
          backgroundColor={theme.bg}
          focusedTextColor={theme.fg}
          focusedBackgroundColor={theme.bg}
          selectionBg={theme.selection}
          selectionFg={theme.fg}
          cursorColor={theme.cursor}
          cursorStyle={{ style: "line", blinking: true }}
          showCursor
          onContentChange={() => store.onEditorContent()}
          onCursorChange={() => store.onEditorCursor()}
          onSizeChange={() => sample()}
          onMouseDown={() => store.focusEditor()}
        />
      </box>
    </box>
  )
}

function FindBar({
  theme,
  state,
  store,
}: {
  theme: Theme
  state: AppState
  store: TermcodeStore
}) {
  const overlay = state.overlay
  const inputRef = useRef<InputRenderable | null>(null)
  if (overlay.kind !== "find") return null

  const count = overlay.matches.length
  const position = count === 0 ? "no results" : `${overlay.index + 1} / ${count}`

  return (
    <box
      height={1}
      flexShrink={0}
      flexDirection="row"
      alignItems="center"
      backgroundColor={theme.bgElevated}
      paddingLeft={1}
      paddingRight={1}
    >
      <text fg={theme.accent}>find</text>
      <text fg={theme.fgFaint}>{"  "}</text>
      <box flexGrow={1} height={1}>
        <FindInput inputRef={inputRef} theme={theme} store={store} value={overlay.query} />
      </box>
      <text fg={count === 0 ? theme.red : theme.fgMuted}>{`  ${position}  `}</text>
      <text fg={theme.fgFaint}>⏎ next</text>
      <box paddingLeft={1} paddingRight={1} onMouseDown={() => store.closeOverlay()}>
        <text fg={theme.fgFaint}>esc</text>
      </box>
    </box>
  )
}

function FindInput({
  inputRef,
  theme,
  store,
  value,
}: {
  inputRef: RefObject<InputRenderable | null>
  theme: Theme
  store: TermcodeStore
  value: string
}) {
  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.editBuffer.setCursorByOffset(input.plainText.length)
  }, [])

  return (
    <input
      ref={inputRef}
      width="100%"
      focused
      value={value}
      placeholder="type to search…"
      backgroundColor={theme.bgElevated}
      focusedBackgroundColor={theme.bgElevated}
      textColor={theme.fg}
      focusedTextColor={theme.fg}
      cursorColor={theme.accent}
      placeholderColor={theme.fgFaint}
      onInput={(next) => store.updateOverlayInput(next)}
    />
  )
}
