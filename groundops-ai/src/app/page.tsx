import Link from "next/link";
import type { Metadata } from "next";
import {
  PlaneTakeoff,
  Radar,
  GaugeCircle,
  TowerControl,
  Users,
  Bell,
  FileText,
  BrainCircuit,
  ArrowRight,
  Check,
  Minus,
} from "lucide-react";
import { activeFlightViews, getSnapshot } from "@/lib/data/store";
import { assessFlight, currentBottleneck, RISK_WEIGHTS } from "@/lib/risk-engine";
import { fmtTime, riskColor, riskLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "GroundOps AI — Prevent turnaround delays before they cascade",
  description:
    "GroundOps AI gives airport operations teams real-time visibility into turnaround performance, gate utilization, crew readiness, and operational bottlenecks.",
};

/* ------------------------------------------------------------------ */
/* Content                                                             */
/* ------------------------------------------------------------------ */

const FEATURES = [
  {
    icon: GaugeCircle,
    title: "Turnaround risk engine",
    body: "Weighted scoring across fueling, crew, gates, weather, and 12 more factors produces a live 0–100 risk score, miss probability, and estimated delay for every tail on the field.",
  },
  {
    icon: Radar,
    title: "Live operations board",
    body: "Every active flight with ETA, ATA, STD, projected pushback, turnaround progress, current bottleneck, and the single action that protects the departure slot.",
  },
  {
    icon: TowerControl,
    title: "Gate conflict detection",
    body: "Occupancy timelines project stand overlaps hours ahead, quantify the overlap in minutes, and recommend reassignments before an inbound holds on the taxiway.",
  },
  {
    icon: BrainCircuit,
    title: "AI operations assistant",
    body: "Ask which departures are most at risk, why a gate is congested, or what to prioritize — answers are grounded in your live board data with reasoning and recommended actions.",
  },
  {
    icon: Bell,
    title: "Operational alert center",
    body: "Gate conflicts, crew shortages, fuel truck delays, missed SLAs, and weather windows — severity-ranked, acknowledgeable, and wired to role-based permissions.",
  },
  {
    icon: FileText,
    title: "Executive delay reports",
    body: "One-click branded PDFs with root cause analysis, task-level breakdown, risk composition, and recommendations — ready for the morning ops review.",
  },
] as const;

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Connect your operation",
    body: "Feed flight schedules, gate plans, and crew rosters through the API or manage them directly. Demo mode ships with a full airport bank out of the box.",
  },
  {
    step: "02",
    title: "The engine watches every turnaround",
    body: "Nineteen coordinated tasks per flight — marshalling to pushback — are tracked against targets, with dependencies and blocking issues modeled explicitly.",
  },
  {
    step: "03",
    title: "Risk surfaces before it cascades",
    body: "Weighted risk events roll up into a score, category, and miss probability. A departure trending critical is flagged while there is still time to act.",
  },
  {
    step: "04",
    title: "Teams act on ranked recommendations",
    body: "Move a fuel crew, resequence catering, request an alternate gate, escalate to the duty manager — each recommendation explains why, so decisions are fast.",
  },
] as const;

const TESTIMONIALS = [
  {
    quote:
      "We caught a gate conflict 40 minutes before it would have put an A320 in a holding pattern. That one save paid for the quarter.",
    name: "Director of Airport Operations",
    org: "Mid-size international airport",
  },
  {
    quote:
      "The risk score is the first thing our duty managers check now. It turned turnaround management from reactive firefighting into a planned sequence.",
    name: "VP Ground Operations",
    org: "Regional airline, 120 daily departures",
  },
  {
    quote:
      "Our handlers finally see the same picture as the OCC. Task-level accountability cut our average turnaround by nine minutes.",
    name: "Station Manager",
    org: "Ground handling company",
  },
] as const;

const TIERS = [
  {
    name: "Starter",
    price: "$499",
    period: "/month",
    blurb: "Single station, core visibility",
    cta: "Start free trial",
    highlight: false,
  },
  {
    name: "Pro",
    price: "$1,499",
    period: "/month",
    blurb: "Multi-terminal, full prediction engine",
    cta: "Start free trial",
    highlight: true,
  },
  {
    name: "Enterprise",
    price: "Custom",
    period: "",
    blurb: "Multi-airport networks, SLAs, SSO",
    cta: "Book a demo",
    highlight: false,
  },
] as const;

const COMPARISON: { feature: string; tiers: [boolean | string, boolean | string, boolean | string] }[] = [
  { feature: "Live flight operations board", tiers: [true, true, true] },
  { feature: "Turnaround task tracking (19 tasks)", tiers: [true, true, true] },
  { feature: "Risk prediction engine", tiers: ["Basic scoring", "Full engine", "Full engine + tuning"] },
  { feature: "Gate conflict detection", tiers: [false, true, true] },
  { feature: "AI operations assistant", tiers: [false, true, true] },
  { feature: "PDF delay reports", tiers: ["5 / month", "Unlimited", "Unlimited + branding"] },
  { feature: "Roles & permissions", tiers: ["3 roles", "5 roles", "Custom RBAC + SSO"] },
  { feature: "Stations included", tiers: ["1", "Up to 3", "Unlimited"] },
  { feature: "API & data export", tiers: [false, true, true] },
  { feature: "Support", tiers: ["Email", "Priority", "24/7 + dedicated CSM"] },
];

const FAQ = [
  {
    q: "How does the risk engine work?",
    a: "It is a transparent, weighted rules engine — not a black box. Operational events (late arrival +15, fuel delay +20, crew missing +25, gate conflict +30, weather +10, and eleven more) accumulate into a 0–100 score with a category, miss probability, estimated delay, and confidence rating. Every point is traceable to a cause your team can act on.",
  },
  {
    q: "Do we need to integrate our systems before we see value?",
    a: "No. GroundOps AI ships with a demo mode that models a full airport bank. For production, flight schedules, gates, and crews load through the API or CSV import; most stations are live within two weeks.",
  },
  {
    q: "Who is GroundOps AI built for?",
    a: "Airport operations control centers, ground handling companies, FBOs, charter operators, and regional airlines — any team accountable for turning aircraft on time.",
  },
  {
    q: "How are roles and permissions handled?",
    a: "Five roles ship out of the box: Admin, Operations Manager, Ground Supervisor, Ground Crew, and Viewer. Permissions gate alert acknowledgment, task edits, gate changes, report exports, and user management. Enterprise adds custom RBAC and SSO.",
  },
  {
    q: "Is the AI assistant sending our data to a third party?",
    a: "The assistant answers exclusively from your operational board data. Nothing leaves your tenant, and every answer cites the flights, gates, and tasks it reasoned over.",
  },
  {
    q: "Can we export reports for airline and airport stakeholders?",
    a: "Yes — one-click branded PDF delay reports with flight summary, timeline, root cause analysis, task breakdown, and recommendations, exportable per flight or per bank.",
  },
];

const AIRPORT_LOGOS = ["SAN DIEGO INTL", "CASCADIA REGIONAL", "GULF COAST INTL", "NORTHPOINT AIRPORT GROUP", "MERIDIAN AVIATION SERVICES", "PACIFIC GATEWAY"];

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function LandingPage() {
  // The hero board is the product demoing itself — live seed data.
  const snapshot = getSnapshot();
  const boardRows = activeFlightViews(snapshot)
    .map((v) => ({ v, risk: assessFlight(v, snapshot) }))
    .sort((a, b) => b.risk.score - a.risk.score)
    .slice(0, 6);

  return (
    <main className="bg-ops-950 text-slate-200">
      {/* ---------------------------------------------------------- */}
      {/* Nav                                                         */}
      {/* ---------------------------------------------------------- */}
      <header className="sticky top-0 z-40 border-b border-ops-border bg-ops-950/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-status-info/15 text-status-info">
              <PlaneTakeoff className="h-4 w-4" />
            </span>
            <span className="font-display text-lg font-semibold uppercase tracking-wider text-white">
              GroundOps <span className="text-status-info">AI</span>
            </span>
          </Link>
          <nav className="hidden items-center gap-6 font-mono text-xs uppercase tracking-wider text-slate-400 md:flex" aria-label="Landing">
            <a href="#features" className="hover:text-white">Features</a>
            <a href="#how-it-works" className="hover:text-white">How it works</a>
            <a href="#pricing" className="hover:text-white">Pricing</a>
            <a href="#faq" className="hover:text-white">FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-md border border-ops-line px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-ops-800"
            >
              Sign in
            </Link>
            <a
              href="#cta"
              className="rounded-md bg-status-info px-3 py-1.5 text-xs font-semibold text-ops-950 hover:bg-status-info/85"
            >
              Book a demo
            </a>
          </div>
        </div>
      </header>

      {/* ---------------------------------------------------------- */}
      {/* Hero — headline + live risk board                            */}
      {/* ---------------------------------------------------------- */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-grid-faint [background-size:32px_32px]" aria-hidden />
        <div className="pointer-events-none absolute -top-32 left-1/2 h-72 w-[640px] -translate-x-1/2 rounded-full bg-status-info/10 blur-3xl" aria-hidden />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-16 lg:grid-cols-2 lg:pb-24 lg:pt-20">
          <div>
            <p className="eyebrow mb-3 flex items-center gap-2">
              <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-status-ontrack" />
              Turnaround operations intelligence
            </p>
            <h1 className="font-display text-4xl font-semibold uppercase leading-[1.05] tracking-wide text-white sm:text-5xl">
              Prevent turnaround delays{" "}
              <span className="text-status-info">before they cascade.</span>
            </h1>
            <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-slate-400">
              GroundOps AI gives airport operations teams real-time visibility into turnaround
              performance, gate utilization, crew readiness, and operational bottlenecks.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a
                href="#cta"
                className="inline-flex items-center gap-2 rounded-md bg-status-info px-5 py-2.5 text-sm font-semibold text-ops-950 hover:bg-status-info/85"
              >
                Book a demo <ArrowRight className="h-4 w-4" />
              </a>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-md border border-ops-line px-5 py-2.5 text-sm font-medium text-slate-200 hover:bg-ops-800"
              >
                Explore the live demo
              </Link>
            </div>
            <p className="mt-4 font-mono text-[11px] text-slate-600">
              No integration required to evaluate — the demo models a full airport bank.
            </p>
          </div>

          {/* Live board — real data from the risk engine */}
          <div className="glass overflow-hidden">
            <div className="flex items-center justify-between border-b border-ops-border px-4 py-2.5">
              <span className="eyebrow flex items-center gap-2">
                <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-status-ontrack" />
                {snapshot.airport} · departures by risk
              </span>
              <span className="font-mono text-[10px] text-slate-500">live risk engine output</span>
            </div>
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-ops-line/60">
                  {["Flight", "Gate", "STD", "Bottleneck", "Risk"].map((h) => (
                    <th key={h} className="eyebrow px-3 py-2 font-normal">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {boardRows.map(({ v, risk }) => (
                  <tr key={v.flight.id} className="border-b border-ops-line/40 last:border-0">
                    <td className="px-3 py-2.5 font-mono text-[13px] font-semibold text-white">
                      {v.flight.flightNumber}
                      <span className="ml-2 font-normal text-slate-500">
                        {v.flight.origin}→{v.flight.destination}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[13px] text-slate-300">{v.gate?.code ?? "—"}</td>
                    <td className="px-3 py-2.5 font-mono text-[13px] text-slate-300">{fmtTime(v.flight.std)}</td>
                    <td className="max-w-[130px] truncate px-3 py-2.5 text-[12px] text-slate-400">
                      {currentBottleneck(v) ?? "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold"
                        style={{ borderColor: `${riskColor[risk.category]}55`, color: riskColor[risk.category] }}
                      >
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: riskColor[risk.category] }} />
                        {risk.score} · {riskLabel[risk.category]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------- */}
      {/* Trusted by                                                  */}
      {/* ---------------------------------------------------------- */}
      <section className="border-y border-ops-border bg-ops-900/40">
        <div className="mx-auto max-w-6xl px-4 py-8">
          <p className="eyebrow mb-4 text-center">Trusted by airport operations teams</p>
          <ul className="flex flex-wrap items-center justify-center gap-x-10 gap-y-3">
            {AIRPORT_LOGOS.map((name) => (
              <li key={name} className="font-display text-sm font-semibold uppercase tracking-[0.14em] text-slate-600">
                {name}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ---------------------------------------------------------- */}
      {/* Features                                                    */}
      {/* ---------------------------------------------------------- */}
      <section id="features" className="mx-auto max-w-6xl px-4 py-20">
        <p className="eyebrow mb-2">Platform</p>
        <h2 className="font-display text-3xl font-semibold uppercase tracking-wide text-white">
          Everything the OCC needs on one board
        </h2>
        <p className="mt-2 max-w-2xl text-[15px] text-slate-400">
          Built to feel like the software already on the wall of an operations control center — dark,
          dense, and readable from across the room.
        </p>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="glass p-5">
              <span className="flex h-9 w-9 items-center justify-center rounded-md bg-status-info/12 text-status-info">
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-3 font-display text-lg font-semibold uppercase tracking-wide text-white">{title}</h3>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-400">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------------- */}
      {/* How it works                                                */}
      {/* ---------------------------------------------------------- */}
      <section id="how-it-works" className="border-y border-ops-border bg-ops-900/40">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <p className="eyebrow mb-2">How it works</p>
          <h2 className="font-display text-3xl font-semibold uppercase tracking-wide text-white">
            From arrival to pushback, watched end to end
          </h2>
          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map(({ step, title, body }) => (
              <div key={step} className="relative pl-4">
                <span className="absolute left-0 top-1 h-[calc(100%-4px)] w-px bg-ops-line" aria-hidden />
                <span className="font-mono text-xs font-semibold text-status-info">{step}</span>
                <h3 className="mt-1 font-display text-lg font-semibold uppercase tracking-wide text-white">{title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-400">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------- */}
      {/* AI Prediction Engine                                        */}
      {/* ---------------------------------------------------------- */}
      <section className="mx-auto max-w-6xl px-4 py-20">
        <div className="grid items-start gap-10 lg:grid-cols-2">
          <div>
            <p className="eyebrow mb-2">AI prediction engine</p>
            <h2 className="font-display text-3xl font-semibold uppercase tracking-wide text-white">
              Transparent risk, traceable to a cause
            </h2>
            <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-slate-400">
              Every risk point comes from a named operational event with a fixed weight. The engine
              rolls them into a score, category, probability of missing the departure slot, estimated
              delay minutes, and a confidence rating — so a duty manager never has to argue with a
              black box.
            </p>
            <ul className="mt-6 space-y-2.5">
              {[
                "Risk score 0–100 with four operational categories",
                "Probability of missing departure and estimated delay minutes",
                "Primary cause, secondary causes, and confidence %",
                "Recommendations ranked by what protects the slot",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2 text-[14px] text-slate-300">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-status-ontrack" />
                  {line}
                </li>
              ))}
            </ul>
          </div>
          <div className="glass p-4">
            <p className="eyebrow mb-3">Weighted risk events (excerpt)</p>
            <ul className="space-y-1.5">
              {Object.entries(RISK_WEIGHTS)
                .sort((a, b) => b[1].points - a[1].points)
                .slice(0, 9)
                .map(([code, w]) => (
                  <li key={code} className="flex items-center gap-3">
                    <span className="w-10 shrink-0 text-right font-mono text-[13px] font-semibold text-status-highrisk">
                      +{w.points}
                    </span>
                    <span className="h-1.5 flex-none rounded-full bg-status-highrisk/70" style={{ width: `${w.points * 5}px` }} aria-hidden />
                    <span className="truncate text-[13px] text-slate-300">{w.label}</span>
                  </li>
                ))}
            </ul>
            <p className="mt-3 font-mono text-[11px] text-slate-600">
              Weights are tunable per station on Enterprise plans.
            </p>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------- */}
      {/* Dashboard section                                           */}
      {/* ---------------------------------------------------------- */}
      <section className="border-y border-ops-border bg-ops-900/40">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <p className="eyebrow mb-2">Ground operations dashboard</p>
          <h2 className="font-display text-3xl font-semibold uppercase tracking-wide text-white">
            The whole bank at a glance
          </h2>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Radar, label: "Flights active & at risk", sub: "with the current bottleneck for each" },
              { icon: TowerControl, label: "Gate utilization", sub: "occupancy timeline with conflict countdowns" },
              { icon: Users, label: "Crew readiness", sub: "availability and utilization per unit" },
              { icon: Bell, label: "Live alerts & activity", sub: "severity-ranked, acknowledgeable" },
            ].map(({ icon: Icon, label, sub }) => (
              <div key={label} className="glass-inset flex items-start gap-3 p-4">
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-status-info" />
                <div>
                  <p className="text-sm font-medium text-slate-100">{label}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">{sub}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-6 text-center">
            <Link href="/login" className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-status-info hover:underline">
              Open the live dashboard <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------- */}
      {/* Testimonials                                                */}
      {/* ---------------------------------------------------------- */}
      <section className="mx-auto max-w-6xl px-4 py-20">
        <p className="eyebrow mb-2">What operations teams say</p>
        <h2 className="font-display text-3xl font-semibold uppercase tracking-wide text-white">
          Minutes saved, slots protected
        </h2>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {TESTIMONIALS.map((t) => (
            <figure key={t.name} className="glass flex flex-col p-5">
              <blockquote className="flex-1 text-[14px] leading-relaxed text-slate-300">“{t.quote}”</blockquote>
              <figcaption className="mt-4 border-t border-ops-line/60 pt-3">
                <p className="text-sm font-medium text-slate-100">{t.name}</p>
                <p className="font-mono text-[11px] text-slate-500">{t.org}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------------- */}
      {/* Pricing                                                     */}
      {/* ---------------------------------------------------------- */}
      <section id="pricing" className="border-y border-ops-border bg-ops-900/40">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <p className="eyebrow mb-2">Pricing</p>
          <h2 className="font-display text-3xl font-semibold uppercase tracking-wide text-white">
            Priced per station, not per seat
          </h2>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {TIERS.map((tier) => (
              <div
                key={tier.name}
                className={`glass relative flex flex-col p-6 ${tier.highlight ? "border-status-info/50 shadow-glow" : ""}`}
              >
                {tier.highlight && (
                  <span className="absolute -top-2.5 left-5 rounded-full bg-status-info px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-ops-950">
                    Most popular
                  </span>
                )}
                <h3 className="font-display text-xl font-semibold uppercase tracking-wide text-white">{tier.name}</h3>
                <p className="mt-1 font-mono text-[11px] text-slate-500">{tier.blurb}</p>
                <p className="mt-4">
                  <span className="font-display text-4xl font-semibold text-white">{tier.price}</span>
                  <span className="font-mono text-xs text-slate-500">{tier.period}</span>
                </p>
                <a
                  href="#cta"
                  className={`mt-6 inline-flex items-center justify-center rounded-md px-4 py-2 text-sm font-semibold ${
                    tier.highlight
                      ? "bg-status-info text-ops-950 hover:bg-status-info/85"
                      : "border border-ops-line text-slate-200 hover:bg-ops-800"
                  }`}
                >
                  {tier.cta}
                </a>
              </div>
            ))}
          </div>

          {/* Comparison table */}
          <div className="glass mt-8 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left">
              <thead>
                <tr className="border-b border-ops-border">
                  <th className="eyebrow px-4 py-3 font-normal">Feature</th>
                  {TIERS.map((t) => (
                    <th key={t.name} className="eyebrow px-4 py-3 font-normal">
                      {t.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COMPARISON.map((row) => (
                  <tr key={row.feature} className="border-b border-ops-line/40 last:border-0">
                    <td className="px-4 py-2.5 text-[13px] text-slate-300">{row.feature}</td>
                    {row.tiers.map((cell, i) => (
                      <td key={i} className="px-4 py-2.5 font-mono text-[12px] text-slate-400">
                        {cell === true ? (
                          <Check className="h-4 w-4 text-status-ontrack" aria-label="Included" />
                        ) : cell === false ? (
                          <Minus className="h-4 w-4 text-slate-600" aria-label="Not included" />
                        ) : (
                          cell
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------- */}
      {/* FAQ                                                         */}
      {/* ---------------------------------------------------------- */}
      <section id="faq" className="mx-auto max-w-3xl px-4 py-20">
        <p className="eyebrow mb-2 text-center">FAQ</p>
        <h2 className="text-center font-display text-3xl font-semibold uppercase tracking-wide text-white">
          Common questions
        </h2>
        <div className="mt-10 space-y-3">
          {FAQ.map((item) => (
            <details key={item.q} className="glass group px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-medium text-slate-100">
                {item.q}
                <span className="font-mono text-slate-500 transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-2.5 text-[14px] leading-relaxed text-slate-400">{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------------- */}
      {/* CTA                                                         */}
      {/* ---------------------------------------------------------- */}
      <section id="cta" className="border-t border-ops-border bg-ops-900/40">
        <div className="mx-auto max-w-4xl px-4 py-20 text-center">
          <h2 className="font-display text-3xl font-semibold uppercase tracking-wide text-white sm:text-4xl">
            See your next bank on the board
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-[15px] text-slate-400">
            Thirty minutes with our operations team, on your schedule. We will walk your busiest bank
            through the risk engine live.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <a
              href="mailto:demo@groundops.ai?subject=GroundOps%20AI%20demo%20request"
              className="inline-flex items-center gap-2 rounded-md bg-status-info px-6 py-3 text-sm font-semibold text-ops-950 hover:bg-status-info/85"
            >
              Book a demo <ArrowRight className="h-4 w-4" />
            </a>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-md border border-ops-line px-6 py-3 text-sm font-medium text-slate-200 hover:bg-ops-800"
            >
              Try the live demo
            </Link>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------- */}
      {/* Footer                                                      */}
      {/* ---------------------------------------------------------- */}
      <footer className="border-t border-ops-border">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 md:flex-row">
          <div className="flex items-center gap-2">
            <PlaneTakeoff className="h-4 w-4 text-status-info" />
            <span className="font-display text-sm font-semibold uppercase tracking-wider text-slate-300">
              GroundOps AI
            </span>
          </div>
          <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[11px] uppercase tracking-wider text-slate-500" aria-label="Footer">
            <a href="#features" className="hover:text-slate-300">Features</a>
            <a href="#pricing" className="hover:text-slate-300">Pricing</a>
            <a href="#faq" className="hover:text-slate-300">FAQ</a>
            <Link href="/login" className="hover:text-slate-300">Sign in</Link>
          </nav>
          <p className="font-mono text-[11px] text-slate-600">© {new Date().getFullYear()} GroundOps AI, Inc.</p>
        </div>
      </footer>
    </main>
  );
}
