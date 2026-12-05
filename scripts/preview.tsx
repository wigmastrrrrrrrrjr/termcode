/**
 * Headless preview. Renders termcode into a test renderer and writes plain
 * character frames to /tmp/termcode-preview so the layout can be reviewed
 * without a real terminal.
 *
 *   bun run scripts/preview.tsx [editor|palette|themes|help|welcome] [width] [height]
 */
import { mkdirSync, writeFileSync } from "fs"
import { join } from "path"
import { act } from "react"
import { testRender } from "@opentui/react/test-utils"
import type { CapturedFrame } from "@opentui/core"
import { App } from "../src/App"
import { TermcodeStore } from "../src/core/store"

const screen = process.argv[2] ?? "editor"
const width = Number(process.argv[3] ?? 100)
const height = Number(process.argv[4] ?? 30)
const outDir = "/tmp/termcode-preview"
mkdirSync(outDir, { recursive: true })

const demo = join(import.meta.dir, "..", "demo")
const file = join(demo, "src", "app.ts")

const store = new TermcodeStore()

if (screen !== "welcome") {
  await act(async () => {
    await store.openWorkspace(demo)
    await store.openFile(file)
    await Bun.sleep(250)
    if (screen === "palette") store.openPalette("commands")
    if (screen === "themes") store.openPalette("theme")
    if (screen === "help") store.openHelp()
    await Bun.sleep(80)
  })
}

const setup = await testRender(<App store={store} />, { width, height })
await setup.renderOnce()
if (screen !== "welcome") {
  await act(async () => {
    await Bun.sleep(1200)
  })
  await setup.renderOnce()
}

const frame = setup.captureCharFrame()
writeFileSync(join(outDir, `${screen}-${width}x${height}.txt`), frame, "utf8")

const spans = setup.captureSpans()
const html = frameToHtml(spans)
writeFileSync(join(outDir, `${screen}-${width}x${height}.html`), html, "utf8")
writeFileSync(
  join(outDir, `${screen}-${width}x${height}.spans.json`),
  JSON.stringify(
    spans.lines.map((line) =>
      line.spans.map((span) => ({
        text: span.text,
        fg: hex(span.fg),
        bg: hex(span.bg),
        attributes: span.attributes,
      })),
    ),
  ),
  "utf8",
)
process.stdout.write(frame)
process.stdout.write(`\n[saved ${outDir}/${screen}-${width}x${height}.{txt,html}]\n`)

setup.renderer.destroy()
process.exit(0)

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

function color(value: { toInts(): [number, number, number, number] }): string {
  const [r, g, b] = value.toInts()
  return `rgb(${r},${g},${b})`
}

function hex(value: { toInts(): [number, number, number, number] }): string {
  const [r, g, b] = value.toInts()
  return `#${[r, g, b].map((part) => part.toString(16).padStart(2, "0")).join("")}`
}

function frameToHtml(frame: CapturedFrame): string {
  const rows = frame.lines
    .map((line) => {
      const spans = line.spans
        .map((span) => {
          const attrs = span.attributes & 255
          const style = [`color:${color(span.fg)}`, `background:${color(span.bg)}`]
          if (attrs & 1) style.push("font-weight:700")
          if (attrs & 2) style.push("opacity:.65")
          if (attrs & 4) style.push("font-style:italic")
          if (attrs & 8) style.push("text-decoration:underline")
          if (attrs & 128) style.push("text-decoration:line-through")
          return `<span style="${style.join(";")}">${escapeHtml(span.text)}</span>`
        })
        .join("")
      return `<div class="row">${spans}</div>`
    })
    .join("\n")

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  html, body { margin: 0; background: #05070d; }
  body { padding: 28px; }
  .screen {
    display: inline-block;
    padding: 10px;
    background: #000;
    border-radius: 10px;
    box-shadow: 0 24px 70px rgba(0,0,0,.65);
    font-family: "DejaVu Sans Mono", "Liberation Mono", monospace;
    font-size: 15px;
    line-height: 19px;
    white-space: pre;
  }
  .row { height: 19px; }
</style>
</head>
<body><div class="screen">
${rows}
</div></body>
</html>`
}
