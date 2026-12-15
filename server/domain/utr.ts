import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { charges, db, payments, properties, tenancies, units } from "../db/index.ts";
import { UTR_SQL_KEY } from "../../shared/validate.ts";

const utrKey = sql.raw(UTR_SQL_KEY(`"payments"."utr"`));

function usesOf(ownerId: string, keys: string[]) {
  return db
    .select({
      id: payments.id,
      key: sql<string>`${utrKey}`,
      batchId: payments.batchId,
      paidOn: payments.paidOn,
    })
    .from(payments)
    .innerJoin(charges, eq(payments.chargeId, charges.id))
    .innerJoin(tenancies, eq(charges.tenancyId, tenancies.id))
    .innerJoin(units, eq(tenancies.unitId, units.id))
    .innerJoin(properties, eq(units.propertyId, properties.id))
    .where(and(eq(properties.ownerId, ownerId), inArray(payments.status, ["pending", "confirmed"]), sql`${payments.utr} <> ''`, inArray(utrKey, keys)))
    .orderBy(asc(payments.createdAt), asc(payments.id));
}

export async function earlierUtrUse(ownerId: string, utr: string): Promise<{ id: number; paidOn: string } | null> {
  if (!utr) return null;
  const [first] = await usesOf(ownerId, [utr]).limit(1);
  return first ? { id: first.id, paidOn: first.paidOn } : null;
}

export async function duplicateUtrDates(ownerId: string, rows: { id: number; utr: string; batchId: number | null }[]): Promise<Map<number, string>> {
  const out = new Map<number, string>();
  const keyOf = (u: string) => u.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const wanted = rows.filter((r) => keyOf(r.utr));
  if (!wanted.length) return out;
  const uses = await usesOf(ownerId, [...new Set(wanted.map((r) => keyOf(r.utr)))]);
  for (const r of wanted) {
    const k = keyOf(r.utr);
    const other = uses.find((u) => u.key === k && u.id !== r.id && (r.batchId === null || u.batchId !== r.batchId));
    if (other) out.set(r.id, other.paidOn);
  }
  return out;
}
