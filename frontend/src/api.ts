import { createHttpClient, type HttpClientError } from "@mit-sdg/sync-engine-http/client";
import type { CommunalItemTrackerWireHttp } from "../../generated/wire.ts";

export const api = createHttpClient<CommunalItemTrackerWireHttp>({
  baseUrl: "/api",
});

export type OverviewPayload = CommunalItemTrackerWireHttp["/household/overview"]["output"];
export type HouseholdItem = OverviewPayload["overview"]["items"][number];
export type ItemShare = HouseholdItem["shares"][number];
export type ItemAttribute = HouseholdItem["attributes"][number];
export type MemberBalance = OverviewPayload["overview"]["balances"][number];
export type ActivityEntry = OverviewPayload["activity"]["entries"][number];
export type NotificationEntry = OverviewPayload["activity"]["notifications"][number];

export function formatCents(cents: number, signed = false): string {
  const abs = Math.abs(cents);
  const dollars = (abs / 100).toFixed(2);
  if (cents < 0) return `-$${dollars}`;
  if (cents > 0 && signed) return `+$${dollars}`;
  return `$${dollars}`;
}

export function formatPct(pct: number): string {
  const rounded = Math.round(pct * 10) / 10;
  if (Math.abs(rounded - Math.round(rounded)) < 1e-6) {
    return `${Math.round(rounded)}%`;
  }
  return `${rounded.toFixed(1)}%`;
}

export function parseDollarsToCents(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const parts = trimmed.split(".");
  const whole = Number(parts[0] ?? "0");
  const frac = (parts[1] ?? "").padEnd(2, "0");
  const cents = whole * 100 + Number(frac);
  return Number.isSafeInteger(cents) ? cents : null;
}

export function getAttr(item: HouseholdItem, key: string): string {
  return item.attributes.find((a) => a.key === key)?.value ?? "";
}

export function allocateCentsPreview(
  costCents: number,
  shares: ReadonlyArray<{ member: string; percentage: number }>,
): Map<string, number> {
  const sorted = [...shares].sort((a, b) => (a.member < b.member ? -1 : a.member > b.member ? 1 : 0));
  const out = new Map<string, number>();
  if (costCents === 0 || sorted.length === 0) {
    for (const s of sorted) out.set(s.member, 0);
    return out;
  }
  const rows = sorted.map((s) => {
    const exact = (costCents * s.percentage) / 100;
    const floored = Math.floor(exact + 1e-9);
    return { member: s.member, cents: floored, frac: exact - floored };
  });
  let rem = costCents - rows.reduce((sum, r) => sum + r.cents, 0);
  if (rem > 0) {
    const order = [...rows].sort((a, b) => b.frac - a.frac || (a.member < b.member ? -1 : 1));
    for (let i = 0; i < rem; i += 1) {
      const row = order[i % order.length];
      if (row) row.cents += 1;
    }
  } else if (rem < 0) {
    const order = [...rows].sort((a, b) => a.frac - b.frac || (b.member < a.member ? -1 : 1));
    for (let i = 0; i < -rem; i += 1) {
      const row = order[i % order.length];
      if (row) row.cents -= 1;
    }
  }
  for (const r of rows) out.set(r.member, r.cents);
  return out;
}

export function formatClientError(
  result: { error: string } | HttpClientError | unknown,
  contextHint?: string,
): string {
  if (typeof result === "object" && result !== null && "error" in result) {
    const code = String((result as { error: unknown }).error);
    switch (code) {
      case "UNAUTHORIZED":
        return "Session expired or invalid credentials. Please sign in again.";
      case "CONFLICT":
        return (
          contextHint ??
          "Action conflicted with current household state (e.g., duplicate username, no active members, or insufficient flexible shares)."
        );
      case "NOT_FOUND":
        return "The requested item, attribute, or member could not be found.";
      case "FORBIDDEN":
        return "This account is inactive, or the request origin is not permitted.";
      case "INVALID_REQUEST":
        return contextHint ?? "Please check your inputs—one or more values are invalid.";
      default:
        return `Request failed (${code}).`;
    }
  }
  if (result instanceof Error) return result.message;
  return String(result);
}
