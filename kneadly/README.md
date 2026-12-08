# kneadly

**Calendly for massage, booked straight from Google Maps, with an AI concierge.**

- **Free, for people:** share your location, ask “where’s a great massage near me?” in any language. Gemini searches Google Maps, reads the reviews, and ranks places by real quality (a 4.9 with 8 reviews does not beat a 4.7 with 900).
- **For salons:** a booking page with live slots per therapist. Paste it as the *Booking link* in a Google Business Profile and a **Book** button appears on Google Maps. Google rating and reviews are pulled in automatically.
- **Overflow network:** tap a taken time and Kneadly shows the nearest partner salon with the same kind of treatment free at that time.
- **Premium:** an AI phone agent (Twilio + Gemini) calls any salon, says it’s an AI assistant, and books for you. It negotiates a nearby time if yours is taken.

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
| `GEMINI_API_KEY` (+ optional `GEMINI_MODEL`, default `gemini-flash-latest`) | AI concierge with function calling, AI phone agent |
| `GOOGLE_MAPS_API_KEY` (Places API, New) | real nearby places + live Google reviews for salons with a `placeId` |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`, `PUBLIC_BASE_URL` | real outbound calls |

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
| `lib/availability.ts` | slots per therapist + overflow alternatives |
| `lib/places.ts`, `lib/reviews.ts` | Google Places API (New) search and reviews |

## Before real users

This is a launch MVP. Still to do:
- **Database:** bookings and call state live in memory, so they reset on restart and are not shared between serverless instances. Move them to Postgres/Supabase.
- **Auth:** the dashboard is open and shows guest names and phones. Add salon logins.
- **Twilio:** verify the `X-Twilio-Signature` header on the webhook.
- **Salon onboarding:** add a form that creates a salon and looks up its `placeId`.
- **Notifications:** SMS or email confirmations.
- **Payments:** Stripe for Premium and Salon plans.
- **AI calls:** check local consent and disclosure laws for automated calls. The agent already says it is an AI.
