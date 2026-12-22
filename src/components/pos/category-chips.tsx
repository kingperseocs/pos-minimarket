"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { CategoryGlyph } from "./category-glyph";
import type { SidebarCategory } from "./category-sidebar";

// The categories on a phone: one row to swipe under the search, so the
// products get the whole width. Null is "Todas".
export function CategoryChips({
  categories,
  selected,
  onSelect,
  counts,
  total,
}: {
  categories: SidebarCategory[];
  selected: number | null;
  onSelect: (category: number | null) => void;
  // Products per main category.
  counts: ReadonlyMap<number, number>;
  total: number;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  // The chosen chip stays in sight (only the row moves, never the page).
  useEffect(() => {
    const row = rowRef.current;
    const chip = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !chip) return;
    row.scrollTo({ left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior: "smooth" });
  }, [selected]);

  return (
    <div
      ref={rowRef}
      role="group"
      aria-label="Categorías"
      className="relative flex shrink-0 gap-2 overflow-x-auto border-b px-3 py-2 [scrollbar-width:none] md:hidden [&::-webkit-scrollbar]:hidden"
    >
      {[{ value: null, label: "Todas", icon: null }, ...categories].map(({ value, label, icon }) => {
        const count = value === null ? total : (counts.get(value) ?? 0);
        return (
          <button
            key={value ?? "all"}
            type="button"
            aria-pressed={selected === value}
            onClick={() => onSelect(value)}
            className={cn(
              "flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold whitespace-nowrap transition-colors",
              selected === value
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-card text-foreground active:bg-muted",
              count === 0 && selected !== value && "text-muted-foreground",
            )}
          >
            {value !== null && <CategoryGlyph icon={icon} className="size-4" />}
            {label}
            <span className="text-xs font-medium tabular-nums opacity-70">({count})</span>
          </button>
        );
      })}
    </div>
  );
}
