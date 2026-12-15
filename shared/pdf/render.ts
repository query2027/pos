import type { DocumentModel } from "./models.ts";

export async function renderDocument(model: DocumentModel): Promise<Uint8Array> {
  switch (model.kind) {
    case "receipt":
      return (await import("./receipt.ts")).renderReceipt(model);
    case "agreement":
      return (await import("./agreement.ts")).renderAgreement(model);
    case "settlement":
      return (await import("./settlement.ts")).renderSettlement(model);
    case "statement":
      return (await import("./statement.ts")).renderStatement(model);
    case "report":
      return (await import("./report.ts")).renderReport(model);
  }
}
