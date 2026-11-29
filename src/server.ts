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

export function createStaticHandler(distDir: string): (request: Request) => Promise<Response> {
  return async (request: Request) => {
    const pathname = new URL(request.url).pathname;
    const candidate = Bun.file(distDir + pathname);
    if (pathname !== "/" && (await candidate.exists())) {
      return new Response(candidate);
    }
    const index = Bun.file(`${distDir}/index.html`);
    if (await index.exists()) {
      return new Response(index);
    }
    return new Response("Frontend has not been built yet. Run `bun run build`.", { status: 404 });
  };
}
