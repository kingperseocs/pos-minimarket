const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

// When something was done on a phone without connection, by the phone's own
// clock. A clock set wrong (the future, or over a month ago) can't put stock
// movements out of place: then the time it arrived is used.
export function trustedPhoneTime(at: Date, now: Date): Date {
  const age = now.getTime() - at.getTime();
  return age >= 0 && age <= MAX_AGE_MS ? at : now;
}
