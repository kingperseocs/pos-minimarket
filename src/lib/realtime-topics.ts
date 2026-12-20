// Realtime channels. The server only says "something changed" on them (no
// data): open screens refresh and read what they're allowed to.
export const TRANSFERS_TOPIC = "pos-transfers";
// Stock or catalog changed (a receipt, a count, a product created from a
// phone): the admin and Almacén screens re-read it at once.
export const INVENTORY_TOPIC = "pos-inventory";
export const CHANGED_EVENT = "changed";
