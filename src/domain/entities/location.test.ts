import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { coordinatesFromMapsUrl, directionsUrl, isLocationPhotoKey } from "./location";

describe("location helpers", () => {
  it("reads coordinates from Google Maps links", () => {
    assert.deepEqual(
      coordinatesFromMapsUrl("https://www.google.com/maps/place/Senati/@-9.9306541,-76.2422193,17z/data=x"),
      { latitude: -9.930654, longitude: -76.242219 },
    );
    assert.deepEqual(coordinatesFromMapsUrl("https://maps.google.com/?q=-9.93,-76.24"), {
      latitude: -9.93,
      longitude: -76.24,
    });
    assert.deepEqual(
      coordinatesFromMapsUrl("https://www.google.com/maps/place/x/data=!3d-9.8811!4d-76.2048"),
      { latitude: -9.8811, longitude: -76.2048 },
    );
    assert.equal(coordinatesFromMapsUrl("https://maps.app.goo.gl/abc123"), null);
  });

  it("builds the directions link from what is known", () => {
    const base = { mapsUrl: null, latitude: null, longitude: null, address: null };
    assert.equal(directionsUrl(base), null);
    assert.match(directionsUrl({ ...base, latitude: -9.9, longitude: -76.2 })!, /query=-9.9,-76.2/);
    assert.equal(directionsUrl({ ...base, mapsUrl: "https://maps.app.goo.gl/x" }), "https://maps.app.goo.gl/x");
    assert.match(directionsUrl({ ...base, address: "Real Plaza" })!, /Real%20Plaza/);
  });

  it("accepts only our own photo keys", () => {
    assert.ok(isLocationPhotoKey("locations/0b6f7a52-3c2e-4b0a-9f4e-1d2c3b4a5f60.webp"));
    assert.ok(!isLocationPhotoKey("products/0b6f7a52-3c2e-4b0a-9f4e-1d2c3b4a5f60.webp"));
    assert.ok(!isLocationPhotoKey("locations/../secret.webp"));
  });
});
