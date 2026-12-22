"use client";

import { UserPenIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { updateWorker } from "@/actions/workers";
import { BirthDateInput } from "@/components/birth-date-input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, type DialogHandle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  BadgePhotoError,
  badgePhotoErrorMessage,
  badgePhotoFileName,
  prepareBadgePhoto,
} from "@/lib/badge-photo";
import { BadgePhotoPicker } from "@/components/badge-photo-picker";
import { cn } from "@/lib/utils";
import { FORM_DIALOG_CONTENT, FormDialogBody, FormDialogFooter, FormDialogHeader } from "../form-dialog";
import { safeAction } from "@/lib/safe-action";

export interface EditableWorker {
  id: number;
  dni: string;
  fullName: string;
  company: string;
  birthDate: string | null;
  badgePhotoUrl: string | null;
}

// A newly uploaded badge photo, saved with the rest of the form.
type NewPhoto = { key: string; url: string };

// Corrects a worker's DNI, name, company, birth date and badge photo (row's ⋮ → Editar).
// A changed name or DNI is marked "Nombre escrito a mano" on save.
export function WorkerEditForm({ worker, handle }: { worker: EditableWorker; handle: DialogHandle }) {
  const [open, setOpen] = useState(false);
  // Remounts the fields each time it opens, so they start from the saved data.
  const [round, setRound] = useState(0);
  const [isPending, startTransition] = useTransition();
  const [dni, setDni] = useState(worker.dni);
  const [fullName, setFullName] = useState(worker.fullName);
  const [company, setCompany] = useState(worker.company);
  const [birthDate, setBirthDate] = useState<string | null>(worker.birthDate);
  const [photo, setPhoto] = useState<NewPhoto | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);

  async function handlePhoto(file: File) {
    setPhotoBusy(true);
    try {
      const blob = await prepareBadgePhoto(file);
      const body = new FormData();
      body.append("file", blob, badgePhotoFileName(blob));
      let response: Response;
      try {
        response = await fetch("/api/uploads/worker-badge", { method: "POST", body });
      } catch {
        throw new BadgePhotoError("Sin conexión: no se pudo subir la foto. Revisa el internet e inténtalo de nuevo.");
      }
      const json = await response.json().catch(() => null);
      if (!response.ok) {
        throw new BadgePhotoError(json?.error ?? "No se pudo subir la foto. Inténtalo de nuevo.");
      }
      setPhoto({ key: json.key, url: json.url });
    } catch (e) {
      toast.error(badgePhotoErrorMessage(e));
    } finally {
      setPhotoBusy(false);
    }
  }

  function handleOpenChange(next: boolean) {
    if (next) {
      setDni(worker.dni);
      setFullName(worker.fullName);
      setCompany(worker.company);
      setBirthDate(worker.birthDate);
      setPhoto(null);
      setRound((r) => r + 1);
    }
    setOpen(next);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!birthDate) {
      toast.error("Escribe la fecha de nacimiento completa (DD/MM/AAAA).");
      return;
    }
    startTransition(async () => {
      const result = await safeAction(() => updateWorker({
        workerId: worker.id,
        dni,
        fullName,
        company,
        birthDate,
        badgePhotoKey: photo?.key,
      }));
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Trabajador actualizado");
      setOpen(false);
    });
  }

  const ids = (field: string) => `worker-${worker.id}-${field}`;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange} handle={handle} disablePointerDismissal>
      <DialogContent className={cn(FORM_DIALOG_CONTENT, "sm:max-w-md")}>
        <FormDialogHeader icon={UserPenIcon} title="Editar trabajador" />
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <FormDialogBody>
            <div className="flex flex-col gap-2">
              <Label htmlFor={ids("dni")} required>DNI</Label>
              <Input
                id={ids("dni")}
                inputMode="numeric"
                autoComplete="off"
                maxLength={8}
                pattern="\d{8}"
                className="tabular-nums"
                value={dni}
                onChange={(e) => setDni(e.target.value.replace(/\D/g, "").slice(0, 8))}
                required
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={ids("name")} required>Nombre completo</Label>
              <Input
                id={ids("name")}
                className="uppercase"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                minLength={3}
                required
              />
              <p className="text-xs text-muted-foreground">
                Si cambias el nombre o el DNI quedará como &quot;escrito a mano&quot; y podrás volver a
                consultarlo con RENIEC.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={ids("company")} required>Empresa</Label>
              <Input
                id={ids("company")}
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                minLength={2}
                required
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={ids("birth")} required>Fecha de nacimiento</Label>
              <BirthDateInput
                key={round}
                id={ids("birth")}
                defaultValue={worker.birthDate}
                onChange={setBirthDate}
                className="tabular-nums tracking-wider"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor={ids("photo")}>Foto del fotocheck</Label>
              {photo?.url || worker.badgePhotoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- served by our own image route
                <img
                  src={photo?.url ?? worker.badgePhotoUrl ?? undefined}
                  alt="Foto del fotocheck"
                  className="h-28 w-24 rounded-md border object-cover"
                />
              ) : (
                <span className="flex h-28 w-24 items-center justify-center rounded-md border border-dashed px-1 text-center text-[11px] text-muted-foreground">
                  Sin foto
                </span>
              )}
              <BadgePhotoPicker
                id={ids("photo")}
                busy={photoBusy}
                disabled={isPending}
                hasPhoto={Boolean(photo || worker.badgePhotoUrl)}
                onFile={(file) => void handlePhoto(file)}
              />
              <p className="text-xs text-muted-foreground">
                La caja la muestra al aplicar el descuento, para comparar con la persona.
              </p>
            </div>
          </FormDialogBody>
          <FormDialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />} disabled={isPending}>
              Cancelar
            </DialogClose>
            <Button type="submit" disabled={isPending || photoBusy}>
              {isPending ? "Guardando..." : "Guardar"}
            </Button>
          </FormDialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
