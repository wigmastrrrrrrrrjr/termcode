import { describe, expect, test } from "bun:test"
import { findMatches, rowAtOffset, splitLineOffsets } from "../src/core/text"

describe("splitLineOffsets", () => {
  test("tracks every line start", () => {
    expect(splitLineOffsets("a\nbb\nccc")).toEqual([0, 2, 5])
  })

  test("counts a trailing newline as a final empty line", () => {
    expect(splitLineOffsets("a\nb\n")).toEqual([0, 2, 4])
  })

  test("empty text is one line", () => {
    expect(splitLineOffsets("")).toEqual([0])
  })
})

describe("rowAtOffset", () => {
  const text = "one\ntwo\nthree"
  const starts = splitLineOffsets(text)

  test("maps the first character of each line", () => {
    expect(rowAtOffset(text, 0, starts)).toBe(0)
    expect(rowAtOffset(text, 4, starts)).toBe(1)
    expect(rowAtOffset(text, 8, starts)).toBe(2)
  })

  test("maps offsets inside a line", () => {
    expect(rowAtOffset(text, 2, starts)).toBe(0)
    expect(rowAtOffset(text, 6, starts)).toBe(1)
  })

  test("clamps offsets past the end to the last line", () => {
    expect(rowAtOffset(text, 999, starts)).toBe(2)
  })

  test("computes line starts when none are supplied", () => {
    expect(rowAtOffset("a\nb", 2)).toBe(1)
  })
})

describe("findMatches", () => {
  test("is case-insensitive for lowercase queries", () => {
    const matches = findMatches("Foo foo FOO", "foo")
    expect(matches).toHaveLength(3)
    expect(matches[0]).toEqual({ start: 0, end: 3 })
  })

  test("is case-sensitive when the query has capitals", () => {
    expect(findMatches("Foo foo FOO", "Foo")).toEqual([{ start: 0, end: 3 }])
  })

  test("returns nothing for an empty query", () => {
    expect(findMatches("anything", "")).toEqual([])
  })

  test("does not overlap matches", () => {
    const matches = findMatches("aaaa", "aa")
    expect(matches).toEqual([
      { start: 0, end: 2 },
      { start: 2, end: 4 },
    ])
  })

  test("honours the result limit", () => {
    expect(findMatches("a a a a a", "a", 2)).toHaveLength(2)
  })
})
