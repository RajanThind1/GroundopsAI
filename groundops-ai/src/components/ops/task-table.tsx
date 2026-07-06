import type { TaskRow } from "@/lib/rows";
import { fmtTime, taskStatusColor, taskStatusLabel } from "@/lib/format";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { TASK_LABEL } from "@/lib/data/templates";
import type { TaskType, TaskStatus } from "@/lib/data/types";

export function TaskTable({ tasks }: { tasks: TaskRow[] }) {
  return (
    <div className="overflow-x-auto">
      <Table>
        <THead>
          <tr className="border-b border-ops-border">
            <Th>Task</Th><Th>Status</Th><Th>Team</Th><Th>Target</Th><Th>Actual</Th>
            <Th>Dur</Th><Th>Delay</Th><Th>Depends on</Th><Th>Completion</Th><Th>Notes / blocking</Th>
          </tr>
        </THead>
        <TBody>
          {tasks.map((t) => {
            const st = t.status as TaskStatus;
            return (
              <Tr key={t.id}>
                <Td className="text-sm text-slate-200">{t.label}</Td>
                <Td><Badge color={taskStatusColor[st]}>{taskStatusLabel[st]}</Badge></Td>
                <Td className="text-xs text-slate-400">{t.crew}</Td>
                <Td className="data-cell text-slate-400">{fmtTime(t.targetStart)}–{fmtTime(t.targetEnd)}</Td>
                <Td className="data-cell text-slate-300">
                  {t.actualStart ? `${fmtTime(t.actualStart)}–${t.actualEnd ? fmtTime(t.actualEnd) : "…"}` : "—"}
                </Td>
                <Td className="data-cell text-slate-400">{t.durationMin}m</Td>
                <Td className={`data-cell ${t.delayMinutes > 0 ? "text-status-attention" : "text-slate-500"}`}>
                  {t.delayMinutes > 0 ? `+${t.delayMinutes}m` : "—"}
                </Td>
                <Td className="max-w-[180px] truncate font-mono text-[10px] uppercase text-slate-500">
                  {t.dependsOn.length ? t.dependsOn.map((d) => TASK_LABEL[d as TaskType]).join(", ") : "—"}
                </Td>
                <Td className="min-w-[110px]">
                  <div className="flex items-center gap-2">
                    <Progress value={t.completion} color={taskStatusColor[st]} className="w-16" />
                    <span className="data-cell text-slate-400">{t.completion}%</span>
                  </div>
                </Td>
                <Td className="max-w-[240px] truncate text-xs text-status-critical/90" title={t.blockingIssue ?? undefined}>
                  {t.blockingIssue ?? <span className="text-slate-600">—</span>}
                </Td>
              </Tr>
            );
          })}
        </TBody>
      </Table>
    </div>
  );
}
