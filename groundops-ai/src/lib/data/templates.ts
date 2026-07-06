import type { TaskType } from "./types";

// mulberry32 — deterministic PRNG so every demo session tells the same story
export function createRng(seed: number) {
  let a = seed >>> 0;
  return {
    next(): number {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(min: number, max: number): number {
      return Math.floor(this.next() * (max - min + 1)) + min;
    },
    pick<T>(arr: readonly T[]): T {
      return arr[Math.floor(this.next() * arr.length)];
    },
    chance(p: number): boolean {
      return this.next() < p;
    },
  };
}

export type Rng = ReturnType<typeof createRng>;

export interface TaskTemplate {
  type: TaskType;
  label: string;
  offsetMin: number; // minutes after ATA the task should start
  durationMin: number;
  dependsOn: TaskType[];
  crewSpecialty: "RAMP" | "FUEL" | "CLEAN" | "CATERING" | "BAGGAGE" | "MULTI" | null;
  boardingGate: boolean; // must complete before boarding can start
}

// Standard narrow-body turnaround profile (~85 min block-to-block).
export const TASK_TEMPLATES: TaskTemplate[] = [
  { type: "MARSHALLING",      label: "Marshalling",        offsetMin: 0,  durationMin: 3,  dependsOn: [],                                  crewSpecialty: "RAMP",     boardingGate: false },
  { type: "CHOCKS_ON",        label: "Chocks on",          offsetMin: 3,  durationMin: 2,  dependsOn: ["MARSHALLING"],                     crewSpecialty: "RAMP",     boardingGate: false },
  { type: "GPU_CONNECTED",    label: "GPU connected",      offsetMin: 5,  durationMin: 3,  dependsOn: ["CHOCKS_ON"],                       crewSpecialty: "RAMP",     boardingGate: false },
  { type: "DEPLANING",        label: "Passenger deplaning",offsetMin: 7,  durationMin: 13, dependsOn: ["CHOCKS_ON"],                       crewSpecialty: null,       boardingGate: false },
  { type: "CARGO_UNLOAD",     label: "Cargo unload",       offsetMin: 8,  durationMin: 15, dependsOn: ["CHOCKS_ON"],                       crewSpecialty: "BAGGAGE",  boardingGate: false },
  { type: "BAG_UNLOAD",       label: "Baggage unload",     offsetMin: 8,  durationMin: 18, dependsOn: ["CHOCKS_ON"],                       crewSpecialty: "BAGGAGE",  boardingGate: false },
  { type: "LAVATORY",         label: "Lavatory service",   offsetMin: 12, durationMin: 10, dependsOn: ["CHOCKS_ON"],                       crewSpecialty: "CLEAN",    boardingGate: false },
  { type: "POTABLE_WATER",    label: "Potable water",      offsetMin: 14, durationMin: 8,  dependsOn: ["CHOCKS_ON"],                       crewSpecialty: "CLEAN",    boardingGate: false },
  { type: "FUELING",          label: "Fueling",            offsetMin: 15, durationMin: 22, dependsOn: ["CHOCKS_ON"],                       crewSpecialty: "FUEL",     boardingGate: true },
  { type: "CLEANING",         label: "Cabin cleaning",     offsetMin: 21, durationMin: 18, dependsOn: ["DEPLANING"],                       crewSpecialty: "CLEAN",    boardingGate: true },
  { type: "CATERING",         label: "Catering",           offsetMin: 23, durationMin: 15, dependsOn: ["DEPLANING"],                       crewSpecialty: "CATERING", boardingGate: true },
  { type: "CREW_ARRIVAL",     label: "Crew arrival",       offsetMin: 30, durationMin: 5,  dependsOn: [],                                  crewSpecialty: null,       boardingGate: true },
  { type: "BAG_LOAD",         label: "Baggage loading",    offsetMin: 32, durationMin: 20, dependsOn: ["BAG_UNLOAD"],                      crewSpecialty: "BAGGAGE",  boardingGate: false },
  { type: "DISPATCH_RELEASE", label: "Dispatch release",   offsetMin: 40, durationMin: 6,  dependsOn: ["CREW_ARRIVAL"],                    crewSpecialty: null,       boardingGate: true },
  { type: "BOARDING",         label: "Boarding",           offsetMin: 46, durationMin: 26, dependsOn: ["CLEANING", "CATERING", "FUELING", "CREW_ARRIVAL", "DISPATCH_RELEASE"], crewSpecialty: null, boardingGate: false },
  { type: "DOORS_CLOSED",     label: "Doors closed",       offsetMin: 73, durationMin: 2,  dependsOn: ["BOARDING", "BAG_LOAD"],            crewSpecialty: null,       boardingGate: false },
  { type: "PUSHBACK_READY",   label: "Pushback ready",     offsetMin: 75, durationMin: 3,  dependsOn: ["DOORS_CLOSED"],                    crewSpecialty: "RAMP",     boardingGate: false },
  { type: "PUSHBACK",         label: "Pushback",           offsetMin: 78, durationMin: 4,  dependsOn: ["PUSHBACK_READY"],                  crewSpecialty: "RAMP",     boardingGate: false },
  { type: "TAXI",             label: "Taxi",               offsetMin: 82, durationMin: 10, dependsOn: ["PUSHBACK"],                        crewSpecialty: null,       boardingGate: false },
];

export const TASK_LABEL: Record<TaskType, string> = Object.fromEntries(
  TASK_TEMPLATES.map((t) => [t.type, t.label])
) as Record<TaskType, string>;
