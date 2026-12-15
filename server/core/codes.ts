import { base64url } from "./crypto.ts";
import { secret } from "./http.ts";
import { safeEqual } from "./util.ts";

const enc = new TextEncoder();
type CodeKind = "unit" | "receipt" | "pay";

async function mac(kind: CodeKind, id: number): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(await secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`pos-code:${kind}:${id}`));
  return base64url(new Uint8Array(sig)).slice(0, 12);
}

export async function signedCode(kind: CodeKind, id: number): Promise<string> {
  return `${id.toString(36)}-${await mac(kind, id)}`;
}

export async function readCode(kind: CodeKind, code: string): Promise<number | null> {
  const m = /^([0-9a-z]{1,10})-([\w-]{12})$/.exec(code ?? "");
  if (!m) return null;
  const id = parseInt(m[1], 36);
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2_147_483_647) return null;
  return (await safeEqual(m[2], await mac(kind, id))) ? id : null;
}
