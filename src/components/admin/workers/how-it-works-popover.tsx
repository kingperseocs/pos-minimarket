"use client";

import { InfoIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const STEPS = [
  {
    title: "1. El cajero registra",
    body: "Con el DNI, la empresa y la fecha de nacimiento del trabajador (de su DNI).",
  },
  {
    title: "2. Se activa al instante",
    body: "Desde su primera compra ya tiene descuento. Si ves mal uso, suspéndelo con ⋮ → Suspender.",
  },
  {
    title: "3. Descuento en caja",
    body: "El cajero escribe su DNI, revisa el fotocheck y el descuento sale en la cesta. En su cumpleaños, un regalo.",
  },
];

// How the airport-worker discount works, behind an (i) next to the title.
export function HowItWorksPopover() {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            size="icon"
            className="size-10 rounded-full"
            aria-label="Cómo funciona"
          />
        }
      >
        <InfoIcon className="size-5" aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 max-w-[calc(100vw-2rem)] gap-3 p-4">
        <p className="text-sm font-semibold">Cómo funciona</p>
        <ol className="flex flex-col gap-3">
          {STEPS.map((step) => (
            <li key={step.title} className="text-sm">
              <p className="font-medium">{step.title}</p>
              <p className="text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      </PopoverContent>
    </Popover>
  );
}
