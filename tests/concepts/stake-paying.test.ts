import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import {
  InsufficientFlexibleShares,
  InvalidAmount,
  InvalidCost,
  InvalidFronter,
  InvalidShares,
  MemberExists,
  MemberNotFound,
  NoActiveMembers,
  SelfPayment,
  SplitExists,
  SplitNotFound,
  StakePayingConcept,
  ZeroCostItem,
} from "../../src/concepts/stake-paying/StakePaying.ts";
import { openTestDb, type TestDb } from "../test-db.ts";

let testDb: TestDb;
let stakes: StakePayingConcept;

beforeAll(async () => {
  testDb = await openTestDb();
}, 120_000);

beforeEach(async () => {
  await testDb.db.dropDatabase();
  stakes = new StakePayingConcept(testDb.db);
});

afterAll(async () => {
  await testDb.close();
});

async function assertZeroSum() {
  const balances = await stakes._listBalances();
  const sum = balances.reduce((acc, b) => acc + b.netBalanceCents, 0);
  expect(sum).toBe(0);
}

test("StakePaying operational principle & User Journey math", async () => {
  await stakes.addMember({ member: "alice" });
  await stakes.addMember({ member: "bob" });
  await stakes.addMember({ member: "carol" });

  // Alice buys TP ($9 = 900c), Tissues ($15 = 1500c), Banana Bread ($20 = 2000c)
  await stakes.registerSplit({ item: "tp", costCents: 900, fronter: "alice" });
  await stakes.registerSplit({ item: "tissues", costCents: 1500, fronter: "alice" });
  await stakes.registerSplit({ item: "bread", costCents: 2000, fronter: "alice" });

  // Alice claims 50% of Banana Bread (Bob & Carol drop from 33.33% to 25% each)
  await stakes.setStakeIndividual({ item: "bread", member: "alice", percentage: 50, manual: true });
  expect(await stakes._memberBalance({ member: "alice" })).toEqual([
    { netBalanceCents: 2600, active: true },
  ]);
  await assertZeroSum();

  // Next day Alice claims 66% of Tissues -> owes $10 for tissues so household owes her $21 total
  //Wait: 1500 * 66% = 990c; others get 17% each = 255c each -> 1500 - 990 = 510c owed for tissues!
  // Let's verify exact integer-cent behavior:
  // TP: Alice owes 300 -> owed +600
  // Bread: Alice owes 1000 -> owed +1000
  // Tissues (66%): Alice owes 990 -> owed +510
  // Total Alice netBalanceCents: 600 + 1000 + 510 = 2110 ($21.10; 2/3 would be 66.6667% -> 1000c -> +$21.00)
  await stakes.setStakeIndividual({
    item: "tissues",
    member: "alice",
    percentage: 200 / 3,
    manual: true,
  });
  expect(await stakes._memberBalance({ member: "alice" })).toEqual([
    { netBalanceCents: 2100, active: true },
  ]);

  // Carol disowns TP (0%, manual: true) -> Alice & Bob become 50% each
  await stakes.setStakeIndividual({ item: "tp", member: "carol", percentage: 0, manual: true });
  expect(await stakes._memberBalance({ member: "alice" })).toEqual([
    { netBalanceCents: 1950, active: true },
  ]);
  expect(await stakes._memberBalance({ member: "bob" })).toEqual([
    { netBalanceCents: -1200, active: true },
  ]);
  expect(await stakes._memberBalance({ member: "carol" })).toEqual([
    { netBalanceCents: -750, active: true },
  ]);
  await assertZeroSum();

  // Bob pays Alice $12.00 (1200c) and Carol pays Alice $7.50 (750c)
  await stakes.recordPayment({ payer: "bob", payee: "alice", amountCents: 1200 });
  await stakes.recordPayment({ payer: "carol", payee: "alice", amountCents: 750 });
  expect(await stakes._listBalances()).toEqual([
    { member: "alice", netBalanceCents: 0, active: true },
    { member: "bob", netBalanceCents: 0, active: true },
    { member: "carol", netBalanceCents: 0, active: true },
  ]);
});

test("StakePaying duplicateSplit reuses prior shares, updateCost, zero-cost items, and removeSplit", async () => {
  await stakes.addMember({ member: "alice" });
  await stakes.addMember({ member: "bob" });
  await stakes.addMember({ member: "carol" });

  // Zero-cost item with no fronter
  await stakes.registerSplit({ item: "tupperware", costCents: 0 });
  expect(await stakes._getSplit({ item: "tupperware" })).toEqual([{ costCents: 0, fronter: null }]);
  await expect(
    stakes.setStakeIndividual({ item: "tupperware", member: "alice", percentage: 50, manual: true }),
  ).rejects.toBeInstanceOf(ZeroCostItem);

  // Updating zero-cost item to paid requires fronter
  await expect(stakes.updateCost({ item: "tupperware", costCents: 1000 })).rejects.toBeInstanceOf(
    InvalidFronter,
  );
  await stakes.updateCost({ item: "tupperware", costCents: 1000, fronter: "alice" });
  await assertZeroSum();

  // Refill copies existing manual shares
  await stakes.registerSplit({ item: "hotsauce-1", costCents: 600, fronter: "bob" });
  await stakes.setStakeIndividual({
    item: "hotsauce-1",
    member: "carol",
    percentage: 0,
    manual: true,
  });
  await stakes.duplicateSplit({
    sourceItem: "hotsauce-1",
    newItem: "hotsauce-2",
    costCents: 800,
    fronter: "alice",
  });
  const refillShares = await stakes._sharesFor({ item: "hotsauce-2" });
  expect(refillShares).toEqual([
    { member: "alice", percentage: 50, shareCents: 400, manual: false },
    { member: "bob", percentage: 50, shareCents: 400, manual: false },
    { member: "carol", percentage: 0, shareCents: 0, manual: true },
  ]);
  await assertZeroSum();

  // Delete with refund restores balances
  const beforeRefund = await stakes._listBalances();
  await stakes.removeSplit({ item: "hotsauce-2", refund: true });
  expect(await stakes._getSplit({ item: "hotsauce-2" })).toEqual([]);
  const afterRefund = await stakes._listBalances();
  expect(afterRefund).not.toEqual(beforeRefund);
  await assertZeroSum();
});

test("StakePaying insufficient flexible shares triggers override requirement and full refusal coverage", async () => {
  await expect(stakes.registerSplit({ item: "x", costCents: 100, fronter: "alice" })).rejects.toBeInstanceOf(
    NoActiveMembers,
  );

  await stakes.addMember({ member: "alice" });
  await stakes.addMember({ member: "bob" });
  await expect(stakes.addMember({ member: "alice" })).rejects.toBeInstanceOf(MemberExists);
  await expect(stakes.setMemberActive({ member: "nope", active: false })).rejects.toBeInstanceOf(
    MemberNotFound,
  );

  await expect(stakes.registerSplit({ item: "bad-cost", costCents: -1, fronter: "alice" })).rejects.toBeInstanceOf(
    InvalidCost,
  );
  await expect(stakes.registerSplit({ item: "no-fronter", costCents: 500 })).rejects.toBeInstanceOf(
    InvalidFronter,
  );

  await stakes.registerSplit({ item: "pan", costCents: 1000, fronter: "alice" });
  await expect(
    stakes.registerSplit({ item: "pan", costCents: 1000, fronter: "alice" }),
  ).rejects.toBeInstanceOf(SplitExists);
  await expect(
    stakes.duplicateSplit({ sourceItem: "missing", newItem: "pan2" }),
  ).rejects.toBeInstanceOf(SplitNotFound);

  // Lock alice manually at 40% (bob becomes 60% flexible), then lock bob manually at 60%
  await stakes.setStakeIndividual({ item: "pan", member: "alice", percentage: 40, manual: true });
  await stakes.setStakeIndividual({ item: "pan", member: "bob", percentage: 60, manual: true });

  // Now no flexible shares remain -> setStakeIndividual refuses
  await expect(
    stakes.setStakeIndividual({ item: "pan", member: "bob", percentage: 50, manual: true }),
  ).rejects.toBeInstanceOf(InsufficientFlexibleShares);

  // Override with setStake succeeds
  await expect(
    stakes.setStake({
      item: "pan",
      shares: [
        { member: "alice", percentage: 30, manual: true },
        { member: "bob", percentage: 30, manual: true },
      ],
    }),
  ).rejects.toBeInstanceOf(InvalidShares);

  await stakes.setStake({
    item: "pan",
    shares: [
      { member: "alice", percentage: 100, manual: true },
      { member: "bob", percentage: 0, manual: true },
    ],
  });
  expect(await stakes._memberBalance({ member: "bob" })).toEqual([
    { netBalanceCents: 0, active: true },
  ]);

  await expect(
    stakes.recordPayment({ payer: "alice", payee: "alice", amountCents: 100 }),
  ).rejects.toBeInstanceOf(SelfPayment);
  await expect(
    stakes.recordPayment({ payer: "alice", payee: "bob", amountCents: 0 }),
  ).rejects.toBeInstanceOf(InvalidAmount);
  await expect(
    stakes.recordPayment({ payer: "alice", payee: "missing", amountCents: 100 }),
  ).rejects.toBeInstanceOf(MemberNotFound);

  // Additional refusal branches on updateCost, setStake, removeSplit
  await expect(
    stakes.updateCost({ item: "missing", costCents: 100, fronter: "alice" }),
  ).rejects.toBeInstanceOf(SplitNotFound);
  await expect(
    stakes.updateCost({ item: "pan", costCents: -5, fronter: "alice" }),
  ).rejects.toBeInstanceOf(InvalidCost);
  await expect(
    stakes.removeSplit({ item: "missing", refund: true }),
  ).rejects.toBeInstanceOf(SplitNotFound);

  await stakes.registerSplit({ item: "free-item", costCents: 0 });
  await expect(
    stakes.setStake({
      item: "free-item",
      shares: [
        { member: "alice", percentage: 50, manual: true },
        { member: "bob", percentage: 50, manual: true },
      ],
    }),
  ).rejects.toBeInstanceOf(ZeroCostItem);
});

test("StakePaying cent-exact split actions and member active status", async () => {
  await stakes.addMember({ member: "alice" });
  await stakes.addMember({ member: "bob" });
  await stakes.addMember({ member: "carol" });

  // $9.99 (999 cents) item split by exact cents across 2 members + 1 disowned
  await stakes.registerSplit({ item: "coffee", costCents: 999, fronter: "alice" });
  await stakes.setStakeIndividualByCents({
    item: "coffee",
    member: "carol",
    cents: 0,
    manual: true,
  });
  await stakes.setStakeIndividualByCents({
    item: "coffee",
    member: "alice",
    cents: 450,
    manual: true,
  });
  const coffeeShares = await stakes._sharesFor({ item: "coffee" });
  expect(coffeeShares.find((s) => s.member === "alice")?.shareCents).toBe(450);
  expect(coffeeShares.find((s) => s.member === "bob")?.shareCents).toBe(549);
  expect(coffeeShares.find((s) => s.member === "carol")?.shareCents).toBe(0);
  await assertZeroSum();

  // $10.00 (1000 cents) overridden explicitly to 334 / 333 / 333 cents
  await stakes.registerSplit({ item: "beans", costCents: 1000, fronter: "bob" });
  await stakes.setStakeByCents({
    item: "beans",
    shares: [
      { member: "alice", cents: 334, manual: true },
      { member: "bob", cents: 333, manual: true },
      { member: "carol", cents: 333, manual: true },
    ],
  });
  const beanShares = await stakes._sharesFor({ item: "beans" });
  expect(beanShares.map((s) => ({ member: s.member, shareCents: s.shareCents, manual: s.manual }))).toEqual([
    { member: "alice", shareCents: 334, manual: true },
    { member: "bob", shareCents: 333, manual: true },
    { member: "carol", shareCents: 333, manual: true },
  ]);
  expect(beanShares[0]?.percentage).toBeCloseTo(33.4, 10);
  expect(beanShares[1]?.percentage).toBeCloseTo(33.3, 10);
  expect(beanShares[2]?.percentage).toBeCloseTo(33.3, 10);
  await assertZeroSum();

  // Refusals for cent actions
  await expect(
    stakes.setStakeIndividualByCents({
      item: "beans",
      member: "alice",
      cents: 500,
      manual: true,
    }),
  ).rejects.toBeInstanceOf(InsufficientFlexibleShares);
  await expect(
    stakes.setStakeIndividualByCents({
      item: "beans",
      member: "alice",
      cents: 1001,
      manual: true,
    }),
  ).rejects.toBeInstanceOf(InvalidShares);
  await expect(
    stakes.setStakeByCents({
      item: "beans",
      shares: [
        { member: "alice", cents: 500, manual: true },
        { member: "bob", cents: 400, manual: true },
      ],
    }),
  ).rejects.toBeInstanceOf(InvalidShares);

  // Deactivating carol excludes her from future default splits AND refills
  await stakes.setMemberActive({ member: "carol", active: false });
  await expect(
    stakes.registerSplit({ item: "soap", costCents: 500, fronter: "carol" }),
  ).rejects.toBeInstanceOf(InvalidFronter);
  await stakes.registerSplit({ item: "soap", costCents: 500, fronter: "alice" });
  const soapShares = await stakes._sharesFor({ item: "soap" });
  expect(soapShares.map((s) => s.member)).toEqual(["alice", "bob"]);

  // Refilling an item that had carol's 33.3% share drops inactive carol and renormalizes active members
  await stakes.duplicateSplit({
    sourceItem: "beans",
    newItem: "beans-refill",
    costCents: 1000,
    fronter: "alice",
  });
  const refillActiveShares = await stakes._sharesFor({ item: "beans-refill" });
  expect(refillActiveShares.map((s) => s.member)).toEqual(["alice", "bob"]);
  expect(refillActiveShares.reduce((sum, s) => sum + s.shareCents, 0)).toBe(1000);

  // Refilling an item where the ONLY 100% holder was deactivated falls back to equal active shares
  await stakes.setMemberActive({ member: "carol", active: true });
  await stakes.registerSplit({ item: "carol-only", costCents: 600, fronter: "carol" });
  await stakes.setStake({
    item: "carol-only",
    shares: [
      { member: "alice", percentage: 0, manual: true },
      { member: "bob", percentage: 0, manual: true },
      { member: "carol", percentage: 100, manual: true },
    ],
  });
  await stakes.setMemberActive({ member: "carol", active: false });
  await stakes.duplicateSplit({
    sourceItem: "carol-only",
    newItem: "carol-only-refill",
    costCents: 600,
    fronter: "alice",
  });
  expect(await stakes._sharesFor({ item: "carol-only-refill" })).toEqual([
    { member: "alice", percentage: 50, shareCents: 300, manual: false },
    { member: "bob", percentage: 50, shareCents: 300, manual: false },
  ]);

  // Updating cost to 0 with omitted/empty fronter clears fronter to null
  await stakes.updateCost({ item: "soap", costCents: 0, fronter: "" });
  expect(await stakes._getSplit({ item: "soap" })).toEqual([{ costCents: 0, fronter: null }]);
  await assertZeroSum();
});

test("StakePaying remaining variants: omitted duplicateSplit cost, non-refund removeSplit, member introduction, and numeric refusals", async () => {
  await stakes.addMember({ member: "alice" });
  await stakes.addMember({ member: "bob" });

  await stakes.registerSplit({ item: "detergent", costCents: 1200, fronter: "alice" });
  // duplicateSplit omitting costCents and fronter inherits source values
  await stakes.duplicateSplit({ sourceItem: "detergent", newItem: "detergent-refill" });
  expect(await stakes._getSplit({ item: "detergent-refill" })).toEqual([
    { costCents: 1200, fronter: "alice" },
  ]);

  // removeSplit with refund: false preserves balances while removing split
  const balancesBeforeNoRefund = await stakes._listBalances();
  await stakes.removeSplit({ item: "detergent-refill", refund: false });
  expect(await stakes._getSplit({ item: "detergent-refill" })).toEqual([]);
  expect(await stakes._listBalances()).toEqual(balancesBeforeNoRefund);

  // New member added later can be introduced onto an existing item via setStakeIndividual
  await stakes.addMember({ member: "dave" });
  await stakes.setStakeIndividual({ item: "detergent", member: "dave", percentage: 20, manual: true });
  const updatedShares = await stakes._sharesFor({ item: "detergent" });
  expect(updatedShares.find((s) => s.member === "dave")?.shareCents).toBe(240);
  await assertZeroSum();

  // Non-integer and boundary refusals
  await expect(
    stakes.registerSplit({ item: "bad-float", costCents: 12.5, fronter: "alice" }),
  ).rejects.toBeInstanceOf(InvalidCost);
  await expect(
    stakes.recordPayment({ payer: "alice", payee: "bob", amountCents: 10.5 }),
  ).rejects.toBeInstanceOf(InvalidAmount);
  await expect(
    stakes.setStakeIndividual({ item: "detergent", member: "missing", percentage: 10, manual: true }),
  ).rejects.toBeInstanceOf(MemberNotFound);
  await expect(
    stakes.setStakeIndividual({ item: "detergent", member: "alice", percentage: 101, manual: true }),
  ).rejects.toBeInstanceOf(InvalidShares);
  await expect(
    stakes.updateCost({ item: "detergent", costCents: 500, fronter: "unknown-member" }),
  ).rejects.toBeInstanceOf(InvalidFronter);
});
