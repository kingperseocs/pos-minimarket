import { durationParts, formatHours, formatMinuteCount } from "@/domain/services/duration";

// "<b>2 horas</b> y 30 minutos": the hours always stand out in bold.
export function Duration({ minutes: total }: { minutes: number }) {
  const { hours, minutes } = durationParts(total);
  if (hours === 0) return <>{formatMinuteCount(minutes)}</>;
  return (
    <>
      <strong className="font-semibold">{formatHours(hours)}</strong>
      {minutes > 0 && ` y ${formatMinuteCount(minutes)}`}
    </>
  );
}
