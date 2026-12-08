import { NextResponse } from "next/server";
import { getSalon } from "@/lib/salons";
import { pickTherapist } from "@/lib/availability";
import { addBooking } from "@/lib/store";

export async function POST(req: Request) {
  const b = (await req.json()) as { slug: string; serviceId: string; date: string; time: string; name: string; phone: string };
  const salon = getSalon(b.slug);
  const svc = salon?.services.find((s) => s.id === b.serviceId);
  if (!salon || !svc || !b.name?.trim() || !b.phone?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(b.date) || !/^\d{2}:\d{2}$/.test(b.time)) {
    return NextResponse.json({ error: "Please fill in your name and phone." }, { status: 400 });
  }
  const therapist = pickTherapist(salon.slug, b.date, b.time, svc.minutes);
  if (!therapist) return NextResponse.json({ error: "Someone just grabbed that slot. Pick another one." }, { status: 409 });
  const booking = addBooking({
    id: Math.random().toString(36).slice(2, 10),
    slug: salon.slug,
    serviceId: svc.id,
    date: b.date,
    time: b.time,
    therapist,
    name: b.name.trim().slice(0, 80),
    phone: b.phone.trim().slice(0, 40),
    createdAt: new Date().toISOString(),
  });
  return NextResponse.json({ booking, salon: salon.name, service: svc.name, price: svc.price, currency: salon.currency });
}

