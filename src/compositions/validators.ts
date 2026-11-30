import type { EndpointValidator } from "@mit-sdg/sync-engine/boundary";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function hasOnly(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export function validator(
  accepts: (value: Record<string, unknown>) => boolean,
  detail: string,
): EndpointValidator {
  return (value) => (isRecord(value) && accepts(value) ? { ok: true } : { ok: false, detail });
}

function fromCookie(value: Record<string, unknown>): boolean {
  return typeof value.session === "string" || value.session === null;
}

function isShortString(value: unknown, maxLen = 256): value is string {
  return typeof value === "string" && value.length <= maxLen;
}

function isNonEmptyId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 128;
}

function isNonNegInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isOptionalIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 64) return false;
  const trimmed = value.trim();
  return trimmed.length === 0 || !Number.isNaN(Date.parse(trimmed));
}

export const emptyInput = validator(
  (value) => Object.keys(value).length === 0,
  "request body must be empty",
);

export const statusOutput = validator(
  (value) => hasOnly(value, ["initialized"]) && typeof value.initialized === "boolean",
  "response must contain initialized boolean",
);

export const credentialsInput = validator(
  (value) =>
    hasOnly(value, ["username", "password"]) &&
    isShortString(value.username, 32) &&
    isShortString(value.password, 128),
  "username and password must be bounded strings",
);

export const sessionCredentialsInput = validator(
  (value) =>
    hasOnly(value, ["session", "username", "password"]) &&
    fromCookie(value) &&
    isShortString(value.username, 32) &&
    isShortString(value.password, 128),
  "session, username, and password must be valid",
);

export const sessionOnlyInput = validator(
  (value) => hasOnly(value, ["session"]) && fromCookie(value),
  "session must be a string or absent cookie",
);

export const sessionAccountInput = validator(
  (value) =>
    hasOnly(value, ["session", "account"]) && fromCookie(value) && isNonEmptyId(value.account),
  "session and account must be valid",
);

export const issuedSessionOutput = validator(
  (value) =>
    hasOnly(value, ["account", "session", "expiresAt"]) &&
    typeof value.account === "string" &&
    typeof value.session === "string" &&
    value.expiresAt instanceof Date,
  "response must contain account, session, and Date expiry",
);

export const accountOutput = validator(
  (value) => hasOnly(value, ["account"]) && typeof value.account === "string",
  "response must contain account",
);

export const usernameOutput = validator(
  (value) => hasOnly(value, ["username"]) && typeof value.username === "string",
  "response must contain username",
);

export const signedOutOutput = validator(
  (value) => hasOnly(value, ["signedOut"]) && value.signedOut === true,
  "response must confirm sign-out",
);

export const itemOutput = validator(
  (value) => hasOnly(value, ["item"]) && typeof value.item === "string",
  "response must contain item identity",
);

export const okOutput = validator(
  (value) => hasOnly(value, ["ok"]) && value.ok === true,
  "response must contain ok: true",
);

export const registerItemInput = validator(
  (value) =>
    hasOnly(value, ["session", "name", "costCents", "fronter", "location", "needsRefill"]) &&
    fromCookie(value) &&
    isShortString(value.name, 120) &&
    (value.name as string).trim().length > 0 &&
    isNonNegInt(value.costCents) &&
    isShortString(value.fronter, 64) &&
    isShortString(value.location, 120) &&
    (value.needsRefill === "true" || value.needsRefill === "false"),
  "invalid item registration payload",
);

export const updateItemInput = validator(
  (value) =>
    hasOnly(value, [
      "session",
      "item",
      "name",
      "costCents",
      "fronter",
      "location",
      "needsRefill",
    ]) &&
    fromCookie(value) &&
    isNonEmptyId(value.item) &&
    isShortString(value.name, 120) &&
    (value.name as string).trim().length > 0 &&
    isNonNegInt(value.costCents) &&
    isShortString(value.fronter, 64) &&
    isShortString(value.location, 120) &&
    (value.needsRefill === "true" || value.needsRefill === "false"),
  "invalid item update payload",
);

export const setAttributeInput = validator(
  (value) =>
    hasOnly(value, ["session", "item", "key", "value"]) &&
    fromCookie(value) &&
    isNonEmptyId(value.item) &&
    isShortString(value.key, 64) &&
    (value.key as string).trim().length > 0 &&
    isShortString(value.value, 512),
  "invalid attribute payload",
);

export const removeAttributeInput = validator(
  (value) =>
    hasOnly(value, ["session", "item", "key"]) &&
    fromCookie(value) &&
    isNonEmptyId(value.item) &&
    isShortString(value.key, 64) &&
    (value.key as string).trim().length > 0,
  "invalid attribute removal payload",
);

export const refillItemInput = validator(
  (value) =>
    hasOnly(value, ["session", "sourceItem", "costCents", "fronter"]) &&
    fromCookie(value) &&
    isNonEmptyId(value.sourceItem) &&
    isNonNegInt(value.costCents) &&
    isShortString(value.fronter, 64),
  "invalid refill payload",
);

export const deleteItemInput = validator(
  (value) =>
    hasOnly(value, ["session", "item", "refund"]) &&
    fromCookie(value) &&
    isNonEmptyId(value.item) &&
    typeof value.refund === "boolean",
  "invalid item deletion payload",
);

export const adjustStakeInput = validator(
  (value) =>
    hasOnly(value, ["session", "item", "member", "percentage", "manual"]) &&
    fromCookie(value) &&
    isNonEmptyId(value.item) &&
    isNonEmptyId(value.member) &&
    typeof value.percentage === "number" &&
    Number.isFinite(value.percentage) &&
    value.percentage >= 0 &&
    value.percentage <= 100 &&
    typeof value.manual === "boolean",
  "invalid stake adjustment payload",
);

export const adjustStakeCentsInput = validator(
  (value) =>
    hasOnly(value, ["session", "item", "member", "cents", "manual"]) &&
    fromCookie(value) &&
    isNonEmptyId(value.item) &&
    isNonEmptyId(value.member) &&
    isNonNegInt(value.cents) &&
    typeof value.manual === "boolean",
  "invalid cent stake adjustment payload",
);

export const overrideStakeInput = validator(
  (value) =>
    hasOnly(value, ["session", "item", "shares"]) &&
    fromCookie(value) &&
    isNonEmptyId(value.item) &&
    Array.isArray(value.shares) &&
    value.shares.length > 0 &&
    value.shares.every(
      (s) =>
        isRecord(s) &&
        hasOnly(s, ["member", "percentage", "manual"]) &&
        isNonEmptyId(s.member) &&
        typeof s.percentage === "number" &&
        Number.isFinite(s.percentage) &&
        typeof s.manual === "boolean",
    ),
  "invalid stake override payload",
);

export const overrideStakeCentsInput = validator(
  (value) =>
    hasOnly(value, ["session", "item", "shares"]) &&
    fromCookie(value) &&
    isNonEmptyId(value.item) &&
    Array.isArray(value.shares) &&
    value.shares.length > 0 &&
    value.shares.every(
      (s) =>
        isRecord(s) &&
        hasOnly(s, ["member", "cents", "manual"]) &&
        isNonEmptyId(s.member) &&
        isNonNegInt(s.cents) &&
        typeof s.manual === "boolean",
    ),
  "invalid cent stake override payload",
);

export const recordPaymentInput = validator(
  (value) =>
    hasOnly(value, ["session", "payer", "payee", "amountCents"]) &&
    fromCookie(value) &&
    isNonEmptyId(value.payer) &&
    isNonEmptyId(value.payee) &&
    typeof value.amountCents === "number" &&
    Number.isInteger(value.amountCents) &&
    value.amountCents > 0,
  "invalid payment payload",
);

export const overviewOutput = validator(
  (value) =>
    hasOnly(value, ["overview", "activity"]) &&
    isRecord(value.overview) &&
    isRecord(value.activity),
  "response must contain overview and activity",
);

export const activityOutput = validator(
  (value) => hasOnly(value, ["activity"]) && isRecord(value.activity),
  "response must contain activity",
);

export const listActivityInput = validator((value) => {
  if (
    !hasOnly(value, ["session", "startTime", "endTime"]) ||
    !fromCookie(value) ||
    !isOptionalIsoDate(value.startTime) ||
    !isOptionalIsoDate(value.endTime)
  ) {
    return false;
  }
  const s = (value.startTime as string).trim();
  const e = (value.endTime as string).trim();
  if (s.length > 0 && e.length > 0 && Date.parse(s) > Date.parse(e)) {
    return false;
  }
  return true;
}, "invalid activity filter range");
