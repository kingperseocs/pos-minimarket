// How many transfers wait to be checked, shared by the two places that show
// it: the header's "Traslados" (which keeps the live list) and the phone's
// bottom bar. Null until the header has said it. Browser-only state.
let count: number | null = null;
const listeners = new Set<() => void>();

export function subscribeIncomingCount(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const getIncomingCount = () => count;
export const getIncomingCountOnServer = () => null;

export function setIncomingCount(next: number) {
  if (count === next) return;
  count = next;
  for (const listener of listeners) listener();
}
