import { createGateway } from "@mit-sdg/sync-engine/boundary";
import { createHttpHandler } from "@mit-sdg/sync-engine-http/handler";
import { assembleApplication } from "./assembly.ts";
import { db } from "./db.ts";
import { policy } from "./http.ts";

const application = assembleApplication();
const gateway = createGateway({ application });
const api = createHttpHandler({ application, gateway, policy });

const dist = `${import.meta.dir}/../frontend/dist`;

const server = Bun.serve({
  hostname: process.env.HOST ?? "127.0.0.1",
  port: Number(process.env.PORT ?? 3000),
  routes: {
    "/api/*": api,
    "/health": async () => {
      try {
        await Promise.race([
          db.command({ ping: 1 }, { signal: AbortSignal.timeout(2000) }),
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
    },
  },
  async fetch(request) {
    const pathname = new URL(request.url).pathname;
    const candidate = Bun.file(dist + pathname);
    if (pathname !== "/" && (await candidate.exists())) {
      return new Response(candidate);
    }
    const index = Bun.file(`${dist}/index.html`);
    if (await index.exists()) {
      return new Response(index);
    }
    return new Response("Frontend has not been built yet. Run `bun run build`.", { status: 404 });
  },
});

console.log(`Backend listening on ${server.url}`);
