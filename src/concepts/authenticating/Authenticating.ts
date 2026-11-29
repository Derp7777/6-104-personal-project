import type { Collection, Db } from "mongodb";

export class InvalidUsername extends Error {}
export class WeakPassword extends Error {}
export class UsernameTaken extends Error {}
export class InvalidCredentials extends Error {}
export class AccountInactive extends Error {}
export class AccountNotFound extends Error {}
export class AlreadyInactive extends Error {}
export class AlreadyActive extends Error {}

interface AccountDoc {
  _id: string;
  username: string;
  salt: string;
  passwordVerifier: string;
  active: boolean;
}

const USERNAME_PATTERN = /^[A-Za-z0-9_-]{3,32}$/;
const encoder = new TextEncoder();

async function deriveVerifierBytes(password: string, salt: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: encoder.encode(salt),
      iterations: 10_000,
    },
    key,
    256,
  );
  return new Uint8Array(bits);
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (const byte of bytes) {
    out += byte.toString(16).padStart(2, "0");
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

async function verifyPassword(password: string, salt: string, storedHex: string): Promise<boolean> {
  const candidate = await deriveVerifierBytes(password, salt);
  const stored = hexToBytes(storedHex);
  return constantTimeEqual(candidate, stored);
}

/**
 * Manages username/password accounts and active status in MongoDB.
 */
export class AuthenticatingConcept {
  private readonly accounts: Collection<AccountDoc>;

  constructor(
    db: Db,
    private readonly freshSalt: () => string = () => crypto.randomUUID(),
  ) {
    this.accounts = db.collection<AccountDoc>("auth_accounts");
  }

  async register({
    username,
    password,
  }: {
    username: string;
    password: string;
  }): Promise<{ account: string }> {
    if (!USERNAME_PATTERN.test(username)) {
      throw new InvalidUsername(
        "Username must be 3 to 32 letters, numbers, underscores, or hyphens.",
      );
    }
    if (password.length < 8 || password.length > 128) {
      throw new WeakPassword("Password must be 8 to 128 characters.");
    }
    const salt = this.freshSalt();
    const passwordVerifier = bytesToHex(await deriveVerifierBytes(password, salt));
    try {
      await this.accounts.insertOne({
        _id: username,
        username,
        salt,
        passwordVerifier,
        active: true,
      });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: unknown }).code === 11000
      ) {
        throw new UsernameTaken("That username is already registered.");
      }
      throw error;
    }
    return { account: username };
  }

  async authenticate({
    username,
    password,
  }: {
    username: string;
    password: string;
  }): Promise<{ account: string }> {
    const doc = await this.accounts.findOne({ _id: username });
    if (!doc || !(await verifyPassword(password, doc.salt, doc.passwordVerifier))) {
      throw new InvalidCredentials("Invalid username or password.");
    }
    if (!doc.active) {
      throw new AccountInactive("This account has been deactivated.");
    }
    return { account: doc._id };
  }

  async deactivate({ account }: { account: string }): Promise<{ account: string }> {
    const doc = await this.accounts.findOne({ _id: account });
    if (!doc) {
      throw new AccountNotFound("Account does not exist.");
    }
    if (!doc.active) {
      throw new AlreadyInactive("Account is already inactive.");
    }
    await this.accounts.updateOne({ _id: account }, { $set: { active: false } });
    return { account };
  }

  async reactivate({ account }: { account: string }): Promise<{ account: string }> {
    const doc = await this.accounts.findOne({ _id: account });
    if (!doc) {
      throw new AccountNotFound("Account does not exist.");
    }
    if (doc.active) {
      throw new AlreadyActive("Account is already active.");
    }
    await this.accounts.updateOne({ _id: account }, { $set: { active: true } });
    return { account };
  }

  async _registered({ username }: { username: string }): Promise<{ registered: boolean }> {
    const doc = await this.accounts.findOne({ _id: username }, { projection: { _id: 1 } });
    return { registered: doc !== null };
  }

  async _hasAny(_input?: Record<string, never>): Promise<{ hasAny: boolean }> {
    const doc = await this.accounts.findOne({}, { projection: { _id: 1 } });
    return { hasAny: doc !== null };
  }

  async _get({
    account,
  }: {
    account: string;
  }): Promise<Array<{ username: string; active: boolean }>> {
    const doc = await this.accounts.findOne({ _id: account });
    if (!doc) return [];
    return [{ username: doc.username, active: doc.active }];
  }

  async _listActive(_input?: Record<string, never>): Promise<Array<{ account: string; username: string }>> {
    const docs = await this.accounts
      .find({ active: true })
      .sort({ username: 1 })
      .toArray();
    return docs.map((doc) => ({ account: doc._id, username: doc.username }));
  }
}
