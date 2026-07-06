"use client";

import { useState } from "react";
import { FileDown } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface ReportPayload {
  airport: string;
  generatedAt: number;
  flight: {
    number: string;
    airline: string;
    route: string;
    aircraft: string;
    registration: string;
    gate: string;
    supervisor: string;
    std: number;
    estimatedPushback: number;
  };
  risk: {
    score: number;
    category: string;
    missProbability: number;
    estimatedDelayMinutes: number;
    primaryCause: string | null;
    secondaryCauses: string[];
    confidence: number;
    events: { label: string; points: number; detail: string }[];
  };
  tasks: {
    label: string;
    status: string;
    crew: string;
    target: string;
    actual: string;
    delay: string;
  }[];
  recommendations: { action: string; reason: string; priority: string }[];
  notes: { author: string; body: string }[];
}

export function ReportPdfButton({ payload, label = "Export PDF report" }: { payload: ReportPayload; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      const [{ default: JsPDF }, { buildDelayReport }] = await Promise.all([
        import("jspdf"),
        import("@/lib/report-pdf-builder"),
      ]);
      const doc = new JsPDF({ unit: "pt", format: "a4" });
      buildDelayReport(doc, payload);
      doc.save(`groundops-${payload.flight.number}-delay-report.pdf`);
    } catch (err) {
      console.error("PDF generation failed", err);
      setError("PDF generation failed. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="inline-flex items-center gap-2">
      <Button onClick={generate} disabled={busy} variant="secondary">
        <FileDown className="h-4 w-4" />
        {busy ? "Generating…" : label}
      </Button>
      {error && <span className="font-mono text-[11px] text-status-critical">{error}</span>}
    </span>
  );
}
