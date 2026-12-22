import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  badgePhotoFileName,
  badgePhotoFileProblem,
  badgePhotoSizeProblem,
  fitWithin,
} from "./badge-photo";

describe("badge photo checks", () => {
  it("accepts a WhatsApp download with no MIME type when the name says it is a photo", () => {
    assert.equal(badgePhotoFileProblem({ name: "IMG-20261206-WA0012.jpg", type: "", size: 180_000 }), null);
    assert.equal(
      badgePhotoFileProblem({ name: "IMG-20261206-WA0012.jpeg", type: "application/octet-stream", size: 180_000 }),
      null,
    );
  });

  it("accepts a normal camera photo, even a heavy one (it is shrunk later)", () => {
    assert.equal(badgePhotoFileProblem({ name: "foto.jpg", type: "image/jpeg", size: 12_000_000 }), null);
  });

  it("refuses an empty file (download not finished)", () => {
    assert.match(badgePhotoFileProblem({ name: "a.jpg", type: "image/jpeg", size: 0 })!, /vacío/);
  });

  it("refuses something that isn't a photo", () => {
    assert.match(badgePhotoFileProblem({ name: "audio.opus", type: "audio/ogg", size: 9_000 })!, /no es una foto/);
    assert.match(badgePhotoFileProblem({ name: "doc.pdf", type: "application/pdf", size: 9_000 })!, /no es una foto/);
  });

  it("refuses a file too heavy to be a photo", () => {
    assert.match(badgePhotoFileProblem({ name: "x.jpg", type: "image/jpeg", size: 80_000_000 })!, /pesada/);
  });

  it("refuses a thumbnail where the badge can't be read", () => {
    assert.match(badgePhotoSizeProblem(200, 150)!, /pequeña/);
    assert.equal(badgePhotoSizeProblem(1600, 1200), null);
  });

  it("scales the longer side down, never up", () => {
    assert.deepEqual(fitWithin(4000, 3000, 1280), { width: 1280, height: 960 });
    assert.deepEqual(fitWithin(900, 1600, 1280), { width: 720, height: 1280 });
    assert.deepEqual(fitWithin(800, 600, 1280), { width: 800, height: 600 });
  });

  it("names the upload after the encoded format", () => {
    assert.equal(badgePhotoFileName(new Blob([], { type: "image/jpeg" })), "fotocheck.jpg");
    assert.equal(badgePhotoFileName(new Blob([], { type: "image/webp" })), "fotocheck.webp");
  });
});
