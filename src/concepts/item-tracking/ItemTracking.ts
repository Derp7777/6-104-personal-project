import type { Collection, Db } from "mongodb";

export class InvalidItemName extends Error {}
export class ItemNotFound extends Error {}
export class InvalidAttributeKey extends Error {}
export class AttributeNotFound extends Error {}

interface ItemDoc {
  _id: string;
  name: string;
  seq: number;
}

interface AttributeDoc {
  _id: string;
  item: string;
  key: string;
  value: string;
}

interface CounterDoc {
  _id: string;
  seq: number;
}

function attributeDocId(item: string, key: string): string {
  return `${item}\0${key}`;
}

/**
 * Tracks communal items and key-value attributes in MongoDB.
 */
export class ItemTrackingConcept {
  private readonly items: Collection<ItemDoc>;
  private readonly attributes: Collection<AttributeDoc>;
  private readonly counters: Collection<CounterDoc>;
  private indexPromise: Promise<void> | null = null;

  constructor(
    db: Db,
    private readonly freshId: () => string = () => crypto.randomUUID(),
  ) {
    this.items = db.collection<ItemDoc>("tracked_items");
    this.attributes = db.collection<AttributeDoc>("tracked_item_attributes");
    this.counters = db.collection<CounterDoc>("item_counters");
  }

  #ensureIndexes(): Promise<void> {
    if (!this.indexPromise) {
      this.indexPromise = Promise.all([
        this.items.createIndex({ seq: 1 }),
        this.attributes.createIndex({ item: 1, key: 1 }, { unique: true }),
      ]).then(() => undefined);
    }
    return this.indexPromise;
  }

  async #nextSeq(): Promise<number> {
    const res = await this.counters.findOneAndUpdate(
      { _id: "item_seq" },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: "after" },
    );
    return res?.seq ?? 1;
  }

  async register({ name }: { name: string }): Promise<{ item: string }> {
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      throw new InvalidItemName("Item name must not be blank.");
    }
    await this.#ensureIndexes();
    const item = this.freshId();
    const seq = await this.#nextSeq();
    await this.items.insertOne({ _id: item, name: trimmed, seq });
    return { item };
  }

  async rename({ item, name }: { item: string; name: string }): Promise<{ item: string }> {
    const existing = await this.items.findOne({ _id: item });
    if (!existing) {
      throw new ItemNotFound("Item does not exist.");
    }
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      throw new InvalidItemName("Item name must not be blank.");
    }
    await this.items.updateOne({ _id: item }, { $set: { name: trimmed } });
    return { item };
  }

  async setAttribute({
    item,
    key,
    value,
  }: {
    item: string;
    key: string;
    value: string;
  }): Promise<{ item: string }> {
    const existing = await this.items.findOne({ _id: item }, { projection: { _id: 1 } });
    if (!existing) {
      throw new ItemNotFound("Item does not exist.");
    }
    const trimmedKey = key.trim();
    if (trimmedKey.length === 0) {
      throw new InvalidAttributeKey("Attribute key must not be blank.");
    }
    await this.#ensureIndexes();
    await this.attributes.updateOne(
      { _id: attributeDocId(item, trimmedKey) },
      { $set: { item, key: trimmedKey, value } },
      { upsert: true },
    );
    return { item };
  }

  async removeAttribute({ item, key }: { item: string; key: string }): Promise<{ item: string }> {
    const existing = await this.items.findOne({ _id: item }, { projection: { _id: 1 } });
    if (!existing) {
      throw new ItemNotFound("Item does not exist.");
    }
    const trimmedKey = key.trim();
    const deleted = await this.attributes.deleteOne({ _id: attributeDocId(item, trimmedKey) });
    if (deleted.deletedCount === 0) {
      throw new AttributeNotFound("Attribute does not exist on this item.");
    }
    return { item };
  }

  async remove({ item }: { item: string }): Promise<{ item: string }> {
    const deleted = await this.items.deleteOne({ _id: item });
    if (deleted.deletedCount === 0) {
      throw new ItemNotFound("Item does not exist.");
    }
    await this.attributes.deleteMany({ item });
    return { item };
  }

  async _get({ item }: { item: string }): Promise<Array<{ name: string }>> {
    const doc = await this.items.findOne({ _id: item });
    if (!doc) return [];
    return [{ name: doc.name }];
  }

  async _listAll(_input?: Record<string, never>): Promise<Array<{ item: string; name: string }>> {
    const docs = await this.items.find({}).sort({ seq: 1 }).toArray();
    return docs.map((doc) => ({ item: doc._id, name: doc.name }));
  }

  async _attributesFor({
    item,
  }: {
    item: string;
  }): Promise<Array<{ key: string; value: string }>> {
    const docs = await this.attributes.find({ item }).sort({ key: 1 }).toArray();
    return docs.map((doc) => ({ key: doc.key, value: doc.value }));
  }
}
