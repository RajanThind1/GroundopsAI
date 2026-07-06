[README-3.md](https://github.com/user-attachments/files/29724019/README-3.md)
# GroundopsAI
Prevent turnaround delays before they cascade
# GroundOps AI

**Prevent turnaround delays before they cascade.**

GroundOps AI is an enterprise-grade SaaS platform for airport operations control centers, ground handling companies, FBOs, charter operators, and regional airlines. It continuously watches every active turnaround, scores departure risk with a transparent weighted engine, detects gate conflicts hours ahead, and recommends the specific action that protects each departure slot.

Built with Next.js 14 (App Router), TypeScript, Tailwind CSS, Prisma, Supabase, React Query, Recharts, and jsPDF.

---

## Quick start (demo mode — zero configuration)

```bash
npm install
npm run dev
```

Open http://localhost:3000. That's it.

Demo mode runs a **deterministic in-memory operational store** — no database or Supabase project required. It models a full bank at San Diego International (SAN): 20+ active flights, 10 gates, 6 ground crews, 4 airlines, a mixed fleet (A320, 737-800, E175, ATR 72, A220), gate conflicts, fuel and cleaning delays, crew shortages, weather windows, and a trailing set of completed departures for analytics. The snapshot rebuilds every 30 seconds relative to the current time, so the board advances live — tasks progress, ETAs count down, alerts fire — while every session tells the same operational story (flight **AA238** is the scripted critical scenario: late arrival, blocked fueling, and a gate conflict).

Sign in from `/login` by picking a role. Permissions are enforced per role:

| Role | Dashboard | Analytics | Ack alerts | Edit tasks | Gate changes | PDF export | Manage users |
| --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| Admin | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Operations Manager | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| Ground Supervisor | ✓ | ✓ | ✓ | ✓ | — | — | — |
| Ground Crew | ✓ | — | — | ✓ | — | — | — |
| Viewer | ✓ | ✓ | — | — | — | — | — |

---

## Production mode (Supabase + PostgreSQL)

1. Create a [Supabase](https://supabase.com) project.
2. Copy the env template and fill it in:

   ```bash
   cp .env.example .env
   ```

   | Variable | Where to find it |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Project Settings → API |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Project Settings → API |
   | `DATABASE_URL` | Project Settings → Database → **pooled** connection string |
   | `DIRECT_URL` | Project Settings → Database → **direct** connection string |

3. Create the schema and seed it:

   ```bash
   npm run db:generate   # prisma generate
   npm run db:migrate    # prisma migrate dev
   npm run db:seed       # persists the same deterministic bank into Postgres
   ```

4. Create users in Supabase Auth and set their role claim (read at sign-in):

   ```sql
   update auth.users
   set raw_app_meta_data = raw_app_meta_data || '{"role": "OPERATIONS_MANAGER"}'
   where email = 'ops@yourairport.com';
   ```

   Valid roles: `ADMIN`, `OPERATIONS_MANAGER`, `GROUND_SUPERVISOR`, `GROUND_CREW`, `VIEWER`.

5. `npm run dev` — the login page automatically switches from demo role sign-in to Supabase credential sign-in when the env vars are present.

---

## What's inside

### Pages

| Route | Description |
| --- | --- |
| `/` | Marketing landing page — the hero renders a live risk board from real engine output |
| `/login` | Role-based demo sign-in, or Supabase credentials in production mode |
| `/dashboard` | 10 KPI cards, full flight operations table (search / filter / sort / column visibility / pagination), ranked recommendations, live activity, alert preview |
| `/flights/[id]` | Turnaround Gantt timeline with NOW and STD sweep lines, risk gauge and score composition, 19-task breakdown with dependencies and blocking issues, crew/equipment/connections, historical comparison |
| `/gates` | Gate board with conflict countdowns, airport-wide occupancy timeline (±2.5 h window), conflict register with recommended reassignments |
| `/alerts` | Alert center — severity KPIs, active weather advisories, acknowledgeable alert feed (permission-gated) |
| `/analytics` | Turnaround times, delay trends, live risk distribution, gate utilization, crew productivity, task completion rates |
| `/reports` | Report center — pick any active flight, preview the root-cause analysis, export a branded PDF |

### Risk prediction engine (`src/lib/risk-engine.ts`)

A transparent, weighted rules engine — every point traceable to a named event:

| Event | Points | | Event | Points |
| --- | --- | --- | --- | --- |
| Gate conflict / occupied | +30 | | Equipment unavailable | +14 |
| Crew unavailable | +25 | | Cleaning / boarding delayed | +12 |
| Fuel delay | +20 | | Maintenance flag | +12 |
| Schedule compression | +18 | | Missing dispatch release | +10 |
| Late arrival / late inbound | +15 | | Weather impact | +10 |

Output per flight: **risk score (0–100)**, category (On Track / Attention / High Risk / Critical), **probability of missing departure**, estimated delay minutes, primary cause, secondary causes, and a confidence rating.

### AI operations assistant (`src/lib/assistant.ts`, mocked)

A right-side panel that answers exclusively from live board data. Try:

- *Which departures are most at risk?*
- *Explain flight AA238.*
- *Why is gate B7 congested?*
- *What should operations prioritize?*
- *Generate a delay summary.* / *Create an executive report.*
- *Recommend crew reallocations.*

Every answer includes a summary, operational reasoning, root cause, supporting data, recommended action, and priority level.

### Architecture

```
src/
├── app/
│   ├── page.tsx                 # Landing page
│   ├── login/                   # Demo + Supabase sign-in
│   ├── api/assistant/           # Mocked AI endpoint (answers from the snapshot)
│   └── (ops)/                   # Authenticated shell: dashboard, flights,
│       │                        # gates, alerts, analytics, reports
│       └── layout.tsx           # Session guard + ops shell + AI panel
├── components/
│   ├── ops/                     # Flight table, Gantt, gate board, charts,
│   │                            # alert feed, PDF export, AI panel, shell
│   └── ui/                      # Primitives (card, badge, button, table, …)
├── lib/
│   ├── data/                    # Types, deterministic seed, snapshot store
│   ├── auth/                    # Session, permission matrix, Supabase client
│   ├── risk-engine.ts           # Weighted scoring + bottleneck detection
│   ├── recommendations.ts       # Recommended-action engine (with reasons)
│   └── assistant.ts             # Mock AI grounded in board data
├── middleware.ts                # Route protection
prisma/
├── schema.prisma                # Normalized PostgreSQL schema (19 models)
└── seed.ts                      # Persists the deterministic bank to Postgres
```

**Dual-mode data strategy.** The domain types in `src/lib/data/types.ts` mirror `prisma/schema.prisma` exactly. Demo mode hydrates them from a seeded RNG; production mode hydrates the same shapes from PostgreSQL. Server Components read from `getSnapshot()`, so swapping the data source touches one module.

### Scripts

```bash
npm run dev          # Development server
npm run build        # Production build
npm run start        # Serve the production build
npm run typecheck    # tsc --noEmit
npm run lint         # next lint
npm run test         # vitest — 22 DOM interaction tests (table, alerts, reports, AI panel)
npm run db:generate  # prisma generate
npm run db:migrate   # prisma migrate dev
npm run db:seed      # seed PostgreSQL with the demo bank
```

---

## Demo script (for a stakeholder walkthrough)

1. **Landing page** — the hero table is live engine output, not a mockup.
2. **Sign in as Operations Manager** — full OCC permissions.
3. **Dashboard** — note *Flights at Risk*; **AA238** sits at the top of the board.
4. **Open AA238** — late arrival, fueling blocked behind a single truck rotation, and a gate conflict compress the turnaround; the Gantt shows exactly where the slack ran out.
5. **Ask the AI panel** *"Explain flight AA238"* — reasoning, root cause, and a prioritized action.
6. **Gates** — the occupancy timeline shows the conflict window; the register recommends the reassignment.
7. **Reports** — export the AA238 delay report as a branded PDF.
8. **Sign out, sign back in as Viewer** — acknowledgment buttons and exports are gone: RBAC enforced.

---

## Pricing (product placeholder)

| | Starter | Pro | Enterprise |
| --- | --- | --- | --- |
| Price | $499/mo | $1,499/mo | Custom |
| Stations | 1 | Up to 3 | Unlimited |
| Risk engine | Basic | Full | Full + tuning |
| AI assistant | — | ✓ | ✓ |
| PDF reports | 5/mo | Unlimited | Unlimited + branding |
| RBAC | 3 roles | 5 roles | Custom + SSO |

---

© GroundOps AI, Inc. Demo data is synthetic; airline codes and flights are fictional.
