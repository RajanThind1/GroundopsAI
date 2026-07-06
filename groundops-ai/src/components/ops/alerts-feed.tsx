"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BellRing, Check } from "lucide-react";
import type { Alert } from "@/lib/data/types";
import { fmtRel, severityColor } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

const KIND_LABEL: Record<Alert["kind"], string> = {
  GATE_CONFLICT: "Gate conflict",
  CREW_UNAVAILABLE: "Crew unavailable",
  FUEL_DELAY: "Fuel delay",
  WEATHER: "Weather",
  EQUIPMENT: "Equipment",
  SLA_MISSED: "SLA missed",
  PUSHBACK_DELAY: "Pushback delay",
  CRITICAL_TURNAROUND: "Critical turnaround",
};

export function AlertsFeed({ alerts, now, canAck, compact = false }: { alerts: Alert[]; now: number; canAck: boolean; compact?: boolean }) {
  const [acked, setAcked] = useState<Set<string>>(new Set());
  const [severity, setSeverity] = useState("ALL");
  const [kind, setKind] = useState("ALL");

  const list = useMemo(
    () =>
      alerts.filter(
        (a) => (severity === "ALL" || a.severity === severity) && (kind === "ALL" || a.kind === kind)
      ),
    [alerts, severity, kind]
  );

  return (
    <div>
      {!compact && (
        <div className="flex flex-wrap gap-2 border-b border-ops-border/70 p-3">
          <Select value={severity} onChange={(e) => setSeverity(e.target.value)} aria-label="Filter by severity">
            <option value="ALL">All severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="ATTENTION">Attention</option>
            <option value="INFO">Info</option>
          </Select>
          <Select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Filter by type">
            <option value="ALL">All types</option>
            {Object.entries(KIND_LABEL).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </Select>
        </div>
      )}
      {list.length === 0 && (
        <div className="flex flex-col items-center gap-2 p-10 text-center text-sm text-slate-500">
          <BellRing className="h-6 w-6 text-slate-600" />
          No alerts match these filters. The board is quiet — enjoy it while it lasts.
        </div>
      )}
      <ul className="divide-y divide-ops-border/50">
        {list.map((a) => {
          const isAcked = a.acknowledged || acked.has(a.id);
          return (
            <li key={a.id} className={`flex items-start gap-3 px-4 py-3 ${isAcked ? "opacity-60" : ""}`}>
              <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: severityColor[a.severity] }} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-slate-100">{a.title}</span>
                  <Badge color={severityColor[a.severity]}>{KIND_LABEL[a.kind]}</Badge>
                  {a.gateCode && <span className="font-mono text-[11px] text-slate-500">{a.gateCode}</span>}
                </div>
                {!compact && <p className="mt-0.5 text-[13px] leading-snug text-slate-400">{a.message}</p>}
                <div className="mt-1 flex items-center gap-3 font-mono text-[10px] text-slate-600">
                  <span>{fmtRel(a.at, now)}</span>
                  {a.flightId && (
                    <Link href={`/flights/${a.flightId}`} className="text-status-info hover:underline">
                      View flight
                    </Link>
                  )}
                </div>
              </div>
              {canAck && !isAcked && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setAcked((s) => new Set(s).add(a.id))}
                  aria-label={`Acknowledge ${a.title}`}
                >
                  <Check className="h-3.5 w-3.5" /> Ack
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
