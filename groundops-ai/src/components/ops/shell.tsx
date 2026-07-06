"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3, Bell, FileText, LayoutDashboard, LogOut, Menu, Plane, TowerControl, X,
} from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { StatusStrip } from "./status-strip";
import type { Session } from "@/lib/auth/roles";
import { ROLE_LABEL } from "@/lib/auth/roles";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/gates", label: "Gates", icon: TowerControl },
  { href: "/alerts", label: "Alerts", icon: Bell },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/reports", label: "Reports", icon: FileText },
];

export function OpsShell({
  session,
  airport,
  alertCount,
  children,
}: {
  session: Session;
  airport: string;
  alertCount: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const signOut = () => {
    document.cookie = "go_session=; path=/; max-age=0";
    router.push("/login");
  };

  const nav = (
    <nav className="flex flex-col gap-1 p-3" aria-label="Primary">
      {NAV.map((item) => {
        const active = pathname === item.href || pathname.startsWith(item.href + "/") || (item.href === "/dashboard" && pathname.startsWith("/flights"));
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
              active ? "bg-ops-700 text-white" : "text-slate-400 hover:bg-ops-800 hover:text-slate-200"
            )}
            aria-current={active ? "page" : undefined}
          >
            <item.icon className="h-4 w-4" />
            {item.label}
            {item.href === "/alerts" && alertCount > 0 && (
              <span className="ml-auto rounded-full bg-status-critical/20 px-1.5 font-mono text-[10px] text-status-critical">
                {alertCount}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-ops-950 bg-grid-faint [background-size:32px_32px]">
      {/* Desktop sidebar */}
      <aside className="hidden w-56 shrink-0 flex-col border-r border-ops-border bg-ops-900/80 lg:flex">
        <Link href="/dashboard" className="flex items-center gap-2 border-b border-ops-border px-4 py-4">
          <Plane className="h-5 w-5 rotate-45 text-status-info" />
          <span className="font-display text-lg font-semibold uppercase tracking-widest text-white">
            GroundOps<span className="text-status-info"> AI</span>
          </span>
        </Link>
        {nav}
        <div className="mt-auto border-t border-ops-border p-4">
          <div className="text-sm font-medium text-slate-200">{session.name}</div>
          <div className="font-mono text-[11px] text-slate-500">{ROLE_LABEL[session.role]}</div>
          <button onClick={signOut} className="mt-2 flex items-center gap-1.5 text-xs text-slate-400 hover:text-status-critical">
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 border-r border-ops-border bg-ops-900 p-2">
            <div className="flex items-center justify-between px-2 py-2">
              <span className="font-display text-lg font-semibold uppercase tracking-widest text-white">GroundOps AI</span>
              <button onClick={() => setMobileOpen(false)} aria-label="Close menu"><X className="h-5 w-5 text-slate-400" /></button>
            </div>
            {nav}
            <button onClick={signOut} className="mt-4 flex items-center gap-1.5 px-3 text-xs text-slate-400">
              <LogOut className="h-3.5 w-3.5" /> Sign out ({session.name})
            </button>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-ops-border bg-ops-950/80 px-4 backdrop-blur">
          <button className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <Menu className="h-5 w-5 text-slate-300" />
          </button>
          <StatusStrip airport={airport} />
          <div className="ml-auto hidden font-mono text-[11px] text-slate-500 sm:block">
            {session.name} · {ROLE_LABEL[session.role]}
          </div>
        </header>
        <main className="min-w-0 flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
