import Link from "next/link";
import { PlaneTakeoff } from "lucide-react";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-ops-950 bg-grid-faint px-4 [background-size:32px_32px]">
      <div className="glass max-w-md p-8 text-center">
        <PlaneTakeoff className="mx-auto h-8 w-8 text-status-info" />
        <h1 className="mt-4 font-display text-2xl font-semibold uppercase tracking-wide text-white">
          Off the radar
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          This page isn&apos;t on the board. The flight may have departed, or the address is wrong.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/dashboard" className="rounded-md bg-status-info px-4 py-2 text-sm font-semibold text-ops-950 hover:bg-status-info/85">
            Back to dashboard
          </Link>
          <Link href="/" className="rounded-md border border-ops-line px-4 py-2 text-sm text-slate-200 hover:bg-ops-800">
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}
