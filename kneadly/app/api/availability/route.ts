import { NextResponse } from "next/server";
import { getSalon } from "@/lib/salons";
import { slotsFor } from "@/lib/availability";

export async function GET(req: Request) {
  const u = new URL(req.url);
  const salon = getSalon(u.searchParams.get("slug") ?? "");
  const date = u.searchParams.get("date") ?? "";
  const svc = salon?.services.find((s) => s.id === u.searchParams.get("service")) ?? salon?.services[0];
  if (!salon || !svc || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: "bad request" }, { status: 400 });
  return NextResponse.json({ slots: slotsFor(salon, date, svc.minutes) });
}
