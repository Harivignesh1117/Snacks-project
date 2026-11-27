import Link from "next/link";
import NowShowingList from "@/components/landing/NowShowing";
import { AppBar, LedHeading, ScreenBanner } from "@/components/ui/Hall";

const STEPS = [
  { title: "Pick your seat", text: "Scan the QR on your seat, or tap it in the 3D hall." },
  { title: "Pick your snacks", text: "Popcorn, drinks, combos — right now or at the interval." },
  { title: "We bring it to your seat", text: "Track it live. Show your 4-digit OTP when it arrives." },
];

export default function Home() {
  return (
    <main className="mx-auto min-h-dvh max-w-md px-4 pb-12 pt-[max(0.25rem,env(safe-area-inset-top))]">
      <AppBar
        right={
          <Link href="/staff/login" className="rounded-full border border-black/15 px-3 py-1.5 text-xs font-semibold text-text transition hover:border-black/40">
            Staff
          </Link>
        }
      />
      <ScreenBanner
        eyebrow="Seat Snacks · In-seat ordering"
        title={
          <>
            Snacks to your seat.
            <br />
            <span className="text-brand-600">Don&apos;t miss a scene.</span>
          </>
        }
        subtitle="Order from your phone — our staff bring it straight to your seat."
        className="text-center"
      />

      <LedHeading className="mt-4">How it works</LedHeading>
      <ol className="mt-3 space-y-2.5">
        {STEPS.map((s, i) => (
          <li key={s.title} className="panel fade-up flex items-center gap-4 rounded-2xl p-4" style={{ animationDelay: `${0.15 + i * 0.1}s` }}>
            <span className="leather flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg font-black">
              <span className="led-text">{i + 1}</span>
            </span>
            <span>
              <b className="block">{s.title}</b>
              <span className="text-sm text-ink-400">{s.text}</span>
            </span>
          </li>
        ))}
      </ol>

      <NowShowingList />

      <p className="mt-10 text-center text-sm text-ink-400">
        Theater staff?{" "}
        <Link href="/staff/login" className="font-semibold text-led-400 hover:underline">
          Log in here
        </Link>
      </p>
    </main>
  );
}
