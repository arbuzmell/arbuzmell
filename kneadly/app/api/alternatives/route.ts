import { NextResponse } from "next/server";
import { getSalon } from "@/lib/salons";
import { alternatives } from "@/lib/availability";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const salon = getSalon(u.searchParams.get("slug") ?? "");
  const svc = salon?.services.find((s) => s.id === u.searchParams.get("service")) ?? salon?.services[0];
  const date = u.searchParams.get("date") ?? "";
  const time = u.searchParams.get("time") ?? "";
  if (!salon || !svc || !date || !/^\d{2}:\d{2}$/.test(time)) return NextResponse.json({ error: "bad request" }, { status: 400 });
  return NextResponse.json({ alternatives: alternatives(salon.slug, date, time, svc.minutes, svc.name) });
}
