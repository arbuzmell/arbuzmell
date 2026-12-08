import { generate, hasGemini, textOf, type Content } from "./gemini";

/**
 * Premium: an AI agent that phones a salon (any salon, not only partners) and books for you.
 * Real mode: Twilio Programmable Voice + speech <Gather> loop, Gemini decides what to say.
 * Demo mode: a scripted call so the flow can be shown without a phone number.
 */
export type CallRequest = {
  placeName: string;
  phone: string;
  service: string;
  date: string;
  time: string;
  flexMinutes: number;
  customerName: string;
  language: string; // BCP-47, e.g. en-US, pt-PT, ru-RU
};

export type Line = { who: "agent" | "salon"; text: string };
export type CallStatus = "dialing" | "in-progress" | "booked" | "declined" | "failed";

export type Call = {
  id: string;
  req: CallRequest;
  transcript: Line[];
  status: CallStatus;
  outcome?: string;
  demo: boolean;
  startedAt: number;
  script?: Line[];
};

const g = globalThis as unknown as { __kneadlyCalls?: Map<string, Call> };
const calls: Map<string, Call> = (g.__kneadlyCalls ??= new Map());

const twilioReady = () =>
  !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER && process.env.PUBLIC_BASE_URL) && hasGemini();

export async function startCall(req: CallRequest): Promise<Call> {
  const id = Math.random().toString(36).slice(2, 12);
  const call: Call = { id, req, transcript: [], status: "dialing", demo: !twilioReady(), startedAt: Date.now() };
  calls.set(id, call);

  if (call.demo) {
    call.script = demoScript(req);
    return call;
  }

  const base = process.env.PUBLIC_BASE_URL!.replace(/\/$/, "");
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const form = new URLSearchParams({
    To: req.phone,
    From: process.env.TWILIO_FROM_NUMBER!,
    Url: `${base}/api/call/twiml?id=${id}`,
    StatusCallback: `${base}/api/call/twiml?id=${id}&event=status`,
    Timeout: "25",
  });
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls.json`, {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form,
  });
  if (!res.ok) {
    call.status = "failed";
    call.outcome = `Could not place the call (${res.status}).`;
  }
  return call;
}

export function getCall(id: string): Call | undefined {
  const call = calls.get(id);
  if (call?.demo && call.script) {
    // reveal the scripted conversation progressively, like a live call
    const elapsed = Date.now() - call.startedAt;
    const n = Math.min(call.script.length, Math.max(0, Math.floor((elapsed - 1500) / 2300)));
    call.transcript = call.script.slice(0, n);
    call.status = n === 0 ? "dialing" : n < call.script.length ? "in-progress" : "booked";
    if (call.status === "booked") call.outcome = `Booked: ${call.req.service} on ${call.req.date} at ${shift(call.req.time, 30)} under ${call.req.customerName}.`;
  }
  return call;
}

function shift(t: string, m: number) {
  const [h, mm] = t.split(":").map(Number);
  const x = h * 60 + mm + m;
  return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
}

function demoScript(r: CallRequest): Line[] {
  return [
    { who: "salon", text: `Hello, ${r.placeName}, how can I help?` },
    { who: "agent", text: `Hi! I'm Kneadly, an AI assistant calling on behalf of ${r.customerName}. Could I book a ${r.service} on ${r.date} at ${r.time}?` },
    { who: "salon", text: `Let me check… ${r.time} is taken, sorry. I could do ${shift(r.time, 30)}.` },
    { who: "agent", text: `${shift(r.time, 30)} works. The booking is for ${r.customerName}. What's the price, and should they bring anything?` },
    { who: "salon", text: "Yes, that's our standard price. Just come five minutes early. See you then!" },
    { who: "agent", text: `Perfect: ${r.service}, ${r.date} at ${shift(r.time, 30)}, for ${r.customerName}. Thank you, have a great day!` },
  ];
}

// ---- real call turn handling (called from the Twilio webhook) ----

function systemFor(r: CallRequest) {
  return `You are Kneadly, an AI assistant on a live phone call with the reception of "${r.placeName}", a massage salon.
Goal: book "${r.service}" on ${r.date} at ${r.time} for ${r.customerName}. Any time within ±${r.flexMinutes} minutes is acceptable; otherwise politely decline.
Rules: in your first sentence say you are an AI assistant calling on behalf of a client. Speak ${r.language}. Short sentences, one question at a time, natural and polite.
Never invent personal data beyond the client's name. If asked for a phone number, say the client will confirm by message.
Reply ONLY as JSON: {"say": string, "done": boolean, "outcome": "booked" | "declined" | "continue", "summary": string}.
Set done=true after you confirmed the final details and said goodbye, or if booking is impossible.`;
}

export async function nextTurn(id: string, heard?: string): Promise<{ say: string; done: boolean } | undefined> {
  const call = calls.get(id);
  if (!call) return undefined;
  call.status = "in-progress";
  if (heard) call.transcript.push({ who: "salon", text: heard });

  const contents: Content[] = call.transcript.map((l) => ({
    role: l.who === "agent" ? "model" : "user",
    parts: [{ text: l.who === "agent" ? JSON.stringify({ say: l.text }) : l.text }],
  }));
  if (!contents.length) contents.push({ role: "user", parts: [{ text: "(The receptionist picked up and is silent. Start the conversation.)" }] });

  try {
    const out = await generate({ system: systemFor(call.req), contents, json: true, temperature: 0.4 });
    const parsed = JSON.parse(textOf(out)) as { say: string; done: boolean; outcome: string; summary?: string };
    call.transcript.push({ who: "agent", text: parsed.say });
    if (parsed.done) {
      call.status = parsed.outcome === "booked" ? "booked" : "declined";
      call.outcome = parsed.summary;
    }
    return { say: parsed.say, done: parsed.done };
  } catch {
    call.status = "failed";
    call.outcome = "The agent hit an error and hung up politely.";
    return { say: "Sorry, I'll call back later. Goodbye!", done: true };
  }
}

export function markStatus(id: string, twilioStatus: string) {
  const call = calls.get(id);
  if (!call) return;
  if (["busy", "no-answer", "failed", "canceled"].includes(twilioStatus)) {
    call.status = "failed";
    call.outcome = `Salon did not pick up (${twilioStatus}).`;
  } else if (twilioStatus === "completed" && call.status === "in-progress") {
    call.status = "declined";
    call.outcome ??= "Call ended before a booking was confirmed.";
  }
}
