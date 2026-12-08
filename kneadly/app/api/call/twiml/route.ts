import { getCall, markStatus, nextTurn } from "@/lib/caller";

// Twilio webhook: each POST is one turn of the phone conversation.
// Production note: verify the X-Twilio-Signature header before trusting the request.
const esc = (s: string) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
const xml = (body: string) => new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`, { headers: { "Content-Type": "text/xml" } });

export async function POST(req: Request) {
  const u = new URL(req.url);
  const id = u.searchParams.get("id") ?? "";
  const form = await req.formData();

  if (u.searchParams.get("event") === "status") {
    markStatus(id, String(form.get("CallStatus") ?? ""));
    return new Response(null, { status: 204 });
  }

  const call = getCall(id);
  if (!call) return xml("<Hangup/>");
  const lang = esc(call.req.language);
  const voice = process.env.TWILIO_VOICE ? ` voice="${esc(process.env.TWILIO_VOICE)}"` : "";
  const turn = await nextTurn(id, (form.get("SpeechResult") as string | null) ?? undefined);
  if (!turn) return xml("<Hangup/>");

  const say = `<Say language="${lang}"${voice}>${esc(turn.say)}</Say>`;
  if (turn.done) return xml(`${say}<Hangup/>`);
  const action = esc(`/api/call/twiml?id=${id}`);
  return xml(`<Gather input="speech" language="${lang}" speechTimeout="auto" action="${action}" method="POST">${say}</Gather><Redirect method="POST">${action}</Redirect>`);
}
