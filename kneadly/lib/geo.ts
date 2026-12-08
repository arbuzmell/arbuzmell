export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * "Is it actually good?" score. A 4.9 with 7 reviews should not beat a 4.7 with 900.
 * Bayesian average towards a prior of 4.3 (weight 40 reviews), minus a small distance penalty.
 */
export function placeScore(rating = 0, count = 0, km = 0) {
  const prior = 4.3;
  const weight = 40;
  const bayes = (rating * count + prior * weight) / (count + weight);
  return Math.round((bayes - Math.min(km, 15) * 0.04) * 1000) / 1000;
}

export function mapsLink(name: string, lat: number, lng: number) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=&center=${lat},${lng}`;
}
