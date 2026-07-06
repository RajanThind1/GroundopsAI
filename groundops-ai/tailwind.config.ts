import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Operational surface scale (cool slate, tuned darker than Tailwind slate)
        ops: {
          950: "#070B13",
          900: "#0B1120",
          850: "#0F172A",
          800: "#141F35",
          700: "#1E2B45",
          600: "#2C3B58",
          border: "#1D2A44",
          line: "#233250",
        },
        // Status system — the only saturated colors on the board
        status: {
          ontrack: "#2DD48F",
          attention: "#F5C542",
          highrisk: "#F97E2B",
          critical: "#F5484D",
          info: "#4DA3FF",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "Arial Narrow", "sans-serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        glass: "0 1px 0 0 rgba(255,255,255,0.04) inset, 0 8px 24px -12px rgba(0,0,0,0.6)",
        glow: "0 0 0 1px rgba(77,163,255,0.25), 0 0 24px -6px rgba(77,163,255,0.35)",
      },
      backgroundImage: {
        "grid-faint":
          "linear-gradient(to right, rgba(148,163,184,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.05) 1px, transparent 1px)",
      },
      keyframes: {
        "pulse-dot": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.35" },
        },
        "feed-in": {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "pulse-dot": "pulse-dot 2s ease-in-out infinite",
        "feed-in": "feed-in 240ms ease-out",
      },
    },
  },
  plugins: [],
};
export default config;
