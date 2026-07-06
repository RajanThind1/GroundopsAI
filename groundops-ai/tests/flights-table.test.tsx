import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FlightsTable } from "@/components/ops/flights-table";
import { buildSnapshot } from "@/lib/data/seed";
import { getSnapshot, activeFlightViews } from "@/lib/data/store";
import { toFlightRow } from "@/lib/rows";

const snapshot = buildSnapshot(Math.floor(Date.now() / 60_000) * 60_000);
const rows = activeFlightViews(snapshot).map((v) => toFlightRow(v, snapshot));

const tbody = () => screen.getAllByRole("rowgroup")[1]; // thead is [0]
const dataRows = () => within(tbody()).getAllByRole("row");

describe("FlightsTable", () => {
  it("renders first page of flights sorted by risk desc", () => {
    render(<FlightsTable rows={rows} />);
    expect(dataRows().length).toBeLessThanOrEqual(10);
    // AA238 is the scripted critical flight — must be at the top by default
    expect(within(dataRows()[0]).getByText("AA238")).toBeTruthy();
  });

  it("search narrows to a single flight and resets pagination", async () => {
    const user = userEvent.setup();
    render(<FlightsTable rows={rows} />);
    await user.click(screen.getByLabelText("Next page"));
    await user.type(screen.getByLabelText("Search flights"), "AA238");
    const body = dataRows();
    expect(body).toHaveLength(1);
    expect(within(body[0]).getByText("AA238")).toBeTruthy();
    expect(screen.getByText(/1 flights · page 1 of 1/)).toBeTruthy();
  });

  it("search with no matches shows the empty state, not a blank table", async () => {
    const user = userEvent.setup();
    render(<FlightsTable rows={rows} />);
    await user.type(screen.getByLabelText("Search flights"), "ZZZZNOPE");
    expect(screen.getByText(/No flights match/i)).toBeTruthy();
  });

  it("risk filter shows only critical flights", async () => {
    const user = userEvent.setup();
    render(<FlightsTable rows={rows} />);
    await user.selectOptions(screen.getByLabelText("Filter by risk"), "CRITICAL");
    const expected = rows.filter((r) => r.riskCategory === "CRITICAL").length;
    expect(expected).toBeGreaterThan(0);
    expect(dataRows()).toHaveLength(Math.min(10, expected));
  });

  it("status filter + risk filter compose", async () => {
    const user = userEvent.setup();
    render(<FlightsTable rows={rows} />);
    await user.selectOptions(screen.getByLabelText("Filter by status"), "TURNAROUND");
    await user.selectOptions(screen.getByLabelText("Filter by risk"), "ON_TRACK");
    const expected = rows.filter((r) => r.status === "TURNAROUND" && r.riskCategory === "ON_TRACK").length;
    const shown = screen.queryByText(/No flights match/i) ? 0 : dataRows().length;
    expect(shown).toBe(Math.min(10, expected));
  });

  it("sorting by flight number toggles direction", async () => {
    const user = userEvent.setup();
    render(<FlightsTable rows={rows} />);
    await user.click(screen.getByRole("button", { name: /^Flight/ })); // asc
    const ascFirst = within(dataRows()[0]).getAllByRole("link")[0].textContent!;
    await user.click(screen.getByRole("button", { name: /^Flight/ })); // desc
    const descFirst = within(dataRows()[0]).getAllByRole("link")[0].textContent!;
    expect(ascFirst.localeCompare(descFirst)).toBeLessThan(0);
  });

  it("column visibility toggle hides and shows a column", async () => {
    const user = userEvent.setup();
    render(<FlightsTable rows={rows} />);
    expect(screen.getByRole("columnheader", { name: /Gate/ })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Columns/ }));
    await user.click(screen.getByRole("checkbox", { name: "Gate" }));
    expect(screen.queryByRole("columnheader", { name: /^Gate$/ })).toBeNull();
    // and back on
    await user.click(screen.getByRole("checkbox", { name: "Gate" }));
    expect(screen.getByRole("columnheader", { name: /Gate/ })).toBeTruthy();
  });

  it("pagination walks every page without ever rendering an empty page", async () => {
    const user = userEvent.setup();
    render(<FlightsTable rows={rows} />);
    const next = screen.getByLabelText("Next page");
    const pages = Math.ceil(rows.length / 10);
    for (let i = 0; i < pages - 1; i++) {
      await user.click(next);
      expect(dataRows().length).toBeGreaterThan(0);
    }
    expect((next as HTMLButtonElement).disabled).toBe(true);
    const prev = screen.getByLabelText("Previous page");
    await user.click(prev);
    expect(dataRows().length).toBeGreaterThan(0);
  });

  it("clamps the page when the dataset shrinks between refreshes", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<FlightsTable rows={rows} />);
    await user.click(screen.getByLabelText("Next page")); // page 2
    rerender(<FlightsTable rows={rows.slice(0, 5)} />); // snapshot rollover shrinks data
    expect(dataRows().length).toBe(5); // clamped — not an empty page
    expect(screen.getByText(/page 1 of 1/)).toBeTruthy();
  });

  it("every flight link points at a real flight id", () => {
    render(<FlightsTable rows={rows} />);
    const ids = new Set(snapshot.flights.map((f) => f.id));
    for (const a of within(tbody()).getAllByRole("link")) {
      const href = a.getAttribute("href")!;
      if (href.startsWith("/flights/")) {
        expect(ids.has(href.replace("/flights/", ""))).toBe(true);
      }
    }
  });
});

describe("store cache", () => {
  it("getSnapshot returns a coherent bucketed snapshot", () => {
    const s = getSnapshot();
    expect(s.flights.length).toBeGreaterThanOrEqual(20);
    expect(s.gates).toHaveLength(10);
    expect(s.crews).toHaveLength(6);
    expect(s.airlines.length).toBeGreaterThanOrEqual(4);
  });
});
