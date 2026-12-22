"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import {
  isTrustedCameraRead,
  nextCameraRead,
  normalizeScannedCode,
  type CameraReadState,
} from "@/domain/services/barcode-scan";

// The browser's own barcode reader (Shape Detection API). Chrome on Android
// ships it; desktop Windows and iOS Safari don't, and there the camera
// button simply doesn't show. Not in TypeScript's DOM lib yet.
type DetectedBarcode = { rawValue: string; format: string };
type BarcodeDetectorInstance = {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
};
type BarcodeDetectorClass = {
  new (options?: { formats: string[] }): BarcodeDetectorInstance;
  getSupportedFormats(): Promise<string[]>;
};

function detectorClass(): BarcodeDetectorClass | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { BarcodeDetector?: BarcodeDetectorClass }).BarcodeDetector ?? null;
}

// Retail codes: units (EAN-13/8, UPC-A), boxes (ITF-14) and the store's own
// labels (Code 128).
const WANTED_FORMATS = ["ean_13", "ean_8", "upc_a", "itf", "code_128"];
// ~8 reads a second: fast enough to feel instant, light on the battery.
const DETECT_EVERY_MS = 120;

export type CameraSupport = "checking" | "supported" | "unsupported";

// Whether this device can scan with its camera: Android Chrome over HTTPS
// (or localhost), with a camera and the reader for retail codes.
export function useCameraSupport(): CameraSupport {
  const [support, setSupport] = useState<CameraSupport>("checking");
  useEffect(() => {
    let cancelled = false;
    async function check(): Promise<CameraSupport> {
      const Detector = detectorClass();
      if (!Detector || !window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        return "unsupported";
      }
      try {
        const formats = await Detector.getSupportedFormats();
        return formats.includes("ean_13") ? "supported" : "unsupported";
      } catch {
        return "unsupported";
      }
    }
    void check().then((result) => {
      if (!cancelled) setSupport(result);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return support;
}

export type CameraStatus = "starting" | "running" | "denied" | "no-camera" | "error";

// Android Chrome reports the flashlight among the track's capabilities.
type TorchTrack = MediaStreamTrack;
const hasTorch = (track: MediaStreamTrack) =>
  Boolean((track.getCapabilities?.() as { torch?: boolean } | undefined)?.torch);

// Opens the back camera into `videoRef` while `active`, and hands over each
// new code (a pack held in front counts once). The camera is released when
// inactive or when the app goes to the background.
export function useCameraScanner({
  active,
  videoRef,
  onCode,
}: {
  active: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  onCode: (code: string) => void;
}) {
  const [status, setStatus] = useState<CameraStatus>("starting");
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const trackRef = useRef<TorchTrack | null>(null);
  const handler = useRef(onCode);
  useEffect(() => {
    handler.current = onCode;
  });

  useEffect(() => {
    if (!active) return;
    const Detector = detectorClass();
    if (!Detector) return;

    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let last: CameraReadState = null;
    // Bumped on each release: a read still in flight from an older stream
    // (app sent to the background and back) must not keep its loop alive.
    let generation = 0;

    function release() {
      generation += 1;
      if (timer) clearTimeout(timer);
      timer = null;
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
      trackRef.current = null;
      setTorchOn(false);
      const video = videoRef.current;
      if (video) video.srcObject = null;
    }

    async function start() {
      setStatus("starting");
      try {
        const formats = (await Detector!.getSupportedFormats()).filter((f) =>
          WANTED_FORMATS.includes(f),
        );
        const detector = new Detector!({ formats });
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
        if (stopped) {
          release();
          return;
        }
        const track = stream.getVideoTracks()[0] as TorchTrack;
        trackRef.current = track;
        // Close-up packs need continuous focus; ignored where unsupported.
        await track
          .applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] })
          .catch(() => {});
        setTorchAvailable(hasTorch(track));

        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play().catch(() => {});
        setStatus("running");

        const mine = generation;
        const alive = () => !stopped && generation === mine;
        const tick = async () => {
          if (!alive()) return;
          if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            try {
              const found = await detector.detect(video);
              const now = performance.now();
              for (const barcode of found) {
                const code = normalizeScannedCode(barcode.rawValue);
                if (!isTrustedCameraRead(code, barcode.format)) continue;
                const read = nextCameraRead(last, code, now);
                last = read.state;
                if (read.accept && alive()) handler.current(code);
                break;
              }
            } catch {
              // A frame the reader couldn't process: try the next one.
            }
          }
          if (alive()) timer = setTimeout(() => void tick(), DETECT_EVERY_MS);
        };
        void tick();
      } catch (error) {
        release();
        if (stopped) return;
        const name = error instanceof DOMException ? error.name : "";
        setStatus(
          name === "NotAllowedError" || name === "SecurityError"
            ? "denied"
            : name === "NotFoundError" || name === "OverconstrainedError"
              ? "no-camera"
              : "error",
        );
      }
    }

    // Background tab or locked phone: give the camera back, resume on return.
    function onVisibility() {
      if (document.visibilityState === "hidden") {
        release();
      } else if (!stream) {
        void start();
      }
    }

    void start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisibility);
      release();
    };
  }, [active, videoRef]);

  async function toggleTorch() {
    const track = trackRef.current;
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      setTorchAvailable(false);
    }
  }

  return { status, torchAvailable, torchOn, toggleTorch };
}
