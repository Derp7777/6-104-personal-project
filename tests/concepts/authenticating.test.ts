import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import {
  AccountInactive,
  AccountNotFound,
  AlreadyActive,
  AlreadyInactive,
  AuthenticatingConcept,
  InvalidCredentials,
  InvalidUsername,
  UsernameTaken,
  WeakPassword,
} from "../../src/concepts/authenticating/Authenticating.ts";
import { openTestDb, type TestDb } from "../test-db.ts";

let testDb: TestDb;
let auth: AuthenticatingConcept;

beforeAll(async () => {
  testDb = await openTestDb();
}, 120_000);

beforeEach(async () => {
  await testDb.db.dropDatabase();
  auth = new AuthenticatingConcept(testDb.db);
});

afterAll(async () => {
  await testDb.close();
});

test("Authenticating operational principle: register, authenticate, deactivate, reactivate", async () => {
  expect(await auth._hasAny()).toEqual({ hasAny: false });
  expect(await auth._registered({ username: "alice" })).toEqual({ registered: false });

  expect(await auth.register({ username: "alice", password: "password123" })).toEqual({
    account: "alice",
  });
  expect(await auth._hasAny()).toEqual({ hasAny: true });
  expect(await auth._registered({ username: "alice" })).toEqual({ registered: true });
  expect(await auth.authenticate({ username: "alice", password: "password123" })).toEqual({
    account: "alice",
  });

  await auth.register({ username: "carol", password: "password123" });
  await auth.register({ username: "bob", password: "password123" });
  expect(await auth._listActive()).toEqual([
    { account: "alice", username: "alice" },
    { account: "bob", username: "bob" },
    { account: "carol", username: "carol" },
  ]);

  await auth.deactivate({ account: "bob" });
  expect(await auth._get({ account: "bob" })).toEqual([{ username: "bob", active: false }]);
  await expect(
    auth.authenticate({ username: "bob", password: "password123" }),
  ).rejects.toBeInstanceOf(AccountInactive);

  await auth.reactivate({ account: "bob" });
  expect(await auth.authenticate({ username: "bob", password: "password123" })).toEqual({
    account: "bob",
  });
});

test("Authenticating refusal cases", async () => {
  await expect(auth.register({ username: "ab", password: "password123" })).rejects.toBeInstanceOf(
    InvalidUsername,
  );
  await expect(
    auth.register({ username: "bad name!", password: "password123" }),
  ).rejects.toBeInstanceOf(InvalidUsername);
  await expect(auth.register({ username: "alice", password: "short" })).rejects.toBeInstanceOf(
    WeakPassword,
  );

  await auth.register({ username: "alice", password: "password123" });
  await expect(
    auth.register({ username: "alice", password: "password123" }),
  ).rejects.toBeInstanceOf(UsernameTaken);

  await expect(
    auth.authenticate({ username: "alice", password: "wrong-password" }),
  ).rejects.toBeInstanceOf(InvalidCredentials);
  await expect(
    auth.authenticate({ username: "unknown", password: "password123" }),
  ).rejects.toBeInstanceOf(InvalidCredentials);

  await expect(auth.deactivate({ account: "unknown" })).rejects.toBeInstanceOf(AccountNotFound);
  await expect(auth.reactivate({ account: "unknown" })).rejects.toBeInstanceOf(AccountNotFound);
  await expect(auth.reactivate({ account: "alice" })).rejects.toBeInstanceOf(AlreadyActive);

  await auth.deactivate({ account: "alice" });
  await expect(auth.deactivate({ account: "alice" })).rejects.toBeInstanceOf(AlreadyInactive);
});

test("Authenticating length boundaries and query projections", async () => {
  const maxUser = "a".repeat(32);
  const minUser = "b_1";
  const maxPass = "p".repeat(128);
  const minPass = "12345678";

  await expect(auth.register({ username: "a".repeat(33), password: minPass })).rejects.toBeInstanceOf(
    InvalidUsername,
  );
  await expect(auth.register({ username: minUser, password: "p".repeat(129) })).rejects.toBeInstanceOf(
    WeakPassword,
  );

  await auth.register({ username: maxUser, password: maxPass });
  await auth.register({ username: minUser, password: minPass });
  await auth.deactivate({ account: minUser });

  expect(await auth._get({ account: "missing" })).toEqual([]);
  expect(await auth._listActive()).toEqual([{ account: maxUser, username: maxUser }]);
  expect(await auth.authenticate({ username: maxUser, password: maxPass })).toEqual({
    account: maxUser,
  });
});
