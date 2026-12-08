/**
 * Find massage places around a point. Prints JSON for Claude Code to read.
 *   npx tsx voice/find.mts --lat=38.7139 --lng=-9.1394 --query "deep tissue massage" [--radius 5]
 * Uses Google Places API (New) when GOOGLE_MAPS_API_KEY is set, demo data otherwise.
 */
import { parseArgs } from "node:util";
import { searchMassage } from "../lib/places";

const { values: a } = parseArgs({
  options: { lat: { type: "string" }, lng: { type: "string" }, query: { type: "string" }, radius: { type: "string" } },
});
const lat = Number(a.lat);
const lng = Number(a.lng);
if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
  console.error("usage: find.ts --lat <number> --lng <number> [--query text] [--radius km]");
  process.exit(2);
}
const r = await searchMassage({ lat, lng, query: a.query, radiusKm: a.radius ? Number(a.radius) : undefined });
console.log(
  JSON.stringify(
    {
      source: r.source,
      note: r.source === "demo" ? "DEMO DATA: not real places. Set GOOGLE_MAPS_API_KEY or use web search." : undefined,
      places: r.places.map(({ score, ...p }) => ({ ...p, score })),
    },
    null,
    2,
  ),
);
