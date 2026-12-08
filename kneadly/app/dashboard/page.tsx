import Link from "next/link";
import { headers } from "next/headers";
import { SALONS, getSalon } from "@/lib/salons";
import { bookingsFor } from "@/lib/store";
import { slotsFor } from "@/lib/availability";

export const metadata = { title: "Salon dashboard · Kneadly" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ salon?: string }> }) {
  const sp = await searchParams;
  const salon = getSalon(sp.salon ?? "") ?? SALONS[0];
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host") ?? "localhost:3000"}`;
  const link = `${origin}/s/${salon.slug}`;
  const bookings = [...bookingsFor(salon.slug)].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const today = new Date().toISOString().slice(0, 10);
  const todaySlots = slotsFor(salon, today, 60);
  const load = Math.round((1 - todaySlots.filter((s) => s.free).length / Math.max(1, todaySlots.length)) * 100);

  return (
    <main className="wrap">
      <div className="salon-head">
        <div>
          <span className="pill">Salon dashboard · demo</span>
          <h1 style={{ fontSize: "2.2rem", marginTop: 10 }}>{salon.name}</h1>
          <div className="chips">
            {SALONS.map((s) => (
              <Link key={s.slug} href={`/dashboard?salon=${s.slug}`} className={`chip ${s.slug === salon.slug ? "on" : ""}`} style={{ textDecoration: "none" }}>{s.name}</Link>
            ))}
          </div>
        </div>
      </div>

      <div className="grid g3">
        <div className="card"><div className="small muted">Booked today</div><div className="price">{load}%</div></div>
        <div className="card"><div className="small muted">Google rating</div><div className="price">{salon.googleRating} <span>({salon.googleCount})</span></div></div>
        <div className="card"><div className="small muted">Bookings via Kneadly</div><div className="price">{bookings.length}</div></div>
      </div>

      <div className="grid g2" style={{ marginTop: 16 }}>
        <div className="card">
          <h3>Put a “Book” button on Google Maps</h3>
          <ol className="small" style={{ paddingLeft: 18 }}>
            <li>Open your <a href="https://business.google.com" target="_blank" rel="noreferrer">Google Business Profile</a>.</li>
            <li>Go to <b>Edit profile → Bookings</b> (or “Appointment links”).</li>
            <li>Paste your Kneadly link:</li>
          </ol>
          <code className="copy">{link}</code>
          <p className="small muted" style={{ marginTop: 10 }}>Within a few hours a <b>Book</b> button shows on your Maps listing. Guests land on your booking page with your Google reviews.</p>
          <Link href={`/s/${salon.slug}`} className="btn sm ghost">Preview booking page</Link>
        </div>
        <div className="card">
          <h3>Upcoming bookings</h3>
          {bookings.length === 0 ? (
            <p className="muted small">No Kneadly bookings yet. Make one on the <Link href={`/s/${salon.slug}`}>booking page</Link> and it shows up here.</p>
          ) : (
            <table>
              <thead><tr><th>When</th><th>Guest</th><th>Treatment</th><th>With</th></tr></thead>
              <tbody>
                {bookings.map((b) => (
                  <tr key={b.id}>
                    <td>{b.date} {b.time}</td>
                    <td>{b.name}<div className="small muted">{b.phone}</div></td>
                    <td>{salon.services.find((s) => s.id === b.serviceId)?.name}</td>
                    <td>{b.therapist}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </main>
  );
}
