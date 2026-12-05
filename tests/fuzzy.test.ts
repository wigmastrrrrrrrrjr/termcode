import { describe, expect, test } from "bun:test"
import { fuzzyMatch, rankByFuzzy } from "../src/core/fuzzy"

describe("fuzzyMatch", () => {
  test("empty query matches everything with no highlights", () => {
    expect(fuzzyMatch("", "src/app.ts")).toEqual({ score: 0, indices: [] })
  })

  test("finds a subsequence and reports its indices", () => {
    const match = fuzzyMatch("apt", "src/app.ts")
    expect(match).not.toBeNull()
    expect(match!.indices).toEqual([4, 5, 8])
  })

  test("rejects a query that is not a subsequence", () => {
    expect(fuzzyMatch("zzz", "src/app.ts")).toBeNull()
  })

  test("prefers file names over directories", () => {
    const ranked = rankByFuzzy(["vendor/api.ts", "src/app.ts"], "app", (value) => value)
    expect(ranked[0]!.item).toBe("src/app.ts")
  })

  test("ranks consecutive matches above scattered ones", () => {
    const ranked = rankByFuzzy(["a_b_c.ts", "abc.ts"], "abc", (value) => value)
    expect(ranked[0]!.item).toBe("abc.ts")
  })

  test("keeps the original item type", () => {
    const items = [{ name: "main.ts" }, { name: "other.ts" }]
    const ranked = rankByFuzzy(items, "main", (item) => item.name)
    expect(ranked).toHaveLength(1)
    expect(ranked[0]!.item).toBe(items[0]!)
  })

  test("blank queries keep the given order", () => {
    const ranked = rankByFuzzy(["b", "a"], "   ", (value) => value)
    expect(ranked.map((row) => row.item)).toEqual(["b", "a"])
  })
})
