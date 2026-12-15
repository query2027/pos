import type { LedgerRow } from "../types";
import { buildInsights as build, type Insight as SharedInsight } from "../../../shared/smart/insights.ts";

export { daysBetween, daysLate, ordinal, prevMonth, tenantHistory, type InsightKind, type Vars } from "../../../shared/smart/insights.ts";

export type Insight = SharedInsight<LedgerRow>;

export function buildInsights(rows: LedgerRow[], month: string, today: string, limit = 4): Insight[] {
  return build(rows, month, today, limit);
}

const HIDDEN_KEY = "pos.insights.hidden";
export function hiddenInsights(): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(HIDDEN_KEY) || "[]");
    return new Set(Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}
export function hideInsight(id: string) {
  try {
    const list = [...hiddenInsights(), id].slice(-60);
    localStorage.setItem(HIDDEN_KEY, JSON.stringify(list));
  } catch {}
}
