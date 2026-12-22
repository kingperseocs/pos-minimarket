"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { resolveTransferShortage } from "@/actions/inventory";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { TransferShortageResolution } from "@/domain/entities/receiving";
import { safeAction } from "@/lib/safe-action";

const OPTIONS: { value: TransferShortageResolution; label: string; help: string }[] = [
  {
    value: "written_off",
    label: "🗑️ Se perdió o se dañó (merma)",
    help: "No se recupera. Ya salió de Almacén-Home al despacharse, así que el stock no cambia.",
  },
  {
    value: "found_store",
    label: "🔎 Apareció en Corpac-Hco",
    help: "Las unidades entran ahora a Corpac-Hco y se pueden vender en caja.",
  },
  {
    value: "returned_warehouse",
    label: "↩️ Regresó a Almacén-Home",
    help: "Las unidades vuelven a entrar a Almacén-Home.",
  },
];

// The admin decides what happened with units of a transfer that didn't
// arrive. Each decision goes to the activity log and to Telegram.
export function ResolveTransferShortageDialog({
  itemId,
  transferId,
  productName,
  missing,
}: {
  itemId: number;
  transferId: number;
  productName: string;
  missing: number;
}) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<TransferShortageResolution>("written_off");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const chosen = OPTIONS.find((o) => o.value === status);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await safeAction(() => resolveTransferShortage({ itemId, status, note }));
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success("Faltante resuelto", { description: "Quedó en el registro de actividad y en Telegram." });
      setOpen(false);
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError(null);
      }}
    >
      <DialogTrigger render={<Button size="xs" variant="outline">Resolver</Button>} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Faltaron {missing} · {productName}
          </DialogTitle>
          <DialogDescription>Traslado #{transferId}. ¿Qué pasó con estas unidades?</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <ToggleGroup
            aria-label="Qué pasó"
            value={[status]}
            onValueChange={(next) => {
              const [choice] = next as TransferShortageResolution[];
              if (choice) setStatus(choice);
            }}
            variant="outline"
            spacing={1}
            className="flex w-full flex-col items-stretch"
          >
            {OPTIONS.map((option) => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className="justify-start aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
              >
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {chosen && <p className="text-sm text-muted-foreground">{chosen.help}</p>}

          <div className="flex flex-col gap-2">
            <Label htmlFor={`shortage-note-${itemId}`}>Nota</Label>
            <Input
              id={`shortage-note-${itemId}`}
              placeholder="Opcional. Ej. Se rompió una botella al bajar"
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Guardando..." : "Confirmar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
