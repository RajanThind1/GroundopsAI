import { jsPDF } from "jspdf";
import { buildDelayReport } from "@/lib/report-pdf-builder";
import type { ReportPayload } from "@/components/ops/report-pdf";
import { buildSnapshot } from "@/lib/data/seed";
import { getFlightViews, findFlight } from "@/lib/data/store";
import { assessFlight } from "@/lib/risk-engine";
import { recommendationsForFlight } from "@/lib/recommendations";
import { toTaskRows } from "@/lib/rows";
import { fmtTime, taskStatusLabel } from "@/lib/format";
import type { TaskStatus } from "@/lib/data/types";
import { writeFileSync } from "fs";

const now = Math.floor(Date.now() / 60_000) * 60_000;
const snap = buildSnapshot(now);

function payloadFor(num: string): ReportPayload {
  const view = findFlight(num, snap)!;
  const risk = assessFlight(view, snap);
  const recs = recommendationsForFlight(view, snap);
  const tasks = toTaskRows(view, snap);
  const f = view.flight;
  return {
    airport: snap.airport,
    generatedAt: snap.now,
    flight: {
      number: f.flightNumber, airline: view.airline.name,
      route: `${f.origin} → ${f.destination}`, aircraft: view.aircraft.typeName,
      registration: view.aircraft.registration, gate: view.gate?.code ?? "—",
      supervisor: f.supervisor, std: f.std, estimatedPushback: f.estimatedPushback,
    },
    risk: {
      score: risk.score, category: risk.category, missProbability: risk.missProbability,
      estimatedDelayMinutes: risk.estimatedDelayMinutes, primaryCause: risk.primaryCause,
      secondaryCauses: risk.secondaryCauses, confidence: risk.confidence,
      events: risk.events.map((e) => ({ label: e.label, points: e.points, detail: e.detail })),
    },
    tasks: tasks.map((t) => ({
      label: t.label, status: taskStatusLabel[t.status as TaskStatus], crew: t.crew,
      target: `${fmtTime(t.targetStart)}–${fmtTime(t.targetEnd)}`,
      actual: t.actualStart ? `${fmtTime(t.actualStart)}–${t.actualEnd ? fmtTime(t.actualEnd) : "…"}` : "—",
      delay: t.delayMinutes ? `+${t.delayMinutes}m` : "—",
    })),
    recommendations: recs.map((r) => ({ action: r.action, reason: r.reason, priority: r.priority })),
    notes: f.notes.map((n) => ({ author: n.author, body: n.body })),
  };
}

// worst case: AA238 (max risk events, notes, recs) + every active flight
let failures = 0;
const views = getFlightViews(snap).filter((v) => v.flight.status !== "DEPARTED");
for (const v of views) {
  try {
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    buildDelayReport(doc, payloadFor(v.flight.flightNumber));
    const pages = doc.getNumberOfPages();
    if (pages < 1) throw new Error("no pages");
    if (v.flight.flightNumber === "AA238") {
      writeFileSync("/tmp/aa238-report.pdf", Buffer.from(doc.output("arraybuffer")));
      console.log(`AA238 report: ${pages} pages, saved /tmp/aa238-report.pdf`);
    }
  } catch (e) {
    failures++;
    console.log(`FAIL pdf for ${v.flight.flightNumber}: ${e}`);
  }
}
console.log(failures ? `${failures} PDF FAILURES` : `ALL ${views.length} PDFs generated OK`);
process.exit(failures ? 1 : 0);
