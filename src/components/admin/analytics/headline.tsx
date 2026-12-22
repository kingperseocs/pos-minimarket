import { ArrowDownIcon, ArrowUpIcon, type LucideIcon, MinusIcon } from "lucide-react";
import { InfoHint } from "@/components/info-hint";
import { STEADY_THRESHOLD } from "@/domain/services/sales-insights";
import { cn } from "@/lib/utils";

// Signed change against the previous period, in words and an arrow — the
// color only repeats what the arrow and the text already say.
export function DeltaChip({
  change,
  upIsGood = true,
  compact = false,
}: {
  change: number | null;
  upIsGood?: boolean;
  // Just "↓ 86%" (the words live in the tile's (i)).
  compact?: boolean;
}) {
  if (change === null) {
    return compact ? null : <span className="text-xs text-muted-foreground">Sin datos para comparar</span>;
  }
  const steady = Math.abs(change) < STEADY_THRESHOLD;
  const up = change > 0;
  const good = steady ? null : up === upIsGood;
  const Icon = steady ? MinusIcon : up ? ArrowUpIcon : ArrowDownIcon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
        good === null && "bg-muted text-muted-foreground",
        good === true && "bg-(--viz-good-bg) text-(--viz-good)",
        good === false && "bg-(--viz-bad-bg) text-(--viz-bad)",
      )}
    >
      <Icon className="size-3" aria-hidden />
      {steady ? "Estable" : compact ? `${Math.abs(change)}%` : `${up ? "Subió" : "Bajó"} ${Math.abs(change)}%`}
    </span>
  );
}

// Pastel tones for the KPI tiles (same palette as the documents screen).
const KPI_TONES = {
  emerald: {
    tile: "bg-emerald-50 ring-emerald-200 text-emerald-950 dark:bg-emerald-950/40 dark:ring-emerald-900 dark:text-emerald-50",
    badge: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300",
  },
  sky: {
    tile: "bg-sky-50 ring-sky-200 text-sky-950 dark:bg-sky-950/40 dark:ring-sky-900 dark:text-sky-50",
    badge: "bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-300",
  },
  violet: {
    tile: "bg-violet-50 ring-violet-200 text-violet-950 dark:bg-violet-950/40 dark:ring-violet-900 dark:text-violet-50",
    badge: "bg-violet-100 text-violet-700 dark:bg-violet-900/60 dark:text-violet-300",
  },
  amber: {
    tile: "bg-amber-50 ring-amber-200 text-amber-950 dark:bg-amber-950/40 dark:ring-amber-900 dark:text-amber-50",
    badge: "bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300",
  },
} as const;

// "Bajó 86%" / "Subió 75%" / "Se mantuvo igual", for the (i).
function changeSentence(change: number | null) {
  if (change === null) return null;
  if (Math.abs(change) < STEADY_THRESHOLD) return "Se mantuvo casi igual.";
  return `${change > 0 ? "Subió" : "Bajó"} ${Math.abs(change)}%.`;
}

// One figure of the period: its value and a compact "↓ 86%" against the
// previous period. What it means and the comparison, with both figures,
// live in the (i) next to the title.
export function KpiTile({
  label,
  value,
  change,
  about,
  previousValue,
  previousLabel,
  icon: Icon,
  tone = "sky",
}: {
  label: string;
  value: string;
  change: number | null;
  // What this figure is, in one or two plain sentences.
  about: string;
  // The same figure in the previous period (null = nothing to compare).
  previousValue: string | null;
  // "los 7 días anteriores", "ayer"…
  previousLabel: string;
  icon?: LucideIcon;
  tone?: keyof typeof KPI_TONES;
}) {
  const colors = KPI_TONES[tone];
  const sentence = changeSentence(change);
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5 rounded-xl p-4 shadow-sm ring-1", colors.tile)}>
      <div className="flex items-center gap-2">
        {Icon && (
          <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", colors.badge)}>
            <Icon className="size-5" aria-hidden />
          </span>
        )}
        <p className="min-w-0 flex-1 text-sm font-semibold">{label}</p>
        <InfoHint title={label} label={`Qué significa ${label}`}>
          <p>{about}</p>
          {previousValue !== null && sentence ? (
            <p>
              Comparado con {previousLabel}: antes{" "}
              <span className="font-medium text-foreground">{previousValue}</span>, ahora{" "}
              <span className="font-medium text-foreground">{value}</span>. {sentence}
            </p>
          ) : (
            <p>Todavía no hay datos de {previousLabel} para comparar.</p>
          )}
        </InfoHint>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <p className="truncate font-heading text-3xl font-bold tabular-nums">{value}</p>
        <DeltaChip change={change} compact />
      </div>
    </div>
  );
}
