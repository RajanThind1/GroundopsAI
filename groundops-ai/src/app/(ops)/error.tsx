"use client";

import { Button } from "@/components/ui/button";

export default function OpsError({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="glass mx-auto mt-16 max-w-md p-8 text-center">
      <h2 className="font-display text-xl font-semibold uppercase tracking-wide text-slate-100">
        Board unavailable
      </h2>
      <p className="mt-2 text-sm text-slate-400">
        The operations view failed to render. The board state is unaffected — reload to re-sync.
      </p>
      <p className="mt-2 font-mono text-[11px] text-slate-600">{error.message}</p>
      <Button className="mt-4" onClick={reset}>Reload view</Button>
    </div>
  );
}
