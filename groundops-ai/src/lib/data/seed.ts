import { createRng, TASK_TEMPLATES, type Rng } from "./templates";
import type {
  Airline, Aircraft, Alert, ActivityItem, Flight, FlightStatus, Gate,
  GateConflict, GroundCrew, OpsSnapshot, TaskStatus, TaskType, TurnaroundTask,
  WeatherEvent, RiskEvent, PassengerConnection, SupervisorNote,
} from "./types";

const MIN = 60_000;

const SUPERVISORS = ["M. Okafor", "J. Reyes", "T. Nguyen", "S. Patel", "K. Ivanov", "L. Carter"];
const DESTS = ["LAX", "SFO", "PHX", "DEN", "SEA", "DFW", "ORD", "JFK", "SLC", "LAS", "OAK", "PDX"];

interface Scenario {
  flightNumber: string;
  airline: string; // iata
  typeCode: Aircraft["typeCode"];
  origin: string;
  destination: string;
  gate: string | null;
  status: FlightStatus;
  /** minutes relative to now: negative = past */
  staMin: number;
  ataMin: number | null; // null → not arrived
  etaMin: number; // for inbound
  stdMin: number;
  paxTotal: number;
  paxConnections: number;
  supervisor: string;
  taskDelays?: Partial<Record<TaskType, number>>; // extra minutes on a task
  blocked?: { task: TaskType; issue: string; completion: number };
  exogenous?: RiskEvent[];
  connections?: PassengerConnection[];
  notes?: SupervisorNote[];
  maintenanceFlag?: boolean;
}

function reg(rng: Rng) {
  const letters = "ABCDEFGHJKLMNPRSTUVWXYZ";
  return `N${rng.int(100, 989)}${letters[rng.int(0, 22)]}${letters[rng.int(0, 22)]}`;
}

const TYPE_META: Record<Aircraft["typeCode"], { name: string; seats: number }> = {
  A320: { name: "Airbus A320", seats: 180 },
  B738: { name: "Boeing 737-800", seats: 175 },
  E175: { name: "Embraer E175", seats: 76 },
  AT76: { name: "ATR 72-600", seats: 70 },
  A220: { name: "Airbus A220-300", seats: 137 },
};

// ────────────────────────────────────────────────────────────────────────────
// Turnaround simulation: targets planned from STA, actuals cascade from ATA
// ────────────────────────────────────────────────────────────────────────────
function buildTasks(opts: {
  rng: Rng;
  now: number;
  flightId: string;
  sta: number;
  ata: number | null;
  taskDelays: Partial<Record<TaskType, number>>;
  blocked?: Scenario["blocked"];
  crewFor: (specialty: string | null) => string | null;
}): { tasks: TurnaroundTask[]; projectedPushback: number } {
  const { rng, now, flightId, sta, ata, taskDelays, blocked, crewFor } = opts;
  const plannedStart = new Map<TaskType, number>();
  const plannedEnd = new Map<TaskType, number>();
  const projStart = new Map<TaskType, number>();
  const projEnd = new Map<TaskType, number>();
  const anchor = ata ?? sta; // if not arrived, project off ETA passed as ata=null → sta anchor replaced by eta upstream

  for (const t of TASK_TEMPLATES) {
    plannedStart.set(t.type, sta + t.offsetMin * MIN);
    plannedEnd.set(t.type, sta + (t.offsetMin + t.durationMin) * MIN);

    const extra = (taskDelays[t.type] ?? 0) * MIN;
    const jitter = rng.int(-1, 2) * MIN;
    let start = anchor + t.offsetMin * MIN + jitter;
    for (const dep of t.dependsOn) {
      const de = projEnd.get(dep);
      if (de !== undefined) start = Math.max(start, de + MIN);
    }
    let end = start + t.durationMin * MIN + extra;
    if (blocked && blocked.task === t.type) {
      // frozen mid-task: remaining work resumes ~12 min from now
      const elapsed = t.durationMin * (blocked.completion / 100) * MIN;
      start = Math.min(start, now - elapsed);
      end = now + 12 * MIN + (t.durationMin * MIN - elapsed);
    }
    projStart.set(t.type, start);
    projEnd.set(t.type, end);
  }

  const tasks: TurnaroundTask[] = TASK_TEMPLATES.map((t, i) => {
    const ps = projStart.get(t.type)!;
    const pe = projEnd.get(t.type)!;
    const ts = plannedStart.get(t.type)!;
    const te = plannedEnd.get(t.type)!;
    const isBlocked = blocked?.task === t.type && now >= ps && now < pe;
    let status: TaskStatus;
    let completion = 0;
    let actualStart: number | null = null;
    let actualEnd: number | null = null;

    if (ata === null) {
      status = "PENDING";
    } else if (isBlocked) {
      status = "BLOCKED";
      completion = blocked!.completion;
      actualStart = ps;
    } else if (pe <= now) {
      status = "COMPLETE";
      completion = 100;
      actualStart = ps;
      actualEnd = pe;
    } else if (ps <= now) {
      status = "IN_PROGRESS";
      completion = Math.min(96, Math.round(((now - ps) / (pe - ps)) * 100));
      actualStart = ps;
    } else {
      status = ps - ts > 8 * MIN ? "DELAYED" : "PENDING";
    }

    const delayMinutes = Math.max(0, Math.round((pe - te) / MIN));
    return {
      id: `${flightId}-t${i}`,
      flightId,
      taskType: t.type,
      label: t.label,
      status,
      crewId: crewFor(t.crewSpecialty),
      targetStart: ts,
      targetEnd: te,
      actualStart,
      actualEnd,
      delayMinutes,
      completion,
      blockingIssue: isBlocked ? blocked!.issue : null,
      note: null,
      dependsOn: t.dependsOn,
    };
  });

  return { tasks, projectedPushback: projStart.get("PUSHBACK")! };
}

// ────────────────────────────────────────────────────────────────────────────
export function buildSnapshot(now: number): OpsSnapshot {
  const rng = createRng(20260704);
  const airport = "SAN";

  const airlines: Airline[] = [
    { id: "al-aa", iata: "AA", icao: "AAL", name: "American Airlines", brandHex: "#9DA6AB" },
    { id: "al-ua", iata: "UA", icao: "UAL", name: "United Airlines", brandHex: "#4DA3FF" },
    { id: "al-dl", iata: "DL", icao: "DAL", name: "Delta Air Lines", brandHex: "#C01933" },
    { id: "al-wn", iata: "WN", icao: "SWA", name: "Southwest Airlines", brandHex: "#F5C542" },
    { id: "al-as", iata: "AS", icao: "ASA", name: "Alaska Airlines", brandHex: "#2DD48F" },
  ].slice(0, 5);

  const gates: Gate[] = [
    ...["A1", "A2", "A3", "A4", "A5"].map((code, i) => ({
      id: `gate-${code}`, code, terminal: "Terminal A", stand: `S${11 + i}`, hasJetBridge: code !== "A3",
    })),
    ...["B6", "B7", "B8", "B9", "B10"].map((code, i) => ({
      id: `gate-${code}`, code, terminal: "Terminal B", stand: `S${21 + i}`, hasJetBridge: true,
    })),
  ];

  const shiftStart = now - 5 * 60 * MIN;
  const shiftEnd = now + 4 * 60 * MIN;
  const crews: GroundCrew[] = [
    { id: "crew-ramp-a", callsign: "Ramp Alpha", specialty: "RAMP", headcount: 6, shiftStart, shiftEnd, available: true, utilization: 78 },
    { id: "crew-ramp-b", callsign: "Ramp Bravo", specialty: "RAMP", headcount: 5, shiftStart, shiftEnd, available: true, utilization: 64 },
    { id: "crew-fuel-1", callsign: "Fuel One", specialty: "FUEL", headcount: 3, shiftStart, shiftEnd, available: true, utilization: 97 },
    { id: "crew-clean-d", callsign: "CleanTech Delta", specialty: "CLEAN", headcount: 8, shiftStart, shiftEnd, available: true, utilization: 92 },
    { id: "crew-cater-e", callsign: "Catering Echo", specialty: "CATERING", headcount: 4, shiftStart, shiftEnd, available: true, utilization: 71 },
    { id: "crew-bag-f", callsign: "Baggage Foxtrot", specialty: "BAGGAGE", headcount: 7, shiftStart, shiftEnd, available: false, utilization: 88 },
  ];
  const crewBySpecialty = new Map(crews.map((c) => [c.specialty, c.id]));
  const crewFor = (s: string | null) => (s ? crewBySpecialty.get(s as GroundCrew["specialty"]) ?? null : null);

  // ── Scripted active bank ──────────────────────────────────────────────────
  const scenarios: Scenario[] = [
    {
      // The board's critical story: late arrival + fuel stoppage + gate conflict behind it
      flightNumber: "AA238", airline: "AA", typeCode: "A320", origin: "DFW", destination: "SAN",
      gate: "B7", status: "TURNAROUND", staMin: -60, ataMin: -38, etaMin: -38, stdMin: 32,
      paxTotal: 168, paxConnections: 41, supervisor: "M. Okafor",
      taskDelays: { CLEANING: 6 },
      blocked: { task: "FUELING", issue: "Fuel truck 2 out of service — Fuel One re-sequencing from A5", completion: 40 },
      exogenous: [
        { code: "LATE_ARRIVAL", label: "Late inbound arrival", points: 15, detail: "Arrived 22 min behind schedule ex-DFW (ATC flow)" },
        { code: "FUEL_DELAY", label: "Fuel truck unavailable", points: 20, detail: "Truck 2 hydraulic fault; single truck serving Terminal B" },
        { code: "GATE_CONFLICT", label: "Gate conflict building", points: 30, detail: "UA1584 assigned B7, ETA overlaps current occupancy by ~18 min" },
        { code: "HIGH_CONNECTIONS", label: "High connection load", points: 8, detail: "41 passengers connecting onward at destination hub" },
      ],
      connections: [
        { connectingTo: "AA1290 → MIA", paxCount: 18, minConnectMinutes: 45, atRisk: true },
        { connectingTo: "AA644 → PHL", paxCount: 12, minConnectMinutes: 40, atRisk: true },
        { connectingTo: "AA88 → LHR", paxCount: 11, minConnectMinutes: 75, atRisk: false },
      ],
      notes: [
        { author: "M. Okafor", body: "Fuel One committed to B7 as next stop after A5 top-off. Boarding held pending fuel + dispatch.", at: now - 9 * MIN },
        { author: "Duty Mgr", body: "If pushback slips past STD+25, coordinate slot swap with TMU.", at: now - 4 * MIN },
      ],
    },
    {
      flightNumber: "UA1584", airline: "UA", typeCode: "B738", origin: "DEN", destination: "SAN",
      gate: "B7", status: "INBOUND", staMin: 10, ataMin: null, etaMin: 24, stdMin: 115,
      paxTotal: 172, paxConnections: 12, supervisor: "J. Reyes",
      exogenous: [
        { code: "GATE_OCCUPIED", label: "Assigned gate occupied", points: 30, detail: "B7 occupied by AA238; projected vacate after UA1584 on-blocks time" },
      ],
    },
    {
      flightNumber: "DL889", airline: "DL", typeCode: "A320", origin: "SLC", destination: "SAN",
      gate: "A2", status: "TURNAROUND", staMin: -58, ataMin: -55, etaMin: -55, stdMin: 30,
      paxTotal: 154, paxConnections: 9, supervisor: "T. Nguyen",
    },
    {
      flightNumber: "WN417", airline: "WN", typeCode: "B738", origin: "PHX", destination: "SAN",
      gate: "B6", status: "TURNAROUND", staMin: -46, ataMin: -44, etaMin: -44, stdMin: 41,
      paxTotal: 143, paxConnections: 0, supervisor: "S. Patel",
      taskDelays: { CLEANING: 15 },
      exogenous: [
        { code: "CLEANING_DELAY", label: "Cleaning crew stretched", points: 12, detail: "CleanTech Delta at 92% utilization; team split across B6/B8" },
      ],
    },
    {
      flightNumber: "AS102", airline: "AS", typeCode: "A220", origin: "SEA", destination: "SAN",
      gate: "A4", status: "BOARDING", staMin: -72, ataMin: -70, etaMin: -70, stdMin: 14,
      paxTotal: 129, paxConnections: 4, supervisor: "K. Ivanov",
      taskDelays: { BOARDING: 4 },
    },
    {
      flightNumber: "AA1102", airline: "AA", typeCode: "E175", origin: "LAX", destination: "SAN",
      gate: "A1", status: "TURNAROUND", staMin: -18, ataMin: -15, etaMin: -15, stdMin: 68,
      paxTotal: 71, paxConnections: 3, supervisor: "L. Carter",
    },
    {
      flightNumber: "UA689", airline: "UA", typeCode: "A320", origin: "SFO", destination: "SAN",
      gate: "B9", status: "TURNAROUND", staMin: -50, ataMin: -47, etaMin: -47, stdMin: 36,
      paxTotal: 161, paxConnections: 17, supervisor: "J. Reyes",
      taskDelays: { CATERING: 12, DISPATCH_RELEASE: 8 },
      exogenous: [
        { code: "DISPATCH_PENDING", label: "Dispatch release pending", points: 10, detail: "Final weight & balance awaiting late catering uplift figures" },
      ],
    },
    {
      flightNumber: "DL2210", airline: "DL", typeCode: "B738", origin: "ORD", destination: "SAN",
      gate: "A5", status: "TURNAROUND", staMin: -42, ataMin: -40, etaMin: -40, stdMin: 45,
      paxTotal: 166, paxConnections: 14, supervisor: "T. Nguyen",
    },
    {
      flightNumber: "WN233", airline: "WN", typeCode: "B738", origin: "LAS", destination: "SAN",
      gate: "B8", status: "TURNAROUND", staMin: -66, ataMin: -61, etaMin: -61, stdMin: 22,
      paxTotal: 149, paxConnections: 6, supervisor: "S. Patel", maintenanceFlag: true,
      taskDelays: { BAG_LOAD: 18 },
      exogenous: [
        { code: "EQUIPMENT_UNAVAILABLE", label: "Belt loader down", points: 14, detail: "BL-07 out of service at B8; Baggage Foxtrot hand-loading forward hold" },
        { code: "MAINTENANCE_FLAG", label: "Open maintenance item", points: 12, detail: "Deferred APU write-up; GPU required until engine start" },
      ],
    },
    {
      flightNumber: "AS551", airline: "AS", typeCode: "AT76", origin: "OAK", destination: "SAN",
      gate: "A3", status: "TURNAROUND", staMin: -40, ataMin: -39, etaMin: -39, stdMin: 24,
      paxTotal: 64, paxConnections: 0, supervisor: "K. Ivanov",
    },
    {
      flightNumber: "DL404", airline: "DL", typeCode: "A220", origin: "SEA", destination: "SAN",
      gate: "B10", status: "BOARDING", staMin: -80, ataMin: -78, etaMin: -78, stdMin: 8,
      paxTotal: 131, paxConnections: 2, supervisor: "T. Nguyen",
    },
    {
      flightNumber: "AA764", airline: "AA", typeCode: "A320", origin: "ORD", destination: "SAN",
      gate: "A1", status: "INBOUND", staMin: 16, ataMin: null, etaMin: 41, stdMin: 130,
      paxTotal: 158, paxConnections: 22, supervisor: "L. Carter",
      exogenous: [
        { code: "LATE_INBOUND", label: "Late inbound aircraft", points: 15, detail: "Running 25 min behind schedule; departed ORD late after de-ice queue" },
      ],
    },
    {
      flightNumber: "UA912", airline: "UA", typeCode: "E175", origin: "SFO", destination: "SAN",
      gate: "B10", status: "INBOUND", staMin: 8, ataMin: null, etaMin: 12, stdMin: 100,
      paxTotal: 70, paxConnections: 5, supervisor: "J. Reyes",
      exogenous: [
        { code: "ATC_FLOW", label: "ATC flow program", points: 8, detail: "SFO metering may hold return sector; monitor EDCT" },
      ],
    },
    {
      flightNumber: "DL1516", airline: "DL", typeCode: "B738", origin: "DFW", destination: "SAN",
      gate: "A2", status: "INBOUND", staMin: 44, ataMin: null, etaMin: 50, stdMin: 140,
      paxTotal: 170, paxConnections: 11, supervisor: "T. Nguyen",
    },
    // Next bank — scheduled, gate planned
    { flightNumber: "AA455", airline: "AA", typeCode: "B738", origin: "JFK", destination: "SAN", gate: "B7", status: "SCHEDULED", staMin: 95, ataMin: null, etaMin: 95, stdMin: 185, paxTotal: 171, paxConnections: 8, supervisor: "M. Okafor" },
    { flightNumber: "WN660", airline: "WN", typeCode: "B738", origin: "DEN", destination: "SAN", gate: "B6", status: "SCHEDULED", staMin: 105, ataMin: null, etaMin: 105, stdMin: 195, paxTotal: 140, paxConnections: 0, supervisor: "S. Patel" },
    { flightNumber: "AS220", airline: "AS", typeCode: "A220", origin: "PDX", destination: "SAN", gate: "A4", status: "SCHEDULED", staMin: 120, ataMin: null, etaMin: 120, stdMin: 210, paxTotal: 126, paxConnections: 3, supervisor: "K. Ivanov" },
    { flightNumber: "UA77", airline: "UA", typeCode: "A320", origin: "ORD", destination: "SAN", gate: "B9", status: "SCHEDULED", staMin: 132, ataMin: null, etaMin: 132, stdMin: 224, paxTotal: 157, paxConnections: 15, supervisor: "J. Reyes" },
    { flightNumber: "DL95", airline: "DL", typeCode: "A320", origin: "SLC", destination: "SAN", gate: "A5", status: "SCHEDULED", staMin: 140, ataMin: null, etaMin: 140, stdMin: 232, paxTotal: 150, paxConnections: 7, supervisor: "T. Nguyen" },
    { flightNumber: "AA318", airline: "AA", typeCode: "E175", origin: "LAX", destination: "SAN", gate: "A1", status: "SCHEDULED", staMin: 150, ataMin: null, etaMin: 150, stdMin: 235, paxTotal: 69, paxConnections: 2, supervisor: "L. Carter" },
  ];

  const airlineByIata = new Map(airlines.map((a) => [a.iata, a]));
  const aircraft: Aircraft[] = [];
  const flights: Flight[] = [];

  const makeAircraft = (typeCode: Aircraft["typeCode"], maintenanceFlag = false): Aircraft => {
    const meta = TYPE_META[typeCode];
    const a: Aircraft = { id: `ac-${aircraft.length}`, registration: reg(rng), typeCode, typeName: meta.name, seats: meta.seats, maintenanceFlag };
    aircraft.push(a);
    return a;
  };

  for (const s of scenarios) {
    const id = `f-${s.flightNumber.toLowerCase()}`;
    const ac = makeAircraft(s.typeCode, s.maintenanceFlag ?? false);
    const sta = now + s.staMin * MIN;
    const eta = now + s.etaMin * MIN;
    const ata = s.ataMin === null ? null : now + s.ataMin * MIN;
    const std = now + s.stdMin * MIN;
    const anchorForPending = ata ?? eta;
    const { tasks, projectedPushback } = buildTasks({
      rng, now, flightId: id, sta,
      ata: ata,
      taskDelays: s.taskDelays ?? {},
      blocked: s.blocked,
      crewFor,
    });
    // for not-yet-arrived flights, project pushback off ETA + standard 82 min
    const estimatedPushback = ata === null ? anchorForPending + 82 * MIN : projectedPushback;

    // status refinement from tasks
    let status = s.status;
    if (ata !== null) {
      const boarding = tasks.find((t) => t.taskType === "BOARDING");
      const taxi = tasks.find((t) => t.taskType === "TAXI");
      if (taxi?.status === "COMPLETE") status = "DEPARTED";
      else if (boarding && (boarding.status === "IN_PROGRESS" || boarding.status === "COMPLETE")) status = "BOARDING";
      else status = "TURNAROUND";
    }

    flights.push({
      id, flightNumber: s.flightNumber,
      airlineId: airlineByIata.get(s.airline)!.id,
      aircraftId: ac.id,
      origin: s.origin, destination: rng.pick(DESTS.filter((d) => d !== s.origin)),
      gateId: s.gate ? `gate-${s.gate}` : null,
      status, sta, eta, ata, std, estimatedPushback, atd: null,
      paxTotal: s.paxTotal, paxConnections: s.paxConnections,
      supervisor: s.supervisor,
      tasks, riskEvents: s.exogenous ?? [],
      connections: s.connections ?? [],
      notes: s.notes ?? [],
    });
  }

  // ── Historical departed flights (analytics fuel) ──────────────────────────
  const CAUSES = ["Fueling", "Cabin cleaning", "Catering", "Baggage loading", "Late inbound", "Crew arrival", "Weather", "ATC flow", "None"];
  for (let i = 0; i < 26; i++) {
    const iata = rng.pick(["AA", "UA", "DL", "WN", "AS"] as const);
    const typeCode = rng.pick(["A320", "B738", "E175", "AT76", "A220"] as const);
    const ac = makeAircraft(typeCode);
    const num = `${iata}${rng.int(100, 2400)}`;
    const id = `hist-${i}-${num.toLowerCase()}`;
    const sta = now - rng.int(90, 720) * MIN;
    const arrDelay = rng.chance(0.35) ? rng.int(5, 35) : rng.int(-4, 4);
    const ata = sta + arrDelay * MIN;
    const std = sta + 85 * MIN;
    const depDelay = rng.chance(0.3) ? rng.int(6, 42) : rng.int(-3, 5);
    const cause = depDelay > 5 ? rng.pick(CAUSES.slice(0, 8)) : "None";
    const gate = rng.pick(gates);
    const delays: Partial<Record<TaskType, number>> = {};
    if (cause === "Fueling") delays.FUELING = depDelay;
    else if (cause === "Cabin cleaning") delays.CLEANING = depDelay;
    else if (cause === "Catering") delays.CATERING = depDelay;
    else if (cause === "Baggage loading") delays.BAG_LOAD = depDelay;
    else if (cause === "Crew arrival") delays.CREW_ARRIVAL = depDelay;
    else if (depDelay > 5) delays.BOARDING = depDelay;

    const { tasks } = buildTasks({ rng, now, flightId: id, sta, ata, taskDelays: delays, crewFor });
    flights.push({
      id, flightNumber: num,
      airlineId: airlineByIata.get(iata)!.id, aircraftId: ac.id,
      origin: rng.pick(DESTS), destination: rng.pick(DESTS),
      gateId: gate.id, status: "DEPARTED",
      sta, eta: sta, ata, std,
      estimatedPushback: std + depDelay * MIN,
      atd: std + depDelay * MIN,
      paxTotal: rng.int(58, TYPE_META[typeCode].seats),
      paxConnections: rng.int(0, 20),
      supervisor: rng.pick(SUPERVISORS),
      tasks, riskEvents: [], connections: [], notes: [],
    });
  }

  // ── Weather ───────────────────────────────────────────────────────────────
  const weather: WeatherEvent[] = [
    {
      id: "wx-1", airport, kind: "MARINE_LAYER", severity: "ATTENTION",
      detail: "Marine layer lowering to 900 ft AGL after 21:00L; possible arrival metering on the RNAV to 27",
      startsAt: now + 60 * MIN, endsAt: now + 6 * 60 * MIN,
    },
    {
      id: "wx-2", airport: "SFO", kind: "LOW_VIS", severity: "HIGH",
      detail: "SFO low-visibility ops; ground delay program affecting Bay Area departures",
      startsAt: now - 90 * MIN, endsAt: now + 3 * 60 * MIN,
    },
  ];

  // ── Gate conflicts ────────────────────────────────────────────────────────
  const conflicts: GateConflict[] = [
    {
      id: "gc-b7",
      gateCode: "B7",
      occupyingFlightId: "f-aa238",
      inboundFlightId: "f-ua1584",
      overlapMinutes: 18,
      severity: "CRITICAL",
      recommendation: "Hold UA1584 on taxiway Charlie or swap to B8 after WN233 pushback (~22 min).",
    },
    {
      id: "gc-b10",
      gateCode: "B10",
      occupyingFlightId: "f-dl404",
      inboundFlightId: "f-ua912",
      overlapMinutes: 4,
      severity: "ATTENTION",
      recommendation: "DL404 pushback imminent; sequence UA912 to arrive on-stand 5 min after vacate.",
    },
  ];

  // ── Alerts ────────────────────────────────────────────────────────────────
  const alerts: Alert[] = [
    { id: "alr-1", severity: "CRITICAL", kind: "GATE_CONFLICT", title: "Gate conflict — B7", message: "UA1584 (ETA +24 min) assigned to B7 while AA238 turnaround is running 18 min over. Overlap projected at 18 minutes.", flightId: "f-ua1584", gateCode: "B7", at: now - 6 * MIN, acknowledged: false },
    { id: "alr-2", severity: "CRITICAL", kind: "CRITICAL_TURNAROUND", title: "Critical turnaround — AA238", message: "Fueling blocked at 40% with single truck coverage in Terminal B. Departure risk critical; 41 connecting passengers exposed.", flightId: "f-aa238", gateCode: "B7", at: now - 11 * MIN, acknowledged: false },
    { id: "alr-3", severity: "HIGH", kind: "FUEL_DELAY", title: "Fuel truck 2 out of service", message: "Hydraulic fault on truck 2. Fuel One operating single-truck rotation A5 → B7 → B9. Expect +10–15 min on Terminal B fuel starts.", flightId: null, gateCode: null, at: now - 26 * MIN, acknowledged: true },
    { id: "alr-4", severity: "HIGH", kind: "EQUIPMENT", title: "Belt loader BL-07 down at B8", message: "WN233 forward hold being hand-loaded. Baggage load projected +18 min.", flightId: "f-wn233", gateCode: "B8", at: now - 19 * MIN, acknowledged: false },
    { id: "alr-5", severity: "ATTENTION", kind: "CREW_UNAVAILABLE", title: "Cleaning capacity stretched", message: "CleanTech Delta at 92% utilization; WN417 cabin cleaning start slipped 15 min.", flightId: "f-wn417", gateCode: "B6", at: now - 23 * MIN, acknowledged: true },
    { id: "alr-6", severity: "ATTENTION", kind: "WEATHER", title: "Marine layer advisory — SAN", message: "Ceiling forecast 900 ft after 21:00L. Possible arrival metering; monitor evening bank.", flightId: null, gateCode: null, at: now - 41 * MIN, acknowledged: true },
    { id: "alr-7", severity: "HIGH", kind: "WEATHER", title: "SFO ground delay program", message: "Low-visibility ops at SFO. UA912 return sector may receive EDCT; verify before boarding.", flightId: "f-ua912", gateCode: "B10", at: now - 34 * MIN, acknowledged: false },
    { id: "alr-8", severity: "ATTENTION", kind: "SLA_MISSED", title: "SLA missed — UA689 catering", message: "Catering start exceeded the 25-minute SLA window by 12 minutes at B9.", flightId: "f-ua689", gateCode: "B9", at: now - 14 * MIN, acknowledged: false },
    { id: "alr-9", severity: "INFO", kind: "PUSHBACK_DELAY", title: "AS102 boarding running +4", message: "Boarding pace slightly behind at A4; pushback projected 4 minutes past STD.", flightId: "f-as102", gateCode: "A4", at: now - 8 * MIN, acknowledged: true },
  ];

  // ── Activity feed ─────────────────────────────────────────────────────────
  const activity: ActivityItem[] = [
    { id: "act-1", at: now - 2 * MIN, entity: "TASK", message: "DL889 — catering complete at A2", severity: "INFO", flightId: "f-dl889" },
    { id: "act-2", at: now - 3 * MIN, entity: "GATE", message: "B7 conflict countdown updated: 18 min overlap projected", severity: "CRITICAL", flightId: "f-aa238" },
    { id: "act-3", at: now - 5 * MIN, entity: "CREW", message: "Fuel One departed A5, en route B7 (AA238)", severity: "ATTENTION", flightId: "f-aa238" },
    { id: "act-4", at: now - 7 * MIN, entity: "TASK", message: "DL404 — boarding 80% complete at B10", severity: "INFO", flightId: "f-dl404" },
    { id: "act-5", at: now - 9 * MIN, entity: "TASK", message: "WN233 — baggage load resumed with hand-load procedure", severity: "ATTENTION", flightId: "f-wn233" },
    { id: "act-6", at: now - 12 * MIN, entity: "ALERT", message: "Ops acknowledged fuel truck 2 outage", severity: "INFO", flightId: null },
    { id: "act-7", at: now - 15 * MIN, entity: "TASK", message: "AS102 — dispatch release received", severity: "INFO", flightId: "f-as102" },
    { id: "act-8", at: now - 18 * MIN, entity: "FLIGHT", message: "AA764 revised ETA +25 min (late ex-ORD)", severity: "ATTENTION", flightId: "f-aa764" },
    { id: "act-9", at: now - 21 * MIN, entity: "TASK", message: "UA689 — catering started 12 min past SLA at B9", severity: "ATTENTION", flightId: "f-ua689" },
    { id: "act-10", at: now - 24 * MIN, entity: "CREW", message: "CleanTech Delta split team assigned B6/B8", severity: "INFO", flightId: null },
  ];

  return { now, airport, airlines, aircraft, gates, crews, flights, alerts, weather, conflicts, activity };
}
