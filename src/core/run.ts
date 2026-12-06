// Run-current-file helper: picks a runtime and captures output.
import { basename, dirname, extname } from "path"

export interface RunPlan {
  command: string[]
  label: string
  cwd: string
}

export interface RunResult {
  ok: boolean
  code: number | null
  stdout: string
  stderr: string
  durationMs: number
  plan: RunPlan
}

function which(cmd: string): string | null {
  return Bun.which(cmd)
}

function pick(candidates: string[]): string | null {
  for (const c of candidates) {
    const found = which(c)
    if (found) return c
  }
  return null
}

export function planRun(filePath: string, languageId: string | null): { plan: RunPlan | null; missing?: string } {
  const ext = extname(filePath).toLowerCase()
  const base = basename(filePath)
  const cwd = dirname(filePath)

  const byLang: Record<string, () => { cmd: string[]; label: string; needs?: string[] } | { missing: string }> = {
    python: () => {
      const exe = pick(["python3", "python"])
      if (!exe) return { missing: "python3/python" }
      return { cmd: [exe, filePath], label: exe }
    },
    javascript: () => {
      const exe = pick(["bun", "node"])
      if (!exe) return { missing: "bun/node" }
      return { cmd: [exe, filePath], label: exe }
    },
    typescript: () => {
      const exe = pick(["bun", "tsx", "ts-node"])
      if (!exe) return { missing: "bun/tsx" }
      return { cmd: [exe, filePath], label: exe }
    },
    tsx: () => {
      const exe = pick(["bun", "tsx"])
      if (!exe) return { missing: "bun/tsx" }
      return { cmd: [exe, filePath], label: exe }
    },
    jsx: () => {
      const exe = pick(["bun", "node"])
      if (!exe) return { missing: "bun/node" }
      return { cmd: [exe, filePath], label: exe }
    },
    bash: () => {
      const exe = pick(["bash", "sh"])
      if (!exe) return { missing: "bash/sh" }
      return { cmd: [exe, filePath], label: exe }
    },
    sh: () => {
      const exe = pick(["bash", "sh"])
      if (!exe) return { missing: "sh" }
      return { cmd: [exe, filePath], label: exe }
    },
    go: () => {
      const exe = pick(["go"])
      if (!exe) return { missing: "go" }
      return { cmd: [exe, "run", filePath], label: "go run" }
    },
    ruby: () => {
      const exe = pick(["ruby"])
      if (!exe) return { missing: "ruby" }
      return { cmd: [exe, filePath], label: "ruby" }
    },
    php: () => {
      const exe = pick(["php"])
      if (!exe) return { missing: "php" }
      return { cmd: [exe, filePath], label: "php" }
    },
    lua: () => {
      const exe = pick(["lua"])
      if (!exe) return { missing: "lua" }
      return { cmd: [exe, filePath], label: "lua" }
    },
    rust: () => {
      const exe = pick(["cargo"])
      if (!exe) return { missing: "cargo" }
      // single-file rust isn't `cargo run` usually; fall back to rustc if present
      const rustc = pick(["rustc"])
      if (rustc) return { cmd: ["sh", "-c", `rustc ${JSON.stringify(filePath)} -o /tmp/termcode-rust-out && /tmp/termcode-rust-out`], label: "rustc" }
      return { missing: "rustc" }
    },
    c: () => {
      const cc = pick(["cc", "gcc", "clang"])
      if (!cc) return { missing: "cc/gcc/clang" }
      return { cmd: ["sh", "-c", `${cc} ${JSON.stringify(filePath)} -o /tmp/termcode-c-out && /tmp/termcode-c-out`], label: cc }
    },
    cpp: () => {
      const cc = pick(["c++", "g++", "clang++"])
      if (!cc) return { missing: "c++/g++/clang++" }
      return { cmd: ["sh", "-c", `${cc} ${JSON.stringify(filePath)} -o /tmp/termcode-cpp-out && /tmp/termcode-cpp-out`], label: cc }
    },
  }

  const key = languageId ?? ""
  const fn = byLang[key]
  if (fn) {
    const r = fn()
    if ("missing" in r) return { plan: null, missing: r.missing }
    return { plan: { command: r.cmd, label: r.label, cwd } }
  }

  // extension fallback
  if (ext === ".py") return planRun(filePath, "python")
  if (ext === ".js" || ext === ".mjs" || ext === ".cjs") return planRun(filePath, "javascript")
  if (ext === ".ts" || ext === ".mts" || ext === ".cts") return planRun(filePath, "typescript")
  if (ext === ".tsx") return planRun(filePath, "tsx")
  if (ext === ".jsx") return planRun(filePath, "jsx")
  if (ext === ".sh") return planRun(filePath, "bash")
  if (ext === ".go") return planRun(filePath, "go")
  if (ext === ".rb") return planRun(filePath, "ruby")
  if (ext === ".php") return planRun(filePath, "php")
  if (ext === ".lua") return planRun(filePath, "lua")
  if (ext === ".rs") return planRun(filePath, "rust")
  if (ext === ".c") return planRun(filePath, "c")
  if (ext === ".cpp" || ext === ".cc" || ext === ".cxx") return planRun(filePath, "cpp")

  return { plan: null, missing: `no runner for ${base}` }
}

export async function runFile(plan: RunPlan, timeoutMs = 15000): Promise<RunResult> {
  const started = Date.now()
  const proc = Bun.spawn(plan.command, {
    cwd: plan.cwd,
    stdout: "pipe",
    stderr: "pipe",
    stdin: "ignore",
    env: { ...process.env },
  })

  let killed = false
  const timer = setTimeout(() => {
    killed = true
    try { proc.kill() } catch {}
  }, timeoutMs)

  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ])
  clearTimeout(timer)

  return {
    ok: code === 0 && !killed,
    code: killed ? null : code,
    stdout: stdout.slice(0, 20000),
    stderr: (killed ? stderr + "\n[terminated: timeout]" : stderr).slice(0, 20000),
    durationMs: Date.now() - started,
    plan,
  }
}
