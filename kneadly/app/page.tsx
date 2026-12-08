import Link from "next/link";
import { SALONS } from "@/lib/salons";

export default function Home() {
  return (
    <main>
      <section className="wrap hero">
        <div>
          <span className="pill clay">AI massage concierge · powered by Gemini</span>
          <h1 style={{ marginTop: 14 }}>The massage everyone raves about, booked in two taps.</h1>
          <p className="lead">
            Kneadly is Calendly for massage salons, right inside Google Maps. Guests book instantly.
            If you’re full, we send them to a great salon nearby. And when nobody’s online, our AI picks up the phone and books for you.
          </p>
          <div className="cta">
            <Link href="/find" className="btn clay">📍 Find a great massage near me</Link>
            <Link href="/s/unknot-studio" className="btn ghost">See a salon booking page</Link>
          </div>
          <p className="small muted" style={{ marginTop: 14 }}>Free for people. No app, no sign-up.</p>
        </div>
        <div className="mock" aria-hidden>
          <div className="bubble me">I’m in Bairro Alto, back is killing me. Where’s a really good deep tissue tonight?</div>
          <div className="bubble ai">{`1. Unknot Studio: 4.9★ from 612 reviews, 0.4 km. People say “found knots I didn't know I had”. Full at 19:00 though.
2. Deep Tide Bodywork: 4.8★ from 377 reviews, 0.9 km, free at 19:00 · instant booking
3. Oro Spa: 4.5★, 1.0 km, ask for Lucas for deep pressure.`}</div>
          <div className="bubble me">Book Deep Tide at 19</div>
          <div className="bubble ai">Done ✅ Deep tissue · 60 min, today 19:00 with Rita. See you there.</div>
        </div>
      </section>

      <section className="wrap section steps">
        <h2>How it works</h2>
        <div className="grid g3" style={{ marginTop: 20 }}>
          <div className="card">
            <h3>Ask like a friend</h3>
            <p className="muted">Share your location and say what hurts. Kneadly reads the Google reviews for you and ranks places by real quality, not just stars: a 4.9 with 8 reviews doesn’t beat a 4.7 with 900.</p>
          </div>
          <div className="card">
            <h3>Book instantly</h3>
            <p className="muted">Partner salons show live slots. Pick a time, leave your name, done. Your booking goes straight into the salon’s calendar.</p>
          </div>
          <div className="card">
            <h3>Full? We’ve got you.</h3>
            <p className="muted">Your slot is taken? We show the closest equally good salon free at that time. Not on Kneadly? Premium’s AI phones them and books for you.</p>
          </div>
        </div>
      </section>

      <section className="wrap section" id="salons">
        <div className="grid g2" style={{ alignItems: "center" }}>
          <div>
            <span className="pill">For salons</span>
            <h2 style={{ marginTop: 12 }}>Turn Google Maps views into booked appointments.</h2>
            <p className="muted">
              Paste your Kneadly link as the <b>Booking link</b> in your Google Business Profile, and a “Book” button appears on your Maps listing.
              Your Google rating and reviews show up on your booking page automatically.
            </p>
            <ul className="muted">
              <li>Booking page with live availability per therapist</li>
              <li>Google reviews synced, plus verified reviews after each visit</li>
              <li>Overflow network: when you’re full, guests go to a partner, and theirs come to you</li>
            </ul>
            <Link href="/dashboard" className="btn">Open the salon dashboard</Link>
          </div>
          <div className="card">
            <h3>Demo salons in Lisbon</h3>
            {SALONS.map((s) => (
              <div key={s.slug} className="review" style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
                <div>
                  <b>{s.name}</b>
                  <div className="small muted">{s.tagline}</div>
                </div>
                <Link href={`/s/${s.slug}`} className="btn sm ghost">Book</Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="wrap section" id="pricing">
        <h2>Pricing</h2>
        <div className="grid g3" style={{ marginTop: 20 }}>
          <div className="card">
            <span className="pill gray">For people</span>
            <h3 style={{ marginTop: 10 }}>Free</h3>
            <div className="price">$0</div>
            <ul>
              <li>AI concierge: “where’s a great massage near me?”</li>
              <li>Review-aware ranking</li>
              <li>Instant booking at partner salons</li>
            </ul>
            <Link href="/find" className="btn ghost">Try it</Link>
          </div>
          <div className="card featured">
            <span className="pill clay">For people</span>
            <h3 style={{ marginTop: 10 }}>Premium</h3>
            <div className="price">$6.99<span> / month</span></div>
            <ul>
              <li>Everything in Free</li>
              <li><b>AI phone agent</b> calls any salon and books for you</li>
              <li>Negotiates a nearby time if yours is taken</li>
              <li>Any language the salon speaks</li>
            </ul>
            <Link href="/find" className="btn clay">Start free trial</Link>
          </div>
          <div className="card">
            <span className="pill">For salons</span>
            <h3 style={{ marginTop: 10 }}>Salon</h3>
            <div className="price">$29<span> / month</span></div>
            <ul>
              <li>Booking page + Google Maps “Book” button</li>
              <li>Google reviews sync</li>
              <li>Overflow network referrals</li>
              <li>0% commission on your own guests</li>
            </ul>
            <Link href="/dashboard" className="btn ghost">List my salon</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
