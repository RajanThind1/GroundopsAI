"use client";

import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Bot, ChevronRight, Send, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { severityColor } from "@/lib/format";
import type { AlertSeverity } from "@/lib/data/types";
import { cn } from "@/lib/utils";

interface Answer {
  summary: string;
  reasoning: string;
  rootCause: string | null;
  data: { label: string; value: string }[];
  recommendation: string;
  priority: AlertSeverity;
}

interface Turn {
  prompt: string;
  answer: Answer;
}

const SUGGESTIONS = [
  "Which departures are most at risk?",
  "Explain flight AA238",
  "Why is Gate B7 congested?",
  "What should operations prioritize?",
  "Generate a delay summary",
  "Recommend crew reallocations",
  "Show flights likely to miss departure",
];

async function askAssistant(prompt: string): Promise<Answer> {
  const res = await fetch("/api/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt }),
  });
  if (!res.ok) throw new Error("Assistant is unavailable. Try again.");
  return res.json();
}

export function AiPanel() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  const mutation = useMutation({
    mutationFn: askAssistant,
    onSuccess: (answer, prompt) => {
      setTurns((t) => [...t, { prompt, answer }]);
      requestAnimationFrame(() => scrollRef.current?.scrollTo({ top: 1e6, behavior: "smooth" }));
    },
  });

  const submit = (prompt: string) => {
    const p = prompt.trim();
    if (!p || mutation.isPending) return;
    setInput("");
    mutation.mutate(p);
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={cn(
          "fixed bottom-5 right-5 z-40 flex h-12 items-center gap-2 rounded-full border border-status-info/40 bg-ops-850 px-4 font-mono text-sm text-status-info shadow-glow transition-transform hover:scale-105",
          open && "hidden"
        )}
        aria-label="Open AI operations assistant"
      >
        <Sparkles className="h-4 w-4" /> Ops Assistant
      </button>

      <aside
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-ops-border bg-ops-900/95 backdrop-blur duration-200",
          open
            ? "visible translate-x-0 [transition:transform_200ms_ease]"
            : "invisible translate-x-full [transition:transform_200ms_ease,visibility_0s_200ms]"
        )}
        aria-hidden={!open}
        {...(!open && { inert: "" as unknown as boolean })}
      >
        <header className="flex items-center justify-between border-b border-ops-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-status-info" />
            <div>
              <h2 className="font-display text-sm font-semibold uppercase tracking-wide text-slate-100">AI Operations Assistant</h2>
              <p className="font-mono text-[10px] text-slate-500">Answers from live board data</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Close assistant">
            <X className="h-4 w-4" />
          </Button>
        </header>

        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-4">
          {turns.length === 0 && !mutation.isPending && (
            <div className="space-y-2">
              <p className="text-sm text-slate-400">
                Ask about departure risk, gates, crews, or any flight on the board.
              </p>
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => submit(s)}
                  className="flex w-full items-center justify-between rounded-md border border-ops-line bg-ops-850 px-3 py-2 text-left text-sm text-slate-300 hover:border-status-info/50 hover:text-white"
                >
                  {s} <ChevronRight className="h-3.5 w-3.5 text-slate-500" />
                </button>
              ))}
            </div>
          )}

          {turns.map((t, i) => (
            <div key={i} className="space-y-2">
              <div className="ml-8 rounded-lg rounded-tr-sm bg-ops-700/70 px-3 py-2 text-sm text-slate-200">{t.prompt}</div>
              <AnswerCard a={t.answer} />
            </div>
          ))}

          {mutation.isPending && (
            <div className="glass-inset flex items-center gap-2 p-3 font-mono text-xs text-slate-400">
              <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-status-info" />
              Analyzing board state…
            </div>
          )}
          {mutation.isError && (
            <div className="rounded border border-status-critical/40 bg-status-critical/10 p-3 text-sm text-slate-300">
              The assistant couldn't reach the operations store. Check the connection and ask again.
            </div>
          )}
        </div>

        <form
          className="flex gap-2 border-t border-ops-border p-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit(input);
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about the operation…"
            aria-label="Ask the operations assistant"
            className="h-10 flex-1 rounded-md border border-ops-line bg-ops-850 px-3 text-sm text-slate-200 placeholder:text-slate-500 focus:border-status-info focus:outline-none"
          />
          <Button type="submit" size="icon" className="h-10 w-10" disabled={mutation.isPending} aria-label="Send">
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </aside>
    </>
  );
}

function AnswerCard({ a }: { a: Answer }) {
  return (
    <div className="glass space-y-3 p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="font-medium text-slate-100">{a.summary}</p>
        <Badge color={severityColor[a.priority]}>{a.priority}</Badge>
      </div>
      <div>
        <div className="eyebrow mb-1">Operational reasoning</div>
        <p className="text-[13px] leading-relaxed text-slate-400">{a.reasoning}</p>
      </div>
      {a.rootCause && (
        <div>
          <div className="eyebrow mb-1">Root cause</div>
          <p className="text-[13px] text-slate-300">{a.rootCause}</p>
        </div>
      )}
      {a.data.length > 0 && (
        <div>
          <div className="eyebrow mb-1">Supporting data</div>
          <dl className="space-y-1">
            {a.data.map((d, i) => (
              <div key={i} className="flex gap-2 font-mono text-[12px]">
                <dt className="w-24 shrink-0 text-slate-500">{d.label}</dt>
                <dd className="text-slate-300">{d.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      <div className="rounded border border-status-info/30 bg-status-info/10 p-2">
        <div className="eyebrow mb-1 text-status-info/80">Recommended action</div>
        <p className="text-[13px] text-slate-200">{a.recommendation}</p>
      </div>
    </div>
  );
}
