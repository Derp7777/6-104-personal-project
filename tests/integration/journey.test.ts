import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { createGateway } from "@mit-sdg/sync-engine/boundary";
import { createHttpHandler } from "@mit-sdg/sync-engine-http/handler";
import { assembleApplication } from "../../src/assembly.ts";
import { createCommunalHttpPolicy } from "../../src/http.ts";
import { createHealthHandler, createStaticHandler } from "../../src/server.ts";
import { openTestDb, type TestDb } from "../test-db.ts";

let testDb: TestDb;

beforeAll(async () => {
  testDb = await openTestDb();
}, 120_000);

beforeEach(async () => {
  await testDb.db.dropDatabase();
});

afterAll(async () => {
  await testDb.close();
});

function extractCookie(setCookie: string | null): string {
  expect(setCookie).toBeTruthy();
  return (setCookie ?? "").split(";")[0] ?? "";
}

async function postJson(
  handler: (req: Request) => Promise<Response>,
  path: string,
  body: unknown,
  cookie?: string,
  origin = "http://localhost:5173",
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Origin: origin,
  };
  if (cookie) headers.Cookie = cookie;
  const res = await handler(
    new Request(`${origin}/api${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );
  const json = await res.json();
  return { status: res.status, headers: res.headers, json };
}

test("Full P2 user journey through assembled HTTP boundary from empty DB", async () => {
  let tick = 0;
  const baseNow = Date.now();
  const clock = () => new Date(baseNow + tick++ * 1000);
  const application = assembleApplication(testDb.db, clock);
  const gateway = createGateway({ application });
  const policy = createCommunalHttpPolicy("http://localhost:5173");
  const handler = createHttpHandler({ application, gateway, policy });

  // 1. Empty DB status is uninitialized; protected endpoints reject unauthenticated access
  const status0 = await postJson(handler, "/auth/status", {});
  expect(status0.status).toBe(200);
  expect(status0.json).toEqual({ initialized: false });

  const unauthOverview = await postJson(handler, "/household/overview", {});
  expect(unauthOverview.status).toBe(401);
  expect(unauthOverview.json).toEqual({ error: "UNAUTHORIZED" });

  // 2. Weak password on bootstrap returns 400 (not 500), then first user (alice) bootstraps account
  const weakBoot = await postJson(handler, "/auth/bootstrap", {
    username: "alice",
    password: "123",
  });
  expect(weakBoot.status).toBe(400);
  expect(weakBoot.json).toEqual({ error: "INVALID_REQUEST" });

  const boot = await postJson(handler, "/auth/bootstrap", {
    username: "alice",
    password: "password123",
  });
  expect(boot.status).toBe(200);
  expect(boot.json).toEqual({ account: "alice" });
  const aliceCookie = extractCookie(boot.headers.get("set-cookie"));

  // Second bootstrap is refused
  const secondBoot = await postJson(handler, "/auth/bootstrap", {
    username: "eve",
    password: "password123",
  });
  expect(secondBoot.status).toBe(409);
  expect(secondBoot.json).toEqual({ error: "CONFLICT" });

  // 3. Alice invites Bob and Carol (SyncMemberOnRegister reaction adds them to StakePaying)
  expect(
    (
      await postJson(
        handler,
        "/auth/add-member",
        { username: "bob", password: "password123" },
        aliceCookie,
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await postJson(
        handler,
        "/auth/add-member",
        { username: "carol", password: "password123" },
        aliceCookie,
      )
    ).status,
  ).toBe(200);

  // 4. Alice registers TP ($9 = 900c), Tissues ($15 = 1500c), Banana Bread ($20 = 2000c)
  const tpRes = await postJson(
    handler,
    "/items/register",
    { name: "Toilet Paper", costCents: 900, fronter: "alice", location: "Bathroom" },
    aliceCookie,
  );
  expect(tpRes.status).toBe(200);
  const tpId = (tpRes.json as { item: string }).item;

  const tissuesRes = await postJson(
    handler,
    "/items/register",
    { name: "Tissues", costCents: 1500, fronter: "alice", location: "Living room" },
    aliceCookie,
  );
  const tissuesId = (tissuesRes.json as { item: string }).item;

  const breadRes = await postJson(
    handler,
    "/items/register",
    { name: "Banana Bread", costCents: 2000, fronter: "alice", location: "Kitchen" },
    aliceCookie,
  );
  const breadId = (breadRes.json as { item: string }).item;

  // Alice claims 50% of Banana Bread
  expect(
    (
      await postJson(
        handler,
        "/stakes/adjust",
        { item: breadId, member: "alice", percentage: 50, manual: true },
        aliceCookie,
      )
    ).status,
  ).toBe(200);

  // Alice updates Tissues to 200/3% (approx 66.6667%) and marks it needing refill
  expect(
    (
      await postJson(
        handler,
        "/stakes/adjust",
        { item: tissuesId, member: "alice", percentage: 200 / 3, manual: true },
        aliceCookie,
      )
    ).status,
  ).toBe(200);

  expect(
    (
      await postJson(
        handler,
        "/items/set-attribute",
        { item: tissuesId, key: "needsRefill", value: "true" },
        aliceCookie,
      )
    ).status,
  ).toBe(200);

  // Carol signs in and disowns TP (0%)
  const carolLogin = await postJson(handler, "/auth/sign-in", {
    username: "carol",
    password: "password123",
  });
  expect(carolLogin.status).toBe(200);
  const carolCookie = extractCookie(carolLogin.headers.get("set-cookie"));

  expect(
    (
      await postJson(
        handler,
        "/stakes/adjust",
        { item: tpId, member: "carol", percentage: 0, manual: true },
        carolCookie,
      )
    ).status,
  ).toBe(200);

  // Check overview balances: Alice +1950, Bob -1200, Carol -750
  const overview1 = await postJson(handler, "/household/overview", {}, aliceCookie);
  expect(overview1.status).toBe(200);
  const ov1 = overview1.json as {
    overview: {
      balances: Array<{ member: string; netBalanceCents: number }>;
      items: Array<{ item: string; attributes: Array<{ key: string; value: string }> }>;
    };
  };
  expect(ov1.overview.balances).toEqual([
    { member: "alice", netBalanceCents: 1950, active: true },
    { member: "bob", netBalanceCents: -1200, active: true },
    { member: "carol", netBalanceCents: -750, active: true },
  ]);

  // Refill Tissues: copies location ("Living room"), clears needsRefill, reuses Alice's 66.67% split
  const refillRes = await postJson(
    handler,
    "/items/refill",
    { sourceItem: tissuesId, costCents: 1500, fronter: "bob" },
    aliceCookie,
  );
  expect(refillRes.status).toBe(200);
  const refillId = (refillRes.json as { item: string }).item;

  const overview2 = await postJson(handler, "/household/overview", {}, aliceCookie);
  const ov2 = overview2.json as {
    overview: {
      items: Array<{
        item: string;
        attributes: Array<{ key: string; value: string }>;
        shares: Array<{ member: string; percentage: number; shareCents: number; manual: boolean }>;
      }>;
    };
  };
  const refilledItem = ov2.overview.items.find((i) => i.item === refillId);
  expect(refilledItem).toBeTruthy();
  expect(refilledItem?.attributes).toContainEqual({ key: "location", value: "Living room" });
  expect(refilledItem?.attributes).toContainEqual({ key: "needsRefill", value: "false" });
  expect(refilledItem?.shares.find((s) => s.member === "alice")?.shareCents).toBe(1000);

  // Delete the refill with refund=true -> restores balances to Alice +1950, Bob -1200, Carol -750
  expect(
    (
      await postJson(
        handler,
        "/items/delete",
        { item: refillId, refund: true },
        aliceCookie,
      )
    ).status,
  ).toBe(200);

  // Bob & Carol settle debts with Alice
  expect(
    (
      await postJson(
        handler,
        "/payments/record",
        { payer: "bob", payee: "alice", amountCents: 1200 },
        aliceCookie,
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await postJson(
        handler,
        "/payments/record",
        { payer: "carol", payee: "alice", amountCents: 750 },
        carolCookie,
      )
    ).status,
  ).toBe(200);

  // Alice checks notifications (Bob & Carol payments targeting Alice) and dynamic formatted log details
  const finalOverview = await postJson(handler, "/household/overview", {}, aliceCookie);
  const finalBody = finalOverview.json as {
    overview: { balances: Array<{ member: string; netBalanceCents: number }> };
    activity: {
      notifications: Array<{ actor: string; action: string; detail: string }>;
      entries: Array<{ action: string; detail: string }>;
    };
  };
  expect(finalBody.overview.balances).toEqual([
    { member: "alice", netBalanceCents: 0, active: true },
    { member: "bob", netBalanceCents: 0, active: true },
    { member: "carol", netBalanceCents: 0, active: true },
  ]);
  const carolPaymentNotif = finalBody.activity.notifications.find(
    (n) => n.actor === "carol" && n.action === "record_payment",
  );
  expect(carolPaymentNotif?.detail).toBe("carol paid alice $7.50");
  expect(finalBody.activity.entries.some((e) => e.detail.includes('Registered "Toilet Paper" ($9.00)'))).toBe(true);
  expect(finalBody.activity.entries.some((e) => e.detail.includes('Refilled "Tissues" ($15.00)'))).toBe(true);

  // Cent-exact split & override endpoints + error handling over HTTP
  const oddRes = await postJson(
    handler,
    "/items/register",
    { name: "Olive Oil", costCents: 999, fronter: "alice", location: "Pantry" },
    aliceCookie,
  );
  const oddId = (oddRes.json as { item: string }).item;
  expect(
    (
      await postJson(
        handler,
        "/stakes/adjust-cents",
        { item: oddId, member: "carol", cents: 0, manual: true },
        aliceCookie,
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await postJson(
        handler,
        "/stakes/override-cents",
        {
          item: oddId,
          shares: [
            { member: "alice", cents: 450, manual: true },
            { member: "bob", cents: 549, manual: true },
            { member: "carol", cents: 0, manual: true },
          ],
        },
        aliceCookie,
      )
    ).status,
  ).toBe(200);
  // All shares locked -> /stakes/adjust-cents returns 409 CONFLICT
  expect(
    (
      await postJson(
        handler,
        "/stakes/adjust-cents",
        { item: oddId, member: "bob", cents: 500, manual: true },
        aliceCookie,
      )
    ).status,
  ).toBe(409);

  // Missing item refill/delete returns 404 NOT_FOUND; invalid payment returns 400 INVALID_REQUEST
  expect(
    (
      await postJson(
        handler,
        "/items/refill",
        { sourceItem: "nonexistent-id", costCents: 500, fronter: "alice" },
        aliceCookie,
      )
    ).status,
  ).toBe(404);
  expect(
    (
      await postJson(
        handler,
        "/items/delete",
        { item: "nonexistent-id", refund: false },
        aliceCookie,
      )
    ).status,
  ).toBe(404);
  expect(
    (
      await postJson(
        handler,
        "/payments/record",
        { payer: "alice", payee: "alice", amountCents: 100 },
        aliceCookie,
      )
    ).status,
  ).toBe(400);

  // Member deactivate/reactivate syncs with StakePaying & blocks deactivated login
  expect(
    (
      await postJson(
        handler,
        "/members/deactivate",
        { account: "ghost-user" },
        aliceCookie,
      )
    ).status,
  ).toBe(404);
  expect(
    (
      await postJson(
        handler,
        "/members/deactivate",
        { account: "alice" },
        aliceCookie,
      )
    ).status,
  ).toBe(400);
  expect(
    (
      await postJson(
        handler,
        "/members/deactivate",
        { account: "bob" },
        aliceCookie,
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await postJson(
        handler,
        "/auth/sign-in",
        { username: "bob", password: "password123" },
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await postJson(
        handler,
        "/members/reactivate",
        { account: "bob" },
        aliceCookie,
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await postJson(
        handler,
        "/auth/sign-in",
        { username: "bob", password: "password123" },
      )
    ).status,
  ).toBe(200);

  // Valid-session /auth/current and /logs/list
  const currentRes = await postJson(handler, "/auth/current", {}, aliceCookie);
  expect(currentRes.status).toBe(200);
  expect(currentRes.json).toEqual({ username: "alice" });

  const logsRes = await postJson(handler, "/logs/list", {}, aliceCookie);
  expect(logsRes.status).toBe(200);
  expect((logsRes.json as { activity: { entries: unknown[] } }).activity.entries.length).toBeGreaterThan(5);

  // /items/update (happy path + verifying failed updateCost does not partially rename item)
  expect(
    (
      await postJson(
        handler,
        "/items/update",
        {
          item: oddId,
          name: "Extra Virgin Olive Oil",
          costCents: 1200,
          fronter: "alice",
          location: "Top shelf",
          needsRefill: "true",
        },
        aliceCookie,
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await postJson(
        handler,
        "/items/update",
        {
          item: oddId,
          name: "Should Not Persist",
          costCents: 1200,
          fronter: "nonexistent-member",
          location: "Nowhere",
          needsRefill: "false",
        },
        aliceCookie,
      )
    ).status,
  ).toBe(400);
  const afterFailedUpdate = await postJson(handler, "/household/overview", {}, aliceCookie);
  const updatedOdd = (
    afterFailedUpdate.json as {
      overview: { items: Array<{ item: string; name: string }> };
    }
  ).overview.items.find((i) => i.item === oddId);
  expect(updatedOdd?.name).toBe("Extra Virgin Olive Oil");

  // /items/remove-attribute and /stakes/override (percentage mode)
  expect(
    (
      await postJson(
        handler,
        "/items/set-attribute",
        { item: oddId, key: "brand", value: "Kirkland" },
        aliceCookie,
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await postJson(
        handler,
        "/items/remove-attribute",
        { item: oddId, key: "brand" },
        aliceCookie,
      )
    ).status,
  ).toBe(200);
  expect(
    (
      await postJson(
        handler,
        "/stakes/override",
        {
          item: oddId,
          shares: [
            { member: "alice", percentage: 50, manual: true },
            { member: "bob", percentage: 50, manual: false },
          ],
        },
        aliceCookie,
      )
    ).status,
  ).toBe(200);

  // /items/delete on an item without a split in StakePaying still deletes cleanly without timing out
  const orphan = await application.concepts.ItemTracking.register({ name: "Orphan Item" });
  expect(
    (
      await postJson(
        handler,
        "/items/delete",
        { item: (orphan as { item: string }).item, refund: false },
        aliceCookie,
      )
    ).status,
  ).toBe(200);

  // Sign out ends session
  expect((await postJson(handler, "/auth/sign-out", {}, aliceCookie)).status).toBe(200);
  expect((await postJson(handler, "/auth/current", {}, aliceCookie)).status).toBe(401);
});

test("/health endpoint reports ok when MongoDB responds and 503 on failure", async () => {
  const okHealth = createHealthHandler(testDb.db);
  const okRes = await okHealth();
  expect(okRes.status).toBe(200);
  expect(await okRes.json()).toEqual({ status: "ok" });

  const brokenHealth = createHealthHandler({
    command: async () => {
      throw new Error("DB down");
    },
  });
  const failRes = await brokenHealth();
  expect(failRes.status).toBe(503);
  expect(await failRes.json()).toEqual({ status: "unavailable" });
});

test("Local loopback origins are permitted for cookie-protected routes while external origins are rejected", async () => {
  const application = assembleApplication(testDb.db);
  const gateway = createGateway({ application });
  const policy = createCommunalHttpPolicy();
  const handler = createHttpHandler({ application, gateway, policy });

  // Untrusted external origin is rejected with 403 FORBIDDEN
  const evil = await postJson(
    handler,
    "/auth/bootstrap",
    { username: "alice", password: "password123" },
    undefined,
    "https://evil.example",
  );
  expect(evil.status).toBe(403);
  expect(evil.json).toEqual({ error: "FORBIDDEN" });

  // Loopback origins (e.g. 127.0.0.1:3000 or 127.0.0.1:5173) succeed
  const ok = await postJson(
    handler,
    "/auth/bootstrap",
    { username: "alice", password: "password123" },
    undefined,
    "http://127.0.0.1:3000",
  );
  expect(ok.status).toBe(200);
  expect(ok.json).toEqual({ account: "alice" });
});

test("CleanupOrphanItemOnSplitRefusal, /logs/list time-range filtering, and static handler guards", async () => {
  const baseMs = Date.now();
  let offsetMs = 0;
  const clock = () => new Date(baseMs + offsetMs);
  const application = assembleApplication(testDb.db, clock);
  const gateway = createGateway({ application });
  const policy = createCommunalHttpPolicy("http://localhost:5173");
  const handler = createHttpHandler({ application, gateway, policy });

  const boot = await postJson(handler, "/auth/bootstrap", {
    username: "alice",
    password: "password123",
  });
  expect(boot.status).toBe(200);
  const aliceCookie = extractCookie(boot.headers.get("set-cookie"));

  // Registering an item with a missing fronter must fail AND trigger CleanupOrphanItemOnSplitRefusal
  const badRegister = await postJson(
    handler,
    "/items/register",
    { name: "Ghost Item", costCents: 500, fronter: "nobody" },
    aliceCookie,
  );
  expect(badRegister.status).toBe(400);
  const afterBad = await postJson(handler, "/household/overview", {}, aliceCookie);
  expect((afterBad.json as { overview: { items: unknown[] } }).overview.items).toEqual([]);

  // Register items at distinct timestamps for time-range log filtering
  offsetMs = 60 * 60 * 1000; // +1h
  const tDish = new Date(baseMs + offsetMs);
  await postJson(
    handler,
    "/items/register",
    { name: "Dish Soap", costCents: 400, fronter: "alice" },
    aliceCookie,
  );

  offsetMs = 4 * 60 * 60 * 1000; // +4h
  await postJson(
    handler,
    "/items/register",
    { name: "Trash Bags", costCents: 1200, fronter: "alice" },
    aliceCookie,
  );

  // Unfiltered /logs/list includes bootstrap + both items
  const allLogs = await postJson(handler, "/logs/list", {}, aliceCookie);
  expect(allLogs.status).toBe(200);
  expect(
    (allLogs.json as { activity: { entries: unknown[] } }).activity.entries.length,
  ).toBe(3);

  // Bounded range [+30m, +2h] returns only Dish Soap
  const midLogs = await postJson(
    handler,
    "/logs/list",
    {
      startTime: new Date(tDish.getTime() - 30 * 60 * 1000).toISOString(),
      endTime: new Date(tDish.getTime() + 60 * 60 * 1000).toISOString(),
    },
    aliceCookie,
  );
  expect(midLogs.status).toBe(200);
  const midEntries = (
    midLogs.json as { activity: { entries: Array<{ detail: string }> } }
  ).activity.entries;
  expect(midEntries.length).toBe(1);
  expect(midEntries[0]?.detail).toContain("Dish Soap");

  // Inverted or malformed range returns 400
  const inverted = await postJson(
    handler,
    "/logs/list",
    {
      startTime: new Date(baseMs + 5 * 60 * 60 * 1000).toISOString(),
      endTime: new Date(baseMs).toISOString(),
    },
    aliceCookie,
  );
  expect(inverted.status).toBe(400);

  const malformed = await postJson(
    handler,
    "/logs/list",
    { startTime: "not-a-date", endTime: "" },
    aliceCookie,
  );
  expect(malformed.status).toBe(400);

  // Static handler verifies method guards, path traversal protection, cache headers, and SPA fallback
  const tmpDist = mkdtempSync(join(tmpdir(), "cit-dist-"));
  try {
    mkdirSync(join(tmpDist, "assets"), { recursive: true });
    writeFileSync(join(tmpDist, "index.html"), "<html>ok</html>");
    writeFileSync(join(tmpDist, "assets", "app.js"), "console.log(1);");
    const staticHandler = createStaticHandler(tmpDist);

    expect((await staticHandler(new Request("http://localhost/", { method: "POST" }))).status).toBe(
      405,
    );
    expect((await staticHandler(new Request("http://localhost/..%2F.env"))).status).toBe(403);
    const assetRes = await staticHandler(new Request("http://localhost/assets/app.js"));
    expect(assetRes.status).toBe(200);
    expect(assetRes.headers.get("cache-control")).toContain("immutable");
    const spaRes = await staticHandler(new Request("http://localhost/items/123"));
    expect(spaRes.status).toBe(200);
    expect(await spaRes.text()).toBe("<html>ok</html>");
  } finally {
    rmSync(tmpDist, { recursive: true, force: true });
  }
});
