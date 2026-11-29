import { httpPolicy } from "@mit-sdg/sync-engine-http/policy";

export const policy = httpPolicy({
  basePath: "/api",
  publicOrigin: process.env.PUBLIC_ORIGIN ?? "http://localhost:5173",
  publicErrors: {},
});
