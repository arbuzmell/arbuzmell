import type { Booking } from "./types";

// In-memory store, good enough for a demo. Swap for Postgres/Supabase/KV in production:
// serverless instances do not share memory.
type Store = { bookings: Booking[] };
const g = globalThis as unknown as { __kneadly?: Store };
export const store: Store = (g.__kneadly ??= { bookings: [] });

export function addBooking(b: Booking) {
  store.bookings.push(b);
  return b;
}

export function bookingsFor(slug: string) {
  return store.bookings.filter((b) => b.slug === slug);
}
