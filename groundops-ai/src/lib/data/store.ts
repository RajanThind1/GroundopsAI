import { buildSnapshot } from "./seed";
import type { Aircraft, Airline, Flight, Gate, GroundCrew, OpsSnapshot } from "./types";

// The snapshot is deterministic relative to "now", so rebuilding every 30s
// makes the whole board advance in real time (tasks progress, ETAs count
// down) while every session tells the same operational story.
const CACHE_MS = 30_000;

type CacheShape = { at: number; snapshot: OpsSnapshot };
const g = globalThis as unknown as { __opsCache?: CacheShape };

export function getSnapshot(): OpsSnapshot {
  const nowMinute = Math.floor(Date.now() / 60_000) * 60_000;
  if (!g.__opsCache || Date.now() - g.__opsCache.at > CACHE_MS) {
    g.__opsCache = { at: Date.now(), snapshot: buildSnapshot(nowMinute) };
  }
  return g.__opsCache.snapshot;
}

export interface FlightView {
  flight: Flight;
  airline: Airline;
  aircraft: Aircraft;
  gate: Gate | null;
}

export function getFlightViews(snapshot = getSnapshot()): FlightView[] {
  const airlines = new Map(snapshot.airlines.map((a) => [a.id, a]));
  const aircraft = new Map(snapshot.aircraft.map((a) => [a.id, a]));
  const gates = new Map(snapshot.gates.map((gt) => [gt.id, gt]));
  return snapshot.flights.map((flight) => ({
    flight,
    airline: airlines.get(flight.airlineId)!,
    aircraft: aircraft.get(flight.aircraftId)!,
    gate: flight.gateId ? gates.get(flight.gateId) ?? null : null,
  }));
}

export function activeFlightViews(snapshot = getSnapshot()): FlightView[] {
  return getFlightViews(snapshot).filter((v) => v.flight.status !== "DEPARTED");
}

export function historicalFlightViews(snapshot = getSnapshot()): FlightView[] {
  return getFlightViews(snapshot).filter((v) => v.flight.status === "DEPARTED");
}

export function findFlight(idOrNumber: string, snapshot = getSnapshot()): FlightView | null {
  const needle = idOrNumber.toLowerCase();
  return (
    getFlightViews(snapshot).find(
      (v) => v.flight.id.toLowerCase() === needle || v.flight.flightNumber.toLowerCase() === needle
    ) ?? null
  );
}

export function crewById(id: string | null, snapshot = getSnapshot()): GroundCrew | null {
  if (!id) return null;
  return snapshot.crews.find((c) => c.id === id) ?? null;
}
