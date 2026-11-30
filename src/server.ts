import { stat } from "node:fs/promises";
import { resolve, sep } from "node:path";
import type { Db } from "mongodb";

export function createHealthHandler(targetDb: Pick<Db, "command">): () => Promise<Response> {
  return async () => {
    try {
      await Promise.race([
        targetDb.command({ ping: 1 }, { signal: AbortSignal.timeout(2000) }),
        Bun.sleep(2000).then(() => {
          throw new Error("MongoDB health check timed out");
        }),
      ]);
      return Response.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
    } catch {
      return Response.json(
        { status: "unavailable" },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
  };
}

async function isRegularFile(filePath: string): Promise<boolean> {
  try {
    return (await stat(filePath)).isFile();
  } catch {
    return false;
  }
}

export function createStaticHandler(distDir: string): (request: Request) => Promise<Response> {
  const root = resolve(distDir);
  const indexPath = resolve(root, "index.html");

  return async (request: Request) => {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: { Allow: "GET, HEAD" },
      });
    }

    let decodedPathname: string;
    try {
      decodedPathname = decodeURIComponent(new URL(request.url).pathname);
    } catch {
      return new Response("Bad Request", { status: 400 });
    }

    const relativePath = decodedPathname.replace(/^\/+/, "");
    const candidatePath = resolve(root, relativePath);
    if (candidatePath !== root && !candidatePath.startsWith(root + sep)) {
      return new Response("Forbidden", { status: 403 });
    }

    if (relativePath.length > 0 && (await isRegularFile(candidatePath))) {
      const cacheControl = relativePath.startsWith("assets/")
        ? "public, max-age=31536000, immutable"
        : "no-cache";
      return new Response(Bun.file(candidatePath), {
        headers: { "Cache-Control": cacheControl },
      });
    }

    if (await isRegularFile(indexPath)) {
      return new Response(Bun.file(indexPath), {
        headers: { "Cache-Control": "no-cache" },
      });
    }

    return new Response("Frontend has not been built yet. Run `bun run build`.", { status: 404 });
  };
}
