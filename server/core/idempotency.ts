export function offlineKey(v: unknown): string | null {
  return typeof v === "string" && /^[\w-]{8,64}$/.test(v) ? v : null;
}

export function pgErrorOf(e: unknown): { code?: string; constraint_name?: string; message?: string } | null {
  for (let cur = e, depth = 0; cur && typeof cur === "object" && depth < 5; depth++) {
    const c = cur as { code?: unknown; cause?: unknown };
    if (typeof c.code === "string" && /^[0-9A-Z]{5}$/.test(c.code)) return cur as never;
    cur = c.cause;
  }
  return null;
}

export function isClientKeyConflict(e: unknown): boolean {
  const pg = pgErrorOf(e);
  if (!pg || pg.code !== "23505") return false;
  return /client_key/i.test(pg.constraint_name ?? "") || /client_key/i.test(pg.message ?? "");
}

export const KEY_TAKEN = "This entry was already saved by someone else. Discard it and add it again.";

export function isUniqueConflict(e: unknown, index: string): boolean {
  const pg = pgErrorOf(e);
  if (!pg || pg.code !== "23505") return false;
  return pg.constraint_name === index || (pg.message ?? "").includes(`"${index}"`);
}
