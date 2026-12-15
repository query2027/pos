export type Role = "owner" | "staff" | "tenant";
export interface Actor {
  id: string;
  role: Role;
  ownerId: string;
  name: string;
  tenantIds: number[];
}

export function canReadLedger(actor: Actor, rec: { ownerId: string; tenantId: number }): boolean {
  if (actor.ownerId !== rec.ownerId) return false;
  if (actor.role === "owner") return true;
  if (actor.role === "tenant") return actor.tenantIds.includes(rec.tenantId);
  return false;
}

export function canReadRequest(actor: Actor, rec: { ownerId: string; unitTenantIds: number[]; raisedBy: string | null }): boolean {
  if (actor.ownerId !== rec.ownerId) return false;
  if (actor.role === "owner" || actor.role === "staff") return true;
  return rec.raisedBy === actor.id || rec.unitTenantIds.some((t) => actor.tenantIds.includes(t));
}

export function canCommentOnRequest(actor: Actor, rec: { ownerId: string; unitTenantIds: number[]; raisedBy: string | null }): boolean {
  if (!canReadRequest(actor, rec)) return false;
  if (actor.role === "owner" || actor.role === "staff") return true;
  return rec.raisedBy === actor.id;
}

export function canReadTenant(actor: Actor, rec: { ownerId: string; tenantId: number }): boolean {
  if (actor.ownerId !== rec.ownerId) return false;
  if (actor.role === "owner" || actor.role === "staff") return true;
  return actor.tenantIds.includes(rec.tenantId);
}

export const canUpdateRequestStatus = (a: Actor) => a.role === "owner" || a.role === "staff";
export const canManage = (a: Actor) => a.role === "owner";
export const canViewUnits = (a: Actor) => a.role === "owner" || a.role === "staff";
export const canLogExpense = (a: Actor) => a.role === "owner" || a.role === "staff";
