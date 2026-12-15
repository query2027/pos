import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { Hono } from "hono";
import { sql } from "drizzle-orm";
import { setBindings } from "../../server/core/env.ts";
import type { Env } from "../../server/core/auth.ts";
import { scanReply } from "../../server/core/stream.ts";
import { db, withRequestClient } from "../../server/db/index.ts";
import { startLocalPg } from "../helpers/pg.ts";

let pg: Awaited<ReturnType<typeof startLocalPg>>;

before(async () => {
  pg = await startLocalPg();
  setBindings({ DATABASE_URL: pg.url });
});

after(async () => {
  await pg.stop();
});

test("a streamed scan can keep using the database after the handler has returned", async () => {
  const app = new Hono<Env>();
  app.get("/scan", (c) =>
    scanReply(c, async () => {
      await db.execute(sql`select 1`);
      await new Promise((resolve) => setTimeout(resolve, 100));
      const rows = await db.execute(sql`select 2 as n`);
      return { body: { n: Number((rows as unknown as { n: number }[])[0].n) } };
    }),
  );
  const deferred: Promise<unknown>[] = [];
  const res = await withRequestClient(
    undefined,
    async () => app.request("/scan?stream=1"),
    (work) => deferred.push(work),
  );
  const lines = (await res.text())
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l));
  await Promise.all(deferred);
  assert.deepEqual(lines.at(-1), { done: { n: 2 } });
});
