import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { broadcastRequest } from "./broadcast";

describe("broadcastRequest", () => {
  it("pings the channel without sending any data", () => {
    const { url, init } = broadcastRequest({ url: "https://abc.supabase.co", key: "public-key" }, "pos-transfers");
    assert.equal(url, "https://abc.supabase.co/realtime/v1/api/broadcast");
    assert.equal(init.method, "POST");
    assert.equal((init.headers as Record<string, string>).apikey, "public-key");
    // A publishable key is not a JWT: no Bearer.
    assert.equal((init.headers as Record<string, string>).Authorization, undefined);
    const legacy = broadcastRequest({ url: "https://abc.supabase.co", key: "eyJhbGciOi.legacy" }, "t");
    assert.equal((legacy.init.headers as Record<string, string>).Authorization, "Bearer eyJhbGciOi.legacy");
    assert.deepEqual(JSON.parse(init.body), {
      messages: [{ topic: "pos-transfers", event: "changed", payload: {} }],
    });
  });
});
