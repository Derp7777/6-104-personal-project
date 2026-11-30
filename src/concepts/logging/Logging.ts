import type { Collection, Db } from "mongodb";

export class InvalidLogEntry extends Error {}

interface LogEntryDoc {
  _id: string;
  actor: string;
  action: string;
  detail: string;
  target: string | null;
  occurredAt: Date;
  seq: number;
}

interface CounterDoc {
  _id: string;
  seq: number;
}

/**
 * Append-only audit log of household actions with timestamps and optional target members.
 */
export class LoggingConcept {
  private readonly entries: Collection<LogEntryDoc>;
  private readonly counters: Collection<CounterDoc>;
  private indexPromise: Promise<void> | null = null;

  constructor(
    db: Db,
    private readonly freshId: () => string = () => crypto.randomUUID(),
  ) {
    this.entries = db.collection<LogEntryDoc>("activity_logs");
    this.counters = db.collection<CounterDoc>("log_counters");
  }

  #ensureIndexes(): Promise<void> {
    if (!this.indexPromise) {
      this.indexPromise = Promise.all([
        this.entries.createIndex({ occurredAt: -1, seq: -1 }),
        this.entries.createIndex({ target: 1, occurredAt: -1, seq: -1 }),
      ]).then(() => undefined);
    }
    return this.indexPromise;
  }

  async #nextSeq(): Promise<number> {
    const res = await this.counters.findOneAndUpdate(
      { _id: "log_seq" },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: "after" },
    );
    return res?.seq ?? 1;
  }

  async record({
    actor,
    action,
    detail,
    occurredAt,
    target,
  }: {
    actor: string;
    action: string;
    detail: string;
    occurredAt: Date;
    target?: string;
  }): Promise<{ entry: string }> {
    const trimmedAction = action.trim();
    const trimmedDetail = detail.trim();
    if (trimmedAction.length === 0 || trimmedDetail.length === 0) {
      throw new InvalidLogEntry("Log action and detail must not be blank.");
    }
    await this.#ensureIndexes();
    const entry = this.freshId();
    const seq = await this.#nextSeq();
    await this.entries.insertOne({
      _id: entry,
      actor,
      action: trimmedAction,
      detail: trimmedDetail,
      target: target && target.length > 0 ? target : null,
      occurredAt,
      seq,
    });
    return { entry };
  }

  async _listRecent({
    limit,
  }: {
    limit?: number;
  }): Promise<
    Array<{
      entry: string;
      actor: string;
      action: string;
      detail: string;
      target: string | null;
      occurredAt: Date;
    }>
  > {
    return this._listInRange({ limit });
  }

  async _listInRange({
    startTime,
    endTime,
    limit,
  }: {
    startTime?: Date;
    endTime?: Date;
    limit?: number;
  }): Promise<
    Array<{
      entry: string;
      actor: string;
      action: string;
      detail: string;
      target: string | null;
      occurredAt: Date;
    }>
  > {
    if (
      startTime !== undefined &&
      endTime !== undefined &&
      startTime.getTime() > endTime.getTime()
    ) {
      return [];
    }
    const filter: { occurredAt?: { $gte?: Date; $lte?: Date } } = {};
    if (startTime !== undefined || endTime !== undefined) {
      const range: { $gte?: Date; $lte?: Date } = {};
      if (startTime !== undefined) range.$gte = startTime;
      if (endTime !== undefined) range.$lte = endTime;
      filter.occurredAt = range;
    }
    const cursor = this.entries.find(filter).sort({ occurredAt: -1, seq: -1 });
    if (limit !== undefined && Number.isInteger(limit) && limit > 0) {
      cursor.limit(limit);
    }
    const docs = await cursor.toArray();
    return docs.map((doc) => ({
      entry: doc._id,
      actor: doc.actor,
      action: doc.action,
      detail: doc.detail,
      target: doc.target,
      occurredAt: new Date(doc.occurredAt),
    }));
  }

  async _forTarget({
    target,
  }: {
    target: string;
  }): Promise<
    Array<{
      entry: string;
      actor: string;
      action: string;
      detail: string;
      occurredAt: Date;
    }>
  > {
    const docs = await this.entries
      .find({ target, actor: { $ne: target } })
      .sort({ occurredAt: -1, seq: -1 })
      .toArray();
    return docs.map((doc) => ({
      entry: doc._id,
      actor: doc.actor,
      action: doc.action,
      detail: doc.detail,
      occurredAt: new Date(doc.occurredAt),
    }));
  }
}
