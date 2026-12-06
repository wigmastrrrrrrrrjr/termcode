import { describe, expect, test } from "bun:test"
import { rmSync, writeFileSync } from "fs"
import { join } from "path"
import { availableThemes, loadTheme, makeShikiTheme, THEME_IDS } from "../src/core/theme"

const HEX = /^#[0-9a-fA-F]{3,8}$/

describe("loadTheme", () => {
  test("loads every bundled theme", () => {
    for (const id of THEME_IDS) {
      const theme = loadTheme(id)
      expect(theme.id).toBe(id)
      expect(theme.label.length).toBeGreaterThan(0)
      expect(theme.bg).toMatch(HEX)
      expect(theme.fg).toMatch(HEX)
      expect(theme.syn.keyword).toMatch(HEX)
    }
    expect(loadTheme("ember").bg).toBe("#14110e")
    expect(loadTheme("paper").type).toBe("light")
  })

  test("falls back to midnight for unknown ids", () => {
    expect(loadTheme("not-a-theme").id).toBe("midnight")
  })

  test("discovers themes from the themes folder", () => {
    expect(availableThemes()).toEqual(expect.arrayContaining([...THEME_IDS]))
  })

  test("loads a user CSS theme", () => {
    const id = `custom_test-${process.pid}`
    const path = join(import.meta.dir, "..", "themes", `${id}.css`)
    writeFileSync(path, ":root { --theme-name: Custom Test; --bg: #123456; }\n")
    try {
      expect(availableThemes()).toContain(id)
      expect(loadTheme(id)).toMatchObject({ id, label: "Custom Test", bg: "#123456" })
    } finally {
      rmSync(path, { force: true })
    }
  })

  test("themes are cached", () => {
    expect(loadTheme("midnight")).toBe(loadTheme("midnight"))
  })
})

describe("makeShikiTheme", () => {
  test("builds a complete theme per palette", () => {
    for (const id of THEME_IDS) {
      const theme = makeShikiTheme(loadTheme(id))
      expect(theme.name).toBe(`termcode-${id}`)
      expect(["dark", "light"]).toContain(theme.type)
      expect(theme.colors["editor.foreground"]).toMatch(HEX)
      expect(theme.tokenColors.length).toBeGreaterThan(10)
    }
  })

  test("does not use broad catch-all scopes", () => {
    // Regression: a `source`/`text` rule made Shiki colour whole lines.
    const theme = makeShikiTheme(loadTheme("midnight"))
    for (const rule of theme.tokenColors) {
      const scopes = Array.isArray(rule.scope) ? rule.scope : [rule.scope]
      expect(scopes).not.toContain("source")
      expect(scopes).not.toContain("text")
      expect(scopes).not.toContain("meta.embedded")
    }
  })

  test("every rule carries a valid colour or font style", () => {
    const theme = makeShikiTheme(loadTheme("ember"))
    for (const rule of theme.tokenColors) {
      const settings = rule.settings as { foreground?: string; fontStyle?: string }
      expect(Boolean(settings.foreground || settings.fontStyle)).toBe(true)
      if (settings.foreground) expect(settings.foreground).toMatch(HEX)
    }
  })
})
