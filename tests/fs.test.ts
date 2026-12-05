import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "fs"
import { homedir, tmpdir } from "os"
import { join } from "path"
import {
  ancestorsOf,
  buildFileIndex,
  displayPath,
  expandHome,
  findNode,
  flattenTree,
  inside,
  loadSession,
  projectName,
  readTextFile,
  recentFilesExisting,
  recentWorkspacesExisting,
  relativeTo,
  rememberFile,
  rememberWorkspace,
  updateTree,
  writeTextFile,
  type SessionData,
  type TreeNode,
} from "../src/core/fs"

let root: string

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "termcode-fs-"))
  mkdirSync(join(root, "src"), { recursive: true })
  mkdirSync(join(root, "node_modules", "pkg"), { recursive: true })
  writeFileSync(join(root, "README.md"), "# hello\n")
  writeFileSync(join(root, "src", "app.ts"), "export const app = 1\n")
  writeFileSync(join(root, "node_modules", "pkg", "index.js"), "ignored\n")
})

afterAll(() => {
  rmSync(root, { recursive: true, force: true })
})

describe("path helpers", () => {
  test("inside only accepts descendants", () => {
    expect(inside(root, join(root, "src", "app.ts"))).toBe(true)
    expect(inside(root, dirnameOf(root))).toBe(false)
    expect(inside(root, root)).toBe(true)
  })

  test("relativeTo uses forward slashes", () => {
    expect(relativeTo(root, join(root, "src", "app.ts"))).toBe("src/app.ts")
    expect(relativeTo(root, root)).toBe(".")
  })

  test("expandHome handles ~ paths", () => {
    expect(expandHome("~")).toBe(homedir())
    expect(expandHome("~/code")).toBe(join(homedir(), "code"))
    expect(expandHome("./code")).toBe("./code")
  })

  test("displayPath abbreviates the home directory", () => {
    expect(displayPath(homedir())).toBe("~")
    expect(displayPath(homedir() + "/code")).toBe("~/code")
  })

  test("projectName is the folder name", () => {
    expect(projectName(root)).toBe(root.split("/").pop()!)
  })

  test("ancestorsOf lists parent folders below the root", () => {
    const deep = join(root, "a", "b", "c.txt")
    expect(ancestorsOf(root, deep)).toEqual([join(root, "a", "b"), join(root, "a")])
  })
})

describe("tree helpers", () => {
  const tree: TreeNode = {
    name: "root",
    path: "/root",
    rel: ".",
    dir: true,
    loaded: true,
    children: [
      {
        name: "src",
        path: "/root/src",
        rel: "src",
        dir: true,
        loaded: true,
        children: [{ name: "a.ts", path: "/root/src/a.ts", rel: "src/a.ts", dir: false, loaded: true }],
      },
      { name: "b.txt", path: "/root/b.txt", rel: "b.txt", dir: false, loaded: true },
    ],
  }

  test("findNode walks children", () => {
    expect(findNode(tree, "/root/src/a.ts")?.name).toBe("a.ts")
    expect(findNode(tree, "/root/missing")).toBeNull()
  })

  test("flattenTree respects expansion", () => {
    const collapsed = flattenTree(tree.children, new Set())
    expect(collapsed.map((row) => row.node.name)).toEqual(["src", "b.txt"])

    const expanded = flattenTree(tree.children, new Set(["/root/src"]))
    expect(expanded.map((row) => `${row.depth}:${row.node.name}`)).toEqual([
      "0:src",
      "1:a.ts",
      "0:b.txt",
    ])
  })

  test("updateTree replaces one node without touching siblings", () => {
    const next = updateTree(tree, "/root/src", (node) => ({ ...node, loaded: false }))
    expect(next).not.toBe(tree)
    expect(next.children![0]!.loaded).toBe(false)
    expect(next.children![1]).toBe(tree.children![1]!)
  })
})

describe("workspace index", () => {
  test("skips ignored folders and sorts names", async () => {
    const files = await buildFileIndex(root)
    expect(files).toEqual(["README.md", "src/app.ts"])
  })

  test("readTextFile normalises CRLF and remembers it", async () => {
    writeFileSync(join(root, "crlf.txt"), "a\r\nb\r\n")
    const result = await readTextFile(join(root, "crlf.txt"))
    expect(result.text).toBe("a\nb\n")
    expect(result.eol).toBe("\r\n")
    expect(result.binary).toBe(false)
  })

  test("readTextFile detects binary data", async () => {
    writeFileSync(join(root, "blob.bin"), Buffer.from([0, 1, 2, 3]))
    const result = await readTextFile(join(root, "blob.bin"))
    expect(result.binary).toBe(true)
  })

  test("writeTextFile converts LF back to CRLF", async () => {
    const target = join(root, "out", "file.txt")
    await writeTextFile(target, "a\nb\n", "\r\n")
    expect(readFileSync(target, "utf8")).toBe("a\r\nb\r\n")
  })
})

describe("session memory", () => {
  test("rememberWorkspace moves an entry to the front", () => {
    let session: SessionData = { recentWorkspaces: [], recentFiles: [], theme: "midnight" }
    session = rememberWorkspace(session, "/a")
    session = rememberWorkspace(session, "/b")
    session = rememberWorkspace(session, "/a")
    expect(session.recentWorkspaces.map((entry) => entry.path)).toEqual(["/a", "/b"])
  })

  test("rememberFile caps the list at 30", () => {
    let session: SessionData = { recentWorkspaces: [], recentFiles: [], theme: "midnight" }
    for (let index = 0; index < 40; index++) session = rememberFile(session, `/f/${index}`)
    expect(session.recentFiles).toHaveLength(30)
    expect(session.recentFiles[0]!.path).toBe("/f/39")
  })

  test("recent helpers hide missing files", () => {
    const session = {
      recentWorkspaces: [{ path: root, at: 1 }],
      recentFiles: [
        { path: join(root, "README.md"), at: 2 },
        { path: join(root, "gone.md"), at: 3 },
      ],
      theme: "midnight",
    }
    expect(recentWorkspacesExisting(session).map((entry) => entry.path)).toEqual([root])
    expect(recentFilesExisting(session, root).map((entry) => entry.path)).toEqual([join(root, "README.md")])
  })

  test("loadSession is safe without a config file", () => {
    const session = loadSession()
    expect(Array.isArray(session.recentWorkspaces)).toBe(true)
    expect(typeof session.theme).toBe("string")
  })
})

function dirnameOf(path: string): string {
  return path.slice(0, path.lastIndexOf("/")) || "/"
}
