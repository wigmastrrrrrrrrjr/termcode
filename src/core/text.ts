// Text editing helpers: indent, comment toggle, find, pairs.
import type { EditBuffer } from "@opentui/core"
import type { TextareaRenderable } from "@opentui/core"
import type { LanguageInfo } from "./languages"

export interface Match {
  start: number
  end: number
}

export interface RowRange {
  start: number
  end: number
}

/** Rows touched by the selection, or the cursor row when there is no selection. */
export function selectedRows(editor: TextareaRenderable): RowRange {
  const selection = editor.getSelection()
  const cursor = editor.logicalCursor
  if (!selection) return { start: cursor.row, end: cursor.row }

  const start = editor.editBuffer.offsetToPosition(selection.start)
  const end = editor.editBuffer.offsetToPosition(selection.end)
  if (!start || !end) return { start: cursor.row, end: cursor.row }

  let startRow = start.row
  let endRow = end.row
  if (end.col === 0 && endRow > startRow) endRow -= 1
  return { start: Math.min(startRow, endRow), end: Math.max(startRow, endRow) }
}

function documentEnd(editor: TextareaRenderable): number {
  return editor.editBuffer.stringIndexToCellOffset(editor.plainText.length)
}

/**
 * Replace whole rows in one undoable edit. Used by indent and comment toggling
 * so the editor does not accumulate one undo entry per line.
 */
export function replaceRows(
  editor: TextareaRenderable,
  range: RowRange,
  transform: (lines: string[]) => string[],
): { start: number; end: number } | null {
  const buffer = editor.editBuffer
  const text = editor.plainText
  const lines = text.split("\n")
  const startRow = Math.max(0, Math.min(range.start, lines.length - 1))
  const endRow = Math.max(startRow, Math.min(range.end, lines.length - 1))
  const block = transform(lines.slice(startRow, endRow + 1))
  const hasTrailingLine = endRow + 1 < lines.length
  const startCell = buffer.getLineStartOffset(startRow)
  const endCell = hasTrailingLine ? buffer.getLineStartOffset(endRow + 1) : documentEnd(editor)
  const replacement = block.join("\n") + (hasTrailingLine ? "\n" : "")

  editor.setSelection(startCell, endCell)
  editor.insertText(replacement)
  editor.clearSelection()

  const newStart = buffer.getLineStartOffset(startRow)
  const newEnd = hasTrailingLine
    ? Math.max(newStart, buffer.getLineStartOffset(startRow + block.length) - 1)
    : documentEnd(editor)
  return { start: newStart, end: newEnd }
}

export function indentRows(editor: TextareaRenderable, unit: string, remove: boolean): void {
  const range = selectedRows(editor)
  const selecting = editor.hasSelection()
  const result = replaceRows(editor, range, (lines) =>
    lines.map((line) => {
      if (!line.trim()) return line
      if (!remove) return unit + line
      if (line.startsWith("\t")) return line.slice(1)
      let cut = 0
      while (cut < unit.length && line[cut] === " ") cut++
      return line.slice(cut)
    }),
  )
  if (selecting && result) editor.setSelection(result.start, result.end)
}

export function toggleComment(editor: TextareaRenderable, language: LanguageInfo): boolean {
  const comment = language.comment
  if (!comment) return false
  const range = selectedRows(editor)
  const selecting = editor.hasSelection()

  const result = replaceRows(editor, range, (lines) => {
    if (typeof comment === "string") {
      const nonEmpty = lines.filter((line) => line.trim().length > 0)
      const allCommented =
        nonEmpty.length > 0 &&
        nonEmpty.every((line) => line.trimStart().startsWith(comment))
      if (allCommented) {
        return lines.map((line) => {
          const indent = line.match(/^[ \t]*/)?.[0] ?? ""
          const rest = line.slice(indent.length)
          if (!rest.startsWith(comment)) return line
          const after = rest.slice(comment.length)
          return indent + (after.startsWith(" ") ? after.slice(1) : after)
        })
      }
      return lines.map((line) => {
        if (!line.trim()) return line
        const indent = line.match(/^[ \t]*/)?.[0] ?? ""
        return `${indent}${comment} ${line.slice(indent.length)}`
      })
    }

    const { open, close } = comment
    const blocks = lines.filter((line) => line.trim().length > 0)
    const allWrapped =
      blocks.length > 0 &&
      blocks[0]!.trimStart().startsWith(open) &&
      blocks[blocks.length - 1]!.trimEnd().endsWith(close)

    if (allWrapped) {
      const first = lines[0]!
      const last = lines[lines.length - 1]!
      const firstIndent = first.match(/^[ \t]*/)?.[0] ?? ""
      let strippedFirst = first.slice(firstIndent.length)
      strippedFirst = strippedFirst.replace(open, "").replace(/^ /, "")
      let strippedLast = last.replace(new RegExp(`\\s*${escapeRegExp(close)}\\s*$`), "")
      if (lines.length === 1) {
        return [firstIndent + strippedFirst.replace(new RegExp(`\\s*${escapeRegExp(close)}\\s*$`), "")]
      }
      const output = [...lines]
      output[0] = firstIndent + strippedFirst
      output[output.length - 1] = strippedLast
      return output
    }

    if (lines.length === 1) {
      const line = lines[0]!
      const indent = line.match(/^[ \t]*/)?.[0] ?? ""
      const body = line.slice(indent.length)
      return [`${indent}${open} ${body} ${close}`]
    }
    const output = [...lines]
    const firstIndent = output[0]!.match(/^[ \t]*/)?.[0] ?? ""
    output[0] = `${firstIndent}${open} ${output[0]!.slice(firstIndent.length)}`
    output[output.length - 1] = `${output[output.length - 1]} ${close}`
    return output
  })

  if (selecting && result) editor.setSelection(result.start, result.end)
  return true
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

export function smartNewline(editor: TextareaRenderable, unit: string, languageId: string | null): void {
  const text = editor.plainText
  const cursor = editor.editBuffer.cellOffsetToStringIndex(editor.cursorOffset)
  const lineStart = text.lastIndexOf("\n", Math.max(0, cursor - 1)) + 1
  const before = text.slice(lineStart, cursor)
  const indent = before.match(/^[ \t]*/)?.[0] ?? ""
  const trimmed = before.trimEnd()

  let extra = ""
  if (languageId === "python" && trimmed.endsWith(":")) extra = unit
  else if (/[{\[(]$/.test(trimmed)) extra = unit

  editor.insertText("\n" + indent + extra)
}

const PAIRS: Record<string, string> = {
  "(": ")",
  "[": "]",
  "{": "}",
  '"': '"',
  "'": "'",
  "`": "`",
}

/** Returns true when the key was handled by the pair logic. */
export function smartPair(editor: TextareaRenderable, char: string): boolean {
  if (!(char in PAIRS)) return false
  const close = PAIRS[char]!
  const text = editor.plainText
  const cursor = editor.editBuffer.cellOffsetToStringIndex(editor.cursorOffset)
  const next = text[cursor] ?? ""
  const previous = cursor > 0 ? text[cursor - 1]! : ""

  if (editor.hasSelection()) {
    const selected = editor.getSelectedText()
    editor.insertText(char + selected + close)
    editor.moveCursorLeft()
    return true
  }

  if (next === close) {
    editor.moveCursorRight()
    return true
  }

  const quote = char === '"' || char === "'" || char === "`"
  if (quote && /[\w]/.test(previous)) return false

  editor.insertText(char + close)
  editor.moveCursorLeft()
  return true
}

export function findMatches(text: string, query: string, limit = 800): Match[] {
  if (!query) return []
  const smartCase = /[A-Z]/.test(query)
  const haystack = smartCase ? text : text.toLowerCase()
  const needle = smartCase ? query : query.toLowerCase()
  const matches: Match[] = []
  let index = 0
  while (matches.length < limit) {
    const found = haystack.indexOf(needle, index)
    if (found === -1) break
    matches.push({ start: found, end: found + needle.length })
    index = found + Math.max(1, needle.length)
  }
  return matches
}

export function splitLineOffsets(text: string): number[] {
  const starts = [0]
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\n") starts.push(i + 1)
  }
  return starts
}

export function rowAtOffset(text: string, offset: number, precomputed?: number[]): number {
  const starts = precomputed ?? splitLineOffsets(text)
  let lo = 0
  let hi = starts.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (starts[mid]! <= offset) lo = mid
    else hi = mid - 1
  }
  return lo
}

/** Offset of the character after the cursor, as a UTF-16 index. */
export function cursorStringIndex(editor: TextareaRenderable): number {
  return editor.editBuffer.cellOffsetToStringIndex(editor.cursorOffset)
}

export function bufferCellAt(editor: TextareaRenderable, stringIndex: number): number {
  const buffer: EditBuffer = editor.editBuffer
  return buffer.stringIndexToCellOffset(stringIndex)
}
