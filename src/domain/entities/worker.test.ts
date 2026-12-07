import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { badgePhotoUrl, isBadgePhotoKey } from "./worker";

const KEY = "workers/0b6f7a52-3c2e-4b0a-9f4e-1d2c3b4a5f60.webp";

describe("badge photo keys", () => {
  it("accepts a key in the badges folder", () => {
    assert.equal(isBadgePhotoKey(KEY), true);
  });

  it("refuses other folders, paths and extensions", () => {
    assert.equal(isBadgePhotoKey("invoices/0b6f7a52-3c2e-4b0a-9f4e-1d2c3b4a5f60.webp"), false);
    assert.equal(isBadgePhotoKey("workers/../products/x.webp"), false);
    assert.equal(isBadgePhotoKey("workers/0b6f7a52-3c2e-4b0a-9f4e-1d2c3b4a5f60.gif"), false);
  });

  it("serves the photo through the private image route", () => {
    assert.equal(badgePhotoUrl(KEY), `/api/images/${KEY}`);
    assert.equal(badgePhotoUrl(null), null);
  });
});
