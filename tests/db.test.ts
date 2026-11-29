import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { openTestDb, type TestDb } from "./test-db.ts";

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

test("MongoDB test database isolates collections and supports CRUD", async () => {
  const checks = testDb.db.collection<{ _id: string; ok: boolean }>("setup_checks");
  await checks.insertOne({ _id: "ping", ok: true });
  const doc = await checks.findOne({ _id: "ping" });
  expect(doc).toEqual({ _id: "ping", ok: true });
});
