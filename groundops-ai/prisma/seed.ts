/**
 * GroundOps AI — database seed.
 *
 * Reuses the same deterministic snapshot builder that powers demo mode
 * (src/lib/data/seed.ts), so a freshly seeded database tells the exact
 * operational story the in-memory demo does: 20+ active flights at SAN,
 * 10 gates, 6 ground crews, 4 airlines, gate conflicts, fuel and cleaning
 * delays, weather, and a trailing bank of completed departures.
 *
 * Run with:  npx prisma db seed   (or: npm run db:seed)
 */
import { PrismaClient } from "@prisma/client";
import { buildSnapshot } from "../src/lib/data/seed";
import { ROLE_LABEL } from "../src/lib/auth/roles";
import type { RoleName, TaskType } from "../src/lib/data/types";

const prisma = new PrismaClient();

const d = (ms: number | null | undefined) => (ms == null ? null : new Date(ms));

async function main() {
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const snapshot = buildSnapshot(now);

  console.log(`Seeding GroundOps AI for ${snapshot.airport} @ ${new Date(now).toISOString()}`);

  // ---- Wipe in dependency order (idempotent reseed) -----------------
  await prisma.$transaction([
    prisma.taskDependency.deleteMany(),
    prisma.notification.deleteMany(),
    prisma.activityLog.deleteMany(),
    prisma.supervisorNote.deleteMany(),
    prisma.passengerConnection.deleteMany(),
    prisma.delayReport.deleteMany(),
    prisma.riskEvent.deleteMany(),
    prisma.crewAssignment.deleteMany(),
    prisma.turnaroundTask.deleteMany(),
    prisma.gateConflict.deleteMany(),
    prisma.weatherEvent.deleteMany(),
    prisma.flight.deleteMany(),
    prisma.groundCrew.deleteMany(),
    prisma.gate.deleteMany(),
    prisma.aircraft.deleteMany(),
    prisma.airline.deleteMany(),
    prisma.user.deleteMany(),
    prisma.role.deleteMany(),
  ]);

  // ---- Roles & users -------------------------------------------------
  const roleIds = new Map<RoleName, string>();
  for (const name of Object.keys(ROLE_LABEL) as RoleName[]) {
    const role = await prisma.role.create({ data: { name } });
    roleIds.set(name, role.id);
  }

  const DEMO_USERS: { email: string; fullName: string; role: RoleName }[] = [
    { email: "admin@groundops.demo", fullName: "Dana Reyes", role: "ADMIN" },
    { email: "ops.manager@groundops.demo", fullName: "Marcus Chen", role: "OPERATIONS_MANAGER" },
    { email: "supervisor@groundops.demo", fullName: "Priya Nair", role: "GROUND_SUPERVISOR" },
    { email: "crew@groundops.demo", fullName: "Leo Alvarez", role: "GROUND_CREW" },
    { email: "viewer@groundops.demo", fullName: "Sam Whitfield", role: "VIEWER" },
  ];
  for (const u of DEMO_USERS) {
    await prisma.user.create({
      data: { email: u.email, fullName: u.fullName, roleId: roleIds.get(u.role)! },
    });
  }

  // Supervisors referenced by flights become Ground Supervisor users.
  const supervisorNames = Array.from(new Set(snapshot.flights.map((f) => f.supervisor)));
  const supervisorIdByName = new Map<string, string>();
  for (const name of supervisorNames) {
    const email = `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@groundops.demo`;
    const user = await prisma.user.upsert({
      where: { email },
      update: {},
      create: { email, fullName: name, roleId: roleIds.get("GROUND_SUPERVISOR")! },
    });
    supervisorIdByName.set(name, user.id);
  }

  // ---- Reference data (keep in-memory ids so FKs map 1:1) ------------
  for (const a of snapshot.airlines) {
    await prisma.airline.create({
      data: { id: a.id, iata: a.iata, icao: a.icao, name: a.name, brandHex: a.brandHex },
    });
  }
  for (const ac of snapshot.aircraft) {
    await prisma.aircraft.create({
      data: {
        id: ac.id,
        registration: ac.registration,
        typeCode: ac.typeCode,
        typeName: ac.typeName,
        seats: ac.seats,
        maintenanceFlag: ac.maintenanceFlag,
      },
    });
  }
  for (const g of snapshot.gates) {
    await prisma.gate.create({
      data: { id: g.id, code: g.code, terminal: g.terminal, stand: g.stand, hasJetBridge: g.hasJetBridge },
    });
  }
  for (const c of snapshot.crews) {
    await prisma.groundCrew.create({
      data: {
        id: c.id,
        callsign: c.callsign,
        specialty: c.specialty,
        headcount: c.headcount,
        shiftStart: d(c.shiftStart)!,
        shiftEnd: d(c.shiftEnd)!,
        available: c.available,
      },
    });
  }

  // ---- Flights, tasks, dependencies, risk, connections, notes --------
  let taskCount = 0;
  let depCount = 0;
  for (const f of snapshot.flights) {
    await prisma.flight.create({
      data: {
        id: f.id,
        flightNumber: f.flightNumber,
        airlineId: f.airlineId,
        aircraftId: f.aircraftId,
        origin: f.origin,
        destination: f.destination,
        gateId: f.gateId,
        status: f.status,
        sta: d(f.sta)!,
        eta: d(f.eta)!,
        ata: d(f.ata),
        std: d(f.std)!,
        estimatedPushback: d(f.estimatedPushback)!,
        atd: d(f.atd),
        paxTotal: f.paxTotal,
        paxConnections: f.paxConnections,
        supervisorId: supervisorIdByName.get(f.supervisor) ?? null,
      },
    });

    const taskIdByType = new Map<TaskType, string>();
    for (const t of f.tasks) {
      const created = await prisma.turnaroundTask.create({
        data: {
          id: t.id,
          flightId: f.id,
          taskType: t.taskType,
          status: t.status,
          crewId: t.crewId,
          targetStart: d(t.targetStart)!,
          targetEnd: d(t.targetEnd)!,
          actualStart: d(t.actualStart),
          actualEnd: d(t.actualEnd),
          delayMinutes: t.delayMinutes,
          completion: t.completion,
          blockingIssue: t.blockingIssue,
          note: t.note,
        },
      });
      taskIdByType.set(t.taskType, created.id);
      taskCount++;

      if (t.crewId) {
        await prisma.crewAssignment.create({
          data: { crewId: t.crewId, flightId: f.id, roleOnRamp: t.taskType },
        });
      }
    }
    for (const t of f.tasks) {
      for (const prereqType of t.dependsOn) {
        const prerequisiteId = taskIdByType.get(prereqType);
        if (!prerequisiteId) continue;
        await prisma.taskDependency.create({
          data: { taskId: taskIdByType.get(t.taskType)!, prerequisiteId },
        });
        depCount++;
      }
    }

    for (const e of f.riskEvents) {
      await prisma.riskEvent.create({
        data: { flightId: f.id, code: e.code, label: e.label, points: e.points, detail: e.detail },
      });
    }
    for (const c of f.connections) {
      await prisma.passengerConnection.create({
        data: {
          flightId: f.id,
          connectingTo: c.connectingTo,
          paxCount: c.paxCount,
          minConnectMinutes: c.minConnectMinutes,
          atRisk: c.atRisk,
        },
      });
    }
    for (const n of f.notes) {
      await prisma.supervisorNote.create({
        data: {
          flightId: f.id,
          authorId: supervisorIdByName.get(n.author) ?? null,
          body: n.body,
          createdAt: d(n.at)!,
        },
      });
    }

    // Historical departures get a delay report for the reports archive.
    if (f.status === "DEPARTED" && f.atd) {
      const delayMinutes = Math.max(0, Math.round((f.atd - f.std) / 60_000));
      if (delayMinutes > 0) {
        await prisma.delayReport.create({
          data: {
            flightId: f.id,
            rootCause: f.riskEvents[0]?.label ?? "Turnaround compression",
            delayMinutes,
            narrative: `Flight ${f.flightNumber} departed ${delayMinutes} min after STD. ${f.riskEvents
              .map((e) => e.label)
              .join("; ") || "No exogenous risk events recorded."}`,
            createdBy: f.supervisor,
          },
        });
      }
    }
  }

  // ---- Gate conflicts -------------------------------------------------
  const gateIdByCode = new Map(snapshot.gates.map((g) => [g.code, g.id]));
  for (const c of snapshot.conflicts) {
    await prisma.gateConflict.create({
      data: {
        gateId: gateIdByCode.get(c.gateCode)!,
        overlapMinutes: c.overlapMinutes,
        severity: c.severity,
        recommendation: c.recommendation,
        flights: { connect: [{ id: c.occupyingFlightId }, { id: c.inboundFlightId }] },
      },
    });
  }

  // ---- Weather, activity, notifications -------------------------------
  for (const w of snapshot.weather) {
    await prisma.weatherEvent.create({
      data: {
        airport: w.airport,
        kind: w.kind,
        severity: w.severity,
        detail: w.detail,
        startsAt: d(w.startsAt)!,
        endsAt: d(w.endsAt)!,
      },
    });
  }
  for (const item of snapshot.activity) {
    await prisma.activityLog.create({
      data: {
        entity: item.entity,
        entityId: item.flightId ?? "SYSTEM",
        action: item.severity,
        message: item.message,
        createdAt: d(item.at)!,
      },
    });
  }

  const opsManager = await prisma.user.findUnique({ where: { email: "ops.manager@groundops.demo" } });
  if (opsManager) {
    for (const a of snapshot.alerts.filter((al) => !al.acknowledged).slice(0, 8)) {
      await prisma.notification.create({
        data: { userId: opsManager.id, severity: a.severity, title: a.title, body: a.message },
      });
    }
  }

  console.log(
    `Seeded: ${snapshot.airlines.length} airlines · ${snapshot.aircraft.length} aircraft · ${snapshot.gates.length} gates · ` +
      `${snapshot.crews.length} crews · ${snapshot.flights.length} flights · ${taskCount} tasks · ${depCount} dependencies · ` +
      `${snapshot.conflicts.length} gate conflicts · ${snapshot.weather.length} weather events`
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
