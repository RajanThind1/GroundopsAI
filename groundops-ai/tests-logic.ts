import { buildSnapshot } from "@/lib/data/seed";
import { getSnapshot, getFlightViews, activeFlightViews, historicalFlightViews, findFlight } from "@/lib/data/store";
import { assessFlight, turnaroundProgress, currentBottleneck } from "@/lib/risk-engine";
import { recommendationsForFlight, topRecommendations } from "@/lib/recommendations";
import { toFlightRow, toTaskRows } from "@/lib/rows";
import { answerPrompt } from "@/lib/assistant";

let failures = 0;
const check = (name: string, cond: boolean, detail = "") => {
  if (!cond) { failures++; console.log(`FAIL  ${name} ${detail}`); }
  else console.log(`ok    ${name}`);
};

const now = Math.floor(Date.now() / 60_000) * 60_000;
const snap = buildSnapshot(now);

// ---- Seed invariants ----
check("airport is SAN", snap.airport === "SAN", snap.airport);
const active = snap.flights.filter(f => f.status !== "DEPARTED");
check("20+ active flights", active.length >= 20, `got ${active.length}`);
check("10 gates", snap.gates.length === 10, `got ${snap.gates.length}`);
check("6 crews", snap.crews.length === 6, `got ${snap.crews.length}`);
check("4+ airlines", snap.airlines.length >= 4, `got ${snap.airlines.length}`);
check("historical flights exist", snap.flights.some(f => f.status === "DEPARTED"));
check("alerts exist", snap.alerts.length > 0);
check("activity exists", snap.activity.length > 0);
check("AA238 exists", snap.flights.some(f => f.flightNumber === "AA238"));
check("gate B7 exists", snap.gates.some(g => g.code === "B7"));
check("conflicts exist", snap.conflicts.length > 0);

// determinism
const snap2 = buildSnapshot(now);
check("deterministic seed", JSON.stringify(snap) === JSON.stringify(snap2));

// unique ids
const fids = new Set(snap.flights.map(f => f.id));
check("unique flight ids", fids.size === snap.flights.length);
const tids = snap.flights.flatMap(f => f.tasks.map(t => t.id));
check("unique task ids", new Set(tids).size === tids.length, `${tids.length} vs ${new Set(tids).size}`);
const aids = new Set(snap.alerts.map(a => a.id));
check("unique alert ids", aids.size === snap.alerts.length);

// referential integrity
for (const f of snap.flights) {
  if (!snap.airlines.some(a => a.id === f.airlineId)) { check(`flight ${f.flightNumber} airline FK`, false); break; }
  if (!snap.aircraft.some(a => a.id === f.aircraftId)) { check(`flight ${f.flightNumber} aircraft FK`, false); break; }
  if (f.gateId && !snap.gates.some(g => g.id === f.gateId)) { check(`flight ${f.flightNumber} gate FK`, false); break; }
  for (const t of f.tasks) {
    if (t.crewId && !snap.crews.some(c => c.id === t.crewId)) { check(`task crew FK ${f.flightNumber}/${t.taskType}`, false); break; }
  }
}
console.log("ok    referential integrity (spot pass if no FAIL above)");

// conflict FKs
for (const c of snap.conflicts) {
  check(`conflict ${c.id} flights exist`,
    snap.flights.some(f => f.id === c.occupyingFlightId) && snap.flights.some(f => f.id === c.inboundFlightId));
}

// timestamps sane
for (const f of snap.flights) {
  if (f.std <= f.sta) { check(`STD>STA ${f.flightNumber}`, false, `${f.sta} ${f.std}`); }
  if (f.ata && f.status === "SCHEDULED") { check(`scheduled has no ATA ${f.flightNumber}`, false); }
}
console.log("ok    timestamp sanity");

// task view: 19 tasks per active turnaround flight
const turn = active.filter(f => f.status !== "SCHEDULED" && f.status !== "INBOUND");
for (const f of turn.slice(0, 5)) {
  check(`19 tasks ${f.flightNumber}`, f.tasks.length === 19, `got ${f.tasks.length}`);
}

// dependency codes valid
const types = new Set(snap.flights.flatMap(f => f.tasks.map(t => t.taskType)));
for (const f of snap.flights) for (const t of f.tasks) for (const d of t.dependsOn) {
  if (!f.tasks.some(x => x.taskType === d)) { check(`dep ${d} present for ${f.flightNumber}/${t.taskType}`, false); }
}
console.log("ok    dependency closure");

// ---- Risk engine ----
const views = getFlightViews(snap);
for (const v of views) {
  const r = assessFlight(v, snap);
  if (r.score < 0 || r.score > 100) check(`risk range ${v.flight.flightNumber}`, false, String(r.score));
  if (r.missProbability < 0 || r.missProbability > 1) check(`missProb range ${v.flight.flightNumber}`, false, String(r.missProbability));
  if (r.confidence < 0 || r.confidence > 100) check(`confidence range ${v.flight.flightNumber}`, false);
  if (Number.isNaN(r.estimatedDelayMinutes)) check(`delay NaN ${v.flight.flightNumber}`, false);
  const p = turnaroundProgress(v);
  if (p < 0 || p > 100 || Number.isNaN(p)) check(`progress range ${v.flight.flightNumber}`, false, String(p));
  currentBottleneck(v); // must not throw
}
console.log("ok    risk engine ranges across all flights");

const aa = findFlight("AA238", snap)!;
const aaRisk = assessFlight(aa, snap);
check("AA238 is CRITICAL", aaRisk.category === "CRITICAL", aaRisk.category);
check("AA238 has primary cause", aaRisk.primaryCause !== null);

// ---- Rows & recommendations ----
for (const v of views) {
  const row = toFlightRow(v, snap);
  if (!row.flightNumber || Number.isNaN(row.riskScore)) check(`row ${v.flight.id}`, false);
  const tasks = toTaskRows(v, snap);
  for (const t of tasks) if (Number.isNaN(t.completion) || Number.isNaN(t.delayMinutes)) check(`taskrow NaN ${v.flight.flightNumber}`, false);
  recommendationsForFlight(v, snap); // must not throw
}
console.log("ok    rows + per-flight recommendations across all flights");
const recs = topRecommendations(snap, views.filter(v=>v.flight.status!=="DEPARTED"), 8);
check("top recommendations non-empty", recs.length > 0);
check("recommendations have reasons", recs.every(r => r.reason.length > 5));

// ---- Assistant: all example prompts + edge cases ----
const prompts = [
  "Which departures are most at risk?",
  "Explain Flight AA238.",
  "explain aa238",
  "Why is Gate B7 congested?",
  "why is gate a3 congested?",
  "Why is Gate Z9 congested?",   // nonexistent gate
  "What should operations prioritize?",
  "Generate a delay summary.",
  "Create an executive report.",
  "Show flights likely to miss departure.",
  "Recommend crew reallocations.",
  "Explain flight ZZ999",        // nonexistent flight
  "hello",                        // fallback
  "what's the weather doing to us",
];
for (const p of prompts) {
  try {
    const a = answerPrompt(p);
    const okShape = typeof a.summary === "string" && a.summary.length > 0
      && typeof a.reasoning === "string" && Array.isArray(a.data)
      && typeof a.recommendation === "string" && !!a.priority;
    check(`assistant: "${p}"`, okShape, JSON.stringify(a).slice(0, 80));
  } catch (e) {
    check(`assistant: "${p}"`, false, String(e));
  }
}

console.log(failures ? `\n${failures} FAILURES` : "\nALL PASS");
process.exit(failures ? 1 : 0);
