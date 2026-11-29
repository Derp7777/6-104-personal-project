import type { Collection, Db } from "mongodb";

export class MemberExists extends Error {}
export class MemberNotFound extends Error {}
export class SplitExists extends Error {}
export class SplitNotFound extends Error {}
export class InvalidCost extends Error {}
export class NoActiveMembers extends Error {}
export class InvalidFronter extends Error {}
export class ZeroCostItem extends Error {}
export class InvalidShares extends Error {}
export class InsufficientFlexibleShares extends Error {}
export class SelfPayment extends Error {}
export class InvalidAmount extends Error {}

export interface ShareAllocation {
  member: string;
  percentage: number;
  manual: boolean;
}

export interface CentAllocation {
  member: string;
  cents: number;
  manual: boolean;
}

interface MemberDoc {
  _id: string;
  netBalanceCents: number;
  active: boolean;
}

interface TrackedItemDoc {
  _id: string;
  costCents: number;
  fronter: string | null;
}

interface ShareDoc {
  _id: string;
  item: string;
  member: string;
  percentage: number;
  manual: boolean;
}

function shareDocId(item: string, member: string): string {
  return `${item}\0${member}`;
}

function cmpCodepoint(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function clampPct(value: number): number {
  if (Math.abs(value) < 1e-9) return 0;
  if (Math.abs(value - 100) < 1e-9) return 100;
  return Math.min(100, Math.max(0, value));
}

/**
 * Splits an integer-cent total deterministically across percentage shares using
 * largest-remainder allocation so the allocated cents always sum to costCents.
 */
function allocateShareCents(
  costCents: number,
  shares: ReadonlyArray<{ member: string; percentage: number }>,
): Map<string, number> {
  const sorted = [...shares].sort((a, b) => cmpCodepoint(a.member, b.member));
  const result = new Map<string, number>();
  if (costCents === 0 || sorted.length === 0) {
    for (const s of sorted) result.set(s.member, 0);
    return result;
  }

  const rows = sorted.map((s) => {
    const exact = (costCents * s.percentage) / 100;
    const floored = Math.floor(exact + 1e-9);
    return {
      member: s.member,
      cents: floored,
      frac: exact - floored,
    };
  });

  let remainder = costCents - rows.reduce((sum, row) => sum + row.cents, 0);
  if (remainder > 0) {
    const order = [...rows].sort(
      (a, b) => b.frac - a.frac || cmpCodepoint(a.member, b.member),
    );
    for (let i = 0; i < remainder; i += 1) {
      const target = order[i % order.length];
      if (target) target.cents += 1;
    }
  } else if (remainder < 0) {
    const order = [...rows].sort(
      (a, b) => a.frac - b.frac || cmpCodepoint(b.member, a.member),
    );
    for (let i = 0; i < -remainder; i += 1) {
      const target = order[i % order.length];
      if (target) target.cents -= 1;
    }
  }

  for (const row of rows) {
    result.set(row.member, row.cents);
  }
  return result;
}

/**
 * Tracks communal item costs, percentage shares, and zero-sum member balances in integer cents.
 */
export class StakePayingConcept {
  private readonly members: Collection<MemberDoc>;
  private readonly trackedItems: Collection<TrackedItemDoc>;
  private readonly shares: Collection<ShareDoc>;
  private indexPromise: Promise<void> | null = null;

  constructor(db: Db) {
    this.members = db.collection<MemberDoc>("stake_members");
    this.trackedItems = db.collection<TrackedItemDoc>("stake_items");
    this.shares = db.collection<ShareDoc>("stake_shares");
  }

  #ensureIndexes(): Promise<void> {
    if (!this.indexPromise) {
      this.indexPromise = Promise.all([
        this.shares.createIndex({ item: 1, member: 1 }, { unique: true }),
      ]).then(() => undefined);
    }
    return this.indexPromise;
  }

  async #adjustBalances(deltas: Map<string, number>): Promise<void> {
    for (const [member, delta] of deltas) {
      if (delta !== 0) {
        await this.members.updateOne({ _id: member }, { $inc: { netBalanceCents: delta } });
      }
    }
  }

  async #validateFronter(costCents: number, fronter?: string | null): Promise<string | null> {
    const normalized = fronter === "" ? undefined : fronter;
    if (normalized !== undefined && normalized !== null) {
      const doc = await this.members.findOne({ _id: normalized });
      if (!doc || (costCents > 0 && !doc.active)) {
        throw new InvalidFronter(
          "A paid item requires an active member as fronter, and any provided fronter must exist.",
        );
      }
      return normalized;
    }
    if (costCents > 0) {
      throw new InvalidFronter(
        "A paid item requires an active member as fronter, and any provided fronter must exist.",
      );
    }
    return null;
  }

  async #replaceSharesAndApply(
    item: string,
    costCents: number,
    oldShares: ShareDoc[],
    nextShares: Array<{ member: string; percentage: number; manual: boolean }>,
  ): Promise<void> {
    const oldAlloc = allocateShareCents(costCents, oldShares);
    const newAlloc = allocateShareCents(costCents, nextShares);
    const deltas = new Map<string, number>();

    for (const [member, cents] of oldAlloc) {
      deltas.set(member, (deltas.get(member) ?? 0) + cents);
    }
    for (const [member, cents] of newAlloc) {
      deltas.set(member, (deltas.get(member) ?? 0) - cents);
    }

    await this.#ensureIndexes();
    await this.shares.deleteMany({ item });
    if (nextShares.length > 0) {
      await this.shares.insertMany(
        nextShares.map((s) => ({
          _id: shareDocId(item, s.member),
          item,
          member: s.member,
          percentage: s.percentage,
          manual: s.manual,
        })),
      );
    }
    await this.#adjustBalances(deltas);
  }

  async addMember({ member }: { member: string }): Promise<{ member: string }> {
    try {
      await this.members.insertOne({ _id: member, netBalanceCents: 0, active: true });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: unknown }).code === 11000
      ) {
        throw new MemberExists("Member is already registered in StakePaying.");
      }
      throw error;
    }
    return { member };
  }

  async setMemberActive({
    member,
    active,
  }: {
    member: string;
    active: boolean;
  }): Promise<{ member: string }> {
    const res = await this.members.updateOne({ _id: member }, { $set: { active } });
    if (res.matchedCount === 0) {
      throw new MemberNotFound("Member does not exist.");
    }
    return { member };
  }

  async registerSplit({
    item,
    costCents,
    fronter,
  }: {
    item: string;
    costCents: number;
    fronter?: string;
  }): Promise<{ item: string }> {
    const existing = await this.trackedItems.findOne({ _id: item }, { projection: { _id: 1 } });
    if (existing) {
      throw new SplitExists("A cost split already exists for this item.");
    }
    if (!Number.isInteger(costCents) || costCents < 0) {
      throw new InvalidCost("Cost must be a non-negative integer in cents.");
    }
    const activeMembers = await this.members.find({ active: true }).sort({ _id: 1 }).toArray();
    if (activeMembers.length === 0) {
      throw new NoActiveMembers("At least one active member is required.");
    }
    const resolvedFronter = await this.#validateFronter(costCents, fronter);

    const equalPct = 100 / activeMembers.length;
    const shareDocs = activeMembers.map((m) => ({
      _id: shareDocId(item, m._id),
      item,
      member: m._id,
      percentage: equalPct,
      manual: false,
    }));

    await this.#ensureIndexes();
    await this.trackedItems.insertOne({
      _id: item,
      costCents,
      fronter: resolvedFronter,
    });
    await this.shares.insertMany(shareDocs);

    if (costCents > 0 && resolvedFronter !== null) {
      const alloc = allocateShareCents(costCents, shareDocs);
      const deltas = new Map<string, number>();
      deltas.set(resolvedFronter, costCents);
      for (const [member, cents] of alloc) {
        deltas.set(member, (deltas.get(member) ?? 0) - cents);
      }
      await this.#adjustBalances(deltas);
    }

    return { item };
  }

  async duplicateSplit({
    sourceItem,
    newItem,
    costCents,
    fronter,
  }: {
    sourceItem: string;
    newItem: string;
    costCents?: number;
    fronter?: string;
  }): Promise<{ item: string }> {
    const source = await this.trackedItems.findOne({ _id: sourceItem });
    if (!source) {
      throw new SplitNotFound("Source item split does not exist.");
    }
    const existingNew = await this.trackedItems.findOne({ _id: newItem }, { projection: { _id: 1 } });
    if (existingNew) {
      throw new SplitExists("A cost split already exists for the new item.");
    }

    const resolvedCost = costCents !== undefined ? costCents : source.costCents;
    if (!Number.isInteger(resolvedCost) || resolvedCost < 0) {
      throw new InvalidCost("Cost must be a non-negative integer in cents.");
    }

    const candidateFronter =
      fronter !== undefined && fronter !== "" ? fronter : source.fronter;
    const resolvedFronter = await this.#validateFronter(resolvedCost, candidateFronter);

    const sourceShares = await this.shares.find({ item: sourceItem }).sort({ member: 1 }).toArray();
    let nextShares: ShareDoc[];
    if (sourceShares.length > 0) {
      nextShares = sourceShares.map((s) => ({
        _id: shareDocId(newItem, s.member),
        item: newItem,
        member: s.member,
        percentage: s.percentage,
        manual: s.manual,
      }));
    } else {
      const activeMembers = await this.members.find({ active: true }).sort({ _id: 1 }).toArray();
      if (activeMembers.length === 0) {
        throw new NoActiveMembers("At least one active member is required.");
      }
      const equalPct = 100 / activeMembers.length;
      nextShares = activeMembers.map((m) => ({
        _id: shareDocId(newItem, m._id),
        item: newItem,
        member: m._id,
        percentage: equalPct,
        manual: false,
      }));
    }

    await this.#ensureIndexes();
    await this.trackedItems.insertOne({
      _id: newItem,
      costCents: resolvedCost,
      fronter: resolvedFronter,
    });
    await this.shares.insertMany(nextShares);

    if (resolvedCost > 0 && resolvedFronter !== null) {
      const alloc = allocateShareCents(resolvedCost, nextShares);
      const deltas = new Map<string, number>();
      deltas.set(resolvedFronter, resolvedCost);
      for (const [member, cents] of alloc) {
        deltas.set(member, (deltas.get(member) ?? 0) - cents);
      }
      await this.#adjustBalances(deltas);
    }

    return { item: newItem };
  }

  async setStake({
    item,
    shares,
  }: {
    item: string;
    shares: ShareAllocation[];
  }): Promise<{ item: string }> {
    const tracked = await this.trackedItems.findOne({ _id: item });
    if (!tracked) {
      throw new SplitNotFound("Item cost split does not exist.");
    }
    if (tracked.costCents === 0) {
      throw new ZeroCostItem("Cannot adjust shares on a zero-cost item.");
    }
    if (!Array.isArray(shares) || shares.length === 0) {
      throw new InvalidShares(
        "Shares must contain unique known members with percentages in [0, 100] summing to 100.",
      );
    }

    const seen = new Set<string>();
    let totalPct = 0;
    for (const s of shares) {
      if (
        seen.has(s.member) ||
        !Number.isFinite(s.percentage) ||
        s.percentage < 0 ||
        s.percentage > 100
      ) {
        throw new InvalidShares(
          "Shares must contain unique known members with percentages in [0, 100] summing to 100.",
        );
      }
      seen.add(s.member);
      totalPct += s.percentage;
    }

    if (Math.abs(totalPct - 100) > 1e-4) {
      throw new InvalidShares(
        "Shares must contain unique known members with percentages in [0, 100] summing to 100.",
      );
    }

    const memberDocs = await this.members.find({ _id: { $in: [...seen] } }).toArray();
    if (memberDocs.length !== seen.size) {
      throw new InvalidShares(
        "Shares must contain unique known members with percentages in [0, 100] summing to 100.",
      );
    }

    const oldShares = await this.shares.find({ item }).toArray();
    await this.#replaceSharesAndApply(
      item,
      tracked.costCents,
      oldShares,
      shares.map((s) => ({
        member: s.member,
        percentage: s.percentage,
        manual: Boolean(s.manual),
      })),
    );
    return { item };
  }

  async #applyIndividualPercentage(
    item: string,
    costCents: number,
    member: string,
    percentage: number,
    manual: boolean,
  ): Promise<void> {
    const oldShares = await this.shares.find({ item }).sort({ member: 1 }).toArray();
    const existingMemberShare = oldShares.find((s) => s.member === member);
    const oldPct = existingMemberShare ? existingMemberShare.percentage : 0;
    const diff = percentage - oldPct;

    const otherFlexible = oldShares.filter((s) => s.member !== member && !s.manual);
    if (Math.abs(diff) > 1e-9 && otherFlexible.length === 0) {
      throw new InsufficientFlexibleShares(
        "Not enough flexible shares remain to adjust automatically; use full override instead.",
      );
    }

    const deltaEach = otherFlexible.length > 0 ? -diff / otherFlexible.length : 0;
    for (const s of otherFlexible) {
      const candidate = s.percentage + deltaEach;
      if (candidate < -1e-6 || candidate > 100 + 1e-6) {
        throw new InsufficientFlexibleShares(
          "Not enough flexible shares remain to adjust automatically; use full override instead.",
        );
      }
    }

    const nextShares: Array<{ member: string; percentage: number; manual: boolean }> = [];
    for (const s of oldShares) {
      if (s.member === member) continue;
      if (s.manual) {
        nextShares.push({ member: s.member, percentage: s.percentage, manual: true });
      } else {
        nextShares.push({
          member: s.member,
          percentage: clampPct(s.percentage + deltaEach),
          manual: false,
        });
      }
    }
    nextShares.push({ member, percentage: clampPct(percentage), manual });

    await this.#replaceSharesAndApply(item, costCents, oldShares, nextShares);
  }

  async setStakeIndividual({
    item,
    member,
    percentage,
    manual,
  }: {
    item: string;
    member: string;
    percentage: number;
    manual: boolean;
  }): Promise<{ item: string }> {
    const tracked = await this.trackedItems.findOne({ _id: item });
    if (!tracked) {
      throw new SplitNotFound("Item cost split does not exist.");
    }
    if (tracked.costCents === 0) {
      throw new ZeroCostItem("Cannot adjust shares on a zero-cost item.");
    }
    const memberDoc = await this.members.findOne({ _id: member }, { projection: { _id: 1 } });
    if (!memberDoc) {
      throw new MemberNotFound("Member does not exist.");
    }
    if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) {
      throw new InvalidShares("Percentage must be between 0 and 100.");
    }

    await this.#applyIndividualPercentage(item, tracked.costCents, member, percentage, manual);
    return { item };
  }

  async setStakeByCents({
    item,
    shares,
  }: {
    item: string;
    shares: CentAllocation[];
  }): Promise<{ item: string }> {
    const tracked = await this.trackedItems.findOne({ _id: item });
    if (!tracked) {
      throw new SplitNotFound("Item cost split does not exist.");
    }
    if (tracked.costCents === 0) {
      throw new ZeroCostItem("Cannot adjust shares on a zero-cost item.");
    }
    if (!Array.isArray(shares) || shares.length === 0) {
      throw new InvalidShares(
        "Cent allocations must contain unique known members with non-negative integer cents summing to the item cost.",
      );
    }

    const seen = new Set<string>();
    let totalCents = 0;
    for (const s of shares) {
      if (seen.has(s.member) || !Number.isInteger(s.cents) || s.cents < 0) {
        throw new InvalidShares(
          "Cent allocations must contain unique known members with non-negative integer cents summing to the item cost.",
        );
      }
      seen.add(s.member);
      totalCents += s.cents;
    }

    if (totalCents !== tracked.costCents) {
      throw new InvalidShares(
        "Cent allocations must contain unique known members with non-negative integer cents summing to the item cost.",
      );
    }

    const memberDocs = await this.members.find({ _id: { $in: [...seen] } }).toArray();
    if (memberDocs.length !== seen.size) {
      throw new InvalidShares(
        "Cent allocations must contain unique known members with non-negative integer cents summing to the item cost.",
      );
    }

    const oldShares = await this.shares.find({ item }).toArray();
    await this.#replaceSharesAndApply(
      item,
      tracked.costCents,
      oldShares,
      shares.map((s) => ({
        member: s.member,
        percentage: (s.cents / tracked.costCents) * 100,
        manual: Boolean(s.manual),
      })),
    );
    return { item };
  }

  async setStakeIndividualByCents({
    item,
    member,
    cents,
    manual,
  }: {
    item: string;
    member: string;
    cents: number;
    manual: boolean;
  }): Promise<{ item: string }> {
    const tracked = await this.trackedItems.findOne({ _id: item });
    if (!tracked) {
      throw new SplitNotFound("Item cost split does not exist.");
    }
    if (tracked.costCents === 0) {
      throw new ZeroCostItem("Cannot adjust shares on a zero-cost item.");
    }
    const memberDoc = await this.members.findOne({ _id: member }, { projection: { _id: 1 } });
    if (!memberDoc) {
      throw new MemberNotFound("Member does not exist.");
    }
    if (!Number.isInteger(cents) || cents < 0 || cents > tracked.costCents) {
      throw new InvalidShares("Cents must be an integer between 0 and the item cost.");
    }

    const percentage = (cents / tracked.costCents) * 100;
    await this.#applyIndividualPercentage(item, tracked.costCents, member, percentage, manual);
    return { item };
  }

  async updateCost({
    item,
    costCents,
    fronter,
  }: {
    item: string;
    costCents: number;
    fronter?: string;
  }): Promise<{ item: string }> {
    const tracked = await this.trackedItems.findOne({ _id: item });
    if (!tracked) {
      throw new SplitNotFound("Item cost split does not exist.");
    }
    if (!Number.isInteger(costCents) || costCents < 0) {
      throw new InvalidCost("Cost must be a non-negative integer in cents.");
    }
    const candidateFronter =
      fronter !== undefined && fronter !== "" ? fronter : tracked.fronter;
    const resolvedFronter = await this.#validateFronter(costCents, candidateFronter);

    const existingShares = await this.shares.find({ item }).toArray();
    const oldAlloc = allocateShareCents(tracked.costCents, existingShares);
    const newAlloc = allocateShareCents(costCents, existingShares);

    const deltas = new Map<string, number>();
    if (tracked.costCents > 0 && tracked.fronter !== null) {
      deltas.set(tracked.fronter, (deltas.get(tracked.fronter) ?? 0) - tracked.costCents);
      for (const [member, cents] of oldAlloc) {
        deltas.set(member, (deltas.get(member) ?? 0) + cents);
      }
    }
    if (costCents > 0 && resolvedFronter !== null) {
      deltas.set(resolvedFronter, (deltas.get(resolvedFronter) ?? 0) + costCents);
      for (const [member, cents] of newAlloc) {
        deltas.set(member, (deltas.get(member) ?? 0) - cents);
      }
    }

    await this.trackedItems.updateOne(
      { _id: item },
      { $set: { costCents, fronter: resolvedFronter } },
    );
    await this.#adjustBalances(deltas);
    return { item };
  }

  async recordPayment({
    payer,
    payee,
    amountCents,
  }: {
    payer: string;
    payee: string;
    amountCents: number;
  }): Promise<Record<string, never>> {
    if (payer === payee) {
      throw new SelfPayment("Payer and payee must be different members.");
    }
    if (!Number.isInteger(amountCents) || amountCents <= 0) {
      throw new InvalidAmount("Payment amount must be a positive integer in cents.");
    }
    const docs = await this.members.find({ _id: { $in: [payer, payee] } }).toArray();
    if (docs.length !== 2) {
      throw new MemberNotFound("Payer or payee member does not exist.");
    }
    await this.members.updateOne({ _id: payer }, { $inc: { netBalanceCents: amountCents } });
    await this.members.updateOne({ _id: payee }, { $inc: { netBalanceCents: -amountCents } });
    return {};
  }

  async removeSplit({ item, refund }: { item: string; refund: boolean }): Promise<{ item: string }> {
    const tracked = await this.trackedItems.findOne({ _id: item });
    if (!tracked) {
      throw new SplitNotFound("Item cost split does not exist.");
    }
    const existingShares = await this.shares.find({ item }).toArray();
    if (refund && tracked.costCents > 0 && tracked.fronter !== null) {
      const alloc = allocateShareCents(tracked.costCents, existingShares);
      const deltas = new Map<string, number>();
      deltas.set(tracked.fronter, -tracked.costCents);
      for (const [member, cents] of alloc) {
        deltas.set(member, (deltas.get(member) ?? 0) + cents);
      }
      await this.#adjustBalances(deltas);
    }
    await this.shares.deleteMany({ item });
    await this.trackedItems.deleteOne({ _id: item });
    return { item };
  }

  async _getSplit({
    item,
  }: {
    item: string;
  }): Promise<Array<{ costCents: number; fronter: string | null }>> {
    const tracked = await this.trackedItems.findOne({ _id: item });
    if (!tracked) return [];
    return [{ costCents: tracked.costCents, fronter: tracked.fronter }];
  }

  async _sharesFor({
    item,
  }: {
    item: string;
  }): Promise<
    Array<{ member: string; percentage: number; shareCents: number; manual: boolean }>
  > {
    const tracked = await this.trackedItems.findOne({ _id: item });
    if (!tracked) return [];
    const docs = await this.shares.find({ item }).sort({ member: 1 }).toArray();
    const alloc = allocateShareCents(tracked.costCents, docs);
    return docs.map((d) => ({
      member: d.member,
      percentage: d.percentage,
      shareCents: alloc.get(d.member) ?? 0,
      manual: d.manual,
    }));
  }

  async _memberBalance({
    member,
  }: {
    member: string;
  }): Promise<Array<{ netBalanceCents: number; active: boolean }>> {
    const doc = await this.members.findOne({ _id: member });
    if (!doc) return [];
    return [{ netBalanceCents: doc.netBalanceCents, active: doc.active }];
  }

  async _listBalances(
    _input?: Record<string, never>,
  ): Promise<Array<{ member: string; netBalanceCents: number; active: boolean }>> {
    const docs = await this.members.find({}).sort({ _id: 1 }).toArray();
    return docs.map((doc) => ({
      member: doc._id,
      netBalanceCents: doc.netBalanceCents,
      active: doc.active,
    }));
  }
}
