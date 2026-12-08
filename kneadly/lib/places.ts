import { SALONS } from "./salons";
import { distanceKm, placeScore } from "./geo";
import type { Place } from "./types";

const KEY = () => process.env.GOOGLE_MAPS_API_KEY;

const FIELDS = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.rating",
  "places.userRatingCount",
  "places.googleMapsUri",
  "places.currentOpeningHours.openNow",
  "places.internationalPhoneNumber",
  "places.reviews",
].join(",");

type GPlace = {
  id: string;
  displayName?: { text: string };
  formattedAddress?: string;
  location?: { latitude: number; longitude: number };
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  currentOpeningHours?: { openNow?: boolean };
  internationalPhoneNumber?: string;
  reviews?: { rating?: number; text?: { text?: string } }[];
};

function partnerFor(name: string, placeId?: string) {
  const n = name.toLowerCase();
  return SALONS.find((s) => (placeId && s.placeId === placeId) || n.includes(s.name.toLowerCase()))?.slug;
}

/** Partner salons are always part of the result set when nearby: they can be booked instantly. */
function partnerPlaces(lat: number, lng: number, radiusKm: number, query: string): Place[] {
  const q = query.toLowerCase();
  return SALONS.map((s) => {
    const km = distanceKm(lat, lng, s.lat, s.lng);
    const matchesQuery =
      !q || q === "massage" || s.services.some((x) => q.includes(x.name.split(" ")[0].toLowerCase())) || s.tagline.toLowerCase().includes(q);
    return { s, km, matchesQuery };
  })
    .filter((x) => x.km <= radiusKm && x.matchesQuery)
    .map(({ s, km }) => ({
      id: `kneadly:${s.slug}`,
      name: s.name,
      address: s.address,
      lat: s.lat,
      lng: s.lng,
      rating: s.googleRating,
      reviews: s.googleCount,
      distanceKm: Math.round(km * 10) / 10,
      openNow: true,
      phone: s.phone,
      mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.name + " " + s.address)}`,
      snippet: s.reviews[0]?.text,
      partnerSlug: s.slug,
      score: placeScore(s.googleRating, s.googleCount, km),
    }));
}

const DEMO_NAMES = [
  "Lotus Hands Massage", "Kneaded Spa", "Blue Bamboo Thai", "Velvet Stone Wellness", "Mira Body Studio",
  "North Shore Bodywork", "Quiet Pines Massage", "Golden Lotus Thai", "The Back Room", "Ember Hot Stone",
];

function demoPlaces(lat: number, lng: number): Place[] {
  return DEMO_NAMES.map((name, i) => {
    const a = (i * 137.5 * Math.PI) / 180;
    const r = 0.004 + (i % 5) * 0.0035;
    const pLat = lat + r * Math.cos(a);
    const pLng = lng + (r * Math.sin(a)) / Math.cos((lat * Math.PI) / 180);
    const rating = [4.8, 4.3, 4.6, 4.9, 4.1, 4.7, 4.5, 4.4, 4.9, 4.2][i];
    const count = [420, 88, 1203, 14, 260, 530, 97, 760, 41, 180][i];
    const km = distanceKm(lat, lng, pLat, pLng);
    return {
      id: `demo:${i}`,
      name,
      address: `${120 + i * 7} Demo Street`,
      lat: pLat,
      lng: pLng,
      rating,
      reviews: count,
      distanceKm: Math.round(km * 10) / 10,
      openNow: i % 4 !== 3,
      phone: `+1 555 010 ${String(100 + i)}`,
      mapsUrl: `https://www.google.com/maps/search/?api=1&query=massage&center=${pLat},${pLng}`,
      snippet: [
        "Strong pressure, really listened to what I needed.",
        "Nice place, a bit rushed.",
        "Authentic Thai massage, great value for money.",
        "Amazing! (only a handful of reviews though)",
        "OK massage, the room was cold.",
        "Best sports massage around, booked again.",
        "Gentle and relaxing.",
        "Consistently good, been coming for years.",
        "Hidden gem, therapist really knows anatomy.",
        "Hot stones were lukewarm.",
      ][i],
      score: placeScore(rating, count, km),
    };
  });
}

export async function searchMassage(opts: {
  lat: number;
  lng: number;
  query?: string;
  radiusKm?: number;
}): Promise<{ places: Place[]; source: "google" | "demo" }> {
  const { lat, lng } = opts;
  const query = (opts.query || "massage").trim();
  const radiusKm = Math.min(Math.max(opts.radiusKm ?? 5, 0.5), 30);
  const partners = partnerPlaces(lat, lng, radiusKm, query);

  let others: Place[] = [];
  let source: "google" | "demo" = "demo";
  if (KEY()) {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": KEY()!,
        "X-Goog-FieldMask": FIELDS,
      },
      body: JSON.stringify({
        textQuery: /massage|spa|shiatsu|thai/i.test(query) ? query : `${query} massage`,
        locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius: radiusKm * 1000 } },
        maxResultCount: 12,
      }),
    });
    if (!res.ok) throw new Error(`Places API ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = (await res.json()) as { places?: GPlace[] };
    source = "google";
    others = (data.places ?? []).map((p) => {
      const pLat = p.location?.latitude ?? lat;
      const pLng = p.location?.longitude ?? lng;
      const km = distanceKm(lat, lng, pLat, pLng);
      const name = p.displayName?.text ?? "Massage";
      const best = [...(p.reviews ?? [])].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))[0];
      return {
        id: p.id,
        name,
        address: p.formattedAddress ?? "",
        lat: pLat,
        lng: pLng,
        rating: p.rating,
        reviews: p.userRatingCount,
        distanceKm: Math.round(km * 10) / 10,
        openNow: p.currentOpeningHours?.openNow,
        phone: p.internationalPhoneNumber,
        mapsUrl: p.googleMapsUri,
        snippet: best?.text?.text?.slice(0, 220),
        partnerSlug: partnerFor(name, p.id),
        score: placeScore(p.rating, p.userRatingCount, km),
      };
    });
  } else if (partners.length === 0) {
    others = demoPlaces(lat, lng);
  }

  const seen = new Set(others.map((p) => p.partnerSlug).filter(Boolean));
  const merged = [...others, ...partners.filter((p) => !seen.has(p.partnerSlug))];
  merged.sort((a, b) => b.score - a.score);
  return { places: merged.slice(0, 8), source };
}
