import { setBindings } from "../../server/core/env.ts";
import { sha256 } from "../../server/core/crypto.ts";
import { closeDb, setClient } from "../../server/db/index.ts";
import { startLocalPg } from "./pg.ts";

interface TestUser {
  id: string;
  email: string;
  name: string;
}

export interface Client {
  get: (path: string) => Promise<Res>;
  post: (path: string, body?: unknown) => Promise<Res>;
  patch: (path: string, body?: unknown) => Promise<Res>;
  del: (path: string) => Promise<Res>;
  upload: (path: string, bytes: Uint8Array, type: string) => Promise<Res>;
}
export interface Res {
  status: number;
  body: any;
  headers: Headers;
}

function numbered(query: string): string {
  let out = "";
  let n = 0;
  let quote: string | null = null;
  for (const ch of query) {
    if (quote) {
      if (ch === quote) quote = null;
      out += ch;
    } else if (ch === "'" || ch === '"') {
      quote = ch;
      out += ch;
    } else if (ch === "?") out += `$${++n}`;
    else out += ch;
  }
  return out;
}

export async function startApp() {
  const pg = await startLocalPg();
  setClient(pg.sql);
  setBindings({
    CRON_SECRET: "test-cron-secret",
    SIGNING_SECRET: "test-signing-secret",
  });

  const { default: api } = await import("../../server/api.ts");

  async function sql<T = Record<string, unknown>>(query: string, ...params: unknown[]): Promise<T[]> {
    const rows = await pg.sql.unsafe(numbered(query), params as never[]);
    return [...rows] as unknown as T[];
  }
  async function run(query: string, ...params: unknown[]) {
    if (params.length) await pg.sql.unsafe(numbered(query), params as never[]);
    else await pg.sql.unsafe(query);
  }

  async function call(token: string | null, method: string, path: string, body?: unknown, extra: Record<string, string> = {}): Promise<Res> {
    const headers: Record<string, string> = { "x-pos-client": "1", ...extra };
    if (token) headers.authorization = `Bearer ${token}`;
    let payload: BodyInit | undefined;
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) {
      headers["content-type"] = "application/json";
      payload = JSON.stringify(body);
    }
    const res = await api.request(path, { method, headers, body: payload });
    const type = res.headers.get("content-type") ?? "";
    const parsed = type.includes("json") ? await res.json() : type.includes("pdf") ? new Uint8Array(await res.arrayBuffer()) : await res.text();
    return { status: res.status, body: parsed, headers: res.headers };
  }

  function signIn(user: TestUser): Client {
    const token = `token-${user.id}-${crypto.randomUUID()}`;
    const ready = (async () => {
      const now = new Date();
      await sql(
        "insert into users (id, email, name, auth_id, created_at, password_changed_at) values (?, ?, ?, 'supabase:test-' || ?, ?, ?) on conflict do nothing",
        user.id,
        user.email,
        user.name,
        user.id,
        now,
        now,
      );
      await sql(
        "insert into sessions (token_hash, user_id, created_at, expires_at, seen_at) values (?, ?, ?, ?, ?)",
        await sha256(token),
        user.id,
        now,
        new Date(now.getTime() + 86_400_000),
        now,
      );
    })();
    const send = async (method: string, p: string, b?: unknown) => {
      await ready;
      return call(token, method, p, b);
    };
    return {
      get: (p) => send("GET", p),
      post: (p, b) => send("POST", p, b ?? {}),
      patch: (p, b) => send("PATCH", p, b ?? {}),
      del: (p) => send("DELETE", p),
      upload: (p, bytes, type) => {
        const form = new FormData();
        form.set("file", new File([new Uint8Array(bytes)], "photo", { type }));
        return send("POST", p, form);
      },
    };
  }

  async function close() {
    setClient(null);
    await closeDb().catch(() => {});
    await pg.stop();
  }

  function sessionToken(res: Res): string {
    const m = /(?:^|[\s,])(?:__Host-)?pos_session=([^;]+)/.exec(res.headers.get("set-cookie") ?? "");
    if (!m) throw new Error("no session cookie in the response");
    return decodeURIComponent(m[1]);
  }

  return { api, pg, sql, run, call, signIn, sessionToken, close };
}
export type TestApp = Awaited<ReturnType<typeof startApp>>;
