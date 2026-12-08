"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Service, Slot } from "@/lib/types";
import { localDate, nowMinutes } from "@/lib/client";

type Props = {
  salon: { slug: string; name: string; currency: string; services: Service[]; therapists: number };
  initial: { date?: string; time?: string; service?: string };
};
type Alt = { slug: string; name: string; rating: number; reviews: number; distanceKm: number; time: string; exact: boolean; serviceId: string; serviceName: string; price: number; currency: string };
type Done = { booking: { date: string; time: string; therapist: string }; service: string; price: number; currency: string };

const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export default function BookingWidget({ salon, initial }: Props) {
  const days = useMemo(() => Array.from({ length: 10 }, (_, i) => localDate(i)), []);
  const [serviceId, setServiceId] = useState(salon.services.find((s) => s.id === initial.service)?.id ?? salon.services[0].id);
  const [date, setDate] = useState(initial.date && days.includes(initial.date) ? initial.date : days[0]);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [time, setTime] = useState<string | null>(initial.time ?? null);
  const [taken, setTaken] = useState<string | null>(null);
  const [alts, setAlts] = useState<Alt[] | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const [sending, setSending] = useState(false);
  const svc = salon.services.find((s) => s.id === serviceId)!;

  useEffect(() => {
    setSlots(null);
    fetch(`/api/availability?slug=${salon.slug}&date=${date}&service=${serviceId}`)
      .then((r) => r.json())
      .then((d: { slots: Slot[] }) => {
        const cutoff = date === localDate() ? nowMinutes() + 30 : -1;
        const list = d.slots.filter((s) => toMin(s.time) > cutoff);
        setSlots(list);
        setTime((t) => (t && list.find((s) => s.time === t && s.free) ? t : null));
      });
  }, [salon.slug, date, serviceId]);

  async function onBusy(t: string) {
    setTaken(t);
    setTime(null);
    setAlts(null);
    const r = await fetch(`/api/alternatives?slug=${salon.slug}&date=${date}&time=${t}&service=${serviceId}`);
    setAlts(((await r.json()) as { alternatives: Alt[] }).alternatives ?? []);
  }

  async function book() {
    setErr("");
    setSending(true);
    const r = await fetch("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug: salon.slug, serviceId, date, time, name, phone }),
    });
    const d = await r.json();
    setSending(false);
    if (!r.ok) return setErr(d.error ?? "Could not book");
    setDone(d as Done);
  }

  const freeCount = slots?.filter((s) => s.free).length ?? 0;

  if (done) {
    const start = `${done.booking.date.replaceAll("-", "")}T${done.booking.time.replace(":", "")}00`;
    const endMin = toMin(done.booking.time) + svc.minutes;
    const end = `${done.booking.date.replaceAll("-", "")}T${String(Math.floor(endMin / 60)).padStart(2, "0")}${String(endMin % 60).padStart(2, "0")}00`;
    const gcal = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`${done.service} at ${salon.name}`)}&dates=${start}/${end}`;
    return (
      <div className="ok">
        <h2>You’re booked ✅</h2>
        <p>
          <b>{done.service}</b> at {salon.name}<br />
          {new Date(done.booking.date + "T00:00").toLocaleDateString("en", { weekday: "long", day: "numeric", month: "long" })} at {done.booking.time} with {done.booking.therapist}<br />
          {done.currency}{done.price}, pay at the salon
        </p>
        <a className="btn" href={gcal} target="_blank" rel="noreferrer">Add to Google Calendar</a>
        <p className="small muted" style={{ marginTop: 14 }}>After your visit we’ll ask for a quick review. Verified reviews help others find the good ones.</p>
      </div>
    );
  }

  return (
    <div className="card">
      <span className="label" style={{ marginTop: 0 }}>1 · Treatment</span>
      {salon.services.map((s) => (
        <button key={s.id} className={`svc ${s.id === serviceId ? "on" : ""}`} onClick={() => setServiceId(s.id)}>
          <span>{s.name}</span>
          <b>{salon.currency}{s.price}</b>
        </button>
      ))}

      <span className="label">2 · Day</span>
      <div className="days">
        {days.map((d) => {
          const dt = new Date(d + "T00:00");
          return (
            <button key={d} className={`day ${d === date ? "on" : ""}`} onClick={() => { setDate(d); setTaken(null); setAlts(null); }}>
              <span className="small">{dt.toLocaleDateString("en", { weekday: "short" })}</span>
              <b>{dt.getDate()}</b>
            </button>
          );
        })}
      </div>

      <span className="label">3 · Time {slots && <span style={{ textTransform: "none", fontWeight: 400 }}>· {freeCount} free · tap a crossed-out time to see who’s free then</span>}</span>
      {!slots ? (
        <p className="muted small">Loading…</p>
      ) : slots.length === 0 ? (
        <p className="muted small">Closed for today. Pick another day.</p>
      ) : (
        <div className="slots">
          {slots.map((s) => (
            <button
              key={s.time}
              className={`slot ${s.free ? "" : "busy"} ${time === s.time ? "on" : ""}`}
              onClick={() => (s.free ? (setTime(s.time), setTaken(null), setAlts(null)) : onBusy(s.time))}
              title={s.free ? "Available" : "Taken: see nearby alternatives"}
            >
              {s.time}
            </button>
          ))}
        </div>
      )}

      {taken && (
        <div className="alt">
          <b>{taken} is taken at {salon.name}.</b>{" "}
          <span className="small muted">Great salons nearby, free around then:</span>
          {alts === null ? (
            <p className="small muted">Checking the neighbourhood…</p>
          ) : alts.length === 0 ? (
            <p className="small muted">Everyone nearby is full around {taken}. Try another time.</p>
          ) : (
            alts.map((a) => (
              <Link key={a.slug} className="row" href={`/s/${a.slug}?date=${date}&time=${a.time}&service=${a.serviceId}&from=${salon.slug}`}>
                <span>
                  <b>{a.name}</b> <span className="small muted">· {a.distanceKm} km · ★ {a.rating} ({a.reviews})</span>
                  <br />
                  <span className="small">{a.serviceName} · {a.currency}{a.price}</span>
                </span>
                <span className={`pill ${a.exact ? "" : "gray"}`}>{a.time}</span>
              </Link>
            ))
          )}
        </div>
      )}

      {time && (
        <>
          <span className="label">4 · Your details</span>
          <div className="grid" style={{ gap: 8 }}>
            <input className="input" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
            <input className="input" placeholder="Phone (for a reminder)" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <button className="btn clay" disabled={sending || !name.trim() || !phone.trim()} onClick={book}>
              Book {svc.name.split("·")[0].trim()} · {time} · {salon.currency}{svc.price}
            </button>
          </div>
          {err && <p className="err">{err}</p>}
        </>
      )}
    </div>
  );
}
