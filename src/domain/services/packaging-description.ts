import { defaultLevelNames, parsePackFormat } from "./packaging";

// How a pack is made, in words, for whoever counts it in the Almacén:
// "Cada Caja trae 18 Paquetes de 2 unidades". Works from the presentation
// chain (Caja → Paquete → unidad) and, for a pack saved as one level whose
// name carries the format ("Caja 18×2"), from its name.

export type PackInfo = {
  id: number;
  name: string;
  unitsTotal: number;
  // The pack it contains; null = units. Unknown (undefined) on old data.
  parentId?: number | null;
  qtyOfParent?: number;
};

type Level = { base: string; qty: number };

const MAX_LEVELS = 3;

// "Caja 18×2" → "Caja", "Paquete x6" → "Paquete" (the generated names carry
// their counts so two formats never collide).
export function packBaseName(name: string) {
  const base = name.replace(/\s+(?:x\s*\d+|\d+(?:\s*[x×]\s*\d+)+)\s*$/i, "").trim();
  return base || name.trim();
}

// Units, abbreviated: "1 und", "24 unds".
export function unitsLabel(units: number) {
  return `${units} ${units === 1 ? "und" : "unds"}`;
}

// Spanish plural of a pack name: Caja → Cajas, Cajón → Cajones,
// Display → Displays, Fardo → Fardos.
export function pluralPack(name: string, count: number) {
  if (count === 1) return name;
  const words = name.split(" ");
  const head = words[0];
  let plural: string;
  if (/ón$/i.test(head)) plural = `${head.slice(0, -2)}ones`;
  // Vowels, and borrowed words like Display or Pack, just add "s".
  else if (/[aeiouáéíóúyk]$/i.test(head)) plural = `${head}s`;
  else plural = `${head}es`;
  return [plural, ...words.slice(1)].join(" ");
}

// "2 Cajas", "4 Paquetes", "12 unds".
export function packCount(count: number, pack: PackInfo | null) {
  if (!pack) return unitsLabel(count);
  return `${count} ${pluralPack(packBaseName(pack.name), count)}`;
}

// Outermost first: [Caja×18, Paquete×2] (the last one holds units).
function levelsOf(pack: PackInfo, packs: PackInfo[]): Level[] | null {
  const levels: Level[] = [];
  let current: PackInfo | undefined = pack;
  while (current && levels.length < MAX_LEVELS) {
    if (current.qtyOfParent === undefined || current.parentId === undefined) return null;
    levels.push({ base: packBaseName(current.name), qty: current.qtyOfParent });
    if (current.parentId === null) return levels;
    const parentId: number = current.parentId;
    current = packs.find((p) => p.id === parentId);
  }
  return null;
}

// A single-level "Caja 18×2" (36 und): the counts in its name, when they
// multiply to the real units.
function levelsFromName(pack: PackInfo): Level[] | null {
  const match = pack.name.match(/(\d+(?:\s*[x×]\s*\d+)+)\s*$/i);
  if (!match) return null;
  const format = parsePackFormat(match[1]);
  if (!format || format.netContent !== null || format.counts.length < 2) return null;
  if (format.counts.reduce((a, b) => a * b, 1) !== pack.unitsTotal) return null;
  const names = defaultLevelNames(format.counts.length);
  names[0] = packBaseName(pack.name);
  return format.counts.map((qty, i) => ({ base: names[i] ?? "Nivel", qty }));
}

// "Cada Caja trae 18 Paquetes de 2 unidades"; three levels:
// "Cada Caja trae 6 Displays · cada Display trae 4 Paquetes de 6 unidades".
// Null for units, or when only the total is known and adds nothing.
export function packComposition(pack: PackInfo | null, packs: PackInfo[]): string | null {
  if (!pack) return null;
  let levels = levelsOf(pack, packs);
  if (!levels || levels.length === 1) levels = levelsFromName(pack) ?? levels;
  if (!levels) return `Cada ${packBaseName(pack.name)} trae ${unitsLabel(pack.unitsTotal)}`;

  const parts: string[] = [];
  for (let i = 0; i < levels.length; i++) {
    const level = levels[i];
    const next = levels[i + 1];
    const lead = i === 0 ? "Cada" : "cada";
    if (!next) {
      parts.push(`${lead} ${level.base} trae ${unitsLabel(level.qty)}`);
      break;
    }
    const inner = `${level.qty} ${pluralPack(next.base, level.qty)}`;
    if (i + 1 === levels.length - 1) {
      parts.push(`${lead} ${level.base} trae ${inner} de ${unitsLabel(next.qty)}`);
      break;
    }
    parts.push(`${lead} ${level.base} trae ${inner}`);
  }
  return parts.join(" · ");
}

// "88 Paquetes", "88 Paquetes y 1 und suelta"; null when it isn't
// even one pack (the units say it all).
export function unitsInPacks(units: number, pack: PackInfo | null): string | null {
  if (!pack || pack.unitsTotal <= 1 || units < pack.unitsTotal) return null;
  const whole = Math.floor(units / pack.unitsTotal);
  const rest = units - whole * pack.unitsTotal;
  const packs = packCount(whole, pack);
  return rest === 0 ? packs : `${packs} y ${rest} ${rest === 1 ? "und suelta" : "unds sueltas"}`;
}

// The transfer to the Tienda told in full sentences, one per place.
export function transferSentences(input: {
  quantity: number;
  pack: PackInfo | null;
  packs: PackInfo[];
  // The pack the balances are told in (the chosen one, else the smallest).
  sayIn: PackInfo | null;
  available: number;
  // Units already at the destination.
  inStore: number;
  // Where it goes, as said in a sentence ("la Tienda", "Máquina Senati").
  destination?: string;
}) {
  const { quantity, pack, packs, sayIn, available, inStore } = input;
  const to = input.destination ?? "Corpac-Hco";
  const To = to.charAt(0).toUpperCase() + to.slice(1);
  const units = quantity * (pack?.unitsTotal ?? 1);
  const tooMany = units > available;
  const inPacks = (n: number) => {
    const text = unitsInPacks(n, sayIn);
    return text ? ` (${text})` : "";
  };

  const composition = packComposition(pack, packs);
  const carry = pack
    ? `Llevas ${packCount(quantity, pack)} a ${to}, es decir ${unitsLabel(units)}.${composition ? ` ${composition}.` : ""}`
    : `Llevas ${unitsLabel(units)} a ${to}.`;

  const warehouse = tooMany
    ? `En Almacén-Home solo hay ${unitsLabel(available)}${inPacks(available)}: no alcanza para llevar ${unitsLabel(units)}.`
    : `En Almacén-Home hay ${unitsLabel(available)}${inPacks(available)}; después del traslado quedarán ${unitsLabel(available - units)}${inPacks(available - units)}.`;

  const after = inStore + units;
  let store: string;
  if (inStore < 0) {
    const missing = `${To} figura con ${unitsLabel(-inStore)} de menos porque se vendieron sin stock registrado`;
    store = tooMany
      ? `${missing}.`
      : after < 0
        ? `${missing}; aun con este traslado le faltarán ${unitsLabel(-after)}.`
        : `${missing}; con este traslado quedará con ${unitsLabel(after)}${inPacks(after)}.`;
  } else if (inStore === 0) {
    store = tooMany
      ? `${To} no tiene unidades de este producto.`
      : `${To} no tiene unidades de este producto; con este traslado tendrá ${unitsLabel(after)}${inPacks(after)}.`;
  } else {
    store = tooMany
      ? `En ${to} hay ${unitsLabel(inStore)}${inPacks(inStore)}.`
      : `En ${to} hay ${unitsLabel(inStore)}${inPacks(inStore)}; con este traslado tendrá ${unitsLabel(after)}${inPacks(after)}.`;
  }

  return { carry, warehouse, store, tooMany };
}
