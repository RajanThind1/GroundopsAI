// Pure PDF builder for the turnaround delay report. Kept framework-free so it
// can be unit-tested in Node and reused server-side if reports are ever
// generated on a schedule. The client button imports it dynamically.
import type { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { fmtTime, OPS_TZ } from "@/lib/format";
import type { ReportPayload } from "@/components/ops/report-pdf";

/** jsPDF's built-in Helvetica is WinAnsi-encoded; glyphs like "→" and "…"
 *  are not representable and print as garbage. Map them to ASCII. */
const pdfSafe = (s: string) =>
  s.replace(/→/g, "->").replace(/…/g, "...").replace(/–/g, "-").replace(/—/g, "-");

export function buildDelayReport(doc: jsPDF, payload: ReportPayload): jsPDF {
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const margin = 40;
  /** Draw a section heading, adding a page first if it would land in the
   *  footer zone. Returns the y where the following table should start. */
  const heading = (title: string, afterY: number) => {
    let y = afterY + 22;
    if (y > H - 90) {
      doc.addPage();
      y = 50;
    }
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(title, margin, y);
    return y + 6;
  };

  // Branding header
  doc.setFillColor(11, 17, 32);
  doc.rect(0, 0, W, 78, "F");
  doc.setTextColor(77, 163, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("GROUNDOPS AI", margin, 34);
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(`Turnaround Delay Report · ${payload.airport} Operations`, margin, 50);
  doc.text(
    new Date(payload.generatedAt).toLocaleString("en-US", { timeZone: OPS_TZ, hour12: false }) + " " + OPS_TZ.split("/").pop(),
    W - margin, 50, { align: "right" }
  );

  // Flight summary
  let y = 104;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(pdfSafe(`Flight ${payload.flight.number} - ${payload.flight.route}`), margin, y);
  y += 8;
  autoTable(doc, {
    startY: y,
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 4 },
    headStyles: { fillColor: [30, 43, 69] },
    head: [["Airline", "Aircraft", "Registration", "Gate", "Supervisor", "STD", "Proj. pushback"]],
    body: [[
      payload.flight.airline, payload.flight.aircraft, payload.flight.registration,
      pdfSafe(payload.flight.gate), payload.flight.supervisor,
      fmtTime(payload.flight.std), fmtTime(payload.flight.estimatedPushback),
    ]],
    margin: { left: margin, right: margin },
  });

  // Root cause analysis
  autoTable(doc, {
    startY: heading("Root cause analysis", (doc as any).lastAutoTable.finalY),
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 4 },
    headStyles: { fillColor: [30, 43, 69] },
    head: [["Risk score", "Category", "Miss probability", "Est. delay", "Confidence", "Primary cause"]],
    body: [[
      `${payload.risk.score}/100`, payload.risk.category.replace("_", " "),
      `${Math.round(payload.risk.missProbability * 100)}%`,
      `+${payload.risk.estimatedDelayMinutes} min`, `${payload.risk.confidence}%`,
      pdfSafe(payload.risk.primaryCause ?? "-"),
    ]],
    margin: { left: margin, right: margin },
  });
  autoTable(doc, {
    startY: (doc as any).lastAutoTable.finalY + 6,
    theme: "striped",
    styles: { fontSize: 9, cellPadding: 4 },
    headStyles: { fillColor: [30, 43, 69] },
    head: [["Contributing factor", "Points", "Detail"]],
    body: payload.risk.events.map((e) => [e.label, `+${e.points}`, pdfSafe(e.detail)]),
    margin: { left: margin, right: margin },
  });

  // Task breakdown / timeline
  autoTable(doc, {
    startY: heading("Turnaround timeline & task breakdown", (doc as any).lastAutoTable.finalY),
    theme: "striped",
    styles: { fontSize: 8, cellPadding: 3.5 },
    headStyles: { fillColor: [30, 43, 69] },
    head: [["Task", "Status", "Team", "Target", "Actual", "Delay"]],
    body: payload.tasks.map((t) => [t.label, t.status, t.crew, pdfSafe(t.target), pdfSafe(t.actual), t.delay]),
    margin: { left: margin, right: margin },
  });

  // Recommendations
  autoTable(doc, {
    startY: heading("Recommendations", (doc as any).lastAutoTable.finalY),
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 4 },
    headStyles: { fillColor: [30, 43, 69] },
    head: [["Priority", "Action", "Why"]],
    body: payload.recommendations.map((r) => [r.priority, pdfSafe(r.action), pdfSafe(r.reason)]),
    margin: { left: margin, right: margin },
  });

  if (payload.notes.length) {
    autoTable(doc, {
      startY: heading("Manager notes", (doc as any).lastAutoTable.finalY),
      theme: "plain",
      styles: { fontSize: 9, cellPadding: 4 },
      body: payload.notes.map((n) => [`${n.author}:`, pdfSafe(n.body)]),
      margin: { left: margin, right: margin },
    });
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`GroundOps AI · Confidential operational report · Page ${i}/${pages}`, W / 2, doc.internal.pageSize.getHeight() - 20, { align: "center" });
  }

  return doc;
}
