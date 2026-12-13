import { emphasisParts, quantityKeywords } from "@/lib/quantity-emphasis";

// A packaging sentence with the amounts and the pack words in bold
// ("Llegaron **72 unidades**: **2 Cajas**…"); connectors stay plain.
export function QuantityText({ text, packNames }: { text: string; packNames?: string[] }) {
  return (
    <>
      {emphasisParts(text, quantityKeywords(packNames)).map((part, index) =>
        part.strong ? (
          <strong key={index} className="font-semibold text-foreground">
            {part.text}
          </strong>
        ) : (
          part.text
        ),
      )}
    </>
  );
}
