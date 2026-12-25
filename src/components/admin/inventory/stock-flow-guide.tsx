"use client";

import type { Route } from "next";
import { InfoIcon } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const STEPS: { title: string; body: string; href?: Route; link?: string }[] = [
  {
    title: "1. Proveedor",
    body: "Regístralo una vez (ej.: Backus, Gloria) con su RUC, vendedor, días de pedido y reparto, y las categorías que te trae.",
    href: "/admin/suppliers",
    link: "Proveedores",
  },
  {
    title: "2. Categorías",
    body: "Ej.: Cervezas, Agua, Lácteos. Indica si sus productos vencen y su stock mínimo por defecto.",
    href: "/admin/categories",
    link: "Categorías",
  },
  {
    title: "3. Productos y presentaciones",
    body: "El producto es la unidad (su código, precio de compra y venta). Luego en ⋮ → Presentaciones agrega el paquete o caja: \"Paquete x15\", su código y el código del proveedor.",
    href: "/admin/products",
    link: "Productos",
  },
  {
    title: "4. Pedido",
    body: "Pide en la app del proveedor (BEES) o a su vendedor. El sistema aún no guarda pedidos.",
  },
  {
    title: "5. Recepción en Almacén-Home",
    body: "Cuando llega, Almacén-Home registra proveedor, foto de la factura, paquetes y vencimiento. Luego tú registras la factura con los precios; las diferencias quedan para revisar.",
    href: "/admin/inventory/ingresos",
    link: "Ingresos",
  },
  {
    title: "6. CheckList",
    body: "Almacén-Home cuenta a diario lo que el sistema le sugiere; tú apruebas las diferencias.",
    href: "/admin/inventory/conteos",
    link: "CheckList",
  },
  {
    title: "7. Traslado a Corpac-Hco",
    body: "Pasa los paquetes de Almacén-Home a Corpac-Hco; la caja cuenta lo que llegó y lo confirma; recién ahí se vende. Si falta algo, queda registrado para que lo resuelvas. Los colores te avisan cuándo trasladar y cuándo pedir.",
    href: "/admin/inventory/traslados/nuevo",
    link: "Trasladar",
  },
];

// "From the order to the Tienda": the purchasing path, step by step, behind
// an (i) in the page header.
export function StockFlowGuide() {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            size="icon"
            className="size-10 rounded-full"
            aria-label="Cómo funciona: del pedido a Corpac-Hco"
          />
        }
      >
        <InfoIcon className="size-5" aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-[80vh] w-96 max-w-[calc(100vw-2rem)] gap-3 overflow-y-auto p-4">
        <p className="text-sm font-semibold">Del pedido a Corpac-Hco</p>
        <ol className="flex flex-col gap-3">
          {STEPS.map((step) => (
            <li key={step.title} className="text-sm">
              <p className="font-medium">{step.title}</p>
              <p className="text-muted-foreground">{step.body}</p>
              {step.href && (
                <Link href={step.href} className="text-xs font-medium text-primary hover:underline">
                  Ir a {step.link} →
                </Link>
              )}
            </li>
          ))}
        </ol>
      </PopoverContent>
    </Popover>
  );
}
