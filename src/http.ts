import {
  httpPolicy,
  type HttpPolicy,
  type HttpPublicErrorCategory,
} from "@mit-sdg/sync-engine-http/policy";

export const communalPublicErrors: Readonly<Record<string, HttpPublicErrorCategory>> =
  Object.freeze({
    INVALID_USERNAME: "INVALID_REQUEST",
    WEAK_PASSWORD: "INVALID_REQUEST",
    USERNAME_TAKEN: "CONFLICT",
    INVALID_CREDENTIALS: "UNAUTHORIZED",
    ACCOUNT_INACTIVE: "FORBIDDEN",
    ACCOUNT_NOT_FOUND: "NOT_FOUND",
    ALREADY_INACTIVE: "CONFLICT",
    ALREADY_ACTIVE: "CONFLICT",
    ALREADY_INITIALIZED: "CONFLICT",
    UNKNOWN_SESSION: "UNAUTHORIZED",
    INVALID_ITEM_NAME: "INVALID_REQUEST",
    ITEM_NOT_FOUND: "NOT_FOUND",
    INVALID_ATTRIBUTE_KEY: "INVALID_REQUEST",
    ATTRIBUTE_NOT_FOUND: "NOT_FOUND",
    MEMBER_EXISTS: "CONFLICT",
    MEMBER_NOT_FOUND: "NOT_FOUND",
    SPLIT_EXISTS: "CONFLICT",
    SPLIT_NOT_FOUND: "NOT_FOUND",
    INVALID_COST: "INVALID_REQUEST",
    NO_ACTIVE_MEMBERS: "CONFLICT",
    INVALID_FRONTER: "INVALID_REQUEST",
    ZERO_COST_ITEM: "INVALID_REQUEST",
    INVALID_SHARES: "INVALID_REQUEST",
    INSUFFICIENT_FLEXIBLE_SHARES: "CONFLICT",
    SELF_PAYMENT: "INVALID_REQUEST",
    CANNOT_DEACTIVATE_SELF: "INVALID_REQUEST",
    INVALID_AMOUNT: "INVALID_REQUEST",
    INVALID_LOG_ENTRY: "INVALID_REQUEST",
  });

function isLoopbackHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

function localOriginAllowlist(publicOrigin: string): string[] | undefined {
  const parsed = new URL(publicOrigin);
  if (!isLoopbackHost(parsed.hostname)) {
    return undefined;
  }
  const backendPort = process.env.PORT ?? "3000";
  return [
    ...new Set([
      parsed.origin,
      "http://localhost:5173",
      "http://127.0.0.1:5173",
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      `http://localhost:${backendPort}`,
      `http://127.0.0.1:${backendPort}`,
    ]),
  ];
}

export function createCommunalHttpPolicy(
  publicOrigin: string = process.env.PUBLIC_ORIGIN ?? "http://localhost:5173",
): HttpPolicy {
  const allowedOrigins = localOriginAllowlist(publicOrigin);
  return httpPolicy({
    publicOrigin,
    basePath: "/api",
    publicErrors: communalPublicErrors,
    ...(allowedOrigins ? { requestOrigins: { allowed: allowedOrigins } } : {}),
    cookies: {
      session: {
        name: "communal-session",
        input: "session",
        issue: [
          { path: "/auth/bootstrap", value: "session", expires: "expiresAt" },
          { path: "/auth/sign-in", value: "session", expires: "expiresAt" },
        ],
        clear: ["/auth/sign-out"],
      },
    },
  });
}

export const policy = createCommunalHttpPolicy();
