"use client";

import { MinusIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

// With the ring reader paired, the phone hides its on-screen keyboard:
// quantities must be adjustable with big buttons alone. The field still
// takes typing when a keyboard is available.
export function QuantityStepper({
  id,
  value,
  onChange,
  min = 0,
  max,
  required,
  invalid,
  className,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  min?: number;
  // The most it can be (what there is); typing more is brought down to it.
  max?: number;
  required?: boolean;
  invalid?: boolean;
  className?: string;
}) {
  const current = Number(value) || 0;
  return (
    <div className={cn("flex items-center gap-1", className)}>
      <Button
        type="button"
        variant="outline"
        size="icon-lg"
        className="size-11 shrink-0"
        aria-label="Uno menos"
        disabled={current <= min}
        onClick={() => onChange(String(Math.max(min, current - 1)))}
      >
        <MinusIcon />
      </Button>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(e) => {
          const typed = e.target.value;
          onChange(max !== undefined && Number(typed) > max ? String(max) : typed);
        }}
        aria-invalid={invalid}
        required={required}
        // No browser spin arrows: they ate the room of the number itself.
        className="h-11 min-w-12 flex-1 [appearance:textfield] px-1 text-center text-lg tabular-nums [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <Button
        type="button"
        variant="outline"
        size="icon-lg"
        className="size-11 shrink-0"
        aria-label="Uno más"
        disabled={max !== undefined && current >= max}
        onClick={() => onChange(String(max !== undefined ? Math.min(max, current + 1) : current + 1))}
      >
        <PlusIcon />
      </Button>
    </div>
  );
}
