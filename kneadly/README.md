# kneadly

**Calendly for massage, booked straight from Google Maps, with an AI concierge.**

- **Free, for people:** share your location, ask “where’s a great massage near me?” in any language. Gemini searches Google Maps, reads the reviews, and ranks places by real quality (a 4.9 with 8 reviews does not beat a 4.7 with 900).
- **For salons:** a booking page with live slots per therapist. Paste it as the *Booking link* in a Google Business Profile and a **Book** button appears on Google Maps. Google rating and reviews are pulled in automatically.
- **Overflow network:** tap a taken time and Kneadly shows the nearest partner salon with the same kind of treatment free at that time.
- **Premium:** an AI phone agent (Twilio + Gemini) calls any salon, says it’s an AI assistant, and books for you. It negotiates a nearby time if yours is taken.

## Phone agent + Claude Code (v0 of the product)

The simplest Kneadly today: **Claude Code is the concierge**, with a skill and two CLIs.

```
you ⇄ Claude Code + skill .claude/skills/massage-concierge
        ├─ voice/find.mts   → Google Places: who's good nearby
        └─ voice/call.mts   → phone call: Twilio / your SIP trunk
                               speech-to-text → Claude (lib/callAgent.ts) → text-to-speech
```

Anthropic has no realtime speech-to-speech API for Claude, so the call is a pipeline: the telephony
provider transcribes the salon, Claude writes the next sentence, and the provider speaks it.

```bash
cd kneadly && claude          # then: "find me a deep tissue in Bairro Alto tomorrow 7pm and call them"

# or by hand:
npm run call -- --simulate --to +351210000101 --place "Unknot Studio" --date 2026-12-09 --time 19:00 --name Alex
npm run call -- --to +351210000101 --place "Unknot Studio" --date 2026-12-09 --time 19:00 --name Alex
```

`--simulate` has Claude play the receptionist (`--scenario "fully booked tonight"`). A real call needs
Twilio keys, a caller ID and a public URL; the script opens a `cloudflared` tunnel by itself when one is
installed. Credentials for Claude: `ant auth login`, or set `ANTHROPIC_API_KEY`.

**Per country** (`voice/countries.ts`): the number's prefix picks the language and the caller ID
`TWILIO_FROM_<CC>`. To dial through a local SIP provider instead of Twilio's own network, connect the
provider's SIP trunk to Twilio as a BYOC trunk and set `TWILIO_BYOC_<CC>`. Start with one country.

**Next step for lower latency:** today each turn waits for the salon to finish speaking, which adds
about 1.5–3 s per reply. A streaming stack cuts that down: LiveKit or Pipecat on top of the same SIP
trunk, with streaming STT, Claude and streaming TTS. `lib/callAgent.ts` stays the brain.

## Run it

```bash
cd kneadly
npm install
cp .env.example .env.local   # all keys optional
npm run dev                  # http://localhost:3000
```

With no keys everything runs in **demo mode**: seeded Lisbon salons, sample places, template replies and a scripted phone call. Add keys to switch on the real thing:

| Key | Turns on |
|---|---|
| `ANTHROPIC_API_KEY` (+ optional `KNEADLY_CALL_MODEL`, default `claude-opus-5-5`) | the phone agent (web + CLI) |
| `GEMINI_API_KEY` (+ optional `GEMINI_MODEL`, default `gemini-flash-latest`) | web AI concierge chat |
| `GOOGLE_MAPS_API_KEY` (Places API, New) | real nearby places + live Google reviews for salons with a `placeId` |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` or `TWILIO_FROM_<CC>`, `PUBLIC_BASE_URL` | real outbound calls (`TWILIO_BYOC_<CC>` for your own SIP trunk) |

Deploy: import the repo on Vercel with **Root Directory = `kneadly`**, add the keys.

## Map of the code

| Path | What |
|---|---|
| `app/page.tsx` | landing + pricing |
| `app/find/` | free AI concierge (geolocation, chat, place cards, premium call panel) |
| `app/s/[slug]/` | salon booking page (services, days, slots, alternatives, Google reviews) |
| `app/dashboard/` | salon owner view: bookings, Google Maps setup |
| `app/api/assistant` | Gemini function-calling loop over `search_massage_places` and `check_partner_availability` |
| `app/api/call`, `app/api/call/twiml` | AI phone agent: start call, poll transcript, Twilio speech webhook |
| `lib/callAgent.ts` | phone agent brain: Claude decides each sentence (structured JSON turns) |
| `voice/call.mts`, `voice/find.mts`, `voice/countries.ts` | CLIs for Claude Code: place a call, find places; per-country telephony |
| `.claude/skills/massage-concierge/` | the Claude Code skill that ties it together |
| `lib/availability.ts` | slots per therapist + overflow alternatives |
| `lib/places.ts`, `lib/reviews.ts` | Google Places API (New) search and reviews |

## Before real users

This is a launch MVP. Still to do:
- **Database:** bookings and call state live in memory, so they reset on restart and are not shared between serverless instances. Move them to Postgres/Supabase.
- **Auth:** the dashboard is open and shows guest names and phones. Add salon logins.
- **Twilio (web app):** verify the `X-Twilio-Signature` header on the webhook. The CLI already does.
- **Salon onboarding:** add a form that creates a salon and looks up its `placeId`.
- **Notifications:** SMS or email confirmations.
- **Payments:** Stripe for Premium and Salon plans.
- **AI calls:** check local consent and disclosure laws for automated calls. The agent already says it is an AI.
