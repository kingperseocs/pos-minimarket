"use client";

import { BellIcon, BellOffIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

// Admin notifications, opened from the bell in the header. For now only the
// panel exists: no notifications are generated yet.
export function NotificationsBell() {
  return (
    <Sheet>
      <SheetTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="size-9 rounded-full"
            aria-label="Notificaciones"
            title="Notificaciones"
          />
        }
      >
        <BellIcon className="size-5" aria-hidden />
      </SheetTrigger>
      <SheetContent side="right" className="w-full sm:max-w-sm">
        <SheetHeader className="border-b">
          <SheetTitle className="flex items-center gap-2">
            <BellIcon className="size-4" aria-hidden />
            Notificaciones
          </SheetTitle>
          <SheetDescription>Avisos importantes del sistema.</SheetDescription>
        </SheetHeader>
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <BellOffIcon className="size-6" aria-hidden />
          </span>
          <div className="space-y-1">
            <p className="font-medium">No tienes notificaciones</p>
            <p className="text-sm text-muted-foreground">
              Aquí verás los avisos importantes del sistema.
            </p>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
