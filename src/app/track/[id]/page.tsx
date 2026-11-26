import { Suspense } from "react";
import type { Metadata } from "next";
import TrackApp from "@/components/customer/TrackApp";

export const metadata: Metadata = { title: "Track your order" };

export default function TrackPage() {
  return (
    <Suspense fallback={<main className="mx-auto min-h-dvh max-w-md animate-pulse p-4"><div className="h-40 rounded-2xl bg-ink-800" /></main>}>
      <TrackApp />
    </Suspense>
  );
}
