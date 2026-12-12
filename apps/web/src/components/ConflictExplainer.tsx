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
    <section className="rounded-2xl border border-rose-500/40 bg-rose-950/30 p-5 shadow-lg shadow-rose-950/20">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/20 text-rose-400">
            <AlertOctagon className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-rose-200">
              INFEASIBLE — Mathematical Conflict Core Isolated ({conflicts.length} rule
              {conflicts.length > 1 ? "s" : ""})
            </h3>
            <p className="text-xs text-rose-300/80">
              OR-Tools CP-SAT proved via{" "}
              <code className="rounded bg-rose-950 px-1 py-0.5 font-mono text-[11px]">
                sufficient_assumptions_for_infeasibility()
              </code>{" "}
              that these constraints cannot all hold simultaneously.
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
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-slate-950/70 p-3"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-rose-300">
                    {conflict.rule_id}
                  </span>
                  <span className="text-xs font-medium text-white">{conflict.source_text}</span>
                </div>
                <p className="text-[11px] text-slate-400">{conflict.explanation}</p>
              </div>

              {isUserRule && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onRelaxRuleAndResolve(conflict.rule_id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-medium text-amber-200 transition hover:bg-amber-500/25"
                  >
                    <SlidersHorizontal className="h-3 w-3" />
                    Make Soft & Re-Solve
                  </button>
                  <button
                    type="button"
                    onClick={() => onDisableRuleAndResolve(conflict.rule_id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-rose-400"
                  >
                    <PowerOff className="h-3 w-3" />
                    Disable Conflicting Rule & Re-Solve
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {suggestions.length > 0 && (
        <div className="mt-3 rounded-xl border border-rose-500/20 bg-slate-950/40 p-3 text-xs text-rose-200/90">
          <p className="mb-1 font-semibold text-rose-200">Suggested Relaxations</p>
          <ul className="list-inside list-disc space-y-0.5 text-[11px]">
            {suggestions.map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
