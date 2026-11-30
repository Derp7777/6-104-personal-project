import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import {
  AttributeNotFound,
  InvalidAttributeKey,
  InvalidItemName,
  ItemNotFound,
  ItemTrackingConcept,
} from "../../src/concepts/item-tracking/ItemTracking.ts";
import { openTestDb, type TestDb } from "../test-db.ts";

let testDb: TestDb;
let items: ItemTrackingConcept;

beforeAll(async () => {
  testDb = await openTestDb();
}, 120_000);

beforeEach(async () => {
  await testDb.db.dropDatabase();
  items = new ItemTrackingConcept(testDb.db);
});

afterAll(async () => {
  await testDb.close();
});

test("ItemTracking operational principle: register, identical names allowed, attributes, rename, remove", async () => {
  const { item: item1 } = await items.register({ name: "  RedHot Sauce  " });
  const { item: item2 } = await items.register({ name: "RedHot Sauce" });
  expect(item1).not.toBe(item2);

  expect(await items._get({ item: item1 })).toEqual([{ name: "RedHot Sauce" }]);
  expect(await items._listAll()).toEqual([
    { item: item1, name: "RedHot Sauce" },
    { item: item2, name: "RedHot Sauce" },
  ]);

  await items.setAttribute({ item: item1, key: "location", value: "kitchen" });
  await items.setAttribute({ item: item1, key: "needsRefill", value: "false" });
  await items.setAttribute({ item: item1, key: "needsRefill", value: "true" });

  expect(await items._attributesFor({ item: item1 })).toEqual([
    { key: "location", value: "kitchen" },
    { key: "needsRefill", value: "true" },
  ]);
  expect(await items._attributesFor({ item: item2 })).toEqual([]);

  await items.rename({ item: item1, name: "Frank's RedHot" });
  expect(await items._get({ item: item1 })).toEqual([{ name: "Frank's RedHot" }]);

  await items.removeAttribute({ item: item1, key: "location" });
  expect(await items._attributesFor({ item: item1 })).toEqual([
    { key: "needsRefill", value: "true" },
  ]);

  await items.remove({ item: item1 });
  expect(await items._get({ item: item1 })).toEqual([]);
  expect(await items._attributesFor({ item: item1 })).toEqual([]);
  expect(await items._listAll()).toEqual([{ item: item2, name: "RedHot Sauce" }]);
});

test("ItemTracking refusal cases", async () => {
  await expect(items.register({ name: "   " })).rejects.toBeInstanceOf(InvalidItemName);
  await expect(items.rename({ item: "missing", name: "Milk" })).rejects.toBeInstanceOf(ItemNotFound);
  await expect(
    items.setAttribute({ item: "missing", key: "loc", value: "kitchen" }),
  ).rejects.toBeInstanceOf(ItemNotFound);
  await expect(items.removeAttribute({ item: "missing", key: "loc" })).rejects.toBeInstanceOf(
    ItemNotFound,
  );
  await expect(items.remove({ item: "missing" })).rejects.toBeInstanceOf(ItemNotFound);

  const { item } = await items.register({ name: "Soap" });
  await expect(items.rename({ item, name: " " })).rejects.toBeInstanceOf(InvalidItemName);
  await expect(items.setAttribute({ item, key: "  ", value: "bathroom" })).rejects.toBeInstanceOf(
    InvalidAttributeKey,
  );
  await expect(items.removeAttribute({ item, key: "nonexistent" })).rejects.toBeInstanceOf(
    AttributeNotFound,
  );
});

test("ItemTracking trimming, deterministic ordering, and post-removal refusals", async () => {
  const { item: itemA } = await items.register({ name: "Paper Towels" });
  const { item: itemB } = await items.register({ name: "Sponges" });

  await items.rename({ item: itemA, name: "  Bounty Paper Towels  " });
  expect(await items._get({ item: itemA })).toEqual([{ name: "Bounty Paper Towels" }]);

  await items.setAttribute({ item: itemA, key: "  room ", value: "Kitchen" });
  await items.setAttribute({ item: itemA, key: "aisle", value: "B" });
  await items.setAttribute({ item: itemA, key: "room", value: "Pantry" });
  expect(await items._attributesFor({ item: itemA })).toEqual([
    { key: "aisle", value: "B" },
    { key: "room", value: "Pantry" },
  ]);

  expect(await items._listAll()).toEqual([
    { item: itemA, name: "Bounty Paper Towels" },
    { item: itemB, name: "Sponges" },
  ]);

  await items.remove({ item: itemB });
  await expect(items.removeAttribute({ item: itemB, key: "room" })).rejects.toBeInstanceOf(
    ItemNotFound,
  );
  await expect(items.remove({ item: itemB })).rejects.toBeInstanceOf(ItemNotFound);
});
