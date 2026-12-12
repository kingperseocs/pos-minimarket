// "¿Quién llegó?" with many suppliers: those that deliver today go on top,
// and the full list puts the trucks already being counted first, then A–Z.

export interface ArrivingSupplier {
  id: number;
  name: string;
  // Weekdays it delivers (0 = Sunday … 6).
  deliveryDays: number[];
}

export function arrivalsToday<T extends ArrivingSupplier>(suppliers: T[], weekday: number): T[] {
  return suppliers
    .filter((s) => s.deliveryDays.includes(weekday))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

export function sortForPicker<T extends ArrivingSupplier>(suppliers: T[], openIds: number[]): T[] {
  const open = new Set(openIds);
  return [...suppliers].sort(
    (a, b) =>
      Number(open.has(b.id)) - Number(open.has(a.id)) || a.name.localeCompare(b.name, "es"),
  );
}
