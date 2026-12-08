import { notFound } from "next/navigation";
import { getSalon } from "@/lib/salons";
import { googleReviews } from "@/lib/reviews";
import BookingWidget from "./BookingWidget";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const salon = getSalon((await params).slug);
  return { title: salon ? `Book ${salon.name} · Kneadly` : "Kneadly" };
}

export default async function SalonPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ date?: string; time?: string; service?: string; from?: string }>;
}) {
  const salon = getSalon((await params).slug);
  if (!salon) notFound();
  const sp = await searchParams;
  const g = await googleReviews(salon);
  const from = sp.from ? getSalon(sp.from) : undefined;

  return (
    <main className="wrap">
      <div className="salon-head">
        <div>
          {from && <div className="notice">{from.name} was full, so we found you a spot here. Same idea, just as loved.</div>}
          <h1 style={{ fontSize: "2.4rem" }}>{salon.name}</h1>
          <div className="muted">{salon.tagline}</div>
          <div className="small muted" style={{ marginTop: 6 }}>{salon.address} · Open {salon.open}:00–{salon.close}:00</div>
        </div>
        <a
          className="card"
          style={{ padding: "12px 18px", textDecoration: "none", textAlign: "right" }}
          href={g.mapsUrl ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(salon.name + " " + salon.address)}`}
          target="_blank"
          rel="noreferrer"
        >
          <div style={{ fontSize: "1.8rem", fontFamily: "var(--serif)", fontWeight: 700 }}>
            {g.rating.toFixed(1)} <span className="stars" style={{ fontSize: "1.1rem" }}>★★★★★</span>
          </div>
          <div className="small muted">{g.count.toLocaleString("en")} Google reviews{g.live ? " · live" : ""}</div>
        </a>
      </div>

      <div className="book">
        <BookingWidget
          salon={{ slug: salon.slug, name: salon.name, currency: salon.currency, services: salon.services, therapists: salon.therapists.length }}
          initial={{ date: sp.date, time: sp.time, service: sp.service }}
        />
        <div className="card">
          <h3>What people say</h3>
          <p className="small muted">From Google Maps{g.live ? "" : " (cached)"}</p>
          {g.reviews.slice(0, 5).map((r, i) => (
            <div key={i} className="review">
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <b>{r.author}</b>
                <span className="small muted">{r.when}</span>
              </div>
              <div className="stars small">{"★".repeat(Math.round(r.rating))}</div>
              <div className="small">{r.text}</div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
