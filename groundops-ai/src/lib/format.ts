import type { AlertSeverity, RiskCategory, TaskStatus } from "./data/types";

/** Operational display timezone. All board times are shown in station local
 *  time (SAN → America/Los_Angeles by default). Pinning the zone keeps
 *  server-rendered HTML and client hydration byte-identical regardless of
 *  where the server or the viewer's browser is located. */
export const OPS_TZ = process.env.NEXT_PUBLIC_OPS_TZ || "America/Los_Angeles";

export const fmtTime = (ms: number | null | undefined) =>
  ms == null
    ? "—"
    : new Date(ms).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: OPS_TZ });

export const fmtClock = (ms: number) =>
  new Date(ms).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: OPS_TZ });

export const fmtRel = (ms: number, now: number) => {
  const d = Math.round((ms - now) / 60000);
  if (d === 0) return "now";
  return d > 0 ? `in ${d} min` : `${-d} min ago`;
};

export const fmtDur = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min}m`);

export const riskLabel: Record<RiskCategory, string> = {
  ON_TRACK: "On Track",
  ATTENTION: "Attention",
  HIGH_RISK: "High Risk",
  CRITICAL: "Critical",
};

export const riskColor: Record<RiskCategory, string> = {
  ON_TRACK: "#2DD48F",
  ATTENTION: "#F5C542",
  HIGH_RISK: "#F97E2B",
  CRITICAL: "#F5484D",
};

export const severityColor: Record<AlertSeverity, string> = {
  INFO: "#4DA3FF",
  ATTENTION: "#F5C542",
  HIGH: "#F97E2B",
  CRITICAL: "#F5484D",
};

export const taskStatusLabel: Record<TaskStatus, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In progress",
  COMPLETE: "Complete",
  DELAYED: "Delayed",
  BLOCKED: "Blocked",
};

export const taskStatusColor: Record<TaskStatus, string> = {
  PENDING: "#64748B",
  IN_PROGRESS: "#4DA3FF",
  COMPLETE: "#2DD48F",
  DELAYED: "#F5C542",
  BLOCKED: "#F5484D",
};

export const flightStatusLabel: Record<string, string> = {
  SCHEDULED: "Scheduled",
  INBOUND: "Inbound",
  TURNAROUND: "Turnaround",
  BOARDING: "Boarding",
  DEPARTED: "Departed",
};
