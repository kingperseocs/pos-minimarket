"use client";

import { CheckCircle2Icon, ClockIcon, ExternalLinkIcon, Loader2Icon, PrinterIcon, TriangleAlertIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { reviewText } from "@/components/e-invoicing/review-text";
import { FULL_TYPE_LABELS } from "@/components/e-invoicing/document-modal";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import {
  SALE_DOCUMENT_TYPE_LABELS,
  type ReviewReason,
  type SaleDocumentStatus,
  type SaleDocumentType,
} from "@/domain/entities/sale-document";
import { formatSoles } from "@/lib/money";

export interface ChargedSale {
  uuid: string;
  docType: SaleDocumentType;
  total: number;
  // Payment method, worker points… one line under the total.
  extra?: string;
}

interface DocumentState {
  id: number;
  docType: SaleDocumentType;
  status: SaleDocumentStatus;
  number: string | null;
  motorStatus: string | null;
  reviewReasons: ReviewReason[];
}

type Phase =
  | { kind: "waiting" }
  | { kind: "issued"; doc: DocumentState; url: string | null; error: string | null }
  | { kind: "review"; reasons: ReviewReason[] }
  | { kind: "late" };

const POLL_MS = 1500;
const WAIT_MS = 20_000;

// After "Confirmar venta": the boleta / factura / proforma appears on screen
// as soon as it is issued and the print dialog opens by itself (the 80 mm
// thermal printer). The cashier can print again, open it in a tab, or close
// it and keep selling; it is always reprintable from Comprobantes.
export function SaleDocumentDialog({ sale, onClose }: { sale: ChargedSale | null; onClose: () => void }) {
  return (
    <Dialog open={sale !== null} onOpenChange={(open) => !open && onClose()}>
      {sale && (
        <DialogContent className="sm:max-w-md">
          {/* Remounted per sale: each one starts waiting from scratch. */}
          <SaleDocumentBody key={sale.uuid} sale={sale} onClose={onClose} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function SaleDocumentBody({ sale, onClose }: { sale: ChargedSale; onClose: () => void }) {
  const [phase, setPhase] = useState<Phase>({ kind: "waiting" });
  const frameRef = useRef<HTMLIFrameElement>(null);
  const autoPrinted = useRef(false);
  const label = SALE_DOCUMENT_TYPE_LABELS[sale.docType].toLowerCase();

  // Follows the document until it is issued (or goes to review, or takes too
  // long), then fetches its ticket for the preview.
  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    const started = Date.now();

    async function loadFile(doc: DocumentState) {
      try {
        const response = await fetch(`/api/e-invoicing/documents/${doc.id}/pdf?formato=ticket`, { cache: "no-store" });
        if (!response.ok) throw new Error("No se pudo obtener el comprobante.");
        objectUrl = URL.createObjectURL(await response.blob());
        if (!cancelled) setPhase({ kind: "issued", doc, url: objectUrl, error: null });
      } catch (error) {
        if (!cancelled) {
          setPhase({
            kind: "issued",
            doc,
            url: null,
            error: error instanceof Error ? error.message : "No se pudo obtener el comprobante.",
          });
        }
      }
    }

    async function poll() {
      while (!cancelled) {
        try {
          const response = await fetch(`/api/e-invoicing/sales/${sale.uuid}`, { cache: "no-store" });
          if (response.ok) {
            const doc = (await response.json()) as DocumentState;
            if (doc.status === "issued") return loadFile(doc);
            if (doc.status === "review") {
              if (!cancelled) setPhase({ kind: "review", reasons: doc.reviewReasons });
              return;
            }
          }
        } catch {
          // Offline: keep trying until the wait is over.
        }
        if (Date.now() - started > WAIT_MS) {
          if (!cancelled) setPhase({ kind: "late" });
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      }
    }
    void poll();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [sale.uuid]);

  function printNow() {
    const frame = frameRef.current;
    if (!frame || phase.kind !== "issued" || !phase.url) return;
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    } catch {
      window.open(phase.url, "_blank");
    }
  }

  if (phase.kind === "issued") {
    const { doc } = phase;
    const accepted = doc.motorStatus === "ACEPTADO" || doc.motorStatus === "OBSERVADO";
    const verdict = doc.docType === "proforma" ? "Interna, sin SUNAT" : accepted ? "Aceptada por SUNAT" : "Emitida";
    return (
      <>
        <div className="flex items-start gap-3 pr-8">
          <CheckCircle2Icon className="mt-0.5 size-6 shrink-0 text-emerald-600" aria-hidden />
          <div>
            <DialogTitle>
              {FULL_TYPE_LABELS[doc.docType]} » {doc.number}
            </DialogTitle>
            <DialogDescription>
              {formatSoles(sale.total)} · {verdict}
              {sale.extra ? ` · ${sale.extra}` : ""}
            </DialogDescription>
          </div>
        </div>
        {phase.url ? (
          <iframe
            ref={frameRef}
            src={phase.url}
            title={`${FULL_TYPE_LABELS[doc.docType]} ${doc.number ?? ""}`}
            className="h-[55vh] w-full rounded-lg border bg-white"
            // The print dialog opens by itself once, when the ticket loads.
            onLoad={() => {
              if (autoPrinted.current) return;
              autoPrinted.current = true;
              setTimeout(printNow, 400);
            }}
          />
        ) : (
          <p className="rounded-lg bg-destructive/10 px-3 py-2 text-destructive">
            {phase.error} Imprímelo desde Comprobantes.
          </p>
        )}
        <DialogFooter className="gap-2 sm:justify-between">
          {phase.url && (
            <Button variant="ghost" onClick={() => window.open(phase.url!, "_blank")}>
              <ExternalLinkIcon data-icon="inline-start" />
              Abrir en pestaña
            </Button>
          )}
          <div className="flex gap-2">
            <Button variant="outline" disabled={!phase.url} onClick={printNow}>
              <PrinterIcon data-icon="inline-start" />
              Imprimir
            </Button>
            <Button autoFocus onClick={onClose}>
              Nueva venta
            </Button>
          </div>
        </DialogFooter>
      </>
    );
  }

  const waiting = phase.kind === "waiting";
  return (
    <>
      <div className="flex items-start gap-3 pr-8">
        {waiting ? (
          <Loader2Icon className="mt-0.5 size-6 shrink-0 animate-spin text-primary" aria-hidden />
        ) : phase.kind === "review" ? (
          <TriangleAlertIcon className="mt-0.5 size-6 shrink-0 text-amber-600" aria-hidden />
        ) : (
          <ClockIcon className="mt-0.5 size-6 shrink-0 text-muted-foreground" aria-hidden />
        )}
        <div>
          <DialogTitle>
            {waiting
              ? `Venta registrada · ${sale.docType === "proforma" ? "numerando" : "emitiendo"} ${label}…`
              : phase.kind === "review"
                ? `${SALE_DOCUMENT_TYPE_LABELS[sale.docType]} en revisión`
                : `${SALE_DOCUMENT_TYPE_LABELS[sale.docType]} en proceso`}
          </DialogTitle>
          <DialogDescription>
            {formatSoles(sale.total)}
            {sale.extra ? ` · ${sale.extra}` : ""}
          </DialogDescription>
        </div>
      </div>
      <p className="text-muted-foreground">
        {waiting
          ? "En unos segundos aparece aquí para imprimirla."
          : phase.kind === "review"
            ? `${reviewText(phase.reasons)}. El administrador la emitirá; imprímela luego desde Comprobantes.`
            : sale.docType === "proforma"
              ? "Se numerará al sincronizar (¿sin internet?). Imprímela luego desde Comprobantes."
              : "Se emitirá sola en cuanto SUNAT responda. Imprímela luego desde Comprobantes."}
      </p>
      <DialogFooter>
        <Button autoFocus={!waiting} variant={waiting ? "outline" : "default"} onClick={onClose}>
          {waiting ? "Seguir vendiendo" : "Nueva venta"}
        </Button>
      </DialogFooter>
    </>
  );
}
