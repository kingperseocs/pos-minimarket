import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { OFFLINE_ERROR, safeAction, UNEXPECTED_ERROR } from "./safe-action";

const quiet = <T>(fn: () => Promise<T>) => {
  const original = console.error;
  console.error = () => {};
  return fn().finally(() => (console.error = original));
};

describe("safeAction", () => {
  it("returns the action's own result, success or failure", async () => {
    assert.deepEqual(await safeAction(async () => ({ ok: true as const, data: 5 })), { ok: true, data: 5 });
    assert.deepEqual(await safeAction(async () => ({ ok: false as const, error: "Nombre requerido" })), {
      ok: false,
      error: "Nombre requerido",
    });
  });

  it("turns a request that never left (no internet) into the offline message", async () => {
    const result = await quiet(() =>
      safeAction(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    assert.deepEqual(result, { ok: false, error: OFFLINE_ERROR });
  });

  it("turns any other crash into a message, keeping the screen alive", async () => {
    const result = await quiet(() =>
      safeAction(async () => {
        throw new Error("boom");
      }),
    );
    assert.deepEqual(result, { ok: false, error: UNEXPECTED_ERROR });
  });

  it("lets redirect() and notFound() through to Next", async () => {
    const redirect = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT;replace;/login;307;" });
    await assert.rejects(() => safeAction(async () => { throw redirect; }), redirect);
    const notFound = Object.assign(new Error("not found"), { digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    await assert.rejects(() => safeAction(async () => { throw notFound; }), notFound);
  });
});
