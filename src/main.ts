import { createGateway } from "@mit-sdg/sync-engine/boundary";
import { createHttpHandler } from "@mit-sdg/sync-engine-http/handler";
import { assembleApplication } from "./assembly.ts";
import { client, db } from "./db.ts";
import { policy } from "./http.ts";
import { createHealthHandler, createStaticHandler } from "./server.ts";

const application = assembleApplication();
const gateway = createGateway({ application });
const api = createHttpHandler({ application, gateway, policy });

const dist = `${import.meta.dir}/../frontend/dist`;

const server = Bun.serve({
  hostname: process.env.HOST ?? (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1"),
  port: Number(process.env.PORT ?? 3000),
  routes: {
    "/api/*": api,
    "/health": createHealthHandler(db),
  },
  fetch: createStaticHandler(dist),
});

console.log(`Backend listening on ${server.url}`);

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  await server.stop(true);
  await client.close();
  process.exit(0);
}

process.on("SIGINT", () => {
  void shutdown();
});
process.on("SIGTERM", () => {
  void shutdown();
});
