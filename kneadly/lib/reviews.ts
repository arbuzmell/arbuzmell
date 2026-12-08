import type { Review, Salon } from "./types";

/**
 * Pulls rating + reviews from Google Maps (Places API, New) when the salon has a placeId
 * and GOOGLE_MAPS_API_KEY is set. Falls back to stored reviews. Cached for 6h.
 */
export async function googleReviews(salon: Salon): Promise<{ rating: number; count: number; reviews: Review[]; live: boolean; mapsUrl?: string }> {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (key && salon.placeId) {
    try {
      const res = await fetch(`https://places.googleapis.com/v1/places/${salon.placeId}`, {
        headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "rating,userRatingCount,reviews,googleMapsUri" },
        next: { revalidate: 60 * 60 * 6 },
      });
      if (res.ok) {
        const d = (await res.json()) as {
          rating?: number;
          userRatingCount?: number;
          googleMapsUri?: string;
          reviews?: { rating?: number; text?: { text?: string }; relativePublishTimeDescription?: string; authorAttribution?: { displayName?: string } }[];
        };
        return {
          rating: d.rating ?? salon.googleRating,
          count: d.userRatingCount ?? salon.googleCount,
          mapsUrl: d.googleMapsUri,
          live: true,
          reviews: (d.reviews ?? []).map((r) => ({
            author: r.authorAttribution?.displayName ?? "Google user",
            rating: r.rating ?? 5,
            text: r.text?.text ?? "",
            when: r.relativePublishTimeDescription ?? "",
            source: "google" as const,
          })),
        };
      }
    } catch {
      /* fall through to stored reviews */
    }
  }
  return { rating: salon.googleRating, count: salon.googleCount, reviews: salon.reviews, live: false };
}
