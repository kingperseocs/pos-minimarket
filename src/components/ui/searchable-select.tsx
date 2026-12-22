"use client";

import { Combobox } from "@base-ui/react/combobox";
import { CheckIcon, ChevronsUpDownIcon, SearchIcon, XIcon } from "lucide-react";
import { useMemo } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { matchesQuery } from "@/lib/table-filters";
import { cn } from "@/lib/utils";

export type SearchableSelectOption = {
  value: string;
  label: string;
  // Second line / context ("12 en Almacén"); also searched.
  hint?: string;
  // A subcategory under its main category.
  indent?: boolean;
  icon?: React.ReactNode;
};

// With a few options (a status) a plain select is quicker; past this many
// (categories, suppliers, products) the list gets a search box.
export const SEARCHABLE_SELECT_THRESHOLD = 8;

// Same box as the inputs and the plain select, so a form reads as one.
const TRIGGER =
  "relative flex h-8 w-full min-w-0 items-center justify-between gap-1.5 rounded-lg border border-input bg-transparent py-2 pr-2 pl-2.5 text-left text-sm transition-colors outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-placeholder:text-muted-foreground dark:bg-input/30 dark:hover:bg-input/50";

// Picks one value from a list. Typing in its search box filters by word,
// ignoring accents and case ("galleta salada" finds "Galletas Saladas").
export function SearchableSelect({
  id,
  options,
  value,
  onValueChange,
  placeholder = "Seleccionar",
  searchPlaceholder = "Buscar…",
  emptyText = "Sin resultados",
  label,
  disabled = false,
  className,
  triggerClassName,
  searchThreshold = SEARCHABLE_SELECT_THRESHOLD,
  multiline = false,
  clearable = false,
  clearLabel = "Quitar selección",
  onClear,
  fallbackLabel,
}: {
  id?: string;
  options: SearchableSelectOption[];
  value: string | null;
  onValueChange: (value: string | null) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  // Accessible name when there is no <Label htmlFor>.
  label?: string;
  disabled?: boolean;
  // Width of the whole field ("w-full sm:w-56").
  className?: string;
  // The box itself ("h-10").
  triggerClassName?: string;
  searchThreshold?: number;
  // Shows the whole chosen label on several lines instead of cutting it.
  multiline?: boolean;
  // An X on the left to go back to "nothing chosen".
  clearable?: boolean;
  clearLabel?: string;
  // What clearing does; by default the value becomes null.
  onClear?: () => void;
  // Shown when the value is not among the options (e.g. an inactive item);
  // without it the field would look empty.
  fallbackLabel?: string;
}) {
  const selected = useMemo(
    () => options.find((option) => option.value === value) ?? null,
    [options, value],
  );
  const fallback = !selected && value ? fallbackLabel : undefined;
  const showClear = clearable && !disabled && Boolean(value);
  const textClass = multiline ? "whitespace-normal break-words" : "truncate";
  const triggerClass = cn(
    TRIGGER,
    multiline && "h-auto min-h-8",
    showClear && "pl-8",
    triggerClassName,
  );
  const wrapperClass = cn("relative w-full min-w-0", className);

  const clear = () => (onClear ? onClear() : onValueChange(null));
  const chosen = (option: SearchableSelectOption | null) =>
    option ? (
      <span className="flex min-w-0 items-center gap-2">
        {option.icon}
        <span className={textClass}>{option.label}</span>
      </span>
    ) : fallback ? (
      <span className={textClass}>{fallback}</span>
    ) : (
      <span className="truncate text-muted-foreground">{placeholder}</span>
    );

  if (options.length <= searchThreshold) {
    return (
      <div className={wrapperClass}>
        <Select
          value={value}
          items={options.map((o) => ({ value: o.value, label: o.label }))}
          onValueChange={(next) => onValueChange((next as string | null) ?? null)}
          disabled={disabled}
        >
          <SelectTrigger id={id} aria-label={label} className={cn("w-full min-w-0", triggerClass)}>
            <SelectValue>{() => chosen(selected)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem
                key={option.value}
                value={option.value}
                className={cn(option.indent && "pl-6")}
              >
                {option.icon}
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {showClear && <ClearButton label={clearLabel} onClick={clear} />}
      </div>
    );
  }

  return (
    <div className={wrapperClass}>
      <Combobox.Root
        items={options}
        value={selected}
        onValueChange={(next) => onValueChange(next?.value ?? null)}
        itemToStringLabel={(option) => option.label}
        isItemEqualToValue={(a, b) => a.value === b.value}
        filter={(option, query) => matchesQuery(query, option.label, option.hint)}
        disabled={disabled}
      >
        <Combobox.Trigger id={id} aria-label={label} className={triggerClass}>
          {chosen(selected)}
          <ChevronsUpDownIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Combobox.Trigger>

        <Combobox.Portal>
          <Combobox.Positioner className="isolate z-50 outline-none" sideOffset={4} align="start">
            <Combobox.Popup className="flex max-h-[min(22rem,var(--available-height))] w-(--anchor-width) min-w-56 max-w-(--available-width) origin-(--transform-origin) flex-col overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 data-ending-style:opacity-0 data-starting-style:opacity-0">
              <div className="relative border-b">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Combobox.Input
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="h-9 w-full bg-transparent pr-2 pl-8 text-base outline-none placeholder:text-muted-foreground md:text-sm"
                />
              </div>
              <Combobox.Empty className="px-2 py-4 text-center text-sm text-muted-foreground empty:hidden">
                {emptyText}
              </Combobox.Empty>
              <Combobox.List className="overflow-y-auto overscroll-contain p-1 empty:hidden">
                {(option: SearchableSelectOption) => (
                  <Combobox.Item
                    key={option.value}
                    value={option}
                    className={cn(
                      "relative flex w-full cursor-default items-center gap-2 rounded-md py-1.5 pr-8 pl-2 text-sm outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground",
                      option.indent && "pl-6",
                    )}
                  >
                    {option.icon}
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">{option.label}</span>
                      {option.hint && (
                        <span className="truncate text-xs text-muted-foreground">{option.hint}</span>
                      )}
                    </span>
                    <Combobox.ItemIndicator className="absolute top-1/2 right-2 flex size-4 -translate-y-1/2 items-center justify-center text-primary">
                      <CheckIcon className="size-4" />
                    </Combobox.ItemIndicator>
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
      {showClear && <ClearButton label={clearLabel} onClick={clear} />}
    </div>
  );
}

// The X on the left: clears without opening the list.
function ClearButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClick();
      }}
      className="absolute top-1/2 left-2 z-10 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <XIcon className="size-3.5" />
    </button>
  );
}
