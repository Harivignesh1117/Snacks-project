"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, type StaffMe } from "@/lib/client";
import { AppBar, ScreenBanner } from "@/components/ui/Hall";

const HOME: Record<StaffMe["role"], string> = { KITCHEN: "/kitchen", DELIVERY: "/delivery", ADMIN: "/admin" };

export default function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const me = await api<StaffMe>("/api/staff/login", { method: "POST", json: { username, pin } });
      router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : HOME[me.role]);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm">
        <AppBar />
        <ScreenBanner eyebrow="Seat Snacks · Staff" title="Staff login" subtitle="Kitchen, delivery and managers" className="mb-3" />
        <div className="panel fade-up rounded-2xl p-5" style={{ animationDelay: "0.1s" }}>

        <label className="block text-sm font-semibold text-ink-400">
          Username
          <input
            autoFocus
            autoCapitalize="none"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="dark-input mt-1 !h-12 text-base"
          />
        </label>
        <label className="mt-3 block text-sm font-semibold text-ink-400">
          PIN
          <input
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            className="dark-input mt-1 !h-12 text-center font-mono text-2xl tracking-[0.5em]"
          />
        </label>

        {err && <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}

        <button disabled={busy || !username || pin.length < 4} className="mt-5 h-12 w-full rounded-xl bg-brand-500 font-bold text-white transition hover:bg-brand-600 disabled:opacity-50">
          {busy ? "Signing in…" : "Sign in"}
        </button>
        </div>
      </form>
    </main>
  );
}
