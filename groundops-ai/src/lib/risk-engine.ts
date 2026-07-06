import type { OpsSnapshot, RiskAssessment, RiskCategory, RiskEvent } from "./data/types";
import type { FlightView } from "./data/store";

const MIN = 60_000;

// Weighted rule table — the contract of the prediction engine.
export const RISK_WEIGHTS: Record<string, { label: string; points: number }> = {
  LATE_ARRIVAL: { label: "Late arrival", points: 15 },
  LATE_INBOUND: { label: "Late inbound aircraft", points: 15 },
  FUEL_DELAY: { label: "Fuel delay", points: 20 },
  CREW_MISSING: { label: "Crew unavailable", points: 25 },
  GATE_CONFLICT: { label: "Gate conflict", points: 30 },
  GATE_OCCUPIED: { label: "Gate occupied", points: 30 },
  WEATHER: { label: "Weather impact", points: 10 },
  CLEANING_DELAY: { label: "Cleaning delayed", points: 12 },
  BOARDING_DELAY: { label: "Boarding delayed", points: 12 },
  EQUIPMENT_UNAVAILABLE: { label: "Equipment unavailable", points: 14 },
  HIGH_CONNECTIONS: { label: "High passenger connections", points: 8 },
  ATC_FLOW: { label: "ATC restrictions", points: 8 },
  MAINTENANCE_FLAG: { label: "Maintenance flag", points: 12 },
  DISPATCH_PENDING: { label: "Missing dispatch release", points: 10 },
  PAPERWORK: { label: "Incomplete paperwork", points: 6 },
  SCHEDULE_COMPRESSION: { label: "Schedule compression", points: 18 },
};

function categoryFor(score: number): RiskCategory {
  if (score >= 75) return "CRITICAL";
  if (score >= 50) return "HIGH_RISK";
  if (score >= 25) return "ATTENTION";
  return "ON_TRACK";
}

export function assessFlight(view: FlightView, snapshot: OpsSnapshot): RiskAssessment {
  const { flight, aircraft } = view;
  const now = snapshot.now;
  const events: RiskEvent[] = [];
  const seen = new Set<string>();

  const push = (code: string, detail: string, overridePoints?: number) => {
    if (seen.has(code)) return;
    const w = RISK_WEIGHTS[code];
    if (!w) return;
    seen.add(code);
    events.push({ code, label: w.label, points: overridePoints ?? w.points, detail });
  };

  // 1) Exogenous events injected by ops conditions (seeded or DB-sourced)
  for (const e of flight.riskEvents) {
    if (!seen.has(e.code)) {
      seen.add(e.code);
      events.push(e);
    }
  }

  if (flight.status !== "DEPARTED") {
    // 2) Derived from the turnaround itself
    if (flight.ata !== null && flight.ata - flight.sta > 10 * MIN) {
      push("LATE_ARRIVAL", `Arrived ${Math.round((flight.ata - flight.sta) / MIN)} min after schedule`);
    }
    const task = (t: string) => flight.tasks.find((x) => x.taskType === t);
    const fueling = task("FUELING");
    if (fueling && (fueling.status === "BLOCKED" || fueling.delayMinutes >= 8)) {
      push("FUEL_DELAY", fueling.blockingIssue ?? `Fueling running ${fueling.delayMinutes} min behind plan`);
    }
    const cleaning = task("CLEANING");
    if (cleaning && cleaning.delayMinutes >= 8 && cleaning.status !== "COMPLETE") {
      push("CLEANING_DELAY", `Cabin cleaning ${cleaning.delayMinutes} min behind plan`);
    }
    const boarding = task("BOARDING");
    if (boarding && boarding.delayMinutes >= 8) {
      push("BOARDING_DELAY", `Boarding projected ${boarding.delayMinutes} min behind plan`);
    }
    const dispatch = task("DISPATCH_RELEASE");
    if (dispatch && dispatch.status !== "COMPLETE" && flight.std - now < 30 * MIN && flight.ata !== null) {
      push("DISPATCH_PENDING", "Dispatch release not received inside 30 min to STD");
    }
    // crew availability on any assigned, incomplete task
    for (const t of flight.tasks) {
      if (t.crewId && t.status !== "COMPLETE") {
        const crew = snapshot.crews.find((c) => c.id === t.crewId);
        if (crew && !crew.available) {
          push("CREW_MISSING", `${crew.callsign} unavailable for ${t.label.toLowerCase()}`);
          break;
        }
      }
    }
    // gate conflict registry
    const conflict = snapshot.conflicts.find(
      (c) => c.occupyingFlightId === flight.id || c.inboundFlightId === flight.id
    );
    if (conflict) {
      push(
        conflict.inboundFlightId === flight.id ? "GATE_OCCUPIED" : "GATE_CONFLICT",
        `${conflict.gateCode}: ${conflict.overlapMinutes} min projected overlap`
      );
    }
    // weather at base or destination
    const wx = snapshot.weather.find(
      (w) =>
        w.startsAt <= now + 60 * MIN &&
        w.endsAt >= now &&
        (w.airport === snapshot.airport || w.airport === flight.destination) &&
        (w.severity === "HIGH" || w.severity === "CRITICAL")
    );
    if (wx) push("WEATHER", `${wx.airport}: ${wx.detail}`);

    if (flight.paxConnections >= 25 && !seen.has("HIGH_CONNECTIONS")) {
      push("HIGH_CONNECTIONS", `${flight.paxConnections} connecting passengers exposed to delay`);
    }
    if (aircraft.maintenanceFlag) {
      push("MAINTENANCE_FLAG", "Open deferred maintenance item on aircraft");
    }
    // schedule compression: projected pushback vs STD
    const overrun = Math.round((flight.estimatedPushback - flight.std) / MIN);
    if (overrun >= 5) {
      push(
        "SCHEDULE_COMPRESSION",
        `Projected pushback ${overrun} min past STD`,
        Math.min(18, 6 + Math.floor(overrun / 3))
      );
    }
  }

  const raw = events.reduce((s, e) => s + e.points, 0);
  const score = Math.max(0, Math.min(100, raw));
  const category = categoryFor(score);

  const overrunMin = Math.max(0, Math.round((flight.estimatedPushback - flight.std) / MIN));
  const estimatedDelayMinutes = flight.status === "DEPARTED"
    ? Math.max(0, Math.round(((flight.atd ?? flight.std) - flight.std) / MIN))
    : Math.round(overrunMin + score * 0.12);

  // logistic blend of score + physical overrun
  const z = (score - 55) / 14 + overrunMin / 18;
  const missProbability = flight.status === "DEPARTED" ? 0 : Math.min(0.97, Math.max(0.01, 1 / (1 + Math.exp(-z))));

  const sorted = [...events].sort((a, b) => b.points - a.points);
  const confidence = Math.max(68, 94 - sorted.length * 3);

  return {
    score,
    category,
    missProbability,
    estimatedDelayMinutes,
    primaryCause: sorted[0]?.label ?? null,
    secondaryCauses: sorted.slice(1, 4).map((e) => e.label),
    confidence,
    events: sorted,
  };
}

export function turnaroundProgress(view: FlightView): number {
  const tasks = view.flight.tasks;
  if (!tasks.length) return 0;
  return Math.round(tasks.reduce((s, t) => s + t.completion, 0) / tasks.length);
}

export function currentBottleneck(view: FlightView): string | null {
  const active = view.flight.tasks.filter(
    (t) => t.status === "BLOCKED" || t.status === "DELAYED" || (t.status === "IN_PROGRESS" && t.delayMinutes >= 6)
  );
  if (!active.length) return null;
  active.sort((a, b) => (b.status === "BLOCKED" ? 1 : 0) - (a.status === "BLOCKED" ? 1 : 0) || b.delayMinutes - a.delayMinutes);
  return active[0].label;
}
