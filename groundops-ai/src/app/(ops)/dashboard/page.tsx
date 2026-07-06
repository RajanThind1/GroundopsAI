import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { KpiCard } from "@/components/ops/kpi-card";
import { FlightsTable } from "@/components/ops/flights-table";
import { ActivityFeed } from "@/components/ops/activity-feed";
import { AlertsFeed } from "@/components/ops/alerts-feed";
import { activeFlightViews, getSnapshot, historicalFlightViews } from "@/lib/data/store";
import { assessFlight } from "@/lib/risk-engine";
import { toFlightRow } from "@/lib/rows";
import { topRecommendations } from "@/lib/recommendations";
import { requireSession, can } from "@/lib/auth/session";
import { severityColor } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default function DashboardPage() {
  const snapshot = getSnapshot();
  const session = requireSession();
  const active = activeFlightViews(snapshot);
  const historical = historicalFlightViews(snapshot);

  const assessed = active.map((v) => ({ v, risk: assessFlight(v, snapshot) }));
  const atRisk = assessed.filter((a) => a.risk.category === "HIGH_RISK" || a.risk.category === "CRITICAL");
  const delayed = assessed.filter((a) => a.v.flight.estimatedPushback > a.v.flight.std + 5 * 60_000);

  // KPIs
  const histDelays = historical.map((v) => Math.max(0, Math.round(((v.flight.atd ?? v.flight.std) - v.flight.std) / 60_000)));
  const otp = Math.round((histDelays.filter((d) => d <= 15).length / Math.max(1, histDelays.length)) * 100);
  const avgTurn = Math.round(
    historical.reduce((s, v) => s + ((v.flight.atd ?? v.flight.std) - (v.flight.ata ?? v.flight.sta)) / 60_000, 0) /
      Math.max(1, historical.length)
  );
  const onGround = active.filter((v) => v.flight.ata !== null).length;
  const gateUtil = Math.round((onGround / snapshot.gates.length) * 100);
  const availableCrews = snapshot.crews.filter((c) => c.available).length;
  const crewUtil = Math.round(snapshot.crews.reduce((s, c) => s + c.utilization, 0) / snapshot.crews.length);
  const fuelingDelays = active.filter((v) =>
    v.flight.tasks.some((t) => t.taskType === "FUELING" && (t.status === "BLOCKED" || t.delayMinutes >= 8))
  ).length;
  const weatherAlerts = snapshot.weather.length;
  const recommendations = topRecommendations(snapshot, active, 6);

  const rows = active.map((v) => toFlightRow(v, snapshot));

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold uppercase tracking-wide text-white">Operations Dashboard</h1>
          <p className="font-mono text-xs text-slate-500">{snapshot.airport} · current bank · risk engine v1 · signed in as {session.name}</p>
        </div>
      </div>

      {/* KPI grid */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <KpiCard label="Flights active" value={active.length} sub={`${onGround} on stand`} />
        <KpiCard label="Flights at risk" value={atRisk.length} tone={atRisk.length ? "bad" : "good"} sub={atRisk.map((a) => a.v.flight.flightNumber).slice(0, 3).join(" · ") || "board stable"} />
        <KpiCard label="Avg turnaround" value={avgTurn} unit="min" tone={avgTurn > 92 ? "warn" : "neutral"} sub="target 85 min" />
        <KpiCard label="Gate utilization" value={`${gateUtil}%`} tone={gateUtil > 85 ? "warn" : "neutral"} sub={`${onGround}/${snapshot.gates.length} gates occupied`} />
        <KpiCard label="Delayed departures" value={delayed.length} tone={delayed.length > 2 ? "warn" : "neutral"} sub="projected past STD+5" />
        <KpiCard label="On-time performance" value={`${otp}%`} tone={otp >= 85 ? "good" : "warn"} sub="D+15, trailing 12 h" />
        <KpiCard label="Crew availability" value={`${availableCrews}/${snapshot.crews.length}`} tone={availableCrews < snapshot.crews.length ? "warn" : "good"} sub="ground crew units" />
        <KpiCard label="Crew utilization" value={`${crewUtil}%`} tone={crewUtil >= 88 ? "warn" : "neutral"} sub="mean across units" />
        <KpiCard label="Fueling delays" value={fuelingDelays} tone={fuelingDelays ? "bad" : "good"} sub={fuelingDelays ? "single-truck rotation" : "fuel on plan"} />
        <KpiCard label="Weather alerts" value={weatherAlerts} tone={weatherAlerts ? "info" : "good"} sub={snapshot.weather[0]?.kind.replace("_", " ").toLowerCase() ?? "clear"} />
      </div>

      {/* Flight operations table */}
      <Card>
        <CardHeader>
          <CardTitle>Flight operations</CardTitle>
          <span className="font-mono text-[11px] text-slate-500">click a flight for the turnaround timeline</span>
        </CardHeader>
        <FlightsTable rows={rows} />
      </Card>

      <div className="grid gap-4 xl:grid-cols-3">
        {/* Recommended actions */}
        <Card className="xl:col-span-1">
          <CardHeader>
            <CardTitle>Recommended actions</CardTitle>
          </CardHeader>
          <ul className="divide-y divide-ops-border/50">
            {recommendations.map((r) => (
              <li key={r.id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm text-slate-200">{r.action}</p>
                  <Badge color={severityColor[r.priority]}>{r.priority}</Badge>
                </div>
                <p className="mt-1 text-[12px] leading-snug text-slate-500">{r.reason}</p>
                {r.flightId && (
                  <Link href={`/flights/${r.flightId}`} className="mt-1 inline-block font-mono text-[11px] text-status-info hover:underline">
                    Open flight →
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </Card>

        {/* Live activity */}
        <Card className="xl:col-span-1">
          <CardHeader>
            <CardTitle>Live activity</CardTitle>
            <span className="flex items-center gap-1.5 font-mono text-[11px] text-status-ontrack">
              <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-status-ontrack" /> streaming
            </span>
          </CardHeader>
          <ActivityFeed items={snapshot.activity} now={snapshot.now} />
        </Card>

        {/* Alert preview */}
        <Card className="xl:col-span-1">
          <CardHeader>
            <CardTitle>Active alerts</CardTitle>
            <Link href="/alerts" className="font-mono text-[11px] text-status-info hover:underline">Alert center →</Link>
          </CardHeader>
          <AlertsFeed
            alerts={snapshot.alerts.filter((a) => !a.acknowledged).slice(0, 5)}
            now={snapshot.now}
            canAck={can(session.role, "ack:alerts")}
            compact
          />
        </Card>
      </div>
    </div>
  );
}
