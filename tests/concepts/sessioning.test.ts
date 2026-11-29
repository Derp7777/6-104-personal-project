import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { SessioningConcept, UnknownSession } from "../../src/concepts/sessioning/Sessioning.ts";
import { openTestDb, type TestDb } from "../test-db.ts";

let testDb: TestDb;
let sessions: SessioningConcept;

beforeAll(async () => {
  testDb = await openTestDb();
}, 120_000);

beforeEach(async () => {
  await testDb.db.dropDatabase();
  sessions = new SessioningConcept(testDb.db, () => "sess-1", 1000);
});

afterAll(async () => {
  await testDb.close();
});

test("Sessioning operational principle: start, current, end, and expiry", async () => {
  const t0 = new Date("2026-11-01T12:00:00.000Z");
  const t1 = new Date("2026-11-01T12:00:00.500Z");
  const t2 = new Date("2026-11-01T12:00:02.000Z");

  const started = await sessions.start({ subject: "alice", now: t0 });
  expect(started.session).toBe("sess-1");
  expect(await sessions._active({ session: "sess-1", now: t1 })).toEqual([
    { subject: "alice", expiresAt: started.expiresAt },
  ]);
  expect(await sessions.current({ session: "sess-1", now: t1 })).toEqual({ subject: "alice" });

  // Expired check does not mutate in _active, refuses in current
  expect(await sessions._active({ session: "sess-1", now: t2 })).toEqual([]);
  await expect(sessions.current({ session: "sess-1", now: t2 })).rejects.toBeInstanceOf(
    UnknownSession,
  );

  // Fresh session and explicit end
  const sess2 = new SessioningConcept(testDb.db, () => "sess-2", 60_000);
  await sess2.start({ subject: "bob", now: t0 });
  expect(await sess2.end({ session: "sess-2", now: t1 })).toEqual({ ended: true });
  expect(await sess2._active({ session: "sess-2", now: t1 })).toEqual([]);
  await expect(sess2.current({ session: "sess-2", now: t1 })).rejects.toBeInstanceOf(UnknownSession);
  await expect(sess2.end({ session: "missing", now: t1 })).rejects.toBeInstanceOf(UnknownSession);
});
