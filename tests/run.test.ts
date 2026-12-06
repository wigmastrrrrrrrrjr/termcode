import { describe, expect, test } from "bun:test"
import { planRun } from "../src/core/run"

describe("planRun", () => {
  test("passes source paths as arguments instead of interpolating them into shell code", () => {
    if (!Bun.which("cc") || !Bun.which("sh")) return
    const path = "/tmp/source $name.c"
    const result = planRun(path, "c")

    expect(result.plan).not.toBeNull()
    expect(result.plan!.command).toContain(path)
    expect(result.plan!.command[2]).not.toContain(path)
  })

  test("requires rustc rather than cargo for a single-file Rust source", () => {
    const result = planRun("/tmp/main.rs", "rust")
    if (Bun.which("rustc")) {
      expect(result.plan?.label).toBe("rustc")
    } else {
      expect(result.missing).toBe("rustc")
    }
  })
})
