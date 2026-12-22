import type { GoalMood } from "@/domain/entities/sales-goal";

export const GOAL_MOOD_MESSAGES: Record<GoalMood, string> = {
  sleeping: "¡Enciende el cohete! Cada venta lo acerca a la luna.",
  walking: "¡Buen despegue! El cohete ya va rumbo a la luna.",
  running: "¡Más de la mitad! El cohete vuela a toda marcha.",
  excited: "¡Ya casi! El cohete ya ve la luna.",
  celebrating: "¡Meta cumplida! El cohete llegó a la luna.",
};

export const GOAL_MOOD_LABELS: Record<GoalMood, string> = {
  sleeping: "Cohete en la plataforma",
  walking: "Cohete despegando",
  running: "Cohete volando",
  excited: "Cohete a toda velocidad",
  celebrating: "Cohete en la luna",
};

const monthFormat = new Intl.DateTimeFormat("es-PE", {
  month: "long",
  timeZone: "UTC",
});

// "2026-11" → "noviembre".
export function goalMonthName(month: string) {
  return monthFormat.format(new Date(`${month}-15T12:00:00Z`));
}

export function formatPercent(percent: number) {
  return `${Math.floor(percent)}%`;
}
