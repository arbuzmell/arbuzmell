import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kneadly — book a great massage, straight from Google Maps",
  description:
    "Calendly for massage salons, booked from Google Maps. An AI concierge finds the massage people actually rave about, and books it, even by phone.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="wrap">
          <nav className="nav">
            <Link href="/" className="logo"><i />kneadly</Link>
            <div className="nav-links">
              <Link href="/find">Find a massage</Link>
              <Link href="/#salons" className="hide-sm">For salons</Link>
              <Link href="/#pricing" className="hide-sm">Pricing</Link>
              <Link href="/dashboard" className="btn sm ghost">Salon login</Link>
            </div>
          </nav>
        </div>
        {children}
        <footer className="wrap footer">
          <b>kneadly</b> · Get kneaded. · Ratings and reviews from Google Maps where shown.
        </footer>
      </body>
    </html>
  );
}
