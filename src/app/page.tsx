import Link from "next/link";
import DemoLinks from "@/components/landing/DemoLinks";

const STEPS = [
  { icon: "📱", title: "Scan the QR on your seat", text: "No app, no login. Your seat number is filled in for you." },
  { icon: "🍿", title: "Pick your snacks", text: "Popcorn, drinks, combos — right now or at the interval." },
  { icon: "🏃", title: "We bring it to your seat", text: "Track it live. Show your 4-digit OTP when it arrives." },
];

export default function Home() {
  return (
    <main className="mx-auto min-h-dvh max-w-md px-5 pb-12 pt-[max(2rem,env(safe-area-inset-top))]">
      <div className="text-5xl">🍿</div>
      <h1 className="mt-3 text-4xl font-black leading-tight">
        Snacks to your seat.
        <br />
        <span className="text-brand-500">Don&apos;t miss a scene.</span>
      </h1>
      <p className="mt-3 text-ink-400">Order from your phone and our staff deliver straight to your seat in the theater.</p>

      <ol className="mt-8 space-y-3">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex gap-4 rounded-2xl bg-ink-900 p-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-ink-800 text-2xl">{s.icon}</span>
            <span>
              <b className="block">
                {i + 1}. {s.title}
              </b>
              <span className="text-sm text-ink-400">{s.text}</span>
            </span>
          </li>
        ))}
      </ol>

      <DemoLinks />

      <p className="mt-10 text-center text-sm text-ink-400">
        Theater staff?{" "}
        <Link href="/staff/login" className="font-semibold text-brand-400">
          Log in here
        </Link>
      </p>
    </main>
  );
}
