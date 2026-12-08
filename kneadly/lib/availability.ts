import { SALONS, getSalon } from "./salons";
import { bookingsFor } from "./store";
import { distanceKm } from "./geo";
import type { Salon, Slot } from "./types";

const STEP = 30;

function rand(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967295;
}

export const toMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
export const toTime = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** Which 30-min blocks each therapist is busy on that date. */
function occupancy(salon: Salon, date: string) {
  const busy = new Map<string, Set<number>>();
  for (const t of salon.therapists) {
    const set = new Set<number>();
    // demo: pre-existing appointments in 60-min chunks
    for (let m = salon.open * 60; m < salon.close * 60; m += 60) {
      if (rand(`${salon.slug}|${date}|${t}|${m}`) < salon.busyness) {
        set.add(m);
        set.add(m + 30);
      }
    }
    busy.set(t, set);
  }
  for (const b of bookingsFor(salon.slug)) {
    if (b.date !== date) continue;
    const svc = salon.services.find((s) => s.id === b.serviceId);
    const start = toMin(b.time);
    for (let m = start; m < start + (svc?.minutes ?? 60); m += STEP) busy.get(b.therapist)?.add(m);
  }
  return busy;
}

function freeTherapist(salon: Salon, busy: Map<string, Set<number>>, start: number, minutes: number) {
  if (start + minutes > salon.close * 60) return undefined;
  return salon.therapists.find((t) => {
    const set = busy.get(t)!;
    for (let m = start; m < start + minutes; m += STEP) if (set.has(m)) return false;
    return true;
  });
}

export function slotsFor(salon: Salon, date: string, minutes: number): Slot[] {
  const busy = occupancy(salon, date);
  const out: Slot[] = [];
  for (let m = salon.open * 60; m + minutes <= salon.close * 60; m += STEP) {
    out.push({ time: toTime(m), free: !!freeTherapist(salon, busy, m, minutes) });
  }
  return out;
}

export function pickTherapist(slug: string, date: string, time: string, minutes: number) {
  const salon = getSalon(slug);
  if (!salon) return undefined;
  return freeTherapist(salon, occupancy(salon, date), toMin(time), minutes);
}

export type Alternative = {
  slug: string;
  name: string;
  tagline: string;
  rating: number;
  reviews: number;
  distanceKm: number;
  time: string;
  exact: boolean;
  sameKind: boolean;
  serviceId: string;
  serviceName: string;
  price: number;
  currency: string;
};

/**
 * The network effect: when a salon is full, we route the guest to the nearest
 * partner that is free at (or close to) the same time, with a similar service.
 */
export function alternatives(slug: string, date: string, time: string, minutes: number, serviceName = ""): Alternative[] {
  const origin = getSalon(slug);
  if (!origin) return [];
  const want = toMin(time);
  const kind = serviceName.split("·")[0].trim().toLowerCase().split(" ")[0];
  const res: Alternative[] = [];
  for (const s of SALONS) {
    if (s.slug === slug) continue;
    const sameKind = s.services.find((x) => x.minutes === minutes && x.name.toLowerCase().includes(kind));
    const svc =
      sameKind ??
      s.services.find((x) => x.minutes === minutes) ??
      s.services[0];
    const slots = slotsFor(s, date, svc.minutes).filter((x) => x.free);
    let best: { time: string; diff: number } | undefined;
    for (const x of slots) {
      const diff = Math.abs(toMin(x.time) - want);
      if (diff <= 90 && (!best || diff < best.diff)) best = { time: x.time, diff };
    }
    if (!best) continue;
    res.push({
      slug: s.slug,
      name: s.name,
      tagline: s.tagline,
      rating: s.googleRating,
      reviews: s.googleCount,
      distanceKm: Math.round(distanceKm(origin.lat, origin.lng, s.lat, s.lng) * 10) / 10,
      time: best.time,
      exact: best.diff === 0,
      sameKind: !!sameKind,
      serviceId: svc.id,
      serviceName: svc.name,
      price: svc.price,
      currency: s.currency,
    });
  }
  return res
    .sort((a, b) => Number(b.sameKind) - Number(a.sameKind) || Number(b.exact) - Number(a.exact) || a.distanceKm - b.distanceKm)
    .slice(0, 3);
}
