import { Suspense } from "react";
import type { Metadata } from "next";
import TrackApp from "@/components/customer/TrackApp";

export const metadata: Metadata = { title: "Track your order" };

export default function TrackPage() {
  return (
    <Suspense fallback={<main className="mx-auto min-h-dvh max-w-md px-4 pt-24"><div className="screen-panel h-28 animate-pulse" /></main>}>
      <TrackApp />
    </Suspense>
  );
}
