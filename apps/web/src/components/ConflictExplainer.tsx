import { AlertOctagon, PowerOff, SlidersHorizontal } from "lucide-react";
import type { ConflictItem, UIRuleItem } from "../types/cadence";

interface ConflictExplainerProps {
  conflicts: ConflictItem[];
  suggestions: string[];
  rules: UIRuleItem[];
  onDisableRuleAndResolve: (ruleId: string) => void;
  onRelaxRuleAndResolve: (ruleId: string) => void;
}

export function ConflictExplainer({
  conflicts,
  suggestions,
  rules,
  onDisableRuleAndResolve,
  onRelaxRuleAndResolve,
}: ConflictExplainerProps) {
  if (conflicts.length === 0) return null;

  const userRuleIds = new Set(rules.map((r) => r.rule.rule_id));

  return (
    <section
      role="alert"
      aria-live="assertive"
      aria-labelledby="conflict-core-heading"
      className="rounded-2xl border border-rose-500/45 bg-rose-950/35 p-5 shadow-lg shadow-rose-950/25"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/35">
            <AlertOctagon className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 id="conflict-core-heading" className="text-sm font-semibold text-rose-100">
              INFEASIBLE — Minimal Conflict Core Isolated ({conflicts.length} conflicting rule
              {conflicts.length > 1 ? "s" : ""})
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-rose-200/85">
              OR-Tools CP-SAT proved via{" "}
              <code className="rounded bg-rose-950/90 px-1.5 py-0.5 font-mono text-[11px] text-rose-200">
                sufficient_assumptions_for_infeasibility()
              </code>{" "}
              that these constraints cannot all hold simultaneously. Relax or disable one rule below
              to restore feasibility.
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-2.5">
        {conflicts.map((conflict) => {
          const isUserRule = userRuleIds.has(conflict.rule_id);
          return (
            <div
              key={conflict.rule_id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-slate-950/80 p-3.5"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-rose-200">
                    {conflict.rule_id}
                  </span>
                  <span className="text-xs font-medium text-white">{conflict.source_text}</span>
                </div>
                <p className="text-xs text-slate-300">{conflict.explanation}</p>
              </div>

              {isUserRule && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onRelaxRuleAndResolve(conflict.rule_id)}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-amber-500/45 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 transition hover:bg-amber-500/25"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    Make Soft &amp; Re-Solve
                  </button>
                  <button
                    type="button"
                    onClick={() => onDisableRuleAndResolve(conflict.rule_id)}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-rose-400"
                  >
                    <PowerOff className="h-3.5 w-3.5" aria-hidden="true" />
                    Disable &amp; Re-Solve
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {suggestions.length > 0 && (
        <div className="mt-3.5 rounded-xl border border-rose-500/25 bg-slate-950/55 p-3.5 text-xs text-rose-100">
          <p className="mb-1.5 font-semibold text-rose-200">Suggested Relaxations</p>
          <ul className="list-inside list-disc space-y-1 text-xs text-rose-200/90">
            {suggestions.map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
