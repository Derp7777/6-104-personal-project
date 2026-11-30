import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { InvalidLogEntry, LoggingConcept } from "../../src/concepts/logging/Logging.ts";
import { openTestDb, type TestDb } from "../test-db.ts";

let testDb: TestDb;
let logging: LoggingConcept;

beforeAll(async () => {
  testDb = await openTestDb();
}, 120_000);

beforeEach(async () => {
  await testDb.db.dropDatabase();
  logging = new LoggingConcept(testDb.db);
});

afterAll(async () => {
  await testDb.close();
});

test("Logging operational principle: append-only order and target filtering", async () => {
  const t1 = new Date("2026-11-01T10:00:00.000Z");
  const t2 = new Date("2026-11-01T11:00:00.000Z");

  await logging.record({
    actor: "bob",
    action: "adjust_stake",
    detail: "Bob set own share on Soap to 40%",
    occurredAt: t1,
    target: "bob",
  });

  await logging.record({
    actor: "alice",
    action: "adjust_stake",
    detail: "Alice adjusted Bob's share on Tissues to 50%",
    occurredAt: t2,
    target: "bob",
  });

  const recent = await logging._listRecent({ limit: 10 });
  expect(recent.length).toBe(2);
  expect(recent[0]?.actor).toBe("alice");
  expect(recent[1]?.actor).toBe("bob");

  // _forTarget excludes self-actions (bob -> bob) and surfaces alice -> bob
  const forBob = await logging._forTarget({ target: "bob" });
  expect(forBob.length).toBe(1);
  expect(forBob[0]?.actor).toBe("alice");
  expect(forBob[0]?.detail).toContain("Tissues");

  // _listRecent limit bounds returned entries
  await logging.record({
    actor: "carol",
    action: "record_payment",
    detail: "carol paid alice $5.00",
    occurredAt: new Date("2026-11-01T12:00:00.000Z"),
    target: "alice",
  });
  const limited = await logging._listRecent({ limit: 2 });
  expect(limited.length).toBe(2);
  expect(limited[0]?.actor).toBe("carol");
  expect(limited[1]?.actor).toBe("alice");

  await expect(
    logging.record({
      actor: "alice",
      action: "  ",
      detail: "ok",
      occurredAt: t2,
    }),
  ).rejects.toBeInstanceOf(InvalidLogEntry);
  await expect(
    logging.record({
      actor: "alice",
      action: "register_item",
      detail: "   ",
      occurredAt: t2,
    }),
  ).rejects.toBeInstanceOf(InvalidLogEntry);
});

test("Logging _listInRange filtering, tie-breaking, limit variants, and empty _forTarget", async () => {
  const t1 = new Date("2026-11-01T10:00:00.000Z");
  const t2 = new Date("2026-11-02T10:00:00.000Z");
  const t3 = new Date("2026-11-03T10:00:00.000Z");

  // Two entries at the exact same timestamp must break ties by insertion order descending
  await logging.record({
    actor: "alice",
    action: "register_item",
    detail: "First at t1",
    occurredAt: t1,
  });
  await logging.record({
    actor: "bob",
    action: "register_item",
    detail: "Second at t1",
    occurredAt: t1,
  });
  await logging.record({
    actor: "carol",
    action: "adjust_stake",
    detail: "Entry at t2",
    occurredAt: t2,
    target: "alice",
  });
  await logging.record({
    actor: "alice",
    action: "record_payment",
    detail: "Entry at t3",
    occurredAt: t3,
    target: "carol",
  });

  // Unbounded _listInRange returns all 4 newest-first with deterministic tie-breaking
  const all = await logging._listInRange({});
  expect(all.map((e) => e.detail)).toEqual([
    "Entry at t3",
    "Entry at t2",
    "Second at t1",
    "First at t1",
  ]);

  // Inclusive bounded range [t1, t2]
  const bounded = await logging._listInRange({ startTime: t1, endTime: t2 });
  expect(bounded.map((e) => e.detail)).toEqual(["Entry at t2", "Second at t1", "First at t1"]);

  // Open-ended startTime only and endTime only
  const sinceT2 = await logging._listInRange({ startTime: t2 });
  expect(sinceT2.map((e) => e.detail)).toEqual(["Entry at t3", "Entry at t2"]);
  const untilT1 = await logging._listInRange({ endTime: t1 });
  expect(untilT1.map((e) => e.detail)).toEqual(["Second at t1", "First at t1"]);

  // Limit inside range and inverted range returning empty
  const limited = await logging._listInRange({ startTime: t1, endTime: t3, limit: 2 });
  expect(limited.map((e) => e.detail)).toEqual(["Entry at t3", "Entry at t2"]);
  expect(await logging._listInRange({ startTime: t3, endTime: t1 })).toEqual([]);

  // _listRecent with omitted or non-positive limit returns all entries; unknown target returns []
  expect((await logging._listRecent({})).length).toBe(4);
  expect((await logging._listRecent({ limit: 0 })).length).toBe(4);
  expect(await logging._forTarget({ target: "bob" })).toEqual([]);
});
