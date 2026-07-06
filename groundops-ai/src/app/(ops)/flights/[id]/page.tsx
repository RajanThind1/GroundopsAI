import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Plane, Users, Wrench } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { RiskBadge } from "@/components/ops/risk-badge";
import { FlightTimeline } from "@/components/ops/flight-timeline";
import { TaskTable } from "@/components/ops/task-table";
import { ReportPdfButton, type ReportPayload } from "@/components/ops/report-pdf";
import { findFlight, getSnapshot, historicalFlightViews, crewById } from "@/lib/data/store";
import { assessFlight, currentBottleneck, turnaroundProgress } from "@/lib/risk-engine";
import { recommendationsForFlight } from "@/lib/recommendations";
import { toTaskRows } from "@/lib/rows";
import { fmtTime, fmtRel, riskColor, riskLabel, severityColor, taskStatusLabel } from "@/lib/format";
import { requireSession, can } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default function FlightDetailPage({ params }: { params: { id: string } }) {
  const snapshot = getSnapshot();
  const view = findFlight(params.id, snapshot);
  if (!view) notFound();
  const session = requireSession();

  const { flight, airline, aircraft, gate } = view;
  const risk = assessFlight(view, snapshot);
  const recs = recommendationsForFlight(view, snapshot);
  const tasks = toTaskRows(view, snapshot);
  const progress = turnaroundProgress(view);
  const bottleneck = currentBottleneck(view);

  const arrDelay = flight.ata !== null ? Math.round((flight.ata - flight.sta) / 60_000) : null;
  const pushOverrun = Math.round((flight.estimatedPushback - flight.std) / 60_000);

  // Historical comparison for this airline + type
  const history = historicalFlightViews(snapshot).filter(
    (h) => h.airline.id === airline.id || h.aircraft.typeCode === aircraft.typeCode
  );
  const histTurn = history.map((h) => Math.round(((h.flight.atd ?? h.flight.std) - (h.flight.ata ?? h.flight.sta)) / 60_000));
  const avgHistTurn = histTurn.length ? Math.round(histTurn.reduce((a, b) => a + b, 0) / histTurn.length) : null;
  const delayHistory = historicalFlightViews(snapshot)
    .filter((h) => h.airline.id === airline.id)
    .slice(0, 6)
    .map((h) => ({
      number: h.flight.flightNumber,
      delay: Math.max(0, Math.round(((h.flight.atd ?? h.flight.std) - h.flight.std) / 60_000)),
      atd: h.flight.atd ?? h.flight.std,
    }));

  // Crew assignments summary
  const crewIds = Array.from(new Set(flight.tasks.map((t) => t.crewId).filter(Boolean))) as string[];
  const crews = crewIds.map((id) => crewById(id, snapshot)!).filter(Boolean);

  const pdfPayload: ReportPayload = {
    airport: snapshot.airport,
    generatedAt: snapshot.now,
    flight: {
      number: flight.flightNumber,
      airline: airline.name,
      route: `${flight.origin} → ${flight.destination}`,
      aircraft: aircraft.typeName,
      registration: aircraft.registration,
      gate: gate?.code ?? "—",
      supervisor: flight.supervisor,
      std: flight.std,
      estimatedPushback: flight.estimatedPushback,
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
      status: taskStatusLabel[t.status as keyof typeof taskStatusLabel],
      crew: t.crew,
      target: `${fmtTime(t.targetStart)}–${fmtTime(t.targetEnd)}`,
      actual: t.actualStart ? `${fmtTime(t.actualStart)}–${t.actualEnd ? fmtTime(t.actualEnd) : "…"}` : "—",
      delay: t.delayMinutes ? `+${t.delayMinutes}m` : "—",
    })),
    recommendations: recs.map((r) => ({ action: r.action, reason: r.reason, priority: r.priority })),
    notes: flight.notes.map((n) => ({ author: n.author, body: n.body })),
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/dashboard" className="flex items-center gap-1 font-mono text-xs text-slate-400 hover:text-status-info">
          <ArrowLeft className="h-3.5 w-3.5" /> Dashboard
        </Link>
        <h1 className="font-display text-2xl font-semibold uppercase tracking-wide text-white">
          {flight.flightNumber} <span className="text-slate-500">{flight.origin} → {flight.destination}</span>
        </h1>
        <RiskBadge category={risk.category} score={risk.score} />
        {can(session.role, "export:reports") && <div className="ml-auto"><ReportPdfButton payload={pdfPayload} /></div>}
      </div>

      {/* Aircraft + schedule header */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        {[
          ["Airline", airline.name],
          ["Aircraft", `${aircraft.typeName}`],
          ["Registration", aircraft.registration],
          ["Gate / Stand", `${gate?.code ?? "—"} / ${gate?.stand ?? "—"}`],
          ["ETA / ATA", `${fmtTime(flight.eta)} / ${fmtTime(flight.ata)}`],
          ["STD", fmtTime(flight.std)],
          ["Est pushback", fmtTime(flight.estimatedPushback)],
          ["Supervisor", flight.supervisor],
        ].map(([k, v]) => (
          <div key={k} className="glass px-3 py-2.5">
            <div className="eyebrow">{k}</div>
            <div className="mt-0.5 truncate font-mono text-sm text-slate-200">{v}</div>
          </div>
        ))}
      </div>

      {aircraft.maintenanceFlag && (
        <div className="flex items-center gap-2 rounded-md border border-status-attention/40 bg-status-attention/10 px-3 py-2 text-sm text-slate-200">
          <Wrench className="h-4 w-4 text-status-attention" />
          Open deferred maintenance item on {aircraft.registration} — confirm constraints with maintenance control before pushback.
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        {/* Timeline */}
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Turnaround timeline</CardTitle>
            <div className="flex items-center gap-3 font-mono text-[11px] text-slate-500">
              <span>progress {progress}%</span>
              {bottleneck && <span className="text-status-highrisk">bottleneck: {bottleneck}</span>}
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <div className="min-w-[560px]">
              <FlightTimeline tasks={tasks} now={snapshot.now} std={flight.std} />
            </div>
          </CardContent>
        </Card>

        {/* Risk panel */}
        <Card>
          <CardHeader>
            <CardTitle>Departure risk</CardTitle>
            <span className="font-mono text-[11px] text-slate-500">confidence {risk.confidence}%</span>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-4">
              <div
                className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-4"
                style={{ borderColor: riskColor[risk.category] }}
              >
                <span className="font-display text-2xl font-semibold" style={{ color: riskColor[risk.category] }}>
                  {risk.score}
                </span>
              </div>
              <div className="space-y-1 font-mono text-xs text-slate-400">
                <div>Category: <span style={{ color: riskColor[risk.category] }}>{riskLabel[risk.category]}</span></div>
                <div>Miss probability: <span className="text-slate-200">{Math.round(risk.missProbability * 100)}%</span></div>
                <div>Est. delay: <span className="text-slate-200">+{risk.estimatedDelayMinutes} min</span></div>
                <div>Pushback vs STD: <span className={pushOverrun > 0 ? "text-status-highrisk" : "text-status-ontrack"}>{pushOverrun > 0 ? `+${pushOverrun}` : pushOverrun} min</span></div>
                {arrDelay !== null && <div>Arrival delay: <span className="text-slate-200">{arrDelay > 0 ? `+${arrDelay}` : arrDelay} min</span></div>}
              </div>
            </div>
            <div>
              <div className="eyebrow mb-2">Risk composition</div>
              <ul className="space-y-2">
                {risk.events.length === 0 && <li className="text-sm text-slate-500">No active risk factors.</li>}
                {risk.events.map((e) => (
                  <li key={e.code}>
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="text-slate-300">{e.label}</span>
                      <span className="font-mono text-slate-400">+{e.points}</span>
                    </div>
                    <Progress value={(e.points / 30) * 100} color={riskColor[risk.category]} className="mt-1" />
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{e.detail}</p>
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Task breakdown */}
      <Card>
        <CardHeader>
          <CardTitle>Turnaround tasks & dependencies</CardTitle>
          <span className="font-mono text-[11px] text-slate-500">{tasks.filter((t) => t.status === "COMPLETE").length}/{tasks.length} complete</span>
        </CardHeader>
        <TaskTable tasks={tasks} />
      </Card>

      <div className="grid gap-4 xl:grid-cols-3">
        {/* Recommendations */}
        <Card>
          <CardHeader><CardTitle>Recommended actions</CardTitle></CardHeader>
          <ul className="divide-y divide-ops-border/50">
            {recs.length === 0 && <li className="p-4 text-sm text-slate-500">No interventions required — flight is tracking plan.</li>}
            {recs.map((r) => (
              <li key={r.id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm text-slate-200">{r.action}</p>
                  <Badge color={severityColor[r.priority]}>{r.priority}</Badge>
                </div>
                <p className="mt-1 text-[12px] leading-snug text-slate-500">{r.reason}</p>
              </li>
            ))}
          </ul>
        </Card>

        {/* Crew + connections */}
        <Card>
          <CardHeader><CardTitle>Crew & equipment</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {crews.map((c) => (
              <div key={c.id} className="glass-inset flex items-center justify-between p-2.5">
                <div>
                  <div className="text-sm text-slate-200">{c.callsign}</div>
                  <div className="font-mono text-[11px] text-slate-500">{c.specialty} · {c.headcount} staff</div>
                </div>
                <div className="text-right">
                  <Badge color={c.available ? "#2DD48F" : "#F5484D"}>{c.available ? "Available" : "Unavailable"}</Badge>
                  <div className="mt-1 font-mono text-[11px] text-slate-500">{c.utilization}% util</div>
                </div>
              </div>
            ))}
            <div className="glass-inset p-2.5">
              <div className="flex items-center gap-2 text-sm text-slate-200"><Users className="h-4 w-4 text-slate-400" /> Passenger connections</div>
              {flight.connections.length === 0 ? (
                <p className="mt-1 text-[12px] text-slate-500">{flight.paxConnections} connecting passengers · no critical banks flagged</p>
              ) : (
                <ul className="mt-1 space-y-1">
                  {flight.connections.map((c, i) => (
                    <li key={i} className="flex items-center justify-between font-mono text-[12px]">
                      <span className="text-slate-300">{c.connectingTo}</span>
                      <span className={c.atRisk ? "text-status-critical" : "text-slate-500"}>
                        {c.paxCount} pax · MCT {c.minConnectMinutes}m{c.atRisk ? " · at risk" : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Notes + history */}
        <Card>
          <CardHeader><CardTitle>Notes & history</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div>
              <div className="eyebrow mb-1.5">Operational notes</div>
              {flight.notes.length === 0 && <p className="text-[13px] text-slate-500">No notes yet. Supervisors can log context here.</p>}
              {flight.notes.map((n, i) => (
                <div key={i} className="glass-inset mb-1.5 p-2.5">
                  <p className="text-[13px] text-slate-300">{n.body}</p>
                  <span className="font-mono text-[10px] text-slate-600">{n.author} · {fmtRel(n.at, snapshot.now)}</span>
                </div>
              ))}
            </div>
            <div>
              <div className="eyebrow mb-1.5">Historical comparison</div>
              <p className="text-[13px] text-slate-400">
                <Plane className="mr-1 inline h-3.5 w-3.5 rotate-45 text-slate-500" />
                Fleet average turnaround for comparable operations: <span className="font-mono text-slate-200">{avgHistTurn ?? "—"} min</span>
              </p>
            </div>
            <div>
              <div className="eyebrow mb-1.5">Recent {airline.iata} delay history</div>
              <ul className="space-y-1">
                {delayHistory.map((d) => (
                  <li key={d.number + d.atd} className="flex items-center justify-between font-mono text-[12px]">
                    <span className="text-slate-400">{d.number} · dep {fmtTime(d.atd)}</span>
                    <span className={d.delay > 15 ? "text-status-highrisk" : d.delay > 0 ? "text-status-attention" : "text-status-ontrack"}>
                      {d.delay > 0 ? `+${d.delay} min` : "on time"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
