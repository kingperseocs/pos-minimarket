import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ValidationError } from "@/domain/errors";
import { attachInvoicePhotoUseCase } from "./attach-invoice-photo";

const PHOTO = "/api/images/invoices/0b6f7a52-3c2e-4b0a-9f4e-1d2c3b4a5f60.webp";

describe("attachInvoicePhotoUseCase", () => {
  it("refuses a URL that isn't one of our invoice photos", async () => {
    const deps = { receiving: { setInvoicePhoto: async () => true } };
    await assert.rejects(
      attachInvoicePhotoUseCase(deps, { receiptId: 3, invoicePhotoUrl: "https://evil.example/x.png" }),
    );
  });

  it("says when the receipt no longer waits for its invoice", async () => {
    const deps = { receiving: { setInvoicePhoto: async () => false } };
    await assert.rejects(
      attachInvoicePhotoUseCase(deps, { receiptId: 3, invoicePhotoUrl: PHOTO }),
      (error) => error instanceof ValidationError && /ya fue registrada/.test(error.message),
    );
  });

  it("saves a valid photo on a receipt waiting for its invoice", async () => {
    const saved: unknown[] = [];
    const deps = {
      receiving: {
        setInvoicePhoto: async (id: number, url: string) => {
          saved.push([id, url]);
          return true;
        },
      },
    };
    await attachInvoicePhotoUseCase(deps, { receiptId: 3, invoicePhotoUrl: PHOTO });
    assert.deepEqual(saved, [[3, PHOTO]]);
  });
});
