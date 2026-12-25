import { createHash } from "node:crypto";
import { getStockCatalogUseCase } from "@/application/use-cases/mobile/get-stock-catalog";
import {
  categoryRepository,
  inventoryRepository,
  presentationRepository,
  productRepository,
  supplierRepository,
} from "@/infrastructure/repositories";
import { mobileJson, withMobileUser } from "../http";

// The copy of the catalog the phone keeps. The phone asks often and little
// changes: it sends the version it has and, if it is still the current one,
// gets an empty 304 instead of the whole catalog.
export function GET(request: Request) {
  return withMobileUser(request, async () => {
    const catalog = await getStockCatalogUseCase({
      inventory: inventoryRepository,
      products: productRepository,
      presentations: presentationRepository,
      categories: categoryRepository,
      suppliers: supplierRepository,
    });
    const version = createHash("sha256").update(JSON.stringify(catalog)).digest("base64url");
    if (request.headers.get("x-catalog-version") === version) {
      return new Response(null, { status: 304, headers: { "Cache-Control": "no-store" } });
    }
    return mobileJson({ version, ...catalog });
  });
}
