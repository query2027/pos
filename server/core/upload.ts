import type { Context } from "hono";
import type { Actor } from "./access.ts";
import type { Env } from "./auth.ts";
import { rateLimit } from "./rateLimit.ts";
import { MAX_PHOTO_BYTES } from "./storage.ts";
import { detectImageMime } from "./util.ts";

export interface Upload {
  bytes: ArrayBuffer;
  mime: "image/jpeg" | "image/png" | "image/webp";
  ext: "jpg" | "png" | "webp";
}

export const isMultipart = (c: Context<Env>) => (c.req.header("content-type") ?? "").includes("multipart/form-data");

export async function readUpload(c: Context<Env>, a: Actor): Promise<Upload | Response> {
  try {
    if (!(await rateLimit(`photos:${a.ownerId}`, 30, 60 * 60_000))) return c.json({ error: "That's a lot of photos. Try again later." }, 429);
  } catch (e) {
    console.error("photo rate limit unavailable", e);
    return c.json({ error: "Uploads are temporarily unavailable." }, 503);
  }
  const form = await c.req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return c.json({ error: "Choose a photo to upload." }, 400);
  if (file.size > MAX_PHOTO_BYTES)
    return c.json(
      {
        error: "That photo is too large (max 1.2 MB). Try a smaller photo or lower camera quality.",
      },
      413,
    );
  const bytes = await file.arrayBuffer();
  const actual = detectImageMime(bytes);
  const declared = file.type === "image/png" ? "image/png" : file.type === "image/webp" ? "image/webp" : file.type === "image/jpeg" ? "image/jpeg" : null;
  if (!declared || actual !== declared) return c.json({ error: "Use a genuine JPG, PNG or WebP photo." }, 415);
  const ext = actual === "image/png" ? "png" : actual === "image/webp" ? "webp" : "jpg";
  return { bytes, mime: actual, ext };
}
