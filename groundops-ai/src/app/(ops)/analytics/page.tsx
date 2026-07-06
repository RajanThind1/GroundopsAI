import { redirect } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { KpiCard } from "@/components/ops/kpi-card";
import {
  TurnaroundTrendChart,
  DelayTrendChart,
  RiskDistributionChart,
  BarMetricChart,
} from "@/components/ops/charts";
import { activeFlightViews, getSnapshot, historicalFlightViews } from "@/lib/data/store";
import { assessFlight } from "@/lib/risk-engine";
import { requireSession, can } from "@/lib/auth/session";
import { riskLabel } from "@/lib/format";
import type { RiskCategory, TaskType } from "@/lib/data/types";

export const dynamic = "force-dynamic";

export const metadata = { title: "Analytics · GroundOps AI" };

const TASK_GROUPS: { label: string; types: TaskType[] }[] = [
  { label: "Ramp", types: ["MARSHALLING", "CHOCKS_ON", "GPU_CONNECTED", "PUSHBACK_READY", "PUSHBACK"] },
  { label: "Cabin", types: ["DEPLANING", "CLEANING", "LAVATORY", "POTABLE_WATER"] },
  { label: "Fuel", types: ["FUELING"] },
  { label: "Catering", types: ["CATERING"] },
  { label: "Baggage", types: ["CARGO_UNLOAD", "BAG_UNLOAD", "BAG_LOAD"] },
  { label: "Crew/Dispatch", types: ["CREW_ARRIVAL", "DISPATCH_RELEASE"] },
  { label: "Boarding", types: ["BOARDING", "DOORS_CLOSED"] },
];

export default function AnalyticsPage() {
  const session = requireSession();
  if (!can(session.role, "view:analytics")) redirect("/dashboard");

  const snapshot = getSnapshot();
  const active = activeFlightViews(snapshot);
  const historical = historicalFlightViews(snapshot).sort(
    (a, b) => (a.flight.atd ?? a.flight.std) - (b.flight.atd ?? b.flight.std)
  );

  // ---- Turnaround times (historical, by departure) ----
  const turnaroundData = historical.map((v) => ({
    label: v.flight.flightNumber,
    minutes: Math.max(20, Math.round(((v.flight.atd ?? v.flight.std) - (v.flight.ata ?? v.flight.sta)) / 60_000)),
    target: 85,
  }));

  // ---- Delay trend (departure delay vs STD) ----
  const delayData = historical.map((v) => ({
    label: v.flight.flightNumber,
    delay: Math.max(0, Math.round(((v.flight.atd ?? v.flight.std) - v.flight.std) / 60_000)),
  }));

  // ---- Risk distribution across the live board ----
  const assessed = active.map((v) => assessFlight(v, snapshot));
  const riskCounts: Record<RiskCategory, number> = { ON_TRACK: 0, ATTENTION: 0, HIGH_RISK: 0, CRITICAL: 0 };
  assessed.forEach((r) => (riskCounts[r.category] += 1));
  const riskData = (Object.keys(riskCounts) as RiskCategory[]).map((k) => ({
    name: riskLabel[k],
    value: riskCounts[k],
  }));

  // ---- Gate utilization (minutes of projected occupancy in the ±2.5 h window) ----
  const windowStart = snapshot.now - 2.5 * 3_600_000;
  const windowEnd = snapshot.now + 2.5 * 3_600_000;
  const gateData = snapshot.gates.map((g) => {
    const minutes = active
      .filter((v) => v.flight.gateId === g.id)
      .reduce((sum, v) => {
        const start = Math.max(windowStart, v.flight.ata ?? v.flight.eta);
        const end = Math.min(windowEnd, v.flight.estimatedPushback);
        return sum + Math.max(0, (end - start) / 60_000);
      }, 0);
    return { label: g.code, value: Math.round((minutes / 300) * 100) };
  });

  // ---- Crew productivity (utilization %) ----
  const crewData = snapshot.crews.map((c) => ({ label: c.callsign, value: c.utilization }));

  // ---- Task completion rates by functional group ----
  const allTasks = active.flatMap((v) => v.flight.tasks);
  const taskData = TASK_GROUPS.map((grp) => {
    const tasks = allTasks.filter((t) => grp.types.includes(t.taskType));
    const done = tasks.filter((t) => t.status === "COMPLETE").length;
    return { label: grp.label, value: tasks.length ? Math.round((done / tasks.length) * 100) : 0 };
  });

  // ---- Headline KPIs ----
  const otp = Math.round(
    (delayData.filter((d) => d.delay <= 15).length / Math.max(1, delayData.length)) * 100
  );
  const avgTurn = Math.round(turnaroundData.reduce((s, d) => s + d.minutes, 0) / Math.max(1, turnaroundData.length));
  const avgDelay = Math.round(delayData.reduce((s, d) => s + d.delay, 0) / Math.max(1, delayData.length));
  const avgRisk = Math.round(assessed.reduce((s, r) => s + r.score, 0) / Math.max(1, assessed.length));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-semibold uppercase tracking-wide text-white">Analytics</h1>
        <p className="font-mono text-xs text-slate-500">
          {snapshot.airport} · trailing 12 h of completed departures + live board
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="On-time departures" value={`${otp}%`} tone={otp >= 85 ? "good" : "warn"} sub="D+15 standard" />
        <KpiCard label="Avg turnaround" value={avgTurn} unit="min" tone={avgTurn > 92 ? "warn" : "neutral"} sub="target 85 min" />
        <KpiCard label="Avg departure delay" value={avgDelay} unit="min" tone={avgDelay > 12 ? "warn" : "good"} sub="vs scheduled STD" />
        <KpiCard label="Mean board risk" value={avgRisk} tone={avgRisk >= 45 ? "warn" : "neutral"} sub="live risk engine score" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Turnaround times</CardTitle>
            <span className="font-mono text-[11px] text-slate-500">completed flights vs 85-min target</span>
          </CardHeader>
          <CardContent>
            <TurnaroundTrendChart data={turnaroundData} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Delay trend</CardTitle>
            <span className="font-mono text-[11px] text-slate-500">departure delay minutes by flight</span>
          </CardHeader>
          <CardContent>
            <DelayTrendChart data={delayData} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Risk distribution</CardTitle>
            <span className="font-mono text-[11px] text-slate-500">live board by risk category</span>
          </CardHeader>
          <CardContent>
            <RiskDistributionChart data={riskData} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Gate utilization</CardTitle>
            <span className="font-mono text-[11px] text-slate-500">% of the ±2.5 h window occupied</span>
          </CardHeader>
          <CardContent>
            <BarMetricChart data={gateData} name="Utilization %" color="#4DA3FF" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Crew productivity</CardTitle>
            <span className="font-mono text-[11px] text-slate-500">utilization by ground crew unit</span>
          </CardHeader>
          <CardContent>
            <BarMetricChart data={crewData} name="Utilization %" color="#2DD48F" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Task completion rates</CardTitle>
            <span className="font-mono text-[11px] text-slate-500">live board, by functional group</span>
          </CardHeader>
          <CardContent>
            <BarMetricChart data={taskData} name="Complete %" color="#F5C542" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
