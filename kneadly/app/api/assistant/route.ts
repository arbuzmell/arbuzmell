import { NextResponse } from "next/server";
import { generate, hasGemini, textOf, type Content, type FunctionDecl } from "@/lib/gemini";
import { searchMassage } from "@/lib/places";
import { getSalon } from "@/lib/salons";
import { slotsFor } from "@/lib/availability";
import type { Place } from "@/lib/types";

type Msg = { role: "user" | "assistant"; text: string };

const FUNCTIONS: FunctionDecl[] = [
  {
    name: "search_massage_places",
    description:
      "Search massage places near the user on Google Maps. Returns places with rating, review count, distance, a review snippet, open-now, and partnerSlug if the place can be booked instantly on Kneadly.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "What to look for, in English, e.g. 'deep tissue massage', 'thai massage', 'couples massage'" },
        radius_km: { type: "number", description: "Search radius in km, default 5" },
      },
      required: ["query"],
    },
  },
  {
    name: "check_partner_availability",
    description: "Get free time slots for a Kneadly partner salon (only places with partnerSlug) on a date.",
    parameters: {
      type: "object",
      properties: {
        slug: { type: "string" },
        date: { type: "string", description: "YYYY-MM-DD" },
        service_minutes: { type: "number", description: "30, 60 or 90" },
      },
      required: ["slug", "date"],
    },
  },
];

const KEYWORDS: [RegExp, string][] = [
  [/deep|глубок|tissue|back|спин|шея|neck/i, "deep tissue massage"],
  [/thai|тайск/i, "thai massage"],
  [/shiatsu|шиацу/i, "shiatsu"],
  [/sport|спорт|бег|run/i, "sports massage"],
  [/stone|камн/i, "hot stone massage"],
  [/foot|стоп|ног/i, "foot massage"],
  [/couple|пар|вдвоем/i, "couples massage"],
  [/relax|swed|расслаб|шведск/i, "relaxing massage"],
];

function guessQuery(text: string) {
  return KEYWORDS.find(([re]) => re.test(text))?.[1] ?? "massage";
}

function demoReply(text: string, places: Place[]) {
  const ru = /[а-яё]/i.test(text);
  const top = places.slice(0, 3);
  if (!top.length) return ru ? "Рядом ничего не нашёл. Попробуй увеличить радиус." : "Nothing nearby. Try a bigger radius.";
  const lines = top.map((p, i) => {
    const why = ru
      ? `${p.rating}★ из ${p.reviews} отзывов, ${p.distanceKm} км${p.partnerSlug ? " · можно записаться сразу" : ""}`
      : `${p.rating}★ from ${p.reviews} reviews, ${p.distanceKm} km${p.partnerSlug ? " · instant booking" : ""}`;
    return `${i + 1}. ${p.name}: ${why}${p.snippet ? `\n   “${p.snippet}”` : ""}`;
  });
  const thin = places.find((p) => (p.rating ?? 0) >= 4.8 && (p.reviews ?? 0) < 30);
  const note = thin
    ? ru
      ? `\n\n${thin.name} выглядит круто (${thin.rating}★), но отзывов всего ${thin.reviews}, поэтому я ставлю его ниже.`
      : `\n\n${thin.name} looks great (${thin.rating}★) but has only ${thin.reviews} reviews, so I ranked it lower.`
    : "";
  return (ru ? "Вот что реально хорошо рядом с тобой:\n\n" : "Here's what's actually good near you:\n\n") + lines.join("\n") + note;
}

export async function POST(req: Request) {
  const body = (await req.json()) as { messages: Msg[]; lat?: number; lng?: number; today?: string };
  const { messages, lat, lng } = body;
  const today = body.today || new Date().toISOString().slice(0, 10);
  const last = messages.filter((m) => m.role === "user").at(-1)?.text ?? "";

  if (lat == null || lng == null) {
    return NextResponse.json({ reply: "Share your location first so I can look around you.", places: [] });
  }

  try {
    if (!hasGemini()) {
      const { places, source } = await searchMassage({ lat, lng, query: guessQuery(last) });
      return NextResponse.json({ reply: demoReply(last, places), places, source, mode: "demo" });
    }

    const system = `You are Kneadly, a friendly, opinionated massage concierge. Today is ${today}. The user is at lat ${lat}, lng ${lng}.
Always call search_massage_places before recommending anything. Translate the user's wish into an English query.
Judge quality like a local who reads reviews: a 4.9 with 12 reviews is weaker evidence than a 4.7 with 900. Use the "score" field, the review snippets and the distance.
Recommend the best 2-3 places, one short line each saying WHY (what reviewers praise, distance, open now).
If a place has partnerSlug, say it can be booked instantly on Kneadly; if the user mentions a time, call check_partner_availability.
If the best place is not a partner, mention that Kneadly Premium can phone them and book for you.
Reply in the user's language. Be concise and warm. Plain text with numbered lines, no markdown headers or bold.`;

    const contents: Content[] = messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.text }] }));
    let places: Place[] = [];
    let source: "google" | "demo" = "demo";

    for (let i = 0; i < 4; i++) {
      const out = await generate({ system, contents, functions: FUNCTIONS });
      contents.push(out);
      const calls = out.parts.filter((p) => p.functionCall);
      if (!calls.length) {
        return NextResponse.json({ reply: textOf(out), places, source, mode: "ai" });
      }
      const responses = [];
      for (const { functionCall } of calls) {
        const args = (functionCall!.args ?? {}) as Record<string, unknown>;
        let response: Record<string, unknown>;
        if (functionCall!.name === "search_massage_places") {
          const r = await searchMassage({ lat, lng, query: String(args.query ?? "massage"), radiusKm: Number(args.radius_km) || 5 });
          places = r.places;
          source = r.source;
          response = { places: r.places };
        } else if (functionCall!.name === "check_partner_availability") {
          const salon = getSalon(String(args.slug));
          const minutes = Number(args.service_minutes) || 60;
          response = salon
            ? { salon: salon.name, date: args.date, freeSlots: slotsFor(salon, String(args.date || today), minutes).filter((s) => s.free).map((s) => s.time) }
            : { error: "not a partner salon" };
        } else {
          response = { error: "unknown function" };
        }
        responses.push({ functionResponse: { name: functionCall!.name, response } });
      }
      contents.push({ role: "user", parts: responses });
    }
    return NextResponse.json({ reply: demoReply(last, places), places, source, mode: "ai" });
  } catch (e) {
    console.error(e);
    const { places, source } = await searchMassage({ lat, lng, query: guessQuery(last) }).catch(() => ({ places: [] as Place[], source: "demo" as const }));
    return NextResponse.json({ reply: demoReply(last, places), places, source, mode: "fallback" });
  }
}
