import type { DocumentModel } from "../../../shared/pdf/models";
import { renderDocument } from "../../../shared/pdf/render";

export async function renderPdf(model: DocumentModel): Promise<Blob> {
  return new Blob([(await renderDocument(model)) as BlobPart], { type: "application/pdf" });
}
