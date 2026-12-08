import Finder from "./Finder";

export const metadata = { title: "Find a great massage near me · Kneadly" };

export default function FindPage() {
  return (
    <main className="wrap" style={{ paddingTop: 16 }}>
      <h2>Where’s a great massage near me?</h2>
      <p className="muted">Ask in any language. Kneadly searches Google Maps around you, reads the reviews and tells you where to go.</p>
      <Finder />
    </main>
  );
}
