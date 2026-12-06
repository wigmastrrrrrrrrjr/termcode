// Large file support: sparse line index and windowed reads.
import { open, stat } from "fs/promises"

export interface LineIndex {
  /** Sparse checkpoints: line number -> byte offset. */
  checkpointLines: Uint32Array
  checkpointOffsets: Uint32Array
  lineCount: number
  size: number
}

export interface FileWindow {
  startLine: number // 0-based
  endLine: number // exclusive
  text: string
  lineCount: number
}

const CHUNK = 1024 * 256
const CHECKPOINT_EVERY = 1024 // lines

/** Build a sparse line index. Small memory, async IO, yields to UI. */
export async function indexLines(path: string): Promise<LineIndex> {
  const s = await stat(path)
  const size = s.size
  const fh = await open(path, "r")
  try {
    const checkpointLines: number[] = [0]
    const checkpointOffsets: number[] = [0]
    let lineCount = 1
    let pos = 0
    let carryCR = false
    const buf = Buffer.allocUnsafe(CHUNK)

    while (pos < size) {
      const { bytesRead } = await fh.read(buf, 0, Math.min(CHUNK, size - pos), pos)
      if (bytesRead <= 0) break
      for (let i = 0; i < bytesRead; i++) {
        const b = buf[i]!
        const abs = pos + i
        let newlineEnd = -1
        if (carryCR) {
          carryCR = false
          if (b === 10) {
            newlineEnd = abs + 1
          } else {
            // bare CR: previous byte ended line, current byte is start of line already counted? handle below
            newlineEnd = abs
            // we need to process this byte as normal too
            if (b === 10) {
              // unreachable
            } else if (b === 13) {
              if (abs + 1 >= size) newlineEnd = size
              else { carryCR = true; continue }
            } else {
              // start of line was at abs (after bare CR). record checkpoint
              if (lineCount % CHECKPOINT_EVERY === 0) {
                checkpointLines.push(lineCount)
                checkpointOffsets.push(abs)
              }
              lineCount++
              continue
            }
          }
          if (newlineEnd >= 0) {
            if (lineCount % CHECKPOINT_EVERY === 0) {
              checkpointLines.push(lineCount)
              checkpointOffsets.push(newlineEnd)
            }
            lineCount++
            continue
          }
        }
        if (b === 10) {
          const off = abs + 1
          if (lineCount % CHECKPOINT_EVERY === 0) {
            checkpointLines.push(lineCount)
            checkpointOffsets.push(off)
          }
          lineCount++
        } else if (b === 13) {
          if (abs + 1 >= size) {
            if (lineCount % CHECKPOINT_EVERY === 0) {
              checkpointLines.push(lineCount)
              checkpointOffsets.push(size)
            }
            lineCount++
          } else {
            carryCR = true
          }
        }
      }
      pos += bytesRead
      // yield every chunk
      await new Promise<void>((r) => setTimeout(r, 0))
    }

    // trailing bare CR
    if (carryCR) {
      // line ended at size-1 + 1 = size, but we already counted when seeing CR? we deferred
      if (lineCount % CHECKPOINT_EVERY === 0) {
        checkpointLines.push(lineCount)
        checkpointOffsets.push(size)
      }
      lineCount++
    }

    return {
      checkpointLines: Uint32Array.from(checkpointLines),
      checkpointOffsets: Uint32Array.from(checkpointOffsets),
      lineCount,
      size,
    }
  } finally {
    await fh.close()
  }
}

function findCheckpoint(index: LineIndex, targetLine: number): { line: number; offset: number } {
  // binary search checkpoints
  let lo = 0
  let hi = index.checkpointLines.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (index.checkpointLines[mid]! <= targetLine) lo = mid
    else hi = mid - 1
  }
  return { line: index.checkpointLines[lo]!, offset: index.checkpointOffsets[lo]! }
}

/** Resolve byte offset for a line by scanning forward from nearest checkpoint. */
export async function offsetForLine(path: string, index: LineIndex, targetLine: number): Promise<number> {
  const safe = Math.max(0, Math.min(targetLine, index.lineCount))
  if (safe >= index.lineCount) return index.size
  const cp = findCheckpoint(index, safe)
  if (cp.line === safe) return cp.offset

  const fh = await open(path, "r")
  try {
    let line = cp.line
    let pos = cp.offset
    let carryCR = false
    const buf = Buffer.allocUnsafe(CHUNK)
    while (pos < index.size && line < safe) {
      const { bytesRead } = await fh.read(buf, 0, Math.min(CHUNK, index.size - pos), pos)
      if (bytesRead <= 0) break
      for (let i = 0; i < bytesRead && line < safe; i++) {
        const b = buf[i]!
        const abs = pos + i
        if (carryCR) {
          carryCR = false
          if (b === 10) {
            line++
            if (line === safe) return abs + 1
            continue
          }
          // bare CR ended the line; current byte is start of next line
          line++
          if (line === safe) return abs
          // fall through to process current byte as start-of-line content
        }
        if (b === 10) {
          line++
          if (line === safe) return abs + 1
        } else if (b === 13) {
          if (abs + 1 >= index.size) {
            line++
            if (line === safe) return index.size
          } else {
            carryCR = true
          }
        }
      }
      pos += bytesRead
    }
    // If we ended on a deferred CR
    if (carryCR && line < safe) {
      line++
      if (line === safe) return Math.min(pos, index.size)
    }
    return Math.min(pos, index.size)
  } finally {
    await fh.close()
  }
}

export async function readWindow(path: string, index: LineIndex, startLine: number, lines: number): Promise<FileWindow> {
  const safeStart = Math.max(0, Math.min(startLine, Math.max(0, index.lineCount - 1)))
  const endLine = Math.max(safeStart + 1, Math.min(index.lineCount, safeStart + lines))

  const startByte = await offsetForLine(path, index, safeStart)
  const endByte = endLine >= index.lineCount ? index.size : await offsetForLine(path, index, endLine)
  const len = Math.max(0, endByte - startByte)

  const fh = await open(path, "r")
  try {
    const buf = Buffer.allocUnsafe(len)
    let read = 0
    while (read < len) {
      const { bytesRead } = await fh.read(buf, read, len - read, startByte + read)
      if (bytesRead <= 0) break
      read += bytesRead
    }
    let text = buf.subarray(0, read).toString("utf8")
    if (text.includes("\r")) text = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n")
    if (endLine < index.lineCount && text.endsWith("\n")) text = text.slice(0, -1)
    return { startLine: safeStart, endLine, text, lineCount: endLine - safeStart }
  } finally {
    await fh.close()
  }
}

export function totalLines(index: LineIndex): number {
  return index.lineCount
}
