"use client";

import { FileSpreadsheetIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

function shift(dateKey: string, days: number) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// "Excel" of the workers page: downloads, as Excel, who registered, edited, approved,
// suspended or reactivated each worker, and when, for the chosen days.
export function WorkerHistoryExport({ today }: { today: string }) {
  const monthStart = `${today.slice(0, 7)}-01`;
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(today);

  const presets = [
    { label: "Hoy", from: today, to: today },
    { label: "7 días", from: shift(today, -6), to: today },
    { label: "Este mes", from: monthStart, to: today },
    { label: "Último año", from: shift(today, -365), to: today },
  ];
  const valid = Boolean(from && to && from <= to);
  const href = `/api/admin/workers/history?from=${from}&to=${to}`;

  return (
    <Popover>
      {/* Same look and place as the other tables' Excel button (right end of the filter bar). */}
      <PopoverTrigger
        render={<Button variant="outline" className="ml-auto text-emerald-700 hover:text-emerald-800" />}
      >
        <FileSpreadsheetIcon data-icon="inline-start" />
        Excel
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] gap-3 p-4">
        <div className="space-y-1">
          <p className="text-sm font-semibold">Historial de trabajadores</p>
          <p className="text-xs text-muted-foreground">
            Quién registró, editó, aprobó, suspendió o reactivó a cada trabajador, y a qué hora.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {presets.map((preset) => (
            <Button
              key={preset.label}
              size="sm"
              variant={preset.from === from && preset.to === to ? "secondary" : "outline"}
              onClick={() => {
                setFrom(preset.from);
                setTo(preset.to);
              }}
            >
              {preset.label}
            </Button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="history-from">Desde</Label>
            <Input
              id="history-from"
              type="date"
              value={from}
              max={to || today}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="history-to">Hasta</Label>
            <Input
              id="history-to"
              type="date"
              value={to}
              min={from}
              max={today}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
        </div>
        {valid ? (
          <Button nativeButton={false} render={<a href={href} download />}>
            <FileSpreadsheetIcon data-icon="inline-start" />
            Descargar Excel
          </Button>
        ) : (
          <Button disabled>
            <FileSpreadsheetIcon data-icon="inline-start" />
            Elige las fechas
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
