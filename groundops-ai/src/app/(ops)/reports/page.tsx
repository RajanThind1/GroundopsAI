import { Card } from "@/components/ui/card";
import { KpiCard } from "@/components/ops/kpi-card";
import { ReportCenter, type ReportEntry } from "@/components/ops/report-center";
import type { ReportPayload } from "@/components/ops/report-pdf";
import { activeFlightViews, getSnapshot } from "@/lib/data/store";
import { assessFlight } from "@/lib/risk-engine";
import { recommendationsForFlight } from "@/lib/recommendations";
import { toTaskRows } from "@/lib/rows";
import { requireSession, can } from "@/lib/auth/session";
import { fmtTime, taskStatusLabel } from "@/lib/format";
import type { TaskStatus } from "@/lib/data/types";

export const dynamic = "force-dynamic";

export const metadata = { title: "Reports · GroundOps AI" };

export default function ReportsPage() {
  const snapshot = getSnapshot();
  const session = requireSession();
  const active = activeFlightViews(snapshot);

  const entries: ReportEntry[] = active
    .map((view) => {
      const risk = assessFlight(view, snapshot);
      const recs = recommendationsForFlight(view, snapshot);
      const tasks = toTaskRows(view, snapshot);
      const f = view.flight;
      const payload: ReportPayload = {
        airport: snapshot.airport,
        generatedAt: snapshot.now,
        flight: {
          number: f.flightNumber,
          airline: view.airline.name,
          route: `${f.origin} → ${f.destination}`,
          aircraft: view.aircraft.typeName,
          registration: view.aircraft.registration,
          gate: view.gate?.code ?? "—",
          supervisor: f.supervisor,
          std: f.std,
          estimatedPushback: f.estimatedPushback,
        },
        risk: {
          score: risk.score,
          category: risk.category,
          missProbability: risk.missProbability,
          estimatedDelayMinutes: risk.estimatedDelayMinutes,
          primaryCause: risk.primaryCause,
          secondaryCauses: risk.secondaryCauses,
          confidence: risk.confidence,
          events: risk.events.map((e) => ({ label: e.label, points: e.points, detail: e.detail })),
        },
        tasks: tasks.map((t) => ({
          label: t.label,
          status: taskStatusLabel[t.status as TaskStatus],
          crew: t.crew,
          target: `${fmtTime(t.targetStart)}–${fmtTime(t.targetEnd)}`,
          actual: t.actualStart ? `${fmtTime(t.actualStart)}–${t.actualEnd ? fmtTime(t.actualEnd) : "…"}` : "—",
          delay: t.delayMinutes ? `+${t.delayMinutes}m` : "—",
        })),
        recommendations: recs.map((r) => ({ action: r.action, reason: r.reason, priority: r.priority })),
        notes: f.notes.map((n) => ({ author: n.author, body: n.body })),
      };
      return {
        id: f.id,
        flightNumber: f.flightNumber,
        route: `${f.origin}→${f.destination}`,
        gate: view.gate?.code ?? "—",
        riskCategory: risk.category,
        riskScore: risk.score,
        payload,
      };
    })
    .sort((a, b) => b.riskScore - a.riskScore);

  const canExport = can(session.role, "export:reports");
  const critical = entries.filter((e) => e.riskCategory === "CRITICAL").length;
  const highRisk = entries.filter((e) => e.riskCategory === "HIGH_RISK").length;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-semibold uppercase tracking-wide text-white">Reports</h1>
        <p className="font-mono text-xs text-slate-500">
          {snapshot.airport} · branded turnaround delay reports · jsPDF export
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Reportable flights" value={entries.length} sub="active on the board" />
        <KpiCard label="Critical" value={critical} tone={critical ? "bad" : "good"} sub="sorted to the top" />
        <KpiCard label="High risk" value={highRisk} tone={highRisk ? "warn" : "good"} sub="review recommended" />
        <KpiCard
          label="Export access"
          value={canExport ? "GRANTED" : "LOCKED"}
          tone={canExport ? "good" : "warn"}
          sub={canExport ? `role: ${session.role.replace(/_/g, " ").toLowerCase()}` : "ops manager / admin only"}
        />
      </div>

      <ReportCenter entries={entries} canExport={canExport} />
    </div>
  );
}
