import { WORKER_BADGE_PREFIX } from "@/domain/entities/worker";
import type { ImageStorage } from "@/domain/repositories/image-storage";
import { storeUploadedImage } from "@/application/use-cases/products/upload-product-image";

// Photos of the airport badge (fotocheck) taken at registration: the till
// shows it to compare with the person. They carry a face and personal data,
// so they are served only to signed-in staff (see /api/images).
export function uploadBadgePhotoUseCase(storage: ImageStorage, bytes: Uint8Array) {
  return storeUploadedImage(storage, bytes, WORKER_BADGE_PREFIX);
}
