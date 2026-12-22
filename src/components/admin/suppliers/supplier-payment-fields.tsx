"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Supplier } from "@/domain/entities/supplier";

// The payment answers of "Reparto", as the form holds them (text inputs).
export type PaymentValue = {
  acceptsYapePlin: boolean;
  yapePlinPhone: string;
  givesCredit: boolean;
  creditDays: string;
};

export function paymentFrom(supplier?: Supplier): PaymentValue {
  return {
    acceptsYapePlin: supplier?.acceptsYapePlin ?? false,
    yapePlinPhone: supplier?.yapePlinPhone ?? "",
    givesCredit: supplier?.givesCredit ?? false,
    creditDays: supplier?.creditDays ? String(supplier.creditDays) : "",
  };
}

// What the server action receives.
export function paymentInput(value: PaymentValue) {
  return {
    acceptsYapePlin: value.acceptsYapePlin,
    yapePlinPhone: value.yapePlinPhone,
    givesCredit: value.givesCredit,
    creditDays: value.creditDays,
  };
}

const PRESSED =
  "aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground";

function YesNo({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Label id={id}>{label}</Label>
      <ToggleGroup
        aria-labelledby={id}
        value={[value ? "yes" : "no"]}
        onValueChange={(next) => {
          const [choice] = next as string[];
          if (choice) onChange(choice === "yes");
        }}
        variant="outline"
        spacing={1}
        className="grid w-32 grid-cols-2"
      >
        <ToggleGroupItem value="yes" className={PRESSED}>
          Sí
        </ToggleGroupItem>
        <ToggleGroupItem value="no" className={PRESSED}>
          No
        </ToggleGroupItem>
      </ToggleGroup>
    </div>
  );
}

export function SupplierPaymentFields({
  value,
  onChange,
  vendorPhone,
}: {
  value: PaymentValue;
  onChange: (value: PaymentValue) => void;
  // Prefills the Yape/Plin number: it is usually the salesperson's phone.
  vendorPhone: string;
}) {
  const set = (patch: Partial<PaymentValue>) => onChange({ ...value, ...patch });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <YesNo
          id="supplier-yape-label"
          label="¿Acepta Yape/Plin?"
          value={value.acceptsYapePlin}
          onChange={(accepts) =>
            set({
              acceptsYapePlin: accepts,
              yapePlinPhone:
                accepts && !value.yapePlinPhone.trim()
                  ? vendorPhone.trim()
                  : value.yapePlinPhone,
            })
          }
        />
        {value.acceptsYapePlin && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="supplier-yape-phone" required>
              Número de Yape/Plin
            </Label>
            <Input
              id="supplier-yape-phone"
              type="tel"
              inputMode="tel"
              placeholder="987 654 321"
              maxLength={15}
              value={value.yapePlinPhone}
              onChange={(e) => set({ yapePlinPhone: e.target.value })}
              required
            />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <YesNo
          id="supplier-credit-label"
          label="¿Da crédito?"
          value={value.givesCredit}
          onChange={(gives) => set({ givesCredit: gives })}
        />
        {value.givesCredit && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="supplier-credit-days" required>
              Días de crédito
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id="supplier-credit-days"
                type="number"
                inputMode="numeric"
                min={1}
                max={180}
                step={1}
                placeholder="Ej. 15"
                value={value.creditDays}
                onChange={(e) => set({ creditDays: e.target.value })}
                className="w-24"
                required
              />
              <span className="text-sm text-muted-foreground">días para pagar</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
