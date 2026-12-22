"use client";

import { cn } from "@/lib/utils";
import { CategoryGlyph } from "./category-glyph";

export type SidebarCategory = {
  // Category id.
  value: number;
  label: string;
  icon: string | null;
  // Main category of a subcategory (null: main). The sidebar lists main
  // categories; subcategories filter inside them.
  parentId: number | null;
};

export function CategorySidebar({
  categories,
  selected,
  onSelect,
  stockedIds,
}: {
  categories: SidebarCategory[];
  selected: number | null;
  onSelect: (category: number) => void;
  // Categories with something on the shop floor; the rest are dimmed.
  stockedIds?: ReadonlySet<number>;
}) {
  return (
    // Tablets and up (phones: CategoryChips). Full height of the till, scrolling inside with a thin bar in the
    // rail's own colours (no white bar on the navy / red).
    <aside className="hidden h-full min-h-0 w-24 shrink-0 flex-col gap-2 overflow-y-auto border-r border-sidebar-border bg-sidebar p-2 pb-0 [scrollbar-color:var(--sidebar-accent)_transparent] [scrollbar-width:thin] sm:w-36 sm:p-3 sm:pb-0 md:flex">
      {categories.map((category) => {
        const isSelected = category.value === selected;
        const isEmpty = stockedIds ? !stockedIds.has(category.value) : false;
        return (
          <button
            key={category.value}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(category.value)}
            className={cn(
              "flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-lg px-2 py-3 text-center text-xs font-heading font-semibold transition-colors sm:min-h-20 sm:py-4 sm:text-sm",
              // Theme colours of the sidebar (navy or fire-engine red): white
              // text on the dark rail, the chosen one a white tile.
              isSelected
                ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-md"
                : "text-sidebar-foreground/90 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              isEmpty && !isSelected && "text-sidebar-foreground/55",
            )}
            title={isEmpty ? "Sin productos en Corpac-Hco" : undefined}
          >
            <CategoryGlyph icon={category.icon} className="size-5 sm:size-6" />
            {category.label}
          </button>
        );
      })}
      {/* A soft end over the footer (no hard cut), and room so the last
          tile is read whole when scrolled to the bottom. */}
      <div
        aria-hidden
        className="pointer-events-none sticky bottom-0 -mx-2 mt-auto h-10 shrink-0 bg-gradient-to-t from-sidebar via-sidebar/80 to-transparent sm:-mx-3"
      />
    </aside>
  );
}
