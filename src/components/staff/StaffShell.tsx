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

  const links = LINKS.filter((l) => l.roles.includes(me.role));
  return (
    <div className="staff-shell min-h-dvh bg-[#f7f7f8] text-text">
      <header className="no-print sticky top-0 z-20 border-b border-black/[0.08] bg-white">
        <div className={`mx-auto flex items-center gap-3 px-4 pt-2.5 ${wide ? "max-w-[1600px]" : "max-w-2xl"} ${links.length > 1 ? "" : "pb-2.5"}`}>
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-lg">🍿</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold leading-tight">{me.theaterName}</p>
            <p className="flex items-center gap-1.5 truncate text-xs text-ink-400">
              {me.name}
              {live !== undefined && (
                <>
                  <span>·</span>
                  <span className={`led-dot ${live ? "" : "led-dot-off"}`} />
                  <span className={live ? "font-medium text-green-700" : ""}>{live ? "Live" : "Reconnecting"}</span>
                </>
              )}
            </p>
          </div>
          <button onClick={logout} className="rounded-lg px-3 py-1.5 text-sm font-medium text-ink-400 transition hover:bg-ink-800 hover:text-text">
            Logout
          </button>
        </div>
        {links.length > 1 && (
          <nav className={`tabs mx-auto border-b-0 px-2 ${wide ? "max-w-[1600px]" : "max-w-2xl"}`}>
            {links.map((l) => (
              <Link key={l.href} href={l.href} data-on={path === l.href}>
                {l.label}
              </Link>
            ))}
          </nav>
        )}
      </header>
      {children}
    </div>
  );
}
