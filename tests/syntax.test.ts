import { describe, expect, test } from "bun:test"
import { tokenize, tokenizeSync } from "../src/core/syntax"
import { loadTheme } from "../src/core/theme"

const theme = loadTheme("midnight")

describe("tokenize", () => {
  test("highlights the first line on the very first call", async () => {
    // Regression: Shiki's first tokenisation used to paint line 1 one colour.
    const doc = await tokenize('import { createServer } from "./server"', "typescript", theme)
    expect(doc).not.toBeNull()
    const line = doc!.lines[0]!
    expect(line.length).toBeGreaterThan(3)
    expect(line[0]).toMatchObject({ start: 0, color: theme.syn.keyword.toUpperCase() })
    expect(line.map((segment) => segment.color)).toContain(theme.syn.string.toUpperCase())
  })

  test("keeps the document text and line starts in sync", async () => {
    const text = "const a = 1\n\nconst b = 2\n"
    const doc = await tokenize(text, "typescript", theme)
    expect(doc!.text).toBe(text)
    expect(doc!.lineStarts).toEqual([0, 12, 13, 25])
    expect(doc!.lines[1]).toEqual([])
  })

  test("tracks UTF-16 offsets for emoji and accents", async () => {
    const text = 'const smile = "🙂"\nconst cafe = "café"'
    const doc = await tokenize(text, "typescript", theme)
    expect(doc!.lineStarts[1]).toBe(text.indexOf("const cafe"))
    const firstString = doc!.lines[0]!.find(
      (segment) => segment.color.toLowerCase() === theme.syn.string.toLowerCase(),
    )
    expect(firstString).toBeDefined()
  })

  test("returns null for plain text and empty content", async () => {
    expect(await tokenize("", "typescript", theme)).toBeNull()
    expect(await tokenize("hello", null, theme)).toBeNull()
    expect(await tokenize("hello", "text", theme)).toBeNull()
  })

  test("is available synchronously once warmed", async () => {
    await tokenize("const warm = 1", "typescript", theme)
    const doc = tokenizeSync("const answer = 42", "typescript", theme)
    expect(doc).not.toBeNull()
    expect(doc!.lines[0]!.length).toBeGreaterThan(1)
  })

  test("returns null synchronously for an unloaded language", () => {
    expect(tokenizeSync("SELECT 1", "sql", theme)).toBeNull()
  })
})
