import { Bucket } from "@upstash/blob";

interface Env {
  UPSTASH_BLOB_READ_WRITE_TOKEN: string;
  TERMCODE_BLOB_PREFIX?: string;
}

const PREFIX_DEFAULT = "termcodemain/";

function prefix(env: Env): string {
  const value = (env.TERMCODE_BLOB_PREFIX || PREFIX_DEFAULT).trim();
  return value.endsWith("/") ? value : value + "/";
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data, null, 2) + "\n", {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "cache-control": "no-store",
    },
  });
}

function contentTypeFor(path: string): string {
  if (path.endsWith(".json")) return "application/json; charset=utf-8";
  if (path.endsWith(".css")) return "text/css; charset=utf-8";
  if (path.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (
    path.endsWith(".ts") ||
    path.endsWith(".tsx") ||
    path.endsWith(".py") ||
    path.endsWith(".md") ||
    path.endsWith(".txt")
  ) {
    return "text/plain; charset=utf-8";
  }
  return "application/octet-stream";
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method !== "GET" && request.method !== "HEAD") {
      return json({ error: "Method not allowed. This server only serves update files." }, 405);
    }

    if (!env.UPSTASH_BLOB_READ_WRITE_TOKEN) {
      return json({ error: "Server missing UPSTASH_BLOB_READ_WRITE_TOKEN" }, 500);
    }

    const bucket = new Bucket({ token: env.UPSTASH_BLOB_READ_WRITE_TOKEN });
    const base = prefix(env);

    if (path === "/" || path === "/health") {
      return json({ name: "termcode-update-server", ok: true });
    }

    try {
      if (path === "/manifest.json") {
        const obj = await bucket.get(base + "manifest.json");
        const text = await new Response(obj.body).text();
        return new Response(text, {
          status: 200,
          headers: {
            "content-type": "application/json; charset=utf-8",
            "access-control-allow-origin": "*",
            "cache-control": "no-store",
          },
        });
      }

      if (path.startsWith("/files/")) {
        const rel = path.slice("/files/".length);
        if (!rel || rel.includes("..")) return json({ error: "bad path" }, 400);
        const obj = await bucket.get(base + "files/" + rel);
        return new Response(obj.body, {
          status: 200,
          headers: {
            "content-type": contentTypeFor(rel),
            "access-control-allow-origin": "*",
            "cache-control": "public, max-age=60",
          },
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (/not found|404/i.test(message)) return json({ error: "not found" }, 404);
      return json({ error: "upstream error", detail: message }, 502);
    }

    return json({ error: "not found" }, 404);
  },
};
