"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { api, type StaffMe } from "@/lib/client";

const LINKS = [
  { href: "/kitchen", label: "Kitchen", roles: ["KITCHEN", "ADMIN"] },
  { href: "/delivery", label: "Delivery", roles: ["DELIVERY", "ADMIN"] },
  { href: "/admin", label: "Admin", roles: ["ADMIN"] },
];

export default function StaffShell({ me, live, children, wide }: { me: StaffMe | null; live?: boolean; children: React.ReactNode; wide?: boolean }) {
  const path = usePathname();
  const router = useRouter();

  async function logout() {
    await api("/api/staff/logout", { method: "POST" }).catch(() => {});
    router.replace("/staff/login");
  }

  if (!me) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-ink-400">
        <span className="animate-pulse">Loading…</span>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-zinc-100 text-zinc-900">
      <header className="no-print sticky top-0 z-20 border-b border-zinc-200 bg-white/95 backdrop-blur">
        <div className={`mx-auto flex items-center gap-3 px-4 py-2.5 ${wide ? "max-w-[1600px]" : "max-w-2xl"}`}>
          <span className="text-xl">🍿</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold leading-tight">{me.theaterName}</p>
            <p className="truncate text-xs text-zinc-500">
              {me.name}
              {live !== undefined && (
                <>
                  {" · "}
                  <span className={live ? "text-green-600" : "text-zinc-400"}>{live ? "● Live" : "○ Reconnecting"}</span>
                </>
              )}
            </p>
          </div>
          <nav className="flex gap-1">
            {LINKS.filter((l) => l.roles.includes(me.role)).map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${path === l.href ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-100"}`}
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <button onClick={logout} className="rounded-lg px-2 py-1.5 text-sm text-zinc-500 hover:bg-zinc-100">
            Logout
          </button>
        </div>
      </header>
      {children}
    </div>
  );
}
