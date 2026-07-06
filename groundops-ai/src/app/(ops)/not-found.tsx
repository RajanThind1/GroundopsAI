import Link from "next/link";
import { Radar } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
      <Radar className="h-8 w-8 text-slate-600" />
      <h1 className="font-display text-2xl font-semibold uppercase tracking-wide text-white">
        Not on the board
      </h1>
      <p className="max-w-sm font-mono text-xs text-slate-500">
        That flight or page isn't in the current operational window. It may have
        departed, been reassigned, or never existed.
      </p>
      <Link
        href="/dashboard"
        className="mt-2 rounded-md border border-ops-line px-4 py-2 text-sm text-slate-200 hover:bg-ops-800"
      >
        Back to the dashboard
      </Link>
    </div>
  );
}
