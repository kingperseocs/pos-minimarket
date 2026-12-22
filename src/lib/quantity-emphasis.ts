import { packBaseName, pluralPack } from "@/domain/services/packaging-description";

export interface EmphasisPart {
  text: string;
  strong: boolean;
}

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The words to stress in a packaging sentence: "und./unds." (and the long
// "unidad/unidades") and each
// pack name ("Caja 18×2" → Caja, Cajas), singular and plural.
export function quantityKeywords(packNames: string[] = []) {
  const words = new Set(["unidad", "unidades", "und", "unds"]);
  for (const name of packNames) {
    const base = packBaseName(name);
    if (!base) continue;
    words.add(base);
    words.add(pluralPack(base, 2));
  }
  return [...words];
}

// Splits a sentence so the amounts and the packaging words stand out:
// "Llegaron 72 unidades: 2 Cajas. Cada Caja trae 18 Paquetes de 2 unidades."
// → **72 unidades**, **2 Cajas**, **Caja**, **18 Paquetes**, **2 unidades**.
// The connecting words ("trae", "queda", "de"…) stay plain.
export function emphasisParts(text: string, keywords: string[]): EmphasisPart[] {
  const words = [...keywords].filter(Boolean).sort((a, b) => b.length - a.length).map(escape);
  const word = words.length > 0 ? `(?:${words.join("|")})` : null;
  const number = String.raw`\d[\d.,]*`;
  const pattern = word
    ? new RegExp(String.raw`(?<![\p{L}\d])(?:${number}(?:\s+${word})?|${word})(?![\p{L}\d])`, "giu")
    : new RegExp(String.raw`(?<![\p{L}\d])${number}(?![\p{L}\d])`, "gu");
  const parts: EmphasisPart[] = [];
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0;
    // A trailing "," or "." belongs to the sentence, not to the number.
    const value = match[0].replace(/[.,]+$/, "");
    if (start > last) parts.push({ text: text.slice(last, start), strong: false });
    parts.push({ text: value, strong: true });
    last = start + value.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), strong: false });
  return parts;
}
