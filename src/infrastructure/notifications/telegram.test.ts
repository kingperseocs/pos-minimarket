import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { splitMessage, telegramChannel, threadFor } from "./telegram";

describe("splitMessage", () => {
  it("keeps a short message whole", () => {
    assert.deepEqual(splitMessage("hola\nmundo", 100), ["hola\nmundo"]);
  });

  it("splits on line breaks without exceeding the limit", () => {
    const parts = splitMessage(["aaaa", "bbbb", "cccc"].join("\n"), 9);
    assert.deepEqual(parts, ["aaaa\nbbbb", "cccc"]);
    assert.ok(parts.every((p) => p.length <= 9));
  });
});

describe("threadFor", () => {
  it("sends each kind to its topic, or the general chat when it is missing", () => {
    const ids = { alerts: 4, receptions: 6 };
    assert.equal(threadFor(ids, "alerts"), 4);
    assert.equal(threadFor(ids, "transfers"), undefined);
    assert.equal(threadFor(ids), undefined);
  });
});

describe("TELEGRAM_ENABLED", () => {
  const KEYS = ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID", "TELEGRAM_ENABLED"] as const;
  const original = KEYS.map((key) => [key, process.env[key]] as const);

  beforeEach(() => {
    process.env.TELEGRAM_BOT_TOKEN = "test-token";
    process.env.TELEGRAM_CHAT_ID = "1";
    delete process.env.TELEGRAM_ENABLED;
  });

  afterEach(() => {
    for (const [key, value] of original) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it("is on when the variable is missing, empty or true", () => {
    assert.equal(telegramChannel.isConfigured(), true);
    for (const value of ["", "true"]) {
      process.env.TELEGRAM_ENABLED = value;
      assert.equal(telegramChannel.isConfigured(), true);
    }
  });

  it("turns everything off with false, keeping the credentials", () => {
    for (const value of ["false", " FALSE "]) {
      process.env.TELEGRAM_ENABLED = value;
      assert.equal(telegramChannel.isConfigured(), false);
    }
  });
});
