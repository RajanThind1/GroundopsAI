import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { AlertsFeed } from "@/components/ops/alerts-feed";
import { ReportCenter, type ReportEntry } from "@/components/ops/report-center";
import { AiPanel } from "@/components/ops/ai-panel";
import { buildSnapshot } from "@/lib/data/seed";
import { activeFlightViews } from "@/lib/data/store";
import { assessFlight } from "@/lib/risk-engine";
import type { ReportPayload } from "@/components/ops/report-pdf";

const snapshot = buildSnapshot(Math.floor(Date.now() / 60_000) * 60_000);

/* ------------------------------------------------------------------ */
describe("AlertsFeed", () => {
  it("renders alerts and acknowledges one (permission granted)", async () => {
    const user = userEvent.setup();
    render(<AlertsFeed alerts={snapshot.alerts} now={snapshot.now} canAck={true} />);
    const ackButtons = screen.getAllByRole("button", { name: /^Acknowledge/ });
    expect(ackButtons.length).toBeGreaterThan(0);
    const before = ackButtons.length;
    await user.click(ackButtons[0]);
    expect(screen.getAllByRole("button", { name: /^Acknowledge/ }).length).toBe(before - 1);
  });

  it("hides ack buttons without permission", () => {
    render(<AlertsFeed alerts={snapshot.alerts} now={snapshot.now} canAck={false} />);
    expect(screen.queryByRole("button", { name: /^Acknowledge/ })).toBeNull();
  });

  it("severity filter narrows the list; empty state on impossible combo", async () => {
    const user = userEvent.setup();
    render(<AlertsFeed alerts={snapshot.alerts} now={snapshot.now} canAck={true} />);
    await user.selectOptions(screen.getByLabelText("Filter by severity"), "CRITICAL");
    const critical = snapshot.alerts.filter((a) => a.severity === "CRITICAL").length;
    const items = screen.queryAllByRole("listitem");
    expect(items.length).toBe(critical);
    await user.selectOptions(screen.getByLabelText("Filter by type"), "WEATHER");
    const combo = snapshot.alerts.filter((a) => a.severity === "CRITICAL" && a.kind === "WEATHER").length;
    if (combo === 0) expect(screen.getByText(/No alerts match/i)).toBeTruthy();
  });
});

/* ------------------------------------------------------------------ */
function makeEntries(): ReportEntry[] {
  return activeFlightViews(snapshot)
    .slice(0, 3)
    .map((v) => {
      const risk = assessFlight(v, snapshot);
      const payload: ReportPayload = {
        airport: snapshot.airport,
        generatedAt: snapshot.now,
        flight: {
          number: v.flight.flightNumber,
          airline: v.airline.name,
          route: `${v.flight.origin} → ${v.flight.destination}`,
          aircraft: v.aircraft.typeName,
          registration: v.aircraft.registration,
          gate: v.gate?.code ?? "—",
          supervisor: v.flight.supervisor,
          std: v.flight.std,
          estimatedPushback: v.flight.estimatedPushback,
        },
        risk: {
          score: risk.score,
          category: risk.category,
          missProbability: risk.missProbability,
          estimatedDelayMinutes: risk.estimatedDelayMinutes,
          primaryCause: risk.primaryCause,
          secondaryCauses: risk.secondaryCauses,
          confidence: risk.confidence,
          events: risk.events.map((e) => ({ label: e.label, points: e.points, detail: e.detail })),
        },
        tasks: [],
        recommendations: [],
        notes: [],
      };
      return {
        id: v.flight.id,
        flightNumber: v.flight.flightNumber,
        route: `${v.flight.origin}→${v.flight.destination}`,
        gate: v.gate?.code ?? "—",
        riskCategory: risk.category,
        riskScore: risk.score,
        payload,
      };
    });
}

describe("ReportCenter", () => {
  it("switches the previewed flight via the list", async () => {
    const user = userEvent.setup();
    const entries = makeEntries();
    render(<ReportCenter entries={entries} canExport={true} />);
    expect(screen.getByText(`Turnaround delay report — ${entries[0].flightNumber}`)).toBeTruthy();
    const second = entries[1];
    await user.click(screen.getByRole("button", { name: new RegExp(second.flightNumber) }));
    expect(screen.getByText(`Turnaround delay report — ${second.flightNumber}`)).toBeTruthy();
  });

  it("switches via the select dropdown too", async () => {
    const user = userEvent.setup();
    const entries = makeEntries();
    render(<ReportCenter entries={entries} canExport={true} />);
    await user.selectOptions(screen.getByLabelText("Select flight for report"), entries[2].id);
    expect(screen.getByText(`Turnaround delay report — ${entries[2].flightNumber}`)).toBeTruthy();
  });

  it("hides the export button without permission", () => {
    render(<ReportCenter entries={makeEntries()} canExport={false} />);
    expect(screen.queryByRole("button", { name: /Export PDF/i })).toBeNull();
    expect(screen.getByText(/PDF export requires/i)).toBeTruthy();
  });

  it("shows an empty state with no flights", () => {
    render(<ReportCenter entries={[]} canExport={true} />);
    expect(screen.getByText(/No active flights/i)).toBeTruthy();
  });
});

/* ------------------------------------------------------------------ */
describe("AiPanel", () => {
  const answer = {
    summary: "AA238 is critical.",
    reasoning: "Late arrival compressed the turnaround.",
    rootCause: "Fueling blocked",
    data: [{ label: "Risk", value: "100" }],
    recommendation: "Escalate to duty manager",
    priority: "CRITICAL",
  };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  const renderPanel = () =>
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
        <AiPanel />
      </QueryClientProvider>
    );

  it("opens, sends a quick prompt, renders the structured answer", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify(answer), { status: 200, headers: { "Content-Type": "application/json" } })
    );
    renderPanel();
    await user.click(screen.getByRole("button", { name: /Open AI operations assistant/i }));
    await user.click(screen.getByRole("button", { name: "Explain flight AA238" }));
    await waitFor(() => expect(screen.getByText("AA238 is critical.")).toBeTruthy());
    expect(screen.getByText("Fueling blocked")).toBeTruthy();
    expect(screen.getByText("Escalate to duty manager")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith("/api/assistant", expect.objectContaining({ method: "POST" }));
  });

  it("typed prompt submits and clears the input", async () => {
    const user = userEvent.setup();
    vi.spyOn(global, "fetch").mockResolvedValue(
      new Response(JSON.stringify(answer), { status: 200, headers: { "Content-Type": "application/json" } })
    );
    renderPanel();
    await user.click(screen.getByRole("button", { name: /Open AI operations assistant/i }));
    const input = screen.getByPlaceholderText(/Ask about/i);
    await user.type(input, "delay summary{Enter}");
    await waitFor(() => expect(screen.getByText("AA238 is critical.")).toBeTruthy());
    expect((input as HTMLInputElement).value).toBe("");
  });

  it("shows an error message when the API fails, and recovers on retry", async () => {
    const user = userEvent.setup();
    const fetchMock = vi
      .spyOn(global, "fetch")
      .mockResolvedValueOnce(new Response("boom", { status: 500 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(answer), { status: 200, headers: { "Content-Type": "application/json" } })
      );
    renderPanel();
    await user.click(screen.getByRole("button", { name: /Open AI operations assistant/i }));
    await user.click(screen.getByRole("button", { name: "Explain flight AA238" }));
    await waitFor(() => expect(screen.getByText(/couldn't reach|unavailable|try again/i)).toBeTruthy());
    await user.click(screen.getByRole("button", { name: "Explain flight AA238" }));
    await waitFor(() => expect(screen.getByText("AA238 is critical.")).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("blank input does not submit", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(global, "fetch");
    renderPanel();
    await user.click(screen.getByRole("button", { name: /Open AI operations assistant/i }));
    await user.type(screen.getByPlaceholderText(/Ask about/i), "   {Enter}");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
