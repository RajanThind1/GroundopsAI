import { activeFlightViews, findFlight, getSnapshot, type FlightView } from "./data/store";
import { assessFlight, currentBottleneck, turnaroundProgress } from "./risk-engine";
import { recommendationsForFlight, topRecommendations } from "./recommendations";
import type { AlertSeverity } from "./data/types";

const MIN = 60_000;

export interface AssistantAnswer {
  summary: string;
  reasoning: string;
  rootCause: string | null;
  data: { label: string; value: string }[];
  recommendation: string;
  priority: AlertSeverity;
}

const fmtT = (ms: number) =>
  new Date(ms).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });

function riskLine(v: FlightView, score: number, p: number) {
  return `${v.flight.flightNumber} (${v.gate?.code ?? "—"}) — risk ${score}/100, ${Math.round(p * 100)}% miss probability`;
}

export function answerPrompt(rawPrompt: string): AssistantAnswer {
  const snapshot = getSnapshot();
  const prompt = rawPrompt.toLowerCase();
  const views = activeFlightViews(snapshot);
  const assessed = views
    .map((v) => ({ v, risk: assessFlight(v, snapshot) }))
    .sort((a, b) => b.risk.score - a.risk.score);

  // "explain <flight>" / any message containing a known flight number
  const flightMatch = rawPrompt.match(/\b([A-Za-z]{2}\s?\d{2,4})\b/);
  if (flightMatch) {
    const view = findFlight(flightMatch[1].replace(/\s/g, ""), snapshot);
    if (view && view.flight.status !== "DEPARTED") return explainFlight(view);
  }

  const gateMatch = rawPrompt.match(/\b([AB]\s?-?\s?(?:[1-9]|10))\b/i);
  if ((prompt.includes("gate") || prompt.includes("congest")) && gateMatch) {
    return explainGate(gateMatch[1].replace(/[\s-]/g, "").toUpperCase());
  }

  if (prompt.includes("miss") && prompt.includes("departure")) {
    const likely = assessed.filter((a) => a.risk.missProbability >= 0.4);
    return {
      summary: likely.length
        ? `${likely.length} departure${likely.length > 1 ? "s are" : " is"} currently likely to miss STD.`
        : "No departure currently exceeds the 40% miss-probability threshold.",
      reasoning:
        "Miss probability blends the weighted risk score with the physical schedule overrun (projected pushback vs. STD). Flights above 40% typically need intervention rather than monitoring.",
      rootCause: likely[0]?.risk.primaryCause ?? null,
      data: likely.slice(0, 5).map(({ v, risk }) => ({
        label: v.flight.flightNumber,
        value: `${Math.round(risk.missProbability * 100)}% · est. +${risk.estimatedDelayMinutes} min · ${risk.primaryCause ?? "—"}`,
      })),
      recommendation: likely.length
        ? `Work ${likely[0].v.flight.flightNumber} first — it carries the largest connection exposure and the deepest overrun.`
        : "Maintain the current monitoring cadence; re-check after the next arrival bank.",
      priority: likely.some((l) => l.risk.category === "CRITICAL") ? "CRITICAL" : likely.length ? "HIGH" : "INFO",
    };
  }

  if (prompt.includes("risk") || prompt.includes("at risk")) {
    const top = assessed.slice(0, 5);
    return {
      summary: `Highest departure risk right now: ${top[0].v.flight.flightNumber} at ${top[0].risk.score}/100 (${top[0].risk.category.replace("_", " ").toLowerCase()}).`,
      reasoning:
        "Ranking uses the weighted rules engine: each active condition (late arrival, fuel delay, gate conflict, crew, weather, compression) contributes points; the physical overrun against STD is scored separately and folded into miss probability.",
      rootCause: top[0].risk.primaryCause,
      data: top.map(({ v, risk }) => ({ label: v.flight.flightNumber, value: riskLine(v, risk.score, risk.missProbability).split("— ")[1] })),
      recommendation: `Prioritize ${top[0].v.flight.flightNumber}: ${recommendationsForFlight(top[0].v, snapshot)[0]?.action ?? "assign a dedicated coordinator"}.`,
      priority: top[0].risk.category === "CRITICAL" ? "CRITICAL" : "HIGH",
    };
  }

  if (prompt.includes("prioriti")) {
    const recs = topRecommendations(snapshot, views, 5);
    return {
      summary: "Recommended operations priority order for the next 30 minutes.",
      reasoning:
        "Priorities are ordered by expected minutes-of-delay avoided per action, weighting boarding-gating tasks (fuel, cleaning, dispatch) and gate conflicts above single-flight optimizations.",
      rootCause: recs[0]?.reason ?? null,
      data: recs.map((r, i) => ({ label: `${i + 1}. ${r.flightId ? views.find((v) => v.flight.id === r.flightId)?.flight.flightNumber ?? "" : "Ops"}`, value: r.action })),
      recommendation: recs[0]?.action ?? "No interventions required — board is stable.",
      priority: recs[0]?.priority ?? "INFO",
    };
  }

  if (prompt.includes("crew")) {
    const stretched = snapshot.crews.filter((c) => !c.available || c.utilization >= 90);
    return {
      summary: stretched.length
        ? `${stretched.length} crew unit${stretched.length > 1 ? "s" : ""} constrained: ${stretched.map((c) => c.callsign).join(", ")}.`
        : "All ground crews are available with utilization under 90%.",
      reasoning:
        "Crew reallocation should follow the boarding-gating chain: fuel and cleaning slips convert directly into pushback delay, while baggage slips can overlap boarding without gating it.",
      rootCause: stretched[0] ? `${stretched[0].callsign} at ${stretched[0].utilization}% utilization` : null,
      data: snapshot.crews.map((c) => ({
        label: c.callsign,
        value: `${c.specialty} · ${c.headcount} staff · ${c.utilization}% · ${c.available ? "available" : "unavailable"}`,
      })),
      recommendation:
        "Shift one CleanTech Delta pair from B6 to B8 after WN417 cabin release, and keep Fuel One sequenced A5 → B7 → B9 with no ad-hoc inserts.",
      priority: stretched.length ? "HIGH" : "INFO",
    };
  }

  if (prompt.includes("summary") || prompt.includes("report") || prompt.includes("executive")) {
    const critical = assessed.filter((a) => a.risk.category === "CRITICAL");
    const high = assessed.filter((a) => a.risk.category === "HIGH_RISK");
    const avgDelay = Math.round(assessed.reduce((s, a) => s + a.risk.estimatedDelayMinutes, 0) / Math.max(1, assessed.length));
    return {
      summary: `Board status: ${views.length} active flights · ${critical.length} critical · ${high.length} high risk · mean projected delay ${avgDelay} min.`,
      reasoning:
        "The dominant driver this hour is single-truck fuel coverage in Terminal B, compounded by the B7 occupancy overlap. Cleaning capacity is the secondary constraint. Terminal A is operating to plan.",
      rootCause: critical[0]?.risk.primaryCause ?? high[0]?.risk.primaryCause ?? null,
      data: [
        { label: "Critical", value: critical.map((c) => c.v.flight.flightNumber).join(", ") || "None" },
        { label: "High risk", value: high.map((c) => c.v.flight.flightNumber).join(", ") || "None" },
        { label: "Open alerts", value: `${snapshot.alerts.filter((a) => !a.acknowledged).length} unacknowledged` },
        { label: "Gate conflicts", value: snapshot.conflicts.map((c) => `${c.gateCode} (${c.overlapMinutes} min)`).join(", ") },
      ],
      recommendation:
        "Approve the B7 recovery plan (fuel re-sequence + UA1584 hold/swap) and pre-stage a standby cleaning pair for the evening bank. Export the delay report from Reports for distribution.",
      priority: critical.length ? "CRITICAL" : "HIGH",
    };
  }

  // default: overview
  const top = assessed[0];
  return {
    summary: `Watching ${views.length} active flights at ${snapshot.airport}. Top concern: ${top.v.flight.flightNumber} at ${top.risk.score}/100.`,
    reasoning:
      "Ask me about departure risk, a specific flight (e.g. “Explain AA238”), a gate (“Why is B7 congested?”), crew reallocation, priorities, or request a delay summary.",
    rootCause: top.risk.primaryCause,
    data: assessed.slice(0, 4).map(({ v, risk }) => ({ label: v.flight.flightNumber, value: `${risk.score}/100 · ${risk.primaryCause ?? "on plan"}` })),
    recommendation: "Try: “Which departures are most at risk?”",
    priority: "INFO",
  };
}

function explainFlight(view: FlightView): AssistantAnswer {
  const snapshot = getSnapshot();
  const risk = assessFlight(view, snapshot);
  const recs = recommendationsForFlight(view, snapshot);
  const f = view.flight;
  const bottleneck = currentBottleneck(view);
  return {
    summary: `${f.flightNumber} ${f.origin}→${f.destination} at ${view.gate?.code ?? "—"}: risk ${risk.score}/100 (${risk.category.replace("_", " ").toLowerCase()}), projected pushback ${fmtT(f.estimatedPushback)} vs STD ${fmtT(f.std)}.`,
    reasoning: risk.events.length
      ? `Score composition: ${risk.events.map((e) => `${e.label} +${e.points}`).join(" · ")}. ${bottleneck ? `Current bottleneck is ${bottleneck.toLowerCase()}.` : ""} Turnaround is ${turnaroundProgress(view)}% complete.`
      : "No active risk conditions; turnaround is tracking the standard profile.",
    rootCause: risk.primaryCause,
    data: [
      { label: "Aircraft", value: `${view.aircraft.typeName} · ${view.aircraft.registration}` },
      { label: "Miss probability", value: `${Math.round(risk.missProbability * 100)}%` },
      { label: "Estimated delay", value: `+${risk.estimatedDelayMinutes} min` },
      { label: "Connections", value: `${f.paxConnections} passengers` },
      { label: "Confidence", value: `${risk.confidence}%` },
    ],
    recommendation: recs[0]?.action ?? "Continue standard monitoring.",
    priority: risk.category === "CRITICAL" ? "CRITICAL" : risk.category === "HIGH_RISK" ? "HIGH" : risk.category === "ATTENTION" ? "ATTENTION" : "INFO",
  };
}

function explainGate(code: string): AssistantAnswer {
  const snapshot = getSnapshot();
  const views = activeFlightViews(snapshot);
  const atGate = views.filter((v) => v.gate?.code === code);
  const conflict = snapshot.conflicts.find((c) => c.gateCode === code);
  const occupying = atGate.find((v) => v.flight.ata !== null && v.flight.status !== "DEPARTED");
  const inboundList = atGate.filter((v) => v.flight.ata === null);

  if (!atGate.length) {
    return {
      summary: `Gate ${code} has no active assignments this bank.`,
      reasoning: "No occupying aircraft, no inbound assignment, no registered conflict.",
      rootCause: null,
      data: [],
      recommendation: `${code} is available as a swap candidate for conflict resolution.`,
      priority: "INFO",
    };
  }

  const risk = occupying ? assessFlight(occupying, snapshot) : null;
  return {
    summary: conflict
      ? `${code} is congested: ${occupying?.flight.flightNumber ?? "current occupant"} is running long while ${inboundList[0]?.flight.flightNumber ?? "an inbound"} is assigned to the same gate — ${conflict.overlapMinutes} min of projected overlap.`
      : `${code}: ${occupying ? `${occupying.flight.flightNumber} on stand` : "inbound traffic only"}, no registered conflict.`,
    reasoning: occupying && risk
      ? `${occupying.flight.flightNumber}'s turnaround is extended by ${risk.primaryCause?.toLowerCase() ?? "task slippage"} (risk ${risk.score}/100), pushing its vacate time past the inbound's on-blocks requirement.`
      : "Occupancy pressure comes from inbound sequencing rather than the current turnaround.",
    rootCause: risk?.primaryCause ?? (conflict ? "Occupancy overlap" : null),
    data: [
      ...(occupying ? [{ label: "Occupying", value: `${occupying.flight.flightNumber} · proj. pushback ${fmtT(occupying.flight.estimatedPushback)}` }] : []),
      ...inboundList.map((v) => ({ label: "Inbound", value: `${v.flight.flightNumber} · ETA ${fmtT(v.flight.eta)}` })),
      ...(conflict ? [{ label: "Overlap", value: `${conflict.overlapMinutes} minutes` }] : []),
    ],
    recommendation: conflict?.recommendation ?? "No action required.",
    priority: conflict?.severity ?? "INFO",
  };
}
