"use client";

import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart,
  Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

const AXIS = { stroke: "#475569", fontSize: 11, fontFamily: "var(--font-mono)" } as const;
const GRID = { stroke: "#1D2A44", strokeDasharray: "3 3" } as const;
const TOOLTIP = {
  contentStyle: {
    background: "#0F172A",
    border: "1px solid #233250",
    borderRadius: 8,
    fontSize: 12,
    fontFamily: "var(--font-mono)",
  },
  labelStyle: { color: "#94A3B8" },
} as const;

export function TurnaroundTrendChart({ data }: { data: { label: string; minutes: number; target: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="turn" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4DA3FF" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#4DA3FF" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="label" {...AXIS} tickLine={false} />
        <YAxis {...AXIS} tickLine={false} />
        <Tooltip {...TOOLTIP} />
        <Area type="monotone" dataKey="minutes" stroke="#4DA3FF" fill="url(#turn)" strokeWidth={2} name="Actual (min)" />
        <Line type="monotone" dataKey="target" stroke="#2DD48F" strokeDasharray="5 4" dot={false} name="Target" />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function DelayTrendChart({ data }: { data: { label: string; delay: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="label" {...AXIS} tickLine={false} />
        <YAxis {...AXIS} tickLine={false} />
        <Tooltip {...TOOLTIP} />
        <Line type="monotone" dataKey="delay" stroke="#F97E2B" strokeWidth={2} dot={{ r: 2 }} name="Avg delay (min)" />
      </LineChart>
    </ResponsiveContainer>
  );
}

const RISK_COLORS: Record<string, string> = {
  "On Track": "#2DD48F",
  Attention: "#F5C542",
  "High Risk": "#F97E2B",
  Critical: "#F5484D",
};

export function RiskDistributionChart({ data }: { data: { name: string; value: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={58} outerRadius={92} paddingAngle={3} stroke="none">
          {data.map((d) => (
            <Cell key={d.name} fill={RISK_COLORS[d.name] ?? "#4DA3FF"} />
          ))}
        </Pie>
        <Tooltip {...TOOLTIP} />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function BarMetricChart({
  data,
  color = "#4DA3FF",
  name,
}: {
  data: { label: string; value: number }[];
  color?: string;
  name: string;
}) {
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid {...GRID} vertical={false} />
        <XAxis dataKey="label" {...AXIS} tickLine={false} />
        <YAxis {...AXIS} tickLine={false} />
        <Tooltip {...TOOLTIP} cursor={{ fill: "#1E2B45", opacity: 0.4 }} />
        <Bar dataKey="value" fill={color} radius={[3, 3, 0, 0]} name={name} />
      </BarChart>
    </ResponsiveContainer>
  );
}
