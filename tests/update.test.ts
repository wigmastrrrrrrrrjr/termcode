import { describe, expect, test } from "bun:test"
import { isNewerVersion } from "../src/core/update"

describe("isNewerVersion", () => {
  test("recognises a stable release as newer than its development prerelease", () => {
    expect(isNewerVersion("1.2.3", "1.2.3-dev.4")).toBe(true)
    expect(isNewerVersion("1.2.3-dev.4", "1.2.3")).toBe(false)
  })

  test("compares numeric prerelease identifiers numerically", () => {
    expect(isNewerVersion("1.2.3-dev.10", "1.2.3-dev.2")).toBe(true)
    expect(isNewerVersion("1.2.3-dev.2", "1.2.3-dev.10")).toBe(false)
  })

  test("compares core version components before prerelease identifiers", () => {
    expect(isNewerVersion("1.2.4-dev.1", "1.2.3")).toBe(true)
    expect(isNewerVersion("1.2.2", "1.2.3-dev.1")).toBe(false)
  })
})
