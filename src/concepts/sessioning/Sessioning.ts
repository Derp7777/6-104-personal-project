import type { Collection, Db } from "mongodb";

export class UnknownSession extends Error {}

interface SessionDoc {
  _id: string;
  subject: string;
  expiresAt: Date;
}

const DEFAULT_SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Stores opaque expiring sessions in MongoDB.
 */
export class SessioningConcept {
  private readonly sessions: Collection<SessionDoc>;

  constructor(
    db: Db,
    private readonly freshSession: () => string = () => crypto.randomUUID(),
    private readonly sessionLifetimeMs: number = DEFAULT_SESSION_LIFETIME_MS,
  ) {
    this.sessions = db.collection<SessionDoc>("auth_sessions");
  }

  async start({
    subject,
    now,
  }: {
    subject: string;
    now: Date;
  }): Promise<{ session: string; expiresAt: Date }> {
    await this.sessions.deleteMany({ expiresAt: { $lte: now } });
    const session = this.freshSession();
    const expiresAt = new Date(now.getTime() + this.sessionLifetimeMs);
    await this.sessions.insertOne({ _id: session, subject, expiresAt });
    return { session, expiresAt };
  }

  async current({ session, now }: { session: string; now: Date }): Promise<{ subject: string }> {
    const found = await this.#requireActive(session, now);
    return { subject: found.subject };
  }

  async end({ session, now }: { session: string; now: Date }): Promise<{ ended: boolean }> {
    await this.#requireActive(session, now);
    await this.sessions.deleteOne({ _id: session });
    return { ended: true };
  }

  async _active({
    session,
    now,
  }: {
    session: string;
    now: Date;
  }): Promise<Array<{ subject: string; expiresAt: Date }>> {
    if (typeof session !== "string" || session.length === 0) return [];
    const found = await this.sessions.findOne({ _id: session });
    if (!found || found.expiresAt.getTime() <= now.getTime()) return [];
    return [{ subject: found.subject, expiresAt: new Date(found.expiresAt) }];
  }

  async #requireActive(session: string, now: Date): Promise<SessionDoc> {
    if (typeof session !== "string" || session.length === 0) {
      throw new UnknownSession("This session is not active.");
    }
    const found = await this.sessions.findOne({ _id: session });
    if (!found) {
      throw new UnknownSession("This session is not active.");
    }
    if (found.expiresAt.getTime() <= now.getTime()) {
      await this.sessions.deleteOne({ _id: session });
      throw new UnknownSession("This session is not active.");
    }
    return found;
  }
}
