import type { Context } from "hono";
import type { DocumentModel } from "../../shared/pdf/models.ts";

export async function documentResponse(c: Context, model: DocumentModel) {
  const headers = { "cache-control": "private, no-store" };
  if (c.req.query("format") !== "pdf") return c.json(model, 200, headers);
  const { renderDocument } = await import("../../shared/pdf/render.ts");
  const bytes = await renderDocument(model);
  const filename = model.filename.replace(/[^A-Za-z0-9._-]/g, "-");
  return c.body(Uint8Array.from(bytes).buffer, 200, {
    ...headers,
    "content-type": "application/pdf",
    "content-disposition": `attachment; filename="${filename}"`,
    "x-content-type-options": "nosniff",
  });
}
