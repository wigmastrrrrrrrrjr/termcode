// Language detection and comment rules by file extension/name.
export interface LanguageInfo {
  /** Shiki language id, or null for plain text. */
  id: string | null
  label: string
  /** A line-comment prefix, or a block pair. */
  comment: string | { open: string; close: string } | null
}

interface LanguageSpec {
  id: string | null
  label: string
  comment: string | { open: string; close: string } | null
  extensions: string[]
  filenames?: string[]
}

const C_LIKE = "//"
const HASH = "#"

const SPECS: LanguageSpec[] = [
  { id: "typescript", label: "TypeScript", comment: C_LIKE, extensions: ["ts", "mts", "cts"] },
  { id: "tsx", label: "TSX", comment: C_LIKE, extensions: ["tsx"] },
  { id: "javascript", label: "JavaScript", comment: C_LIKE, extensions: ["js", "mjs", "cjs"] },
  { id: "jsx", label: "JSX", comment: C_LIKE, extensions: ["jsx"] },
  { id: "json", label: "JSON", comment: null, extensions: ["json", "webmanifest"] },
  { id: "jsonc", label: "JSON with comments", comment: C_LIKE, extensions: ["jsonc"] },
  { id: "json5", label: "JSON5", comment: C_LIKE, extensions: ["json5"] },
  { id: "yaml", label: "YAML", comment: HASH, extensions: ["yaml", "yml"] },
  { id: "toml", label: "TOML", comment: HASH, extensions: ["toml"] },
  { id: "ini", label: "INI", comment: ";", extensions: ["ini", "cfg", "conf", "properties"] },
  { id: "dotenv", label: "dotenv", comment: HASH, extensions: ["env"], filenames: [".env"] },
  { id: "markdown", label: "Markdown", comment: { open: "<!--", close: "-->" }, extensions: ["md", "markdown", "mdx"] },
  { id: "html", label: "HTML", comment: { open: "<!--", close: "-->" }, extensions: ["html", "htm"] },
  { id: "xml", label: "XML", comment: { open: "<!--", close: "-->" }, extensions: ["xml", "svg", "plist"] },
  { id: "css", label: "CSS", comment: { open: "/*", close: "*/" }, extensions: ["css"] },
  { id: "scss", label: "SCSS", comment: "//", extensions: ["scss", "sass"] },
  { id: "less", label: "Less", comment: "//", extensions: ["less"] },
  { id: "python", label: "Python", comment: HASH, extensions: ["py", "pyi", "pyw"] },
  { id: "rust", label: "Rust", comment: C_LIKE, extensions: ["rs"] },
  { id: "go", label: "Go", comment: C_LIKE, extensions: ["go"] },
  { id: "java", label: "Java", comment: C_LIKE, extensions: ["java"] },
  { id: "kotlin", label: "Kotlin", comment: C_LIKE, extensions: ["kt", "kts"] },
  { id: "scala", label: "Scala", comment: C_LIKE, extensions: ["scala", "sc"] },
  { id: "swift", label: "Swift", comment: C_LIKE, extensions: ["swift"] },
  { id: "c", label: "C", comment: C_LIKE, extensions: ["c", "h"] },
  { id: "cpp", label: "C++", comment: C_LIKE, extensions: ["cpp", "cxx", "cc", "hpp", "hxx", "hh"] },
  { id: "csharp", label: "C#", comment: C_LIKE, extensions: ["cs"] },
  { id: "ruby", label: "Ruby", comment: HASH, extensions: ["rb", "rake", "gemspec"] },
  { id: "php", label: "PHP", comment: C_LIKE, extensions: ["php"] },
  { id: "lua", label: "Lua", comment: "--", extensions: ["lua"] },
  { id: "r", label: "R", comment: HASH, extensions: ["r", "R"] },
  { id: "dart", label: "Dart", comment: C_LIKE, extensions: ["dart"] },
  { id: "zig", label: "Zig", comment: C_LIKE, extensions: ["zig"] },
  { id: "elixir", label: "Elixir", comment: HASH, extensions: ["ex", "exs"] },
  { id: "haskell", label: "Haskell", comment: "--", extensions: ["hs", "lhs"] },
  { id: "clojure", label: "Clojure", comment: ";", extensions: ["clj", "cljs", "cljc"] },
  { id: "bash", label: "Shell", comment: HASH, extensions: ["sh", "bash", "zsh", "fish"], filenames: [".bashrc", ".zshrc", ".profile"] },
  { id: "fish", label: "Fish", comment: HASH, extensions: ["fish"] },
  { id: "powershell", label: "PowerShell", comment: HASH, extensions: ["ps1", "psm1"] },
  { id: "sql", label: "SQL", comment: "--", extensions: ["sql"] },
  { id: "graphql", label: "GraphQL", comment: HASH, extensions: ["graphql", "gql"] },
  { id: "prisma", label: "Prisma", comment: C_LIKE, extensions: ["prisma"] },
  { id: "vue", label: "Vue", comment: { open: "<!--", close: "-->" }, extensions: ["vue"] },
  { id: "svelte", label: "Svelte", comment: { open: "<!--", close: "-->" }, extensions: ["svelte"] },
  { id: "astro", label: "Astro", comment: { open: "<!--", close: "-->" }, extensions: ["astro"] },
  { id: "dockerfile", label: "Dockerfile", comment: HASH, extensions: ["dockerfile"], filenames: ["Dockerfile", "Containerfile"] },
  { id: "makefile", label: "Makefile", comment: HASH, extensions: ["mk", "mak"], filenames: ["Makefile", "makefile", "GNUmakefile"] },
  { id: "cmake", label: "CMake", comment: HASH, extensions: ["cmake"], filenames: ["CMakeLists.txt"] },
  { id: "nginx", label: "Nginx", comment: HASH, extensions: ["nginx"], filenames: ["nginx.conf"] },
  { id: "diff", label: "Diff", comment: null, extensions: ["diff", "patch"] },
  { id: "tex", label: "LaTeX", comment: "%", extensions: ["tex", "latex"] },
  { id: "objective-c", label: "Objective-C", comment: C_LIKE, extensions: ["m", "mm"] },
  { id: "groovy", label: "Groovy", comment: C_LIKE, extensions: ["groovy", "gradle"] },
  { id: "perl", label: "Perl", comment: HASH, extensions: ["pl", "pm"] },
  { id: "nim", label: "Nim", comment: HASH, extensions: ["nim"] },
  { id: "ocaml", label: "OCaml", comment: null, extensions: ["ml", "mli"] },
  { id: "julia", label: "Julia", comment: HASH, extensions: ["jl"] },
  { id: "erlang", label: "Erlang", comment: "%", extensions: ["erl", "hrl"] },
  { id: "solidity", label: "Solidity", comment: C_LIKE, extensions: ["sol"] },
  { id: "text", label: "Plain Text", comment: null, extensions: ["txt", "log", "csv", "tsv", "text"] },
]

function specById(id: string): LanguageSpec | null {
  return SPECS.find((spec) => spec.id === id) ?? null
}

const byFilename = new Map<string, LanguageSpec>()
const byExtension = new Map<string, LanguageSpec>()

for (const spec of SPECS) {
  for (const filename of spec.filenames ?? []) byFilename.set(filename, spec)
  for (const extension of spec.extensions) byExtension.set(extension.toLowerCase(), spec)
}

const PLAIN: LanguageInfo = { id: null, label: "Plain Text", comment: null }

export function languageForFile(path: string): LanguageInfo {
  const name = path.split(/[\\/]/).pop() ?? path
  const exact = byFilename.get(name) ?? byFilename.get(name.toLowerCase())
  if (exact) return { id: exact.id, label: exact.label, comment: exact.comment }

  const dot = name.lastIndexOf(".")
  const extension = dot >= 0 ? name.slice(dot + 1).toLowerCase() : ""
  const found = byExtension.get(extension)
  if (!found) {
    if (/^readme$/i.test(name)) return { id: "markdown", label: "Markdown", comment: { open: "<!--", close: "-->" } }
    if (/^license$/i.test(name)) return PLAIN
    if (name.startsWith(".")) return { id: "bash", label: "Shell", comment: HASH }
    return PLAIN
  }
  const info = specById(found.id!)
  return info ? { id: info.id, label: info.label, comment: info.comment } : PLAIN
}

export function languageLabel(id: string | null): string {
  if (!id) return "Plain Text"
  return specById(id)?.label ?? id
}

export function detectIndentUnit(text: string): string {
  let tabs = 0
  let twos = 0
  let fours = 0
  for (const line of text.split("\n", 4000)) {
    if (!line.trim()) continue
    if (line.startsWith("\t")) tabs++
    else if (line.startsWith("    ")) fours++
    else if (line.startsWith("  ")) twos++
  }
  if (tabs > Math.max(twos, fours)) return "\t"
  return fours > twos ? "    " : "  "
}

export function detectEol(text: string): "\n" | "\r\n" {
  const crlf = text.indexOf("\r\n")
  return crlf === -1 ? "\n" : "\r\n"
}

export function extensionOf(path: string): string {
  const name = path.split(/[\\/]/).pop() ?? path
  const dot = name.lastIndexOf(".")
  return dot <= 0 ? "" : name.slice(dot + 1).toLowerCase()
}

/** A tiny two-character badge shown in the explorer and quick-open list. */
export function fileBadge(name: string): { text: string; tone: "blue" | "yellow" | "green" | "purple" | "orange" | "red" | "cyan" | "muted" } {
  const ext = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1).toLowerCase() : ""
  switch (ext) {
    case "ts":
    case "tsx":
    case "mts":
    case "cts":
      return { text: "ts", tone: "blue" }
    case "js":
    case "jsx":
    case "mjs":
    case "cjs":
      return { text: "js", tone: "yellow" }
    case "json":
    case "jsonc":
    case "json5":
      return { text: "{}", tone: "yellow" }
    case "css":
    case "scss":
    case "sass":
    case "less":
      return { text: "#", tone: "blue" }
    case "html":
    case "htm":
      return { text: "<>", tone: "orange" }
    case "md":
    case "mdx":
    case "markdown":
      return { text: "md", tone: "muted" }
    case "py":
      return { text: "py", tone: "green" }
    case "rs":
      return { text: "rs", tone: "orange" }
    case "go":
      return { text: "go", tone: "cyan" }
    case "java":
    case "kt":
    case "kts":
      return { text: "jv", tone: "red" }
    case "c":
    case "h":
    case "cpp":
    case "hpp":
    case "cc":
      return { text: "c+", tone: "cyan" }
    case "sh":
    case "bash":
    case "zsh":
      return { text: "sh", tone: "green" }
    case "yml":
    case "yaml":
      return { text: "y:", tone: "purple" }
    case "toml":
    case "ini":
    case "cfg":
      return { text: "tm", tone: "orange" }
    case "sql":
      return { text: "db", tone: "cyan" }
    case "lock":
      return { text: "lk", tone: "muted" }
    case "svg":
    case "png":
    case "jpg":
    case "jpeg":
    case "gif":
    case "webp":
    case "ico":
      return { text: "im", tone: "purple" }
    case "env":
      return { text: "ev", tone: "yellow" }
    case "txt":
    case "log":
      return { text: "··", tone: "muted" }
    default:
      return { text: "· ", tone: "muted" }
  }
}
