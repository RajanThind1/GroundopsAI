import Link from "next/link";
import type { ActivityItem } from "@/lib/data/types";
import { fmtRel, severityColor } from "@/lib/format";

export function ActivityFeed({ items, now }: { items: ActivityItem[]; now: number }) {
  return (
    <ul className="divide-y divide-ops-border/50">
      {items.map((a) => (
        <li key={a.id} className="flex animate-feed-in items-start gap-2.5 px-4 py-2.5">
          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: severityColor[a.severity] }} />
          <div className="min-w-0">
            <p className="text-[13px] leading-snug text-slate-300">
              {a.flightId ? (
                <Link href={`/flights/${a.flightId}`} className="hover:text-status-info">{a.message}</Link>
              ) : a.message}
            </p>
            <span className="font-mono text-[10px] text-slate-600">{fmtRel(a.at, now)} · {a.entity}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
