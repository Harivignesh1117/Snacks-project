"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, type StaffMe } from "@/lib/client";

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
    <main className="flex min-h-dvh items-center justify-center bg-zinc-100 p-4 text-zinc-900">
      <form onSubmit={submit} className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl">
        <div className="text-4xl">🍿</div>
        <h1 className="mt-2 text-2xl font-extrabold">Staff login</h1>
        <p className="text-sm text-zinc-500">Kitchen, delivery and managers</p>

        <label className="mt-5 block text-sm font-semibold">
          Username
          <input
            autoFocus
            autoCapitalize="none"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="mt-1 h-12 w-full rounded-xl border border-zinc-300 px-3 text-base outline-none focus:border-brand-500"
          />
        </label>
        <label className="mt-3 block text-sm font-semibold">
          PIN
          <input
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            className="mt-1 h-12 w-full rounded-xl border border-zinc-300 px-3 text-center font-mono text-2xl tracking-[0.5em] outline-none focus:border-brand-500"
          />
        </label>

        {err && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}

        <button disabled={busy || !username || pin.length < 4} className="mt-5 h-12 w-full rounded-xl bg-brand-500 font-bold text-white disabled:opacity-50">
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
