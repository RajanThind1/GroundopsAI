import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function KpiCard({
  label,
  value,
  unit,
  sub,
  tone = "neutral",
}: {
  label: string;
  value: string | number;
  unit?: string;
  sub?: string;
  tone?: "neutral" | "good" | "warn" | "bad" | "info";
}) {
  const toneColor = {
    neutral: "text-slate-100",
    good: "text-status-ontrack",
    warn: "text-status-attention",
    bad: "text-status-critical",
    info: "text-status-info",
  }[tone];
  return (
    <Card className="px-4 py-3">
      <div className="eyebrow">{label}</div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className={cn("font-display text-3xl font-semibold tabular-nums leading-none", toneColor)}>{value}</span>
        {unit && <span className="font-mono text-xs text-slate-500">{unit}</span>}
      </div>
      {sub && <div className="mt-1.5 truncate font-mono text-[11px] text-slate-500">{sub}</div>}
    </Card>
  );
}
