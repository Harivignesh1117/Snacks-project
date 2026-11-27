import { Suspense } from "react";
import type { Metadata } from "next";
import TrackApp from "@/components/customer/TrackApp";

export const metadata: Metadata = { title: "Track your order" };

export default function TrackPage() {
  return (
    <Suspense fallback={<main className="mx-auto min-h-dvh max-w-md px-4 pt-24"><div className="h-28 animate-pulse rounded-[20px] bg-ink-800" /></main>}>
      <TrackApp />
    </Suspense>
  );
}
