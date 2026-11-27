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
    <div className="staff-shell min-h-dvh text-zinc-100">
      <header className="no-print sticky top-0 z-20 border-b border-white/[0.07] bg-ink-950/90 backdrop-blur">
        <div className={`mx-auto flex items-center gap-3 px-4 py-2.5 ${wide ? "max-w-[1600px]" : "max-w-2xl"}`}>
          <span className="leather flex h-9 w-9 items-center justify-center rounded-lg text-lg">🍿</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold leading-tight">{me.theaterName}</p>
            <p className="flex items-center gap-1.5 truncate text-xs text-ink-400">
              {me.name}
              {live !== undefined && (
                <>
                  <span>·</span>
                  <span className={`led-dot ${live ? "" : "led-dot-off"}`} />
                  <span className={live ? "led-text" : ""}>{live ? "Live" : "Reconnecting"}</span>
                </>
              )}
            </p>
          </div>
          <nav className="seg">
            {LINKS.filter((l) => l.roles.includes(me.role)).map((l) => (
              <Link key={l.href} href={l.href} data-on={path === l.href}>
                {l.label}
              </Link>
            ))}
          </nav>
          <button onClick={logout} className="rounded-lg px-2 py-1.5 text-sm text-ink-400 transition hover:bg-white/5 hover:text-white">
            Logout
          </button>
        </div>
        <div className="led-line absolute inset-x-0 -bottom-px opacity-50" />
      </header>
      {children}
    </div>
  );
}
