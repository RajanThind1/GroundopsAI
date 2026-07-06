"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { ReportPdfButton, type ReportPayload } from "@/components/ops/report-pdf";
import { fmtTime, riskColor, riskLabel } from "@/lib/format";
import type { RiskCategory } from "@/lib/data/types";

export interface ReportEntry {
  id: string;
  flightNumber: string;
  route: string;
  gate: string;
  riskCategory: RiskCategory;
  riskScore: number;
  payload: ReportPayload;
}

export function ReportCenter({ entries, canExport }: { entries: ReportEntry[]; canExport: boolean }) {
  const [selectedId, setSelectedId] = useState(entries[0]?.id ?? "");
  const selected = useMemo(() => entries.find((e) => e.id === selectedId) ?? entries[0], [entries, selectedId]);

  if (!selected) {
    return (
      <Card>
        <CardContent>
          <p className="py-8 text-center font-mono text-xs text-slate-500">
            No active flights on the board. Reports become available as the next bank arrives.
          </p>
        </CardContent>
      </Card>
    );
  }

  const p = selected.payload;

  return (
    <div className="grid gap-4 xl:grid-cols-3">
      {/* Flight picker */}
      <Card className="xl:col-span-1">
        <CardHeader>
          <CardTitle>Select flight</CardTitle>
          <span className="font-mono text-[11px] text-slate-500">{entries.length} active on the board</span>
        </CardHeader>
        <CardContent className="space-y-3">
          <Select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} aria-label="Select flight for report">
            {entries.map((e) => (
              <option key={e.id} value={e.id}>
                {e.flightNumber} · {e.route} · {riskLabel[e.riskCategory]}
              </option>
            ))}
          </Select>
          <ul className="max-h-[380px] space-y-1 overflow-y-auto pr-1">
            {entries.map((e) => (
              <li key={e.id}>
                <button
                  onClick={() => setSelectedId(e.id)}
                  className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-left transition-colors ${
                    e.id === selected.id
                      ? "border-status-info/60 bg-ops-800"
                      : "border-transparent bg-ops-850/50 hover:border-ops-line"
                  }`}
                >
                  <span className="font-mono text-sm text-slate-200">{e.flightNumber}</span>
                  <span className="font-mono text-[11px] text-slate-500">{e.gate}</span>
                  <Badge color={riskColor[e.riskCategory]}>{e.riskScore}</Badge>
                </button>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      {/* Report preview */}
      <Card className="xl:col-span-2">
        <CardHeader>
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-status-info" />
            <CardTitle>Turnaround delay report — {p.flight.number}</CardTitle>
          </div>
          {canExport ? (
            <ReportPdfButton payload={p} />
          ) : (
            <span className="font-mono text-[11px] text-slate-500">PDF export requires Operations Manager or Admin</span>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Flight summary */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-2 md:grid-cols-4">
            {[
              ["Airline", p.flight.airline],
              ["Route", p.flight.route],
              ["Aircraft", `${p.flight.aircraft} · ${p.flight.registration}`],
              ["Gate", p.flight.gate],
              ["STD", fmtTime(p.flight.std)],
              ["Est. pushback", fmtTime(p.flight.estimatedPushback)],
              ["Supervisor", p.flight.supervisor],
              ["Generated", fmtTime(p.generatedAt)],
            ].map(([k, v]) => (
              <div key={k as string}>
                <div className="eyebrow">{k}</div>
                <div className="font-mono text-[13px] text-slate-200">{v}</div>
              </div>
            ))}
          </div>

          {/* Root cause analysis */}
          <div className="glass-inset p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="eyebrow">Root cause analysis</span>
              <span className="font-mono text-xs text-slate-400">
                risk <span style={{ color: riskColor[p.risk.category as RiskCategory] ?? "#4DA3FF" }}>{p.risk.score}</span> ·{" "}
                {Math.round(p.risk.missProbability * 100)}% miss probability · est. delay {p.risk.estimatedDelayMinutes} min ·{" "}
                {p.risk.confidence}% confidence
              </span>
            </div>
            <p className="text-sm text-slate-200">
              Primary: <span className="font-semibold text-white">{p.risk.primaryCause ?? "No dominant delay driver"}</span>
            </p>
            {p.risk.secondaryCauses.length > 0 && (
              <p className="mt-1 text-[13px] text-slate-400">Secondary: {p.risk.secondaryCauses.join(" · ")}</p>
            )}
            {p.risk.events.length > 0 && (
              <ul className="mt-2 space-y-1">
                {p.risk.events.map((e) => (
                  <li key={e.label} className="flex items-baseline gap-2 font-mono text-[12px]">
                    <span className="w-10 shrink-0 text-right text-status-highrisk">+{e.points}</span>
                    <span className="text-slate-300">{e.label}</span>
                    <span className="truncate text-slate-500">{e.detail}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Recommendations */}
          <div>
            <div className="eyebrow mb-2">Recommendations</div>
            {p.recommendations.length === 0 ? (
              <p className="font-mono text-xs text-slate-500">Continue standard monitoring — no interventions required.</p>
            ) : (
              <ul className="space-y-2">
                {p.recommendations.map((r) => (
                  <li key={r.action} className="rounded-md border border-ops-line/60 bg-ops-850/50 px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-100">{r.action}</span>
                      <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-slate-500">{r.priority}</span>
                    </div>
                    <p className="mt-0.5 text-[13px] leading-snug text-slate-400">{r.reason}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Manager notes */}
          {p.notes.length > 0 && (
            <div>
              <div className="eyebrow mb-2">Manager notes</div>
              <ul className="space-y-1.5">
                {p.notes.map((n, i) => (
                  <li key={i} className="text-[13px] text-slate-300">
                    <span className="font-mono text-slate-500">{n.author}:</span> {n.body}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="font-mono text-[11px] text-slate-500">
            Full task breakdown and timeline are included in the PDF export. Open the{" "}
            <Link href={`/flights/${selected.id}`} className="text-status-info hover:underline">
              flight detail page
            </Link>{" "}
            for the live Gantt.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
