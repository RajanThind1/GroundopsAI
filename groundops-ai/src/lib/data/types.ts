// Domain model for the in-memory operational store (demo mode).
// Mirrors prisma/schema.prisma so production mode can hydrate the same shapes.

export type RoleName =
  | "ADMIN"
  | "OPERATIONS_MANAGER"
  | "GROUND_SUPERVISOR"
  | "GROUND_CREW"
  | "VIEWER";

export type FlightStatus =
  | "SCHEDULED"
  | "INBOUND"
  | "TURNAROUND"
  | "BOARDING"
  | "DEPARTED";

export type TaskStatus =
  | "PENDING"
  | "IN_PROGRESS"
  | "COMPLETE"
  | "DELAYED"
  | "BLOCKED";

export type RiskCategory = "ON_TRACK" | "ATTENTION" | "HIGH_RISK" | "CRITICAL";
export type AlertSeverity = "INFO" | "ATTENTION" | "HIGH" | "CRITICAL";

export type TaskType =
  | "MARSHALLING"
  | "CHOCKS_ON"
  | "GPU_CONNECTED"
  | "DEPLANING"
  | "CLEANING"
  | "LAVATORY"
  | "POTABLE_WATER"
  | "FUELING"
  | "CATERING"
  | "CARGO_UNLOAD"
  | "BAG_UNLOAD"
  | "BAG_LOAD"
  | "CREW_ARRIVAL"
  | "DISPATCH_RELEASE"
  | "BOARDING"
  | "DOORS_CLOSED"
  | "PUSHBACK_READY"
  | "PUSHBACK"
  | "TAXI";

export interface Airline {
  id: string;
  iata: string;
  icao: string;
  name: string;
  brandHex: string;
}

export interface Aircraft {
  id: string;
  registration: string;
  typeCode: "A320" | "B738" | "E175" | "AT76" | "A220";
  typeName: string;
  seats: number;
  maintenanceFlag: boolean;
}

export interface Gate {
  id: string;
  code: string;
  terminal: string;
  stand: string;
  hasJetBridge: boolean;
}

export interface GroundCrew {
  id: string;
  callsign: string;
  specialty: "RAMP" | "FUEL" | "CLEAN" | "CATERING" | "BAGGAGE" | "MULTI";
  headcount: number;
  shiftStart: number; // epoch ms
  shiftEnd: number;
  available: boolean;
  utilization: number; // 0-100
}

export interface TurnaroundTask {
  id: string;
  flightId: string;
  taskType: TaskType;
  label: string;
  status: TaskStatus;
  crewId: string | null;
  targetStart: number;
  targetEnd: number;
  actualStart: number | null;
  actualEnd: number | null;
  delayMinutes: number;
  completion: number;
  blockingIssue: string | null;
  note: string | null;
  dependsOn: TaskType[];
}

export interface RiskEvent {
  code: string;
  label: string;
  points: number;
  detail: string;
}

export interface RiskAssessment {
  score: number; // 0-100
  category: RiskCategory;
  missProbability: number; // 0-1
  estimatedDelayMinutes: number;
  primaryCause: string | null;
  secondaryCauses: string[];
  confidence: number; // 0-100
  events: RiskEvent[];
}

export interface Recommendation {
  id: string;
  flightId: string | null;
  gateCode: string | null;
  action: string;
  reason: string;
  priority: AlertSeverity;
  category:
    | "CREW"
    | "FUEL"
    | "GATE"
    | "BOARDING"
    | "DISPATCH"
    | "CLEANING"
    | "MAINTENANCE"
    | "PASSENGER"
    | "ESCALATION";
}

export interface PassengerConnection {
  connectingTo: string;
  paxCount: number;
  minConnectMinutes: number;
  atRisk: boolean;
}

export interface SupervisorNote {
  author: string;
  body: string;
  at: number;
}

export interface Flight {
  id: string;
  flightNumber: string;
  airlineId: string;
  aircraftId: string;
  origin: string;
  destination: string;
  gateId: string | null;
  status: FlightStatus;
  sta: number;
  eta: number;
  ata: number | null;
  std: number;
  estimatedPushback: number;
  atd: number | null;
  paxTotal: number;
  paxConnections: number;
  supervisor: string;
  tasks: TurnaroundTask[];
  riskEvents: RiskEvent[]; // exogenous events injected by ops conditions
  connections: PassengerConnection[];
  notes: SupervisorNote[];
}

export interface Alert {
  id: string;
  severity: AlertSeverity;
  kind:
    | "GATE_CONFLICT"
    | "CREW_UNAVAILABLE"
    | "FUEL_DELAY"
    | "WEATHER"
    | "EQUIPMENT"
    | "SLA_MISSED"
    | "PUSHBACK_DELAY"
    | "CRITICAL_TURNAROUND";
  title: string;
  message: string;
  flightId: string | null;
  gateCode: string | null;
  at: number;
  acknowledged: boolean;
}

export interface WeatherEvent {
  id: string;
  airport: string;
  kind: string;
  severity: AlertSeverity;
  detail: string;
  startsAt: number;
  endsAt: number;
}

export interface GateConflict {
  id: string;
  gateCode: string;
  occupyingFlightId: string;
  inboundFlightId: string;
  overlapMinutes: number;
  severity: AlertSeverity;
  recommendation: string;
}

export interface ActivityItem {
  id: string;
  at: number;
  entity: "FLIGHT" | "TASK" | "GATE" | "CREW" | "ALERT";
  message: string;
  severity: AlertSeverity;
  flightId: string | null;
}

export interface OpsSnapshot {
  now: number;
  airport: string;
  airlines: Airline[];
  aircraft: Aircraft[];
  gates: Gate[];
  crews: GroundCrew[];
  flights: Flight[]; // active + scheduled + historical departed
  alerts: Alert[];
  weather: WeatherEvent[];
  conflicts: GateConflict[];
  activity: ActivityItem[];
}
