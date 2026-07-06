"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpDown, ChevronLeft, ChevronRight, Columns3, Search } from "lucide-react";
import type { FlightRow } from "@/lib/rows";
import { fmtTime, flightStatusLabel, riskColor } from "@/lib/format";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";
import { RiskBadge } from "./risk-badge";
import { cn } from "@/lib/utils";

type ColKey =
  | "flight" | "airline" | "route" | "aircraft" | "registration" | "gate" | "stand"
  | "eta" | "ata" | "std" | "pushback" | "progress" | "risk" | "bottleneck"
  | "supervisor" | "action" | "status";

const ALL_COLUMNS: { key: ColKey; label: string; defaultOn: boolean }[] = [
  { key: "flight", label: "Flight", defaultOn: true },
  { key: "airline", label: "Airline", defaultOn: false },
  { key: "route", label: "Route", defaultOn: true },
  { key: "aircraft", label: "Type", defaultOn: true },
  { key: "registration", label: "Reg", defaultOn: false },
  { key: "gate", label: "Gate", defaultOn: true },
  { key: "stand", label: "Stand", defaultOn: false },
  { key: "eta", label: "ETA", defaultOn: true },
  { key: "ata", label: "ATA", defaultOn: false },
  { key: "std", label: "STD", defaultOn: true },
  { key: "pushback", label: "Est Push", defaultOn: true },
  { key: "progress", label: "Turnaround", defaultOn: true },
  { key: "risk", label: "Risk", defaultOn: true },
  { key: "bottleneck", label: "Bottleneck", defaultOn: true },
  { key: "supervisor", label: "Supervisor", defaultOn: false },
  { key: "action", label: "Recommended action", defaultOn: true },
  { key: "status", label: "Status", defaultOn: true },
];

const PAGE_SIZE = 10;

type SortKey = "risk" | "std" | "eta" | "flight" | "progress";

function SortTh({ k, onSort, children }: { k: SortKey; onSort: (k: SortKey) => void; children: React.ReactNode }) {
  return (
    <Th>
      <button className="inline-flex items-center gap-1 hover:text-slate-300" onClick={() => onSort(k)}>
        {children} <ArrowUpDown className="h-3 w-3" />
      </button>
    </Th>
  );
}



export function FlightsTable({ rows }: { rows: FlightRow[] }) {
  const [q, setQ] = useState("");
  const [riskFilter, setRiskFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("risk");
  const [sortDir, setSortDir] = useState<1 | -1>(-1);
  const [page, setPage] = useState(0);
  const [cols, setCols] = useState<Record<ColKey, boolean>>(
    () => Object.fromEntries(ALL_COLUMNS.map((c) => [c.key, c.defaultOn])) as Record<ColKey, boolean>
  );
  const [colsOpen, setColsOpen] = useState(false);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = rows.filter((r) => {
      if (riskFilter !== "ALL" && r.riskCategory !== riskFilter) return false;
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (!needle) return true;
      return [r.flightNumber, r.airline, r.origin, r.destination, r.gate, r.registration, r.supervisor, r.bottleneck]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
    out = [...out].sort((a, b) => {
      const va =
        sortKey === "risk" ? a.riskScore :
        sortKey === "std" ? a.std :
        sortKey === "eta" ? a.eta :
        sortKey === "progress" ? a.progress :
        a.flightNumber;
      const vb =
        sortKey === "risk" ? b.riskScore :
        sortKey === "std" ? b.std :
        sortKey === "eta" ? b.eta :
        sortKey === "progress" ? b.progress :
        b.flightNumber;
      return (va < vb ? -1 : va > vb ? 1 : 0) * sortDir;
    });
    return out;
  }, [rows, q, riskFilter, statusFilter, sortKey, sortDir]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  // Clamp: if the dataset shrank between snapshot refreshes while on a later
  // page, never render an empty page.
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const sortBy = (k: SortKey) => {
    if (sortKey === k) setSortDir((d) => (d === 1 ? -1 : 1));
    else {
      setSortKey(k);
      setSortDir(k === "flight" ? 1 : -1);
    }
    setPage(0);
  };


  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-ops-border/70 p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-500" />
          <Input
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(0); }}
            placeholder="Search flight, gate, crew, supervisor…"
            className="w-64 pl-8"
            aria-label="Search flights"
          />
        </div>
        <Select value={riskFilter} onChange={(e) => { setRiskFilter(e.target.value); setPage(0); }} aria-label="Filter by risk">
          <option value="ALL">All risk levels</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH_RISK">High risk</option>
          <option value="ATTENTION">Attention</option>
          <option value="ON_TRACK">On track</option>
        </Select>
        <Select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }} aria-label="Filter by status">
          <option value="ALL">All statuses</option>
          <option value="TURNAROUND">Turnaround</option>
          <option value="BOARDING">Boarding</option>
          <option value="INBOUND">Inbound</option>
          <option value="SCHEDULED">Scheduled</option>
        </Select>
        <div className="relative ml-auto">
          <Button variant="outline" size="sm" onClick={() => setColsOpen((v) => !v)} aria-expanded={colsOpen}>
            <Columns3 className="h-4 w-4" /> Columns
          </Button>
          {colsOpen && (
            <>
              <button
                className="fixed inset-0 z-10 cursor-default"
                aria-label="Close column menu"
                onClick={() => setColsOpen(false)}
                tabIndex={-1}
              />
              <div className="absolute right-0 z-20 mt-1 w-56 rounded-md border border-ops-line bg-ops-850 p-2 shadow-glass">
              {ALL_COLUMNS.map((c) => (
                <label key={c.key} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm text-slate-300 hover:bg-ops-800">
                  <input
                    type="checkbox"
                    checked={cols[c.key]}
                    onChange={() => setCols((prev) => ({ ...prev, [c.key]: !prev[c.key] }))}
                    className="accent-status-info"
                  />
                  {c.label}
                </label>
              ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <Table>
          <THead>
            <tr className="border-b border-ops-border">
              {cols.flight && <SortTh onSort={sortBy} k="flight">Flight</SortTh>}
              {cols.airline && <Th>Airline</Th>}
              {cols.route && <Th>Route</Th>}
              {cols.aircraft && <Th>Type</Th>}
              {cols.registration && <Th>Reg</Th>}
              {cols.gate && <Th>Gate</Th>}
              {cols.stand && <Th>Stand</Th>}
              {cols.eta && <SortTh onSort={sortBy} k="eta">ETA</SortTh>}
              {cols.ata && <Th>ATA</Th>}
              {cols.std && <SortTh onSort={sortBy} k="std">STD</SortTh>}
              {cols.pushback && <Th>Est push</Th>}
              {cols.progress && <SortTh onSort={sortBy} k="progress">Turnaround</SortTh>}
              {cols.risk && <SortTh onSort={sortBy} k="risk">Risk</SortTh>}
              {cols.bottleneck && <Th>Bottleneck</Th>}
              {cols.supervisor && <Th>Supervisor</Th>}
              {cols.action && <Th>Recommended action</Th>}
              {cols.status && <Th>Status</Th>}
            </tr>
          </THead>
          <TBody>
            {pageRows.length === 0 && (
              <tr>
                <td colSpan={17} className="px-4 py-10 text-center text-sm text-slate-500">
                  No flights match the current filters. Clear the search or widen the risk filter.
                </td>
              </tr>
            )}
            {pageRows.map((r) => {
              const late = r.estimatedPushback > r.std + 4 * 60_000;
              return (
                <Tr key={r.id}>
                  {cols.flight && (
                    <Td>
                      <Link href={`/flights/${r.id}`} className="font-mono text-sm font-semibold text-status-info hover:underline">
                        {r.flightNumber}
                      </Link>
                    </Td>
                  )}
                  {cols.airline && <Td className="text-xs text-slate-400">{r.airline}</Td>}
                  {cols.route && <Td className="data-cell text-slate-300">{r.origin} → {r.destination}</Td>}
                  {cols.aircraft && <Td className="data-cell text-slate-400">{r.aircraftType}</Td>}
                  {cols.registration && <Td className="data-cell text-slate-400">{r.registration}</Td>}
                  {cols.gate && <Td className="data-cell font-semibold text-slate-200">{r.gate}</Td>}
                  {cols.stand && <Td className="data-cell text-slate-400">{r.stand}</Td>}
                  {cols.eta && <Td className="data-cell text-slate-300">{fmtTime(r.eta)}</Td>}
                  {cols.ata && <Td className="data-cell text-slate-300">{fmtTime(r.ata)}</Td>}
                  {cols.std && <Td className="data-cell text-slate-300">{fmtTime(r.std)}</Td>}
                  {cols.pushback && (
                    <Td className={cn("data-cell", late ? "text-status-highrisk" : "text-status-ontrack")}>
                      {fmtTime(r.estimatedPushback)}
                    </Td>
                  )}
                  {cols.progress && (
                    <Td className="min-w-[110px]">
                      <div className="flex items-center gap-2">
                        <Progress value={r.progress} color={riskColor[r.riskCategory]} className="w-16" />
                        <span className="data-cell text-slate-400">{r.progress}%</span>
                      </div>
                    </Td>
                  )}
                  {cols.risk && <Td><RiskBadge category={r.riskCategory} score={r.riskScore} /></Td>}
                  {cols.bottleneck && <Td className="max-w-[160px] truncate text-xs text-slate-400">{r.bottleneck}</Td>}
                  {cols.supervisor && <Td className="text-xs text-slate-400">{r.supervisor}</Td>}
                  {cols.action && <Td className="max-w-[260px] truncate text-xs text-slate-300" title={r.recommendedAction}>{r.recommendedAction}</Td>}
                  {cols.status && (
                    <Td>
                      <Badge color={r.status === "BOARDING" ? "#4DA3FF" : r.status === "TURNAROUND" ? "#94A3B8" : r.status === "INBOUND" ? "#F5C542" : "#64748B"}>
                        {flightStatusLabel[r.status]}
                      </Badge>
                    </Td>
                  )}
                </Tr>
              );
            })}
          </TBody>
        </Table>
      </div>

      <div className="flex items-center justify-between border-t border-ops-border/70 px-3 py-2">
        <span className="font-mono text-xs text-slate-500">
          {filtered.length} flights · page {safePage + 1} of {pageCount}
        </span>
        <div className="flex gap-1">
          <Button variant="outline" size="sm" disabled={safePage === 0} onClick={() => setPage(safePage - 1)} aria-label="Previous page">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)} aria-label="Next page">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
