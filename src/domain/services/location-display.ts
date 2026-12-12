// The store's own names for its two fixed places. The database keeps the
// plain «Almacén» / «Tienda»; only what people see uses these names.
export const WAREHOUSE_DISPLAY_NAME = "Almacén-Home";
export const STORE_DISPLAY_NAME = "Corpac-Hco";

const normalize = (name: string) =>
  name.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const DISPLAY_NAMES: Record<string, string> = {
  almacen: WAREHOUSE_DISPLAY_NAME,
  tienda: STORE_DISPLAY_NAME,
};

// «Almacén» → Almacén-Home, «Tienda» → Corpac-Hco; any other name (a vending
// machine, a renamed place) is shown as it is.
export function displayLocationName(name: string): string {
  return DISPLAY_NAMES[normalize(name)] ?? name;
}
