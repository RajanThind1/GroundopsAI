"use client";

import { useEffect, useState } from "react";
import { OPS_TZ } from "@/lib/format";

/** Live UTC/local clock strip — the OCC heartbeat in the top bar. */
export function StatusStrip({ airport }: { airport: string }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const fmt = (d: Date, utc: boolean) =>
    d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: utc ? "UTC" : OPS_TZ });
  return (
    <div className="flex items-center gap-4 font-mono text-xs text-slate-400">
      <span className="flex items-center gap-1.5">
        <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-status-ontrack" />
        {airport} OPS LIVE
      </span>
      <span suppressHydrationWarning>{now ? `${fmt(now, false)}L` : "--:--:--L"}</span>
      <span suppressHydrationWarning className="hidden sm:inline">{now ? `${fmt(now, true)}Z` : "--:--:--Z"}</span>
    </div>
  );
}
