import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { GateBoard, GateOccupancyTimeline, computeGateInfos } from "@/components/ops/gate-board";
import { KpiCard } from "@/components/ops/kpi-card";
import { activeFlightViews, getSnapshot } from "@/lib/data/store";
import { fmtTime, severityColor } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = { title: "Gates · GroundOps AI" };

export default function GatesPage() {
  const snapshot = getSnapshot();
  const views = activeFlightViews(snapshot);
  const infos = computeGateInfos(snapshot, views);

  const occupied = infos.filter((i) => i.occupying).length;
  const conflicts = snapshot.conflicts;
  const worstConflict = [...conflicts].sort((a, b) => b.overlapMinutes - a.overlapMinutes)[0] ?? null;
  const inboundNext60 = views.filter(
    (v) => v.flight.ata === null && v.flight.eta - snapshot.now <= 60 * 60_000 && v.flight.eta >= snapshot.now
  ).length;
  const flightById = new Map(views.map((v) => [v.flight.id, v]));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-semibold uppercase tracking-wide text-white">Gate Management</h1>
        <p className="font-mono text-xs text-slate-500">
          {snapshot.airport} · {snapshot.gates.length} gates · conflict engine live
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Gates occupied" value={`${occupied}/${snapshot.gates.length}`} tone={occupied >= snapshot.gates.length - 1 ? "warn" : "neutral"} sub="aircraft on stand" />
        <KpiCard label="Active conflicts" value={conflicts.length} tone={conflicts.length ? "bad" : "good"} sub={conflicts.length ? conflicts.map((c) => c.gateCode).join(" · ") : "no overlaps projected"} />
        <KpiCard
          label="Worst overlap"
          value={worstConflict ? worstConflict.overlapMinutes : 0}
          unit="min"
          tone={worstConflict ? (worstConflict.overlapMinutes >= 15 ? "bad" : "warn") : "good"}
          sub={worstConflict ? `gate ${worstConflict.gateCode}` : "board clean"}
        />
        <KpiCard label="Inbound next 60 min" value={inboundNext60} tone="info" sub="arrivals expected" />
      </div>

      {/* Occupancy timeline — the airport at a glance */}
      <Card>
        <CardHeader>
          <CardTitle>Gate occupancy timeline</CardTitle>
          <span className="font-mono text-[11px] text-slate-500">rolling ±2.5 h window · NOW sweep line</span>
        </CardHeader>
        <CardContent>
          <GateOccupancyTimeline snapshot={snapshot} views={views} />
        </CardContent>
      </Card>

      {/* Gate cards */}
      <GateBoard snapshot={snapshot} views={views} />

      {/* Conflict register */}
      <Card>
        <CardHeader>
          <CardTitle>Conflict register</CardTitle>
          <span className="font-mono text-[11px] text-slate-500">projected stand overlaps with recommended resolution</span>
        </CardHeader>
        <CardContent>
          {conflicts.length === 0 ? (
            <p className="py-6 text-center font-mono text-xs text-slate-500">
              No gate conflicts projected in the current bank. Occupancy planning is clean.
            </p>
          ) : (
            <ul className="divide-y divide-ops-line/60">
              {conflicts.map((c) => {
                const occupying = flightById.get(c.occupyingFlightId);
                const inbound = flightById.get(c.inboundFlightId);
                return (
                  <li key={c.id} className="flex flex-col gap-2 py-3 md:flex-row md:items-center md:gap-4">
                    <div className="flex items-center gap-3">
                      <span
                        className="inline-flex h-9 w-12 items-center justify-center rounded-md border font-mono text-sm font-semibold"
                        style={{ borderColor: severityColor[c.severity], color: severityColor[c.severity] }}
                      >
                        {c.gateCode}
                      </span>
                      <Badge color={severityColor[c.severity]}>{c.severity}</Badge>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-slate-200">
                        {occupying ? (
                          <Link href={`/flights/${occupying.flight.id}`} className="font-mono font-semibold text-white hover:text-status-info">
                            {occupying.flight.flightNumber}
                          </Link>
                        ) : (
                          <span className="font-mono">{c.occupyingFlightId}</span>
                        )}{" "}
                        projected on stand until {occupying ? fmtTime(occupying.flight.estimatedPushback) : "—"} ·{" "}
                        {inbound ? (
                          <Link href={`/flights/${inbound.flight.id}`} className="font-mono font-semibold text-white hover:text-status-info">
                            {inbound.flight.flightNumber}
                          </Link>
                        ) : (
                          <span className="font-mono">{c.inboundFlightId}</span>
                        )}{" "}
                        arriving {inbound ? fmtTime(inbound.flight.eta) : "—"} · overlap{" "}
                        <span className="font-mono font-semibold" style={{ color: severityColor[c.severity] }}>
                          {c.overlapMinutes} min
                        </span>
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">Recommendation: {c.recommendation}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
