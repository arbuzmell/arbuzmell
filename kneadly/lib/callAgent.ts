import Anthropic from "@anthropic-ai/sdk";

/**
 * The phone agent's brain. One call = one turn: given what the salon said so far,
 * Claude decides the next sentence to speak. Telephony (SIP/Twilio), speech-to-text
 * and text-to-speech live outside this module.
 */

export type Brief = {
  placeName: string;
  service: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  flexMinutes: number;
  customerName: string;
  /** BCP-47, the language the agent speaks on the call */
  language: string;
  /** anything else the customer wants: therapist gender, pressure, budget, ... */
  notes?: string;
};

export type Line = { who: "agent" | "salon"; text: string };

export type Turn = {
  say: string;
  done: boolean;
  outcome: "booked" | "declined" | "continue" | "voicemail";
  booked_time: string | null;
  summary: string;
};

export const CALL_MODEL = process.env.KNEADLY_CALL_MODEL || "claude-opus-5-5";

let client: Anthropic | undefined;
const anthropic = () => (client ??= new Anthropic());

const TURN_SCHEMA = {
  type: "object",
  properties: {
    say: { type: "string", description: "Exactly what to say out loud next. One or two short sentences." },
    done: { type: "boolean", description: "true once the call should end after saying this" },
    outcome: { type: "string", enum: ["booked", "declined", "continue", "voicemail"] },
    booked_time: { type: ["string", "null"], description: "HH:MM if a booking was confirmed, else null" },
    summary: { type: "string", description: "One line for the customer: what happened. Empty while continuing." },
  },
  required: ["say", "done", "outcome", "booked_time", "summary"],
  additionalProperties: false,
} as const;

function system(b: Brief, mode: "live" | "voicemail") {
  const common = `You are Kneadly, an AI assistant phoning the massage salon "${b.placeName}" on behalf of a client.
Booking wanted: "${b.service}" on ${b.date} at ${b.time} for ${b.customerName}. Any start within ±${b.flexMinutes} minutes of ${b.time} on that date is acceptable; anything else, politely decline.
${b.notes ? `Client preferences: ${b.notes}\n` : ""}Speak ${b.language} only. This is a phone call: short, natural sentences, one question at a time, no lists, no emojis, no markdown.
Say you are an AI assistant calling for a client in your first sentence. If asked to stop calling or for a human, apologise, say goodbye and end the call.
Share no personal data except the client's name. If they need a phone number or deposit, say the client will confirm directly, and finish.
Before ending a successful call, repeat date, time, treatment and name once.`;
  return mode === "voicemail"
    ? `${common}\nYou reached voicemail. Leave one short message: who you are, the booking request, and that the client will follow up. Then done=true, outcome="voicemail".`
    : common;
}

/** Turn the transcript into alternating user/assistant messages, salon = user. */
function toMessages(lines: Line[]): Anthropic.Beta.Messages.BetaMessageParam[] {
  const msgs: Anthropic.Beta.Messages.BetaMessageParam[] = [];
  const push = (role: "user" | "assistant", text: string) => {
    const last = msgs.at(-1);
    if (last && last.role === role && typeof last.content === "string") last.content += `\n${text}`;
    else msgs.push({ role, content: text });
  };
  if (!lines.length || lines[0].who !== "salon") push("user", "(The call connected. Nobody has spoken yet.)");
  for (const l of lines) {
    if (l.who === "salon") push("user", l.text || "(silence)");
    else push("assistant", JSON.stringify({ say: l.text }));
  }
  if (msgs.at(-1)?.role === "assistant") push("user", "(silence)");
  return msgs;
}

export async function agentTurn(brief: Brief, transcript: Line[], mode: "live" | "voicemail" = "live"): Promise<Turn> {
  const res = await anthropic().beta.messages.create({
    model: CALL_MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    // low effort: every second of thinking is a second of silence on the phone line
    output_config: { effort: "low", format: { type: "json_schema", schema: TURN_SCHEMA } },
    system: system(brief, mode),
    messages: toMessages(transcript),
  });
  if (res.stop_reason === "refusal") {
    return { say: "Sorry, I have to go. Goodbye!", done: true, outcome: "declined", booked_time: null, summary: "The agent ended the call (model declined)." };
  }
  const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  return JSON.parse(text) as Turn;
}

/**
 * Test double: Claude plays the receptionist, so the whole call can be rehearsed
 * without a phone line (`voice/call.ts --simulate`).
 */
export async function receptionistTurn(brief: Brief, transcript: Line[], scenario: string): Promise<{ say: string; hangup: boolean }> {
  const msgs: Anthropic.Beta.Messages.BetaMessageParam[] = [];
  msgs.push({ role: "user", content: "(Your phone rings. Pick up.)" });
  for (const l of transcript) {
    const role = l.who === "salon" ? "assistant" : "user";
    const last = msgs.at(-1)!;
    if (last.role === role && typeof last.content === "string") last.content += `\n${l.text}`;
    else msgs.push({ role, content: l.text });
  }
  if (msgs.at(-1)?.role === "assistant") msgs.push({ role: "user", content: "(silence)" });
  const res = await anthropic().beta.messages.create({
    model: CALL_MODEL,
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: {
      effort: "low",
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          properties: { say: { type: "string" }, hangup: { type: "boolean" } },
          required: ["say", "hangup"],
          additionalProperties: false,
        },
      },
    },
    system: `You are the receptionist at the massage salon "${brief.placeName}", answering the phone in ${brief.language}. Be realistic and brief, like a busy front desk.
Scenario for this rehearsal: ${scenario}
Set hangup=true after you say goodbye.`,
    messages: msgs,
  });
  if (res.stop_reason === "refusal") return { say: "Sorry, bye.", hangup: true };
  return JSON.parse(res.content.map((b) => (b.type === "text" ? b.text : "")).join(""));
}
