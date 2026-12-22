import { NextResponse } from "next/server";
import { uploadBadgePhotoUseCase } from "@/application/use-cases/workers/upload-badge-photo";
import { MAX_PRODUCT_IMAGE_BYTES } from "@/application/use-cases/products/upload-product-image";
import { InvalidImageError } from "@/domain/errors";
import { userWithPermission } from "@/infrastructure/auth/guards";
import { imageStorage } from "@/infrastructure/storage";

// The till photographs the worker's airport badge (fotocheck) when
// registering them; the admin can replace it from Editar. A Route Handler:
// Server Actions cap bodies at 1 MB.
export async function POST(request: Request) {
  if (!(await userWithPermission("sell"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return NextResponse.json({ error: "Solicitud inválida" }, { status: 400 });
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Falta el archivo" }, { status: 400 });
  }
  if (file.size > MAX_PRODUCT_IMAGE_BYTES) {
    return NextResponse.json({ error: "La foto supera los 2 MB" }, { status: 413 });
  }

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await uploadBadgePhotoUseCase(imageStorage, bytes);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof InvalidImageError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Badge photo upload failed", error);
    return NextResponse.json({ error: "No se pudo subir la foto" }, { status: 500 });
  }
}
