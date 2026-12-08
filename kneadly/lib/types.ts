export type Service = { id: string; name: string; minutes: number; price: number };

export type Review = {
  author: string;
  rating: number;
  text: string;
  when: string;
  source: "google" | "kneadly";
};

export type Salon = {
  slug: string;
  name: string;
  tagline: string;
  address: string;
  lat: number;
  lng: number;
  phone: string;
  /** Google Maps place id. When set and GOOGLE_MAPS_API_KEY exists, live reviews are pulled. */
  placeId?: string;
  googleRating: number;
  googleCount: number;
  therapists: string[];
  services: Service[];
  /** opening hours, 24h clock */
  open: number;
  close: number;
  currency: string;
  /** demo only: how full the calendar is, 0..1 */
  busyness: number;
  reviews: Review[];
};

export type Place = {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  rating?: number;
  reviews?: number;
  distanceKm: number;
  openNow?: boolean;
  phone?: string;
  mapsUrl?: string;
  snippet?: string;
  /** set when the place takes bookings on Kneadly */
  partnerSlug?: string;
  score: number;
};

export type Booking = {
  id: string;
  slug: string;
  serviceId: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  therapist: string;
  name: string;
  phone: string;
  createdAt: string;
};

export type Slot = { time: string; free: boolean };
