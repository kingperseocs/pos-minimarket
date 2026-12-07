// Prepares the photo of a worker's airport badge (fotocheck) for upload.
// It may come straight from the camera or, often, from a WhatsApp download:
// any size, sometimes with no MIME type, rotated by EXIF, or HEIC from an
// iPhone. Every failure ends in a message the cashier can act on.

export const BADGE_PHOTO_MAX_BYTES = 2 * 1024 * 1024; // the server's limit
export const BADGE_PHOTO_DIMENSION = 1280;
// Below this the face and the name on the badge can't be read.
export const BADGE_PHOTO_MIN_DIMENSION = 300;
// A badge photo never needs more; anything bigger is not a normal photo.
const MAX_SOURCE_BYTES = 40 * 1024 * 1024;

// What the file inputs accept: some phones and WhatsApp Web downloads come
// without a MIME type, so the extensions are listed too.
export const BADGE_PHOTO_ACCEPT = "image/*,.jpg,.jpeg,.png,.webp,.heic,.heif";

const IMAGE_EXTENSION = /\.(jpe?g|png|webp|heic|heif|gif|bmp)$/i;
const HEIC = /\.(heic|heif)$/i;

export class BadgePhotoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BadgePhotoError";
  }
}

const isHeic = (file: { name: string; type: string }) =>
  HEIC.test(file.name) || /image\/hei[cf]/i.test(file.type);

// Checks that need no decoding; null when the file can be tried.
export function badgePhotoFileProblem(file: { name: string; type: string; size: number }) {
  if (file.size === 0) {
    return "El archivo está vacío. Si lo bajaste de WhatsApp, espera a que termine la descarga y vuelve a elegirlo.";
  }
  // WhatsApp downloads sometimes arrive with no type, or a generic one.
  if (!file.type.startsWith("image/") && !IMAGE_EXTENSION.test(file.name)) {
    return "Ese archivo no es una foto. Elige la foto del fotocheck (JPG, PNG o WebP).";
  }
  if (file.size > MAX_SOURCE_BYTES) {
    return "La foto es demasiado pesada. Tómala de nuevo o envíala por WhatsApp como foto (no como documento).";
  }
  return null;
}

export function badgePhotoSizeProblem(width: number, height: number) {
  if (Math.max(width, height) < BADGE_PHOTO_MIN_DIMENSION) {
    return "La foto es muy pequeña y no se lee el fotocheck. Tómala de nuevo más de cerca.";
  }
  return null;
}

// Width/height scaled so the longer side is at most `max`.
export function fitWithin(width: number, height: number, max: number) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

type Decoded = { source: CanvasImageSource; width: number; height: number; close: () => void };

async function decode(file: File): Promise<Decoded> {
  // Applies the EXIF rotation, so a photo taken sideways shows upright.
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  } catch {
    // Some browsers decode more formats (e.g. HEIC on iPhone) through <img>.
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} };
  } finally {
    // The decoded <img> keeps its pixels after the URL is released.
    URL.revokeObjectURL(url);
  }
}

function encode(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

// Re-encodes to WebP (JPEG where the browser can't write WebP), shrinking
// until it fits the server's 2 MB limit.
export async function prepareBadgePhoto(file: File): Promise<Blob> {
  const problem = badgePhotoFileProblem(file);
  if (problem) throw new BadgePhotoError(problem);

  let decoded: Decoded;
  try {
    decoded = await decode(file);
  } catch {
    throw new BadgePhotoError(
      isHeic(file)
        ? "Este celular guarda las fotos en formato HEIC y no se puede abrir aquí. Envíala por WhatsApp como foto y vuelve a descargarla, o tómala con el botón de cámara."
        : "No se pudo abrir la foto (puede estar dañada o incompleta). Vuelve a descargarla de WhatsApp o tómala con el botón de cámara.",
    );
  }

  try {
    const sizeProblem = badgePhotoSizeProblem(decoded.width, decoded.height);
    if (sizeProblem) throw new BadgePhotoError(sizeProblem);

    const attempts = [
      { max: BADGE_PHOTO_DIMENSION, quality: 0.8 },
      { max: BADGE_PHOTO_DIMENSION, quality: 0.65 },
      { max: 960, quality: 0.65 },
      { max: 720, quality: 0.6 },
    ];
    for (const { max, quality } of attempts) {
      const { width, height } = fitWithin(decoded.width, decoded.height, max);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) break;
      // White under transparent PNGs (screenshots), so JPEG doesn't go black.
      context.fillStyle = "#fff";
      context.fillRect(0, 0, width, height);
      context.drawImage(decoded.source, 0, 0, width, height);

      let blob = await encode(canvas, "image/webp", quality);
      // Older Safari silently returns PNG for WebP: use JPEG instead.
      if (!blob || blob.type !== "image/webp") blob = await encode(canvas, "image/jpeg", quality);
      if (blob && blob.size > 0 && blob.size <= BADGE_PHOTO_MAX_BYTES) return blob;
    }
    throw new BadgePhotoError("No se pudo preparar la foto. Tómala de nuevo con el botón de cámara.");
  } finally {
    decoded.close();
  }
}

// File name for the upload, matching the encoded format.
export const badgePhotoFileName = (blob: Blob) =>
  blob.type === "image/jpeg" ? "fotocheck.jpg" : "fotocheck.webp";

export const badgePhotoErrorMessage = (error: unknown) =>
  error instanceof BadgePhotoError
    ? error.message
    : "No se pudo procesar la foto. Inténtalo de nuevo o tómala con el botón de cámara.";
