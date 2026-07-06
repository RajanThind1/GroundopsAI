import { Badge } from "@/components/ui/badge";
import { riskColor, riskLabel } from "@/lib/format";
import type { RiskCategory } from "@/lib/data/types";

export function RiskBadge({ category, score }: { category: RiskCategory; score?: number }) {
  const color = riskColor[category];
  return (
    <Badge color={color}>
      <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
      {riskLabel[category]}
      {score !== undefined && <span className="opacity-80">{score}</span>}
    </Badge>
  );
}
