import { NextResponse } from "next/server";
import { getCall, startCall, type CallRequest } from "@/lib/caller";

export async function POST(req: Request) {
  const r = (await req.json()) as Partial<CallRequest>;
  if (!r.placeName || !r.phone || !r.date || !r.time || !r.customerName) {
    return NextResponse.json({ error: "Missing details" }, { status: 400 });
  }
  const call = await startCall({
    placeName: r.placeName,
    phone: r.phone,
    service: r.service || "60 minute massage",
    date: r.date,
    time: r.time,
    flexMinutes: Number(r.flexMinutes) || 60,
    customerName: r.customerName.slice(0, 60),
    language: r.language || "en-US",
  });
  return NextResponse.json({ id: call.id, demo: call.demo, status: call.status });
}

export async function GET(req: Request) {
  const call = getCall(new URL(req.url).searchParams.get("id") ?? "");
  if (!call) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ status: call.status, transcript: call.transcript, outcome: call.outcome, demo: call.demo });
}
