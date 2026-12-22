// Durations shown to people: "2 horas y 30 minutos" instead of "150 min".

export function durationParts(totalMinutes: number) {
  const safe = Math.max(0, Math.round(totalMinutes));
  return { hours: Math.floor(safe / 60), minutes: safe % 60 };
}

export function formatHours(hours: number) {
  return `${hours} ${hours === 1 ? "hora" : "horas"}`;
}

export function formatMinuteCount(minutes: number) {
  return `${minutes} ${minutes === 1 ? "minuto" : "minutos"}`;
}

// 150 → "2 horas y 30 minutos"; 120 → "2 horas"; 45 → "45 minutos".
export function formatDuration(totalMinutes: number) {
  const { hours, minutes } = durationParts(totalMinutes);
  if (hours === 0) return formatMinuteCount(minutes);
  if (minutes === 0) return formatHours(hours);
  return `${formatHours(hours)} y ${formatMinuteCount(minutes)}`;
}
