// tcode-dev push: bumps version and uploads the release to Upstash Blob (private)
// Usage: tcode-dev push --incrementversion -userbuild
import { createHash } from "crypto"
import { readFileSync, writeFileSync, readdirSync, statSync } from "fs"
import { join, relative } from "path"

const root = join(import.meta.dir, "..")
const args = new Set(process.argv.slice(2))
const doPush = args.has("push")
const increment = args.has("--incrementversion") || args.has("--increment")
const userBuild = args.has("-userbuild") || args.has("--userbuild")

function walk(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git" || name === ".termcode" || name === "dist" || name === ".wrangler" || name === "drafts") continue
    const full = join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) out.push(...walk(full))
    else if (st.isFile()) out.push(full)
  }
  return out
}

function bump(v: string): string {
  const m = v.match(/^(\d+)\.(\d+)\.(\d+)(?:-dev\.(\d+))?$/)
  if (!m) return v + "-dev.1"
  const major = Number(m[1]), minor = Number(m[2]), patch = Number(m[3])
  const dev = m[4] ? Number(m[4]) + 1 : 1
  // dev builds increment dev counter; userbuild increments patch too
  if (userBuild) return `${major}.${minor}.${patch + 1}-dev.${dev}`
  return `${major}.${minor}.${patch}-dev.${dev}`
}

async function uploadFile(token: string, pathname: string, body: Buffer): Promise<void> {
  // Request signed upload URL from Upstash Blob API
  const sign = await fetch("https://blob.vercel-storage.com/upload", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "x-api-version": "7",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      pathname,
      callbackUrl: "http://localhost/callback",
      clientPayload: null,
      multipart: false,
    }),
  })
  // Fallback: use Upstash REST /api/v2/blob/upload-url if needed
  if (!sign.ok) {
    // Try Upstash native signed upload flow
    const up = await fetch("https://blob-api.upstash.com/api/v2/blob/upload-url", {
      method: "POST",
      headers: { authorization: `Basic ${btoa(token)}`, "content-type": "application/json" },
      body: JSON.stringify({ key: pathname }),
    })
    if (!up.ok) throw new Error(`upload-url failed: ${up.status} ${await up.text()}`)
    const info = await up.json() as { url: string }
    const put = await fetch(info.url, { method: "PUT", body: new Uint8Array(body) })
    if (!put.ok) throw new Error(`upload failed: ${put.status} ${await put.text()}`)
    return
  }
  const info = await sign.json() as { url: string }
  const put = await fetch(info.url, { method: "PUT", body: new Uint8Array(body) })
  if (!put.ok) throw new Error(`upload failed: ${put.status} ${await put.text()}`)
}

async function upstashPut(token: string, key: string, body: Buffer): Promise<void> {
  // Upstash Blob REST: PUT /{key} with bearer token
  // Use the known working signed upload pattern via MCP-style API? Simpler: use the blob API base.
  // Token format is user:pass. Use basic auth.
  const url = `https://blob-api.upstash.com/${encodeURIComponent(key).replace(/%2F/g, "/")}`
  const res = await fetch(url, {
    method: "PUT",
    headers: { authorization: `Basic ${btoa(token)}` },
    body: new Uint8Array(body),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => "")
    throw new Error(`Blob upload failed for ${key}: ${res.status} ${text}`)
  }
}

async function main() {
  if (!doPush) {
    console.log("usage: tcode-dev push --incrementversion -userbuild")
    process.exit(2)
  }

  let version = readFileSync(join(root, "VERSION"), "utf8").trim()
  if (increment) {
    version = bump(version)
    writeFileSync(join(root, "VERSION"), version + "\n")
    const pkgPath = join(root, "package.json")
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"))
    pkg.version = version
    writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n")
    console.log("version bumped to", version)
  }

  const token = process.env.UPSTASH_BLOB_TOKEN || process.env.UPSTASH_BLOB_REST_TOKEN || ""
  if (!token) {
    console.error("Missing UPSTASH_BLOB_TOKEN. Refusing to push without credentials.")
    console.error("Set UPSTASH_BLOB_TOKEN in env (private). This command is for the developer only.")
    process.exit(1)
  }

  const files = walk(root).map((f) => relative(root, f)).filter((p) => !p.startsWith("server/developer-servers/.wrangler/"))
  const manifest = {
    version,
    channel: "dev",
    notes: `Tcode dev build ${version}`,
    core: ["package.json", "VERSION", "src/index.tsx", "src/core/update.ts", "src/core/store.ts", "bin/tcode", "bin/termcode", "bin/tcode-dev", "bin/termcode-dev"],
    files: files.map((path) => ({ path, sha256: createHash("sha256").update(readFileSync(join(root, path))).digest("hex") })),
  }

  // upload files under termcodemain/<version>/...
  for (const path of files) {
    const body = readFileSync(join(root, path))
    await upstashPut(token, `termcodemain/${version}/${path}`, body)
    console.log("uploaded", path)
  }
  await upstashPut(token, `termcodemain/manifest.json`, Buffer.from(JSON.stringify(manifest, null, 2) + "\n"))
  // also store latest pointer
  await upstashPut(token, `termcodemain/latest.json`, Buffer.from(JSON.stringify({ version, channel: "dev" }, null, 2) + "\n"))
  console.log("pushed manifest for", version)
}
main().catch((err) => { console.error(err); process.exit(1) })
