import type { CaptureSource } from "../value-objects/capture-source";

// A ring/gun reader in keyboard mode "types" the whole code in one burst
// (a few ms per key) and presses Enter; a person types far slower. Bluetooth
// readers are the slowest of the fast ones, hence the generous limits.
export const SCAN_MAX_AVERAGE_GAP_MS = 35;
export const SCAN_MAX_SINGLE_GAP_MS = 90;
export const MIN_CODE_LENGTH = 4;

// times: when each character of the code arrived, Enter excluded.
export function classifyKeyBurst(times: number[]): CaptureSource {
  if (times.length < MIN_CODE_LENGTH) return "manual";
  const gaps = times.slice(1).map((t, i) => t - times[i]);
  const average = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
  const slowest = Math.max(...gaps);
  return average <= SCAN_MAX_AVERAGE_GAP_MS && slowest <= SCAN_MAX_SINGLE_GAP_MS
    ? "scan"
    : "manual";
}

// What a code stands for: the unit itself, or a box/display of it.
export type BarcodeTarget =
  | { kind: "unit"; productId: number }
  | { kind: "presentation"; productId: number; presentationId: number };

export function buildBarcodeIndex(entries: {
  units: { productId: number; barcode: string | null }[];
  presentations: { id: number; productId: number; barcode: string | null }[];
}): Map<string, BarcodeTarget> {
  const index = new Map<string, BarcodeTarget>();
  for (const p of entries.presentations) {
    if (p.barcode) {
      index.set(p.barcode, {
        kind: "presentation",
        productId: p.productId,
        presentationId: p.id,
      });
    }
  }
  // Codes are unique across both (enforced on save); units win if an old
  // duplicate slipped through, since selling is what must never fail.
  for (const u of entries.units) {
    if (u.barcode) index.set(u.barcode, { kind: "unit", productId: u.productId });
  }
  return index;
}

// Readers may add spaces or a leading/trailing symbol depending on setup.
export function normalizeScannedCode(raw: string): string {
  return raw.trim().replace(/\s+/g, "");
}

// GS1 check digit of EAN-8, UPC-A (12), EAN-13 and ITF-14: weights 3,1,3…
// from the right, excluding the check digit itself. A camera can misread a
// bar; a wrong check digit means the read is not trusted.
export function hasValidCheckDigit(code: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(code)) return false;
  const digits = code.split("").map(Number);
  const check = digits.pop()!;
  const sum = digits
    .reverse()
    .reduce((total, digit, i) => total + digit * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

// The camera sees the same pack ~10 times a second: the same code counts
// again only after this pause (hold it in front = one scan; move it away and
// back = another).
export const CAMERA_REPEAT_MS = 1500;

// Codes the camera may hand over: GS1 codes with a valid check digit, or the
// store's own short labels (Code 128, 6+ digits, no check digit).
export function isTrustedCameraRead(code: string, format: string): boolean {
  if (format === "code_128") return /^\d{6,14}$/.test(code);
  return hasValidCheckDigit(code);
}

export type CameraReadState = { code: string; at: number } | null;

// Whether a read is a new scan, and what to remember for the next one. A
// different code always counts; the same one only after CAMERA_REPEAT_MS
// without seeing it (each sighting keeps it "held").
export function nextCameraRead(
  last: CameraReadState,
  code: string,
  now: number,
): { accept: boolean; state: CameraReadState } {
  const held = last !== null && last.code === code && now - last.at < CAMERA_REPEAT_MS;
  return { accept: !held, state: { code, at: now } };
}
