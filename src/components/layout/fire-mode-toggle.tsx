"use client";

import { FlameIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { applyTheme, FIRE_THEME } from "@/lib/theme";
import { cn } from "@/lib/utils";

// Follows data-theme on <html> (set by the server from the cookie, or by a
// click here), so every toggle on the page shows the same state.
function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}
const isFireOn = () => document.documentElement.dataset.theme === FIRE_THEME;

// "Modo bombero": the flame is an outline on the navy theme and lights up
// (filled, with a flicker) when the red theme is on. Remembered per device.
export function FireModeToggle({ className }: { className?: string }) {
  const fire = useSyncExternalStore(subscribe, isFireOn, () => false);
  const label = fire ? "Volver al tema azul" : "Modo bombero";

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-pressed={fire}
      aria-label={label}
      title={label}
      onClick={() => applyTheme(!fire)}
      className={cn(
        "size-8 rounded-full text-muted-foreground hover:text-orange-600",
        "bombero:bg-orange-50 bombero:text-orange-600 bombero:hover:bg-orange-100",
        className,
      )}
    >
      <FlameIcon
        // Remounts on change so the ignite animation plays each time.
        key={fire ? "on" : "off"}
        aria-hidden
        className={cn("size-5", fire && "fire-ignite fill-orange-400 text-red-600")}
      />
    </Button>
  );
}
