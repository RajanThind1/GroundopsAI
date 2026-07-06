import type { TaskRow } from "@/lib/rows";
import { fmtTime, taskStatusColor } from "@/lib/format";

/**
 * Turnaround Gantt: one row per task, planned window as a hollow track,
 * actual/projected execution as a filled bar, "now" as a vertical sweep line.
 */
export function FlightTimeline({ tasks, now, std }: { tasks: TaskRow[]; now: number; std: number }) {
  const starts = tasks.map((t) => Math.min(t.targetStart, t.actualStart ?? t.targetStart));
  const ends = tasks.map((t) => Math.max(t.targetEnd, t.actualEnd ?? t.targetEnd + t.delayMinutes * 60_000));
  const min = Math.min(...starts) - 4 * 60_000;
  const max = Math.max(...ends, std, now) + 6 * 60_000;
  const span = max - min;
  const x = (t: number) => `${(((t - min) / span) * 100).toFixed(2)}%`;
  const w = (a: number, b: number) => `${((Math.max(0, b - a) / span) * 100).toFixed(2)}%`;

  return (
    <div className="relative">
      {/* time axis */}
      <div className="mb-1 ml-40 flex justify-between font-mono text-[10px] text-slate-500">
        <span>{fmtTime(min)}</span>
        <span>{fmtTime(min + span / 2)}</span>
        <span>{fmtTime(max)}</span>
      </div>
      <div className="relative">
        {/* NOW sweep line */}
        {now >= min && now <= max && (
          <div className="pointer-events-none absolute bottom-0 top-0 z-10 ml-40 w-[calc(100%-10rem)]">
            <div className="absolute bottom-0 top-0 border-l border-status-info/70" style={{ left: x(now) }}>
              <span className="absolute -top-0.5 left-1 font-mono text-[9px] text-status-info">NOW</span>
            </div>
            <div className="absolute bottom-0 top-0 border-l border-dashed border-status-critical/60" style={{ left: x(std) }}>
              <span className="absolute -bottom-0.5 left-1 font-mono text-[9px] text-status-critical">STD</span>
            </div>
          </div>
        )}
        {tasks.map((t) => {
          const projEnd = t.actualEnd ?? t.targetEnd + t.delayMinutes * 60_000;
          const projStart = t.actualStart ?? t.targetStart + t.delayMinutes * 60_000;
          const color = taskStatusColor[t.status as keyof typeof taskStatusColor] ?? "#64748B";
          return (
            <div key={t.id} className="group flex h-7 items-center">
              <div className="w-40 shrink-0 truncate pr-3 text-right font-mono text-[11px] text-slate-400">
                {t.label}
              </div>
              <div className="relative h-full flex-1">
                {/* planned track */}
                <div
                  className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full border border-ops-line bg-ops-800"
                  style={{ left: x(t.targetStart), width: w(t.targetStart, t.targetEnd) }}
                />
                {/* actual / projected bar */}
                <div
                  className="absolute top-1/2 h-2.5 -translate-y-1/2 rounded-full opacity-90"
                  style={{
                    left: x(projStart),
                    width: w(projStart, projEnd),
                    backgroundColor: t.status === "PENDING" ? `${color}33` : color,
                    outline: t.status === "BLOCKED" ? `1px solid ${color}` : undefined,
                  }}
                  title={`${t.label}: ${fmtTime(projStart)}–${fmtTime(projEnd)}${t.delayMinutes ? ` (+${t.delayMinutes}m)` : ""}`}
                />
                {t.delayMinutes > 0 && (
                  <span
                    className="absolute top-1/2 -translate-y-1/2 pl-1 font-mono text-[9px] text-status-attention"
                    style={{ left: x(projEnd) }}
                  >
                    +{t.delayMinutes}m
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="ml-40 mt-2 flex gap-4 font-mono text-[10px] text-slate-500">
        <span className="flex items-center gap-1"><span className="h-1.5 w-4 rounded-full border border-ops-line bg-ops-800" /> planned</span>
        <span className="flex items-center gap-1"><span className="h-1.5 w-4 rounded-full bg-status-info" /> in progress</span>
        <span className="flex items-center gap-1"><span className="h-1.5 w-4 rounded-full bg-status-ontrack" /> complete</span>
        <span className="flex items-center gap-1"><span className="h-1.5 w-4 rounded-full bg-status-critical" /> blocked</span>
      </div>
    </div>
  );
}
