import type { tenancies } from "../db/index.ts";
import { daysInMonth, monthOf } from "../core/util.ts";
import { flow } from "./automations.ts";

type Tenancy = typeof tenancies.$inferSelect;

interface ProrateRule {
  method: number;
}

export async function prorateRule(ownerId: string): Promise<ProrateRule | null> {
  const f = await flow(ownerId, "prorate");
  if (!f.enabled) return null;
  return { method: Number(f.config.method) === 1 ? 1 : 0 };
}

function proratedDays(month: string, startDate: string, moveOutDate: string | null): number | null {
  const dim = daysInMonth(month);
  const first = monthOf(startDate) === month ? Number(startDate.slice(8, 10)) : 1;
  const last = moveOutDate && monthOf(moveOutDate) === month ? Number(moveOutDate.slice(8, 10)) : dim;
  if (first === 1 && last === dim) return null;
  return Math.max(0, last - first + 1);
}

function proratedRent(rent: number, month: string, days: number, method: number): number {
  const dim = daysInMonth(month);
  if (days >= dim) return rent;
  const base = method === 1 ? 30 : dim;
  return Math.min(rent, Math.round((rent * Math.min(days, base)) / base));
}

export function chargeRent(t: Tenancy, month: string, rule: ProrateRule | null): { amount: number; rentPart: number | null; proratedDays: number | null } {
  if (!rule) return { amount: t.rent, rentPart: null, proratedDays: null };
  const days = proratedDays(month, t.startDate, t.moveOutDate ?? null);
  if (days === null) return { amount: t.rent, rentPart: null, proratedDays: null };
  const rentPart = proratedRent(t.rent, month, days, rule.method);
  if (rentPart === t.rent) return { amount: t.rent, rentPart: null, proratedDays: null };
  return { amount: rentPart, rentPart, proratedDays: days };
}

export function reproratedAmount(
  t: Pick<Tenancy, "rent" | "startDate"> & { moveOutDate: string | null },
  month: string,
  rule: ProrateRule | null,
): { rentPart: number; proratedDays: number } | null {
  if (!rule) return null;
  const days = proratedDays(month, t.startDate, t.moveOutDate);
  if (days === null) return null;
  const rentPart = proratedRent(t.rent, month, days, rule.method);
  return rentPart === t.rent ? null : { rentPart, proratedDays: days };
}
