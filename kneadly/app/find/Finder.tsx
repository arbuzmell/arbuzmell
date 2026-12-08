"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Place } from "@/lib/types";
import { localDate } from "@/lib/client";

type Msg = { role: "user" | "assistant"; text: string };
type Loc = { lat: number; lng: number; label: string };

const DEMO: Loc = { lat: 38.7139, lng: -9.1394, label: "Lisbon (demo)" };
const SUGGESTIONS = [
  "Best deep tissue massage near me",
  "Thai massage open now, under 60€",
  "Something relaxing for two tonight",
  "Где тут пиздатый массаж спины?",
];

export default function Finder() {
  const [loc, setLoc] = useState<Loc | null>(null);
  const [locErr, setLocErr] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [places, setPlaces] = useState<Place[]>([]);
  const [source, setSource] = useState<string>("");
  const [mode, setMode] = useState<string>("");
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [msgs, busy]);

  function shareLocation() {
    setLocErr("");
    if (!navigator.geolocation) return setLocErr("Your browser can’t share location. Use the demo city.");
    navigator.geolocation.getCurrentPosition(
      (p) => setLoc({ lat: p.coords.latitude, lng: p.coords.longitude, label: "your location" }),
      () => setLocErr("Location blocked. You can try the demo city instead."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function send(text: string) {
    if (!text.trim() || !loc || busy) return;
    const next: Msg[] = [...msgs, { role: "user", text: text.trim() }];
    setMsgs(next);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next, lat: loc.lat, lng: loc.lng, today: localDate() }),
      });
      const data = (await res.json()) as { reply: string; places: Place[]; source?: string; mode?: string };
      setMsgs([...next, { role: "assistant", text: data.reply }]);
      if (data.places?.length) setPlaces(data.places);
      setSource(data.source ?? "");
      setMode(data.mode ?? "");
    } catch {
      setMsgs([...next, { role: "assistant", text: "Something went wrong. Try again?" }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="chat" style={{ marginTop: 20 }}>
      <div className="card">
        {!loc ? (
          <div style={{ textAlign: "center", padding: "40px 10px" }}>
            <div style={{ fontSize: 40 }}>📍</div>
            <h3>First, where are you?</h3>
            <p className="muted small">We only use it to search around you. Nothing is stored.</p>
            <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
              <button className="btn clay" onClick={shareLocation}>Share my location</button>
              <button className="btn ghost" onClick={() => setLoc(DEMO)}>Try demo city (Lisbon)</button>
            </div>
            {locErr && <p className="err">{locErr}</p>}
          </div>
        ) : (
          <>
            <div className="small muted">📍 Searching around {loc.label} · <button className="chip" style={{ padding: "2px 8px" }} onClick={() => setLoc(null)}>change</button></div>
            <div className="chat-log" ref={logRef}>
              {msgs.length === 0 && (
                <div style={{ padding: "30px 0" }}>
                  <p className="muted">Try one of these:</p>
                  <div className="chips">
                    {SUGGESTIONS.map((s) => (
                      <button key={s} className="chip" onClick={() => send(s)}>{s}</button>
                    ))}
                  </div>
                </div>
              )}
              {msgs.map((m, i) => (
                <div key={i} className={`bubble ${m.role === "user" ? "me" : "ai"}`}>{m.text}</div>
              ))}
              {busy && <div className="bubble ai muted">Reading reviews around you…</div>}
            </div>
            <form className="chat-form" onSubmit={(e) => { e.preventDefault(); send(input); }}>
              <input className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="e.g. deep tissue for my lower back, tonight after 7" />
              <button className="btn clay" disabled={busy || !input.trim()}>Ask</button>
            </form>
          </>
        )}
      </div>

      <aside>
        {(source === "demo" || mode === "demo") && places.length > 0 && (
          <div className="notice">
            Demo mode{source === "demo" ? ": sample places" : ""}{mode === "demo" ? ", template replies" : ""}. Add <code>GOOGLE_MAPS_API_KEY</code> and <code>GEMINI_API_KEY</code> for the real thing.
          </div>
        )}
        {places.length === 0 ? (
          <div className="card muted small">Places will show up here, ranked by how good they really are.</div>
        ) : (
          places.map((p) => <PlaceCard key={p.id} p={p} />)
        )}
      </aside>
    </div>
  );
}

function PlaceCard({ p }: { p: Place }) {
  const [calling, setCalling] = useState(false);
  return (
    <div className="place">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <h4>{p.name}</h4>
        {p.partnerSlug ? <span className="pill">Instant booking</span> : p.openNow === false ? <span className="pill gray">Closed</span> : null}
      </div>
      <div className="meta">
        <span className="stars">★</span> {p.rating ?? "–"} ({p.reviews ?? 0}) · {p.distanceKm} km{p.openNow ? " · open now" : ""}
      </div>
      {p.snippet && <div className="quote">“{p.snippet}”</div>}
      <div className="acts">
        {p.partnerSlug ? (
          <Link className="btn sm clay" href={`/s/${p.partnerSlug}`}>Book now</Link>
        ) : p.phone ? (
          <button className="btn sm clay" onClick={() => setCalling((v) => !v)}>📞 AI: call & book</button>
        ) : null}
        {p.mapsUrl && <a className="btn sm ghost" href={p.mapsUrl} target="_blank" rel="noreferrer">Google Maps</a>}
      </div>
      {calling && p.phone && <CallPanel place={p} />}
    </div>
  );
}

type CallState = { status: string; transcript: { who: string; text: string }[]; outcome?: string; demo?: boolean };

function CallPanel({ place }: { place: Place }) {
  const [name, setName] = useState("");
  const [date, setDate] = useState(localDate());
  const [time, setTime] = useState("19:00");
  const [service, setService] = useState("60 minute massage");
  const [id, setId] = useState<string | null>(null);
  const [state, setState] = useState<CallState | null>(null);

  useEffect(() => {
    if (!id) return;
    const t = setInterval(async () => {
      const r = await fetch(`/api/call?id=${id}`);
      if (!r.ok) return;
      const s = (await r.json()) as CallState;
      setState(s);
      if (["booked", "declined", "failed"].includes(s.status)) clearInterval(t);
    }, 1200);
    return () => clearInterval(t);
  }, [id]);

  async function start() {
    const r = await fetch("/api/call", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ placeName: place.name, phone: place.phone, date, time, service, customerName: name, language: navigator.language || "en-US" }),
    });
    const d = (await r.json()) as { id: string; demo: boolean; status: string };
    setId(d.id);
    setState({ status: d.status, transcript: [], demo: d.demo });
  }

  if (!id) {
    return (
      <div style={{ marginTop: 12 }}>
        <span className="pill clay">Premium</span>
        <p className="small muted" style={{ margin: "6px 0" }}>Our AI phones {place.name}, says it’s an assistant, and books for you.</p>
        <div className="grid" style={{ gap: 8 }}>
          <input className="input" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
          <input className="input" placeholder="What massage" value={service} onChange={(e) => setService(e.target.value)} />
          <div style={{ display: "flex", gap: 8 }}>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
          <button className="btn clay" disabled={!name.trim()} onClick={start}>Call {place.phone}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="call">
      <div className="small">
        {["dialing", "in-progress"].includes(state?.status ?? "") && <span className="dot" />}
        {state?.status === "dialing" ? `Calling ${place.phone}…` : state?.status === "in-progress" ? "On the call" : state?.status === "booked" ? "✅ Booked" : state?.status === "declined" ? "No booking" : "Call ended"}
        {state?.demo && <span style={{ opacity: 0.6 }}> · demo call</span>}
      </div>
      {state?.transcript.map((l, i) => (
        <div key={i} className="line"><span className="who">{l.who === "agent" ? "Kneadly AI" : place.name}</span>{l.text}</div>
      ))}
      {state?.outcome && <div className="line" style={{ marginTop: 10, color: "#bfe3b5" }}>{state.outcome}</div>}
    </div>
  );
}
