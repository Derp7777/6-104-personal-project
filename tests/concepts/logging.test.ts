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
});
