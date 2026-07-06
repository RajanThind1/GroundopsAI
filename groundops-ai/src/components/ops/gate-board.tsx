import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { fmtTime, fmtRel, severityColor, riskColor } from "@/lib/format";
import type { GateConflict, OpsSnapshot } from "@/lib/data/types";
import type { FlightView } from "@/lib/data/store";
import { assessFlight } from "@/lib/risk-engine";

interface GateInfo {
  code: string;
  terminal: string;
  occupying: FlightView | null;
  inbound: FlightView | null;
  next: FlightView | null;
  conflict: GateConflict | null;
}

export function computeGateInfos(snapshot: OpsSnapshot, views: FlightView[]): GateInfo[] {
  return snapshot.gates.map((g) => {
    const assigned = views
      .filter((v) => v.flight.gateId === g.id && v.flight.status !== "DEPARTED")
      .sort((a, b) => a.flight.eta - b.flight.eta);
    const occupying = assigned.find((v) => v.flight.ata !== null) ?? null;
    const notArrived = assigned.filter((v) => v.flight.ata === null);
    return {
      code: g.code,
      terminal: g.terminal,
      occupying,
      inbound: notArrived[0] ?? null,
      next: notArrived[1] ?? notArrived[0] ?? null,
      conflict: snapshot.conflicts.find((c) => c.gateCode === g.code) ?? null,
    };
  });
}

export function GateBoard({ snapshot, views }: { snapshot: OpsSnapshot; views: FlightView[] }) {
  const infos = computeGateInfos(snapshot, views);
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {infos.map((g) => {
        const risk = g.occupying ? assessFlight(g.occupying, snapshot) : null;
        const conflictIn = g.conflict && g.inbound ? Math.max(0, Math.round((g.inbound.flight.eta - snapshot.now) / 60000)) : null;
        return (
          <Card key={g.code} className={g.conflict ? "border-status-critical/40" : undefined}>
            <CardHeader className="py-2.5">
              <div>
                <CardTitle className="text-lg leading-none">{g.code}</CardTitle>
                <span className="font-mono text-[10px] text-slate-500">{g.terminal}</span>
              </div>
              {g.conflict ? (
                <Badge color={severityColor[g.conflict.severity]}>Conflict {g.conflict.overlapMinutes}m</Badge>
              ) : (
                <Badge color={g.occupying ? "#94A3B8" : "#2DD48F"}>{g.occupying ? "Occupied" : "Open"}</Badge>
              )}
            </CardHeader>
            <CardContent className="space-y-2 p-3 text-sm">
              {g.occupying ? (
                <div className="glass-inset p-2">
                  <div className="flex items-center justify-between">
                    <Link href={`/flights/${g.occupying.flight.id}`} className="font-mono font-semibold text-status-info hover:underline">
                      {g.occupying.flight.flightNumber}
                    </Link>
                    {risk && (
                      <span className="font-mono text-[11px]" style={{ color: riskColor[risk.category] }}>
                        {risk.score}/100
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                    Dep {fmtTime(g.occupying.flight.std)} · push {fmtTime(g.occupying.flight.estimatedPushback)}
                  </div>
                </div>
              ) : (
                <div className="glass-inset p-2 text-xs text-slate-500">Stand clear</div>
              )}
              <div className="font-mono text-[11px] text-slate-400">
                {g.inbound ? (
                  <>Next: <Link href={`/flights/${g.inbound.flight.id}`} className="text-slate-200 hover:text-status-info">{g.inbound.flight.flightNumber}</Link> · ETA {fmtTime(g.inbound.flight.eta)} ({fmtRel(g.inbound.flight.eta, snapshot.now)})</>
                ) : (
                  <span className="text-slate-600">No inbound assigned</span>
                )}
              </div>
              {g.conflict && (
                <div className="rounded border border-status-critical/30 bg-status-critical/10 p-2 text-xs leading-snug text-slate-300">
                  {conflictIn !== null && (
                    <div className="mb-1 font-mono text-[11px] text-status-critical">Inbound on-stand in {conflictIn} min</div>
                  )}
                  {g.conflict.recommendation}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

/** Airport-wide occupancy timeline: gates on the Y axis, next ~3.5 h on X. */
export function GateOccupancyTimeline({ snapshot, views }: { snapshot: OpsSnapshot; views: FlightView[] }) {
  const now = snapshot.now;
  const min = now - 60 * 60_000;
  const max = now + 150 * 60_000;
  const span = max - min;
  const x = (t: number) => `${(Math.min(Math.max(t, min), max) - min) / span * 100}%`;
  const w = (a: number, b: number) => `${(Math.min(Math.max(b, min), max) - Math.min(Math.max(a, min), max)) / span * 100}%`;

  return (
    <div>
      <div className="mb-1 ml-14 flex justify-between font-mono text-[10px] text-slate-500">
        <span>{fmtTime(min)}</span><span>{fmtTime(now)}</span><span>{fmtTime(max)}</span>
      </div>
      <div className="relative">
        <div className="pointer-events-none absolute bottom-0 top-0 z-10 ml-14 w-[calc(100%-3.5rem)]">
          <div className="absolute bottom-0 top-0 border-l border-status-info/70" style={{ left: x(now) }} />
        </div>
        {snapshot.gates.map((g) => {
          const blocks = views
            .filter((v) => v.flight.gateId === g.id && v.flight.status !== "DEPARTED")
            .map((v) => {
              const start = v.flight.ata ?? v.flight.eta;
              const end = v.flight.estimatedPushback + 5 * 60_000;
              const risk = assessFlight(v, snapshot);
              return { v, start, end, color: riskColor[risk.category] };
            });
          const conflict = snapshot.conflicts.find((c) => c.gateCode === g.code);
          return (
            <div key={g.id} className="flex h-8 items-center border-b border-ops-border/40">
              <span className="w-14 shrink-0 font-mono text-xs font-semibold text-slate-300">{g.code}</span>
              <div className="relative h-5 flex-1">
                {blocks.map(({ v, start, end, color }) => (
                  <Link
                    key={v.flight.id}
                    href={`/flights/${v.flight.id}`}
                    className="absolute top-0 flex h-5 items-center overflow-hidden rounded border px-1.5 font-mono text-[10px] text-slate-100 transition-transform hover:z-20 hover:scale-y-110"
                    style={{ left: x(start), width: w(start, end), backgroundColor: `${color}22`, borderColor: `${color}66` }}
                    title={`${v.flight.flightNumber} · ${fmtTime(start)}–${fmtTime(end)}`}
                  >
                    {v.flight.flightNumber}
                  </Link>
                ))}
                {conflict && (
                  <span className="absolute -top-1 right-0 h-2 w-2 rounded-full bg-status-critical" title={`Conflict: ${conflict.overlapMinutes} min overlap`} />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
