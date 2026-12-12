"use client";

import { SquarePenIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PointLocation } from "@/domain/entities/location";
import { LocationForm } from "./location-form";

export function LocationEditButton({ location }: { location: PointLocation }) {
  return (
    <LocationForm
      location={location}
      trigger={
        <Button>
          <SquarePenIcon data-icon="inline-start" />
          Editar
        </Button>
      }
    />
  );
}
