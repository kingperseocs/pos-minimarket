"use client";

import { CameraIcon, ImageIcon, Loader2Icon } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { BADGE_PHOTO_ACCEPT } from "@/lib/badge-photo";

// Two ways to bring the badge photo: the camera, or a picture already on the
// device (e.g. downloaded from WhatsApp). `capture` would force the camera
// on phones and hide the gallery, so each button has its own input.
export function BadgePhotoPicker({
  id,
  busy,
  disabled,
  hasPhoto,
  onFile,
}: {
  id: string;
  busy: boolean;
  disabled?: boolean;
  hasPhoto: boolean;
  onFile: (file: File) => void;
}) {
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Cleared so choosing the same file again still fires onChange.
    event.target.value = "";
    if (file) onFile(file);
  }

  const off = busy || disabled;

  return (
    <div className="flex flex-wrap gap-2">
      <input
        ref={cameraInput}
        type="file"
        accept={BADGE_PHOTO_ACCEPT}
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        onChange={handleChange}
      />
      <input
        ref={galleryInput}
        id={id}
        type="file"
        accept={BADGE_PHOTO_ACCEPT}
        className="sr-only"
        onChange={handleChange}
      />
      <Button
        type="button"
        variant="outline"
        className="h-11"
        disabled={off}
        onClick={() => cameraInput.current?.click()}
      >
        {busy ? (
          <Loader2Icon className="animate-spin" data-icon="inline-start" />
        ) : (
          <CameraIcon data-icon="inline-start" />
        )}
        {busy ? "Procesando foto…" : hasPhoto ? "Tomar otra" : "Tomar foto"}
      </Button>
      <Button
        type="button"
        variant="outline"
        className="h-11"
        disabled={off}
        onClick={() => galleryInput.current?.click()}
      >
        <ImageIcon data-icon="inline-start" />
        {hasPhoto ? "Elegir otra" : "Subir de la galería"}
      </Button>
    </div>
  );
}
