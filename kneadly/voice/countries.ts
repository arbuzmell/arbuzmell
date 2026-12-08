/**
 * One entry per launch country. Start with one, add more later.
 *
 * Telephony per country:
 *  - caller ID: a local number (TWILIO_FROM_<CC>) gets picked up far more often than a foreign one.
 *  - carrier: by default calls go out over Twilio's own network. To use a local SIP provider
 *    (cheaper, better local caller ID), connect its SIP trunk to Twilio as a BYOC trunk and put
 *    the trunk SID in TWILIO_BYOC_<CC>.
 *  - language: what the agent speaks, and what speech recognition listens for.
 *  - voice: optional TTS voice override, env TWILIO_VOICE_<CC> (e.g. a Google or Polly voice name).
 */
export type Country = { code: string; name: string; prefix: string; language: string };

export const COUNTRIES: Country[] = [
  { code: "PT", name: "Portugal", prefix: "+351", language: "pt-PT" },
  { code: "ES", name: "Spain", prefix: "+34", language: "es-ES" },
  { code: "GB", name: "United Kingdom", prefix: "+44", language: "en-GB" },
  { code: "US", name: "United States", prefix: "+1", language: "en-US" },
  { code: "DE", name: "Germany", prefix: "+49", language: "de-DE" },
  { code: "TH", name: "Thailand", prefix: "+66", language: "th-TH" },
  { code: "ID", name: "Indonesia", prefix: "+62", language: "id-ID" },
  { code: "AE", name: "United Arab Emirates", prefix: "+971", language: "en-US" },
];
// Before adding a country, check that Twilio speech recognition (<Gather>) and TTS (<Say>)
// support its language; otherwise pick a language the salons there speak (often English).

export function countryFor(phone: string, code?: string): Country | undefined {
  if (code) return COUNTRIES.find((c) => c.code === code.toUpperCase());
  const p = phone.replace(/[^\d+]/g, "");
  return [...COUNTRIES].sort((a, b) => b.prefix.length - a.prefix.length).find((c) => p.startsWith(c.prefix));
}

export function telephonyFor(c: Country | undefined) {
  const env = (k: string) => (c && process.env[`${k}_${c.code}`]) || undefined;
  return {
    from: env("TWILIO_FROM") || process.env.TWILIO_FROM_NUMBER,
    byoc: env("TWILIO_BYOC"),
    voice: env("TWILIO_VOICE") || process.env.TWILIO_VOICE,
  };
}
