import type { OpsSnapshot, Recommendation } from "./data/types";
import type { FlightView } from "./data/store";
import { assessFlight } from "./risk-engine";

const MIN = 60_000;

export function recommendationsForFlight(view: FlightView, snapshot: OpsSnapshot): Recommendation[] {
  const { flight, gate } = view;
  if (flight.status === "DEPARTED") return [];
  const recs: Recommendation[] = [];
  const risk = assessFlight(view, snapshot);
  const task = (t: string) => flight.tasks.find((x) => x.taskType === t);
  const gateCode = gate?.code ?? null;
  const num = flight.flightNumber;
  let n = 0;
  const add = (r: Omit<Recommendation, "id" | "flightId" | "gateCode">) =>
    recs.push({ id: `rec-${flight.id}-${n++}`, flightId: flight.id, gateCode, ...r });

  const fueling = task("FUELING");
  if (fueling?.status === "BLOCKED") {
    add({
      category: "FUEL",
      priority: "CRITICAL",
      action: `Re-sequence Fuel One to ${gateCode ?? "stand"} immediately; defer non-critical top-offs`,
      reason: `Fueling on ${num} is blocked at ${fueling.completion}% and gates the boarding chain. Every minute of fuel hold converts 1:1 into pushback delay.`,
    });
    const catering = task("CATERING");
    if (catering && catering.status !== "COMPLETE") {
      add({
        category: "FUEL",
        priority: "HIGH",
        action: "Hold catering truck off the right side until fueling completes",
        reason: "Simultaneous fuel and catering service creates a safety-zone conflict that would further slow the fuel restart.",
      });
    }
  } else if (fueling && fueling.delayMinutes >= 8 && fueling.status !== "COMPLETE") {
    add({
      category: "FUEL",
      priority: "HIGH",
      action: `Confirm fuel truck ETA for ${gateCode ?? "stand"} and pre-position the operator`,
      reason: `Fueling is tracking ${fueling.delayMinutes} min behind plan and is a boarding prerequisite for ${num}.`,
    });
  }

  const cleaning = task("CLEANING");
  if (cleaning && cleaning.delayMinutes >= 8 && cleaning.status !== "COMPLETE") {
    add({
      category: "CLEANING",
      priority: "HIGH",
      action: "Request standby cleaning crew or authorize a reduced-scope security tidy",
      reason: `Cabin cleaning is ${cleaning.delayMinutes} min behind and blocks boarding. A split team recovers ~60% of the slip on a narrow-body.`,
    });
  }

  const boarding = task("BOARDING");
  if (boarding && boarding.status === "PENDING") {
    const readyIn = Math.max(0, Math.round((boarding.targetStart - snapshot.now) / MIN));
    if (readyIn <= 10) {
      add({
        category: "BOARDING",
        priority: readyIn <= 6 ? "HIGH" : "ATTENTION",
        action: `Begin boarding within ${Math.max(1, readyIn)} minutes; stage gate agents now`,
        reason: `Boarding must start by its target to protect STD. Pre-boarding announcements recover 3–4 minutes on a ${view.aircraft.typeName}.`,
      });
    }
  }

  const dispatch = task("DISPATCH_RELEASE");
  if (dispatch && dispatch.status !== "COMPLETE" && flight.std - snapshot.now < 35 * MIN && flight.ata !== null) {
    add({
      category: "DISPATCH",
      priority: "HIGH",
      action: "Alert dispatch: release outstanding inside 35 min to STD",
      reason: `${num} cannot board crew-legal without release; final figures are the only open input.`,
    });
  }

  const conflict = snapshot.conflicts.find(
    (c) => c.occupyingFlightId === flight.id || c.inboundFlightId === flight.id
  );
  if (conflict) {
    add({
      category: "GATE",
      priority: conflict.severity === "CRITICAL" ? "CRITICAL" : "ATTENTION",
      action: conflict.recommendation,
      reason: `Projected ${conflict.overlapMinutes}-minute occupancy overlap at ${conflict.gateCode}. Resolving before the inbound reaches the ramp avoids an on-taxiway hold.`,
    });
  }

  if (view.aircraft.maintenanceFlag) {
    add({
      category: "MAINTENANCE",
      priority: "ATTENTION",
      action: "Notify maintenance control to confirm deferred-item constraints before pushback",
      reason: "Open write-up may impose GPU/start constraints that add minutes at the pushback point if discovered late.",
    });
  }

  if (risk.category === "CRITICAL") {
    add({
      category: "ESCALATION",
      priority: "CRITICAL",
      action: "Escalate to airport duty manager and open a turnaround command thread",
      reason: `Risk score ${risk.score}/100 with ${Math.round(risk.missProbability * 100)}% probability of missing departure. Multi-team coordination is now cheaper than sequential recovery.`,
    });
  }
  if (flight.paxConnections >= 25 && risk.estimatedDelayMinutes >= 15) {
    add({
      category: "PASSENGER",
      priority: "ATTENTION",
      action: "Prepare passenger notification and pre-protect tight connections",
      reason: `${flight.paxConnections} connecting passengers face a projected ${risk.estimatedDelayMinutes}-minute delay; proactive rebooking cuts misconnect handling time at the hub.`,
    });
  }

  return recs;
}

export function topRecommendations(snapshot: OpsSnapshot, views: FlightView[], limit = 8): Recommendation[] {
  const order: Record<string, number> = { CRITICAL: 0, HIGH: 1, ATTENTION: 2, INFO: 3 };
  return views
    .flatMap((v) => recommendationsForFlight(v, snapshot))
    .sort((a, b) => order[a.priority] - order[b.priority])
    .slice(0, limit);
}
