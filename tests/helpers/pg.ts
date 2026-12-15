import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import postgres from "postgres";

const migrationsDir = join(import.meta.dirname, "../../drizzle");

export async function startLocalPg() {
  const pg = await PGlite.create();
  for (const dir of (await readdir(migrationsDir, { withFileTypes: true }))
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort())
    await pg.exec(await readFile(join(migrationsDir, dir, "migration.sql"), "utf8"));
  const server = new PGLiteSocketServer({ db: pg, port: 0, host: "127.0.0.1" });
  await server.start();
  const port = (server as unknown as { server?: { address(): { port: number } } }).server?.address().port ?? 5432;
  const url = `postgres://postgres:postgres@127.0.0.1:${port}/postgres?sslmode=disable`;
  const numeric = (to: number) => ({ to, from: [to], serialize: (v: unknown) => String(v), parse: (v: string) => Number(v) });
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {}, types: { int8: numeric(20), numeric: numeric(1700) } });
  return {
    url,
    sql,
    stop: async () => {
      await sql.end({ timeout: 1 }).catch(() => {});
      await server.stop().catch(() => {});
      await pg.close().catch(() => {});
    },
  };
}
