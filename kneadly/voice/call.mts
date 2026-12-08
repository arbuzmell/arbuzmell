/**
 * Kneadly phone agent, CLI edition. Claude Code (or you) runs it; it places one call,
 * prints the conversation live, and ends with a single `RESULT {json}` line.
 *
 *   npx tsx voice/call.mts --to +351210000101 --place "Unknot Studio" \
 *     --service "Deep tissue, 60 min" --date 2026-12-09 --time 19:00 --flex 60 --name "Alex"
 *
 * Pipeline: Twilio dials (its network or your SIP trunk via BYOC) -> Twilio speech recognition
 * -> Claude decides the next sentence (lib/callAgent.ts) -> Twilio text-to-speech.
 * Modes:
 *   (default)   real call. Needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, a caller ID and a public URL
 *               (PUBLIC_BASE_URL, --public-url, or `cloudflared` installed for an automatic tunnel).
 *   --simulate  no phone: Claude plays the receptionist (--scenario), Claude plays the agent.
 *   --scripted  no phone, no Claude: canned conversation, to test the plumbing.
 *   --no-dial   start the webhook server and print its URL, but place no call (debugging).
 */
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { agentTurn, receptionistTurn, type Brief, type Line, type Turn } from "../lib/callAgent";
import { countryFor, telephonyFor } from "./countries";

const here = path.dirname(fileURLToPath(import.meta.url));

const { values: a } = parseArgs({
  options: {
    to: { type: "string" },
    place: { type: "string" },
    service: { type: "string", default: "60 minute massage" },
    date: { type: "string" },
    time: { type: "string" },
    flex: { type: "string", default: "60" },
    name: { type: "string" },
    notes: { type: "string" },
    country: { type: "string" },
    language: { type: "string" },
    simulate: { type: "boolean", default: false },
    scenario: { type: "string", default: "The requested time is taken, but 30 minutes later is free." },
    scripted: { type: "boolean", default: false },
    port: { type: "string", default: "8787" },
    "public-url": { type: "string" },
    "max-minutes": { type: "string", default: "6" },
    "no-dial": { type: "boolean", default: false },
  },
});

function fail(msg: string, code = 2): never {
  console.error(`error: ${msg}`);
  process.exit(code);
}

for (const k of ["to", "place", "date", "time", "name"] as const) if (!a[k]) fail(`--${k} is required`);
if (!/^\d{4}-\d{2}-\d{2}$/.test(a.date!)) fail("--date must be YYYY-MM-DD");
if (!/^\d{2}:\d{2}$/.test(a.time!)) fail("--time must be HH:MM");

const country = countryFor(a.to!, a.country);
const brief: Brief = {
  placeName: a.place!,
  service: a.service!,
  date: a.date!,
  time: a.time!,
  flexMinutes: Number(a.flex) || 60,
  customerName: a.name!,
  language: a.language || country?.language || "en-US",
  notes: a.notes,
};

const transcript: Line[] = [];
let lastTurn: Turn | undefined;
const startedAt = new Date();
const say = (who: Line["who"], text: string) => {
  transcript.push({ who, text });
  console.log(`[${who === "agent" ? "kneadly" : "salon"}] ${text}`);
};

function finish(status: string, extra: Record<string, unknown> = {}): never {
  const outcome = lastTurn?.done ? lastTurn.outcome : status === "completed" ? "incomplete" : status;
  const result = {
    outcome, // booked | declined | voicemail | incomplete | no-answer | busy | failed | canceled
    booked_time: lastTurn?.booked_time ?? null,
    summary: lastTurn?.summary || "",
    status,
    brief,
    country: country?.code ?? null,
    transcript,
    startedAt: startedAt.toISOString(),
    endedAt: new Date().toISOString(),
    ...extra,
  };
  const dir = path.join(here, "calls");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${startedAt.toISOString().replace(/[:.]/g, "-")}-${brief.placeName.replace(/\W+/g, "-").toLowerCase()}.json`);
  fs.writeFileSync(file, JSON.stringify(result, null, 2));
  console.log(`RESULT ${JSON.stringify({ ...result, transcript: undefined, file })}`);
  tunnel?.kill();
  process.exit(0);
}

// ---------- scripted agent (plumbing tests only) ----------
const SCRIPT: Turn[] = [
  { say: `Hi, I'm Kneadly, an AI assistant calling for a client. Could I book ${brief.service} on ${brief.date} at ${brief.time} for ${brief.customerName}?`, done: false, outcome: "continue", booked_time: null, summary: "" },
  { say: `Great, so that's ${brief.service} on ${brief.date} at ${brief.time} for ${brief.customerName}. Thank you, goodbye!`, done: true, outcome: "booked", booked_time: brief.time, summary: `Booked ${brief.service} on ${brief.date} at ${brief.time} (scripted test).` },
];
let scriptIdx = 0;
async function nextAgentTurn(mode: "live" | "voicemail" = "live"): Promise<Turn> {
  if (a.scripted || process.env.KNEADLY_SCRIPTED_AGENT) return SCRIPT[Math.min(scriptIdx++, SCRIPT.length - 1)];
  return agentTurn(brief, transcript, mode);
}

// ---------- simulation: no phone line ----------
async function simulate() {
  console.log(`(simulation: ${a.scripted ? "scripted" : "Claude vs Claude"} · ${brief.language} · scenario: ${a.scenario})`);
  if (a.scripted) {
    say("salon", `Hello, ${brief.placeName}.`);
    lastTurn = await nextAgentTurn();
    say("agent", lastTurn.say);
    say("salon", "Yes, that's free. Booked!");
    lastTurn = await nextAgentTurn();
    say("agent", lastTurn.say);
    finish("completed", { simulated: true });
  }
  for (let i = 0; i < 14; i++) {
    const r = await receptionistTurn(brief, transcript, a.scenario!);
    say("salon", r.say);
    lastTurn = await agentTurn(brief, transcript);
    say("agent", lastTurn.say);
    if (lastTurn.done || r.hangup) break;
  }
  finish("completed", { simulated: true });
}

// ---------- real call over Twilio ----------
const SID = process.env.TWILIO_ACCOUNT_SID;
const TOKEN = process.env.TWILIO_AUTH_TOKEN;
const tel = telephonyFor(country);
let tunnel: ChildProcess | undefined;
let publicUrl = (a["public-url"] || process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");
let silences = 0;

const esc = (s: string) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
const voiceAttr = tel.voice ? ` voice="${esc(tel.voice)}"` : "";
const sayXml = (t: string) => `<Say language="${esc(brief.language)}"${voiceAttr}>${esc(t)}</Say>`;
const gatherXml = (inner = "") =>
  `<Gather input="speech" language="${esc(brief.language)}" speechTimeout="auto" timeout="6" actionOnEmptyResult="true" action="${esc(publicUrl)}/twiml?step=heard" method="POST">${inner}</Gather>`;
const twiml = (body: string) => `<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`;

/** https://www.twilio.com/docs/usage/security#validating-requests */
function validTwilio(url: string, params: URLSearchParams, signature: string | undefined) {
  if (!TOKEN || !signature) return false;
  const data = url + [...params.keys()].sort().map((k) => k + params.get(k)).join("");
  const expected = crypto.createHmac("sha1", TOKEN).update(data).digest("base64");
  return expected.length === signature.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}

async function handle(step: string, p: URLSearchParams): Promise<string> {
  if (step === "answer") {
    const answeredBy = p.get("AnsweredBy") ?? "";
    if (answeredBy.startsWith("machine") || answeredBy === "fax") {
      lastTurn = await nextAgentTurn("voicemail");
      say("agent", lastTurn.say);
      return twiml(`${sayXml(lastTurn.say)}<Hangup/>`);
    }
    // outbound etiquette: the salon speaks first ("Hello, Unknot Studio")
    return twiml(gatherXml());
  }
  // step === "heard"
  const heard = (p.get("SpeechResult") ?? "").trim();
  if (heard) {
    silences = 0;
    say("salon", heard);
  } else if (++silences >= 3) {
    lastTurn = { say: "I can't hear anyone, I'll try again later. Goodbye!", done: true, outcome: "declined", booked_time: null, summary: "Line was silent; hung up." };
    say("agent", lastTurn.say);
    return twiml(`${sayXml(lastTurn.say)}<Hangup/>`);
  }
  try {
    lastTurn = await nextAgentTurn();
  } catch (e) {
    console.error(`agent error: ${e instanceof Error ? e.message : e}`);
    lastTurn = { say: "Sorry, I'll call back later. Goodbye!", done: true, outcome: "declined", booked_time: null, summary: "Agent error; ended the call." };
  }
  say("agent", lastTurn.say);
  // <Say> inside <Gather>: the receptionist can interrupt the agent mid-sentence
  return twiml(lastTurn.done ? `${sayXml(lastTurn.say)}<Hangup/>` : gatherXml(sayXml(lastTurn.say)));
}

function startServer(port: number) {
  return new Promise<void>((resolve) => {
    http
      .createServer(async (req, res) => {
        const url = new URL(req.url ?? "/", "http://local");
        let body = "";
        for await (const chunk of req) body += chunk;
        const params = new URLSearchParams(body);
        if (TOKEN && !validTwilio(publicUrl + url.pathname + url.search, params, req.headers["x-twilio-signature"] as string | undefined)) {
          res.writeHead(403).end();
          return;
        }
        if (url.pathname === "/status") {
          res.writeHead(204).end();
          const s = params.get("CallStatus") ?? "";
          if (["completed", "busy", "no-answer", "failed", "canceled"].includes(s)) finish(s, { callSid: params.get("CallSid") });
          return;
        }
        if (url.pathname === "/twiml") {
          const xml = await handle(url.searchParams.get("step") ?? "heard", params);
          res.writeHead(200, { "Content-Type": "text/xml" }).end(xml);
          return;
        }
        res.writeHead(404).end();
      })
      .listen(port, resolve);
  });
}

function startTunnel(port: number) {
  return new Promise<string>((resolve, reject) => {
    tunnel = spawn("cloudflared", ["tunnel", "--url", `http://localhost:${port}`], { stdio: ["ignore", "pipe", "pipe"] });
    tunnel.on("error", () => reject(new Error("no public URL: set PUBLIC_BASE_URL / --public-url, or install cloudflared for an automatic tunnel")));
    const onData = (d: Buffer) => {
      const m = d.toString().match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
      if (m) resolve(m[0]);
    };
    tunnel.stdout?.on("data", onData);
    tunnel.stderr?.on("data", onData);
    setTimeout(() => reject(new Error("tunnel did not come up in 30s")), 30000);
  });
}

async function realCall() {
  if (!a["no-dial"] && (!SID || !TOKEN)) fail("TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN are required for a real call (or use --simulate)");
  if (!a["no-dial"] && !tel.from) fail(`no caller ID: set TWILIO_FROM_${country?.code ?? "XX"} or TWILIO_FROM_NUMBER`);
  const port = Number(a.port);
  await startServer(port);
  if (!publicUrl) {
    publicUrl = await startTunnel(port).catch((e: Error) => fail(e.message));
    await new Promise((r) => setTimeout(r, 4000)); // let the tunnel's DNS propagate
  }
  if (a["no-dial"]) {
    console.log(`(no-dial: webhook server ready at ${publicUrl}/twiml?step=answer)`);
    return;
  }
  const form = new URLSearchParams({
    To: a.to!,
    From: tel.from!,
    Url: `${publicUrl}/twiml?step=answer`,
    StatusCallback: `${publicUrl}/status`,
    MachineDetection: "DetectMessageEnd",
    Timeout: "30",
  });
  if (tel.byoc) form.set("Byoc", tel.byoc);
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${SID}/Calls.json`, {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(`${SID}:${TOKEN}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
    body: form,
  });
  if (!res.ok) finish("failed", { error: `Twilio ${res.status}: ${(await res.text()).slice(0, 300)}` });
  console.log(`(calling ${a.to} from ${tel.from}${tel.byoc ? " via BYOC trunk" : ""} · ${brief.language})`);
  setTimeout(() => finish("timeout"), Number(a["max-minutes"]) * 60_000);
}

if (a.simulate || a.scripted) await simulate();
else await realCall();
