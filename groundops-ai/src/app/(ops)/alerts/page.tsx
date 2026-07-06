import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { KpiCard } from "@/components/ops/kpi-card";
import { AlertsFeed } from "@/components/ops/alerts-feed";
import { getSnapshot } from "@/lib/data/store";
import { requireSession, can } from "@/lib/auth/session";
import { fmtTime, severityColor } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = { title: "Alerts · GroundOps AI" };

export default function AlertsPage() {
  const snapshot = getSnapshot();
  const session = requireSession();
  const alerts = [...snapshot.alerts].sort((a, b) => b.at - a.at);

  const open = alerts.filter((a) => !a.acknowledged);
  const critical = open.filter((a) => a.severity === "CRITICAL").length;
  const high = open.filter((a) => a.severity === "HIGH").length;
  const attention = open.filter((a) => a.severity === "ATTENTION").length;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-semibold uppercase tracking-wide text-white">Alert Center</h1>
        <p className="font-mono text-xs text-slate-500">
          {snapshot.airport} · {open.length} unacknowledged · sorted newest first
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Open alerts" value={open.length} tone={open.length ? "warn" : "good"} sub={`${alerts.length - open.length} acknowledged`} />
        <KpiCard label="Critical" value={critical} tone={critical ? "bad" : "good"} sub={critical ? "requires duty manager" : "none open"} />
        <KpiCard label="High" value={high} tone={high ? "warn" : "good"} sub="supervisor action" />
        <KpiCard label="Attention" value={attention} tone={attention ? "info" : "good"} sub="monitor closely" />
      </div>

      {/* Weather advisories feed the risk engine directly */}
      <Card>
        <CardHeader>
          <CardTitle>Weather advisories</CardTitle>
          <span className="font-mono text-[11px] text-slate-500">active windows feeding the risk engine</span>
        </CardHeader>
        <CardContent>
          {snapshot.weather.length === 0 ? (
            <p className="py-4 text-center font-mono text-xs text-slate-500">No active weather advisories. Field is VMC.</p>
          ) : (
            <ul className="divide-y divide-ops-line/60">
              {snapshot.weather.map((w) => (
                <li key={w.id} className="flex flex-col gap-1 py-3 md:flex-row md:items-center md:gap-4">
                  <div className="flex items-center gap-2">
                    <Badge color={severityColor[w.severity]}>{w.severity}</Badge>
                    <span className="font-mono text-sm font-semibold text-white">{w.kind.replace(/_/g, " ")}</span>
                  </div>
                  <p className="min-w-0 flex-1 text-[13px] text-slate-300">{w.detail}</p>
                  <span className="font-mono text-[11px] text-slate-500">
                    {fmtTime(w.startsAt)} → {fmtTime(w.endsAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Operational alerts</CardTitle>
          <span className="font-mono text-[11px] text-slate-500">
            {can(session.role, "ack:alerts") ? "acknowledge to clear from the top bar" : "read-only for your role"}
          </span>
        </CardHeader>
        <CardContent>
          <AlertsFeed alerts={alerts} now={snapshot.now} canAck={can(session.role, "ack:alerts")} />
        </CardContent>
      </Card>
    </div>
  );
}
