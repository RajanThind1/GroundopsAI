import type { OpsSnapshot, RiskCategory, FlightStatus } from "./data/types";
import { type FlightView, crewById } from "./data/store";
import { assessFlight, currentBottleneck, turnaroundProgress } from "./risk-engine";
import { recommendationsForFlight } from "./recommendations";

export interface FlightRow {
  id: string;
  flightNumber: string;
  airline: string;
  airlineIata: string;
  origin: string;
  destination: string;
  aircraftType: string;
  registration: string;
  gate: string;
  stand: string;
  eta: number;
  ata: number | null;
  std: number;
  estimatedPushback: number;
  progress: number;
  riskScore: number;
  riskCategory: RiskCategory;
  missProbability: number;
  bottleneck: string;
  supervisor: string;
  recommendedAction: string;
  status: FlightStatus;
  paxConnections: number;
}

export function toFlightRow(view: FlightView, snapshot: OpsSnapshot): FlightRow {
  const risk = assessFlight(view, snapshot);
  const recs = recommendationsForFlight(view, snapshot);
  const f = view.flight;
  return {
    id: f.id,
    flightNumber: f.flightNumber,
    airline: view.airline.name,
    airlineIata: view.airline.iata,
    origin: f.origin,
    destination: f.destination,
    aircraftType: view.aircraft.typeCode,
    registration: view.aircraft.registration,
    gate: view.gate?.code ?? "—",
    stand: view.gate?.stand ?? "—",
    eta: f.eta,
    ata: f.ata,
    std: f.std,
    estimatedPushback: f.estimatedPushback,
    progress: turnaroundProgress(view),
    riskScore: risk.score,
    riskCategory: risk.category,
    missProbability: risk.missProbability,
    bottleneck: currentBottleneck(view) ?? "—",
    supervisor: f.supervisor,
    recommendedAction: recs[0]?.action ?? "Continue standard monitoring",
    status: f.status,
    paxConnections: f.paxConnections,
  };
}

export interface TaskRow {
  id: string;
  label: string;
  status: string;
  crew: string;
  targetStart: number;
  targetEnd: number;
  actualStart: number | null;
  actualEnd: number | null;
  durationMin: number;
  delayMinutes: number;
  completion: number;
  dependsOn: string[];
  blockingIssue: string | null;
  note: string | null;
}

export function toTaskRows(view: FlightView, snapshot: OpsSnapshot): TaskRow[] {
  return view.flight.tasks.map((t) => ({
    id: t.id,
    label: t.label,
    status: t.status,
    crew: crewById(t.crewId, snapshot)?.callsign ?? "Gate / Flight ops",
    targetStart: t.targetStart,
    targetEnd: t.targetEnd,
    actualStart: t.actualStart,
    actualEnd: t.actualEnd,
    durationMin: Math.round((t.targetEnd - t.targetStart) / 60000),
    delayMinutes: t.delayMinutes,
    completion: t.completion,
    dependsOn: t.dependsOn,
    blockingIssue: t.blockingIssue,
    note: t.note,
  }));
}
