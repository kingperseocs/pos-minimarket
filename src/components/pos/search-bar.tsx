"use client";

import { SearchIcon } from "lucide-react";
import { Input } from "@/components/ui/input";

export function SearchBar({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative min-w-0 flex-1 md:min-w-56 md:max-w-xl">
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Buscar producto o código…"
        aria-label="Buscar producto o código"
        className="h-11 rounded-full pl-9 md:h-10 md:rounded-lg"
      />
    </div>
  );
}
