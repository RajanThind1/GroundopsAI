import { redirect } from "next/navigation";
import { OpsShell } from "@/components/ops/shell";
import { AiPanel } from "@/components/ops/ai-panel";
import { getSession } from "@/lib/auth/session";
import { getSnapshot } from "@/lib/data/store";

export const dynamic = "force-dynamic";

export default function OpsLayout({ children }: { children: React.ReactNode }) {
  const session = getSession();
  if (!session) redirect("/login");
  const snapshot = getSnapshot();
  const alertCount = snapshot.alerts.filter((a) => !a.acknowledged).length;
  return (
    <OpsShell session={session} airport={snapshot.airport} alertCount={alertCount}>
      {children}
      <AiPanel />
    </OpsShell>
  );
}
