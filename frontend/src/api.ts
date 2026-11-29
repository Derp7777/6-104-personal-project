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

export function formatClientError(result: { error: string } | HttpClientError | unknown): string {
  if (typeof result === "object" && result !== null && "error" in result) {
    const code = String((result as { error: unknown }).error);
    switch (code) {
      case "UNAUTHORIZED":
        return "Session expired or invalid credentials. Please check your details and sign in.";
      case "CONFLICT":
        return "Action conflicted with current household state (e.g., duplicate name, already initialized, or insufficient flexible shares).";
      case "NOT_FOUND":
        return "The requested item, attribute, or member could not be found.";
      case "FORBIDDEN":
        return "This account is inactive, or the request origin is not permitted.";
      case "INVALID_REQUEST":
        return "Please check your inputs—one or more fields are invalid.";
      default:
        return `Request failed (${code}).`;
    }
  }
  if (result instanceof Error) return result.message;
  return String(result);
}
