import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildBarcodeIndex,
  CAMERA_REPEAT_MS,
  classifyKeyBurst,
  hasValidCheckDigit,
  isTrustedCameraRead,
  nextCameraRead,
} from "./barcode-scan";

const burst = (gap: number, length = 13) =>
  Array.from({ length }, (_, i) => 1000 + i * gap);

describe("classifyKeyBurst", () => {
  it("recognizes a Bluetooth reader burst", () => {
    assert.equal(classifyKeyBurst(burst(8)), "scan");
    assert.equal(classifyKeyBurst(burst(30)), "scan");
  });

  it("treats human typing as manual", () => {
    assert.equal(classifyKeyBurst(burst(120)), "manual");
  });

  it("is manual when one key came late (someone finishing a code by hand)", () => {
    const times = burst(8);
    times[times.length - 1] += 400;
    assert.equal(classifyKeyBurst(times), "manual");
  });

  it("needs a few characters to be a code", () => {
    assert.equal(classifyKeyBurst(burst(5, 3)), "manual");
  });
});

describe("buildBarcodeIndex", () => {
  it("resolves units and presentations", () => {
    const index = buildBarcodeIndex({
      units: [{ productId: 1, barcode: "7750182000123" }, { productId: 2, barcode: null }],
      presentations: [{ id: 9, productId: 1, barcode: "17750182000120" }],
    });
    assert.deepEqual(index.get("7750182000123"), { kind: "unit", productId: 1 });
    assert.deepEqual(index.get("17750182000120"), {
      kind: "presentation",
      productId: 1,
      presentationId: 9,
    });
    assert.equal(index.size, 2);
  });
});

describe("hasValidCheckDigit", () => {
  it("accepts real GS1 codes", () => {
    assert.equal(hasValidCheckDigit("7750885004138"), true); // EAN-13, Peru 775 prefix
    assert.equal(hasValidCheckDigit("4006381333931"), true); // EAN-13
    assert.equal(hasValidCheckDigit("96385074"), true); // EAN-8
    assert.equal(hasValidCheckDigit("036000291452"), true); // UPC-A
    assert.equal(hasValidCheckDigit("10012345678902"), true); // ITF-14
  });

  it("rejects a misread digit or an odd length", () => {
    assert.equal(hasValidCheckDigit("4006381333932"), false);
    assert.equal(hasValidCheckDigit("400638133393"), false);
    assert.equal(hasValidCheckDigit("800436"), false);
    assert.equal(hasValidCheckDigit("40063813339a1"), false);
  });
});

describe("isTrustedCameraRead", () => {
  it("checks the digit of EAN/UPC reads", () => {
    assert.equal(isTrustedCameraRead("4006381333931", "ean_13"), true);
    assert.equal(isTrustedCameraRead("4006381333932", "ean_13"), false);
  });

  it("takes the store's own numeric Code 128 labels as they are", () => {
    assert.equal(isTrustedCameraRead("100234", "code_128"), true);
    assert.equal(isTrustedCameraRead("AB-12", "code_128"), false);
  });
});

describe("nextCameraRead", () => {
  it("counts a new code at once", () => {
    assert.equal(nextCameraRead(null, "1", 0).accept, true);
    assert.equal(nextCameraRead({ code: "1", at: 0 }, "2", 100).accept, true);
  });

  it("counts a pack held in front of the camera only once", () => {
    let state = nextCameraRead(null, "1", 0).state;
    for (let t = 200; t <= 3000; t += 200) {
      const read = nextCameraRead(state, "1", t);
      assert.equal(read.accept, false);
      state = read.state;
    }
  });

  it("counts the same code again after it left the frame", () => {
    const { state } = nextCameraRead(null, "1", 0);
    assert.equal(nextCameraRead(state, "1", CAMERA_REPEAT_MS + 1).accept, true);
  });
});
