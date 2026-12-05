import { describe, expect, test } from "bun:test"
import {
  detectEol,
  detectIndentUnit,
  extensionOf,
  fileBadge,
  languageForFile,
  languageLabel,
} from "../src/core/languages"

describe("languageForFile", () => {
  test("recognises common extensions", () => {
    expect(languageForFile("src/app.ts").id).toBe("typescript")
    expect(languageForFile("src/app.tsx").id).toBe("tsx")
    expect(languageForFile("style.css").id).toBe("css")
    expect(languageForFile("README.md").id).toBe("markdown")
    expect(languageForFile("main.py").id).toBe("python")
  })

  test("recognises exact file names", () => {
    expect(languageForFile("Makefile").id).toBe("makefile")
    expect(languageForFile("Dockerfile").id).toBe("dockerfile")
    expect(languageForFile(".env").id).toBe("dotenv")
    expect(languageForFile(".bashrc").id).toBe("bash")
  })

  test("falls back to markdown for README without an extension", () => {
    expect(languageForFile("README").id).toBe("markdown")
  })

  test("uses plain text for unknown or license files", () => {
    expect(languageForFile("notes.xyz").id).toBeNull()
    expect(languageForFile("LICENSE").id).toBeNull()
    expect(languageLabel(null)).toBe("Plain Text")
  })

  test("is case-insensitive for extensions", () => {
    expect(languageForFile("APP.TS").id).toBe("typescript")
  })
})

describe("detectIndentUnit", () => {
  test("prefers tabs when they dominate", () => {
    expect(detectIndentUnit("function f() {\n\treturn 1\n}\n")).toBe("\t")
  })

  test("detects four spaces", () => {
    expect(detectIndentUnit("def f():\n    return 1\n")).toBe("    ")
  })

  test("defaults to two spaces", () => {
    expect(detectIndentUnit("const a = 1\n  const b = 2\n")).toBe("  ")
  })
})

describe("detectEol", () => {
  test("detects CRLF", () => {
    expect(detectEol("a\r\nb")).toBe("\r\n")
  })

  test("defaults to LF", () => {
    expect(detectEol("a\nb")).toBe("\n")
  })
})

describe("extensionOf", () => {
  test("returns a lowercase extension", () => {
    expect(extensionOf("src/App.TSX")).toBe("tsx")
    expect(extensionOf("Makefile")).toBe("")
    expect(extensionOf(".env")).toBe("")
  })
})

describe("fileBadge", () => {
  test("gives compact, font-independent badges", () => {
    expect(fileBadge("app.ts")).toEqual({ text: "ts", tone: "blue" })
    expect(fileBadge("data.json")).toEqual({ text: "{}", tone: "yellow" })
    expect(fileBadge("page.html")).toEqual({ text: "<>", tone: "orange" })
    expect(fileBadge("unknown.xyz")).toEqual({ text: "· ", tone: "muted" })
  })
})
