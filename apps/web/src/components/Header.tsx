import { Cpu, Loader2, Play, RotateCcw, Stethoscope, Truck } from "lucide-react";
import type { HealthResponse, ScenarioTemplate } from "../types/cadence";

interface HeaderProps {
  templates: ScenarioTemplate[];
  selectedTemplateId: string;
  onSelectTemplate: (templateId: string) => void;
  onResetRules: () => void;
  onSolve: () => void;
  solving: boolean;
  rulesDirty: boolean;
  health: HealthResponse | null;
  apiOffline: boolean;
}

export function Header({
  templates,
  selectedTemplateId,
  onSelectTemplate,
  onResetRules,
  onSolve,
  solving,
  rulesDirty,
  health,
  apiOffline,
}: HeaderProps) {
  const hasTemplate = Boolean(selectedTemplateId);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-900/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30 sm:h-10 sm:w-10">
            <Cpu className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-semibold tracking-tight text-white sm:text-lg">
                CadenceSAT
              </h1>
              {health ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 ring-1 ring-emerald-500/30">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                  OR-Tools CP-SAT v{health.version}
                </span>
              ) : apiOffline ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-medium text-rose-300 ring-1 ring-rose-500/30">
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-400" aria-hidden="true" />
                  API Waking / Offline
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-200 ring-1 ring-amber-500/30">
                  <span
                    className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400"
                    aria-hidden="true"
                  />
                  Waking Solver API...
                </span>
              )}
            </div>
            <p className="hidden text-xs text-slate-400 sm:block">
              Neuro-Symbolic Constraint Scheduler · Natural Language → Exact Solver
            </p>
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end sm:gap-2.5">
          {templates.length > 0 ? (
            <nav
              aria-label="Scenario templates"
              className="inline-flex w-full rounded-lg border border-slate-800 bg-slate-950 p-1 sm:w-auto"
            >
              {templates.map((tpl) => {
                const active = tpl.id === selectedTemplateId;
                const Icon = tpl.domain === "freight" ? Truck : Stethoscope;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectTemplate(tpl.id)}
                    className={`flex min-h-[32px] flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition sm:flex-initial ${
                      active
                        ? "bg-indigo-600 text-white shadow-sm"
                        : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{tpl.title}</span>
                  </button>
                );
              })}
            </nav>
          ) : (
            <div
              aria-hidden="true"
              className="hidden h-10 w-64 animate-pulse rounded-lg border border-slate-800 bg-slate-950 sm:block"
            />
          )}

          <div className="flex w-full items-center gap-2 sm:w-auto">
            <button
              type="button"
              onClick={onResetRules}
              disabled={!hasTemplate || solving}
              className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-initial"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Baseline
            </button>

            <button
              type="button"
              onClick={onSolve}
              disabled={!hasTemplate || solving}
              className={`inline-flex min-h-[36px] flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-lg transition disabled:cursor-not-allowed disabled:opacity-60 sm:flex-initial ${
                rulesDirty && !solving
                  ? "bg-amber-500 text-slate-950 shadow-amber-500/25 hover:bg-amber-400"
                  : "bg-indigo-500 shadow-indigo-500/20 hover:bg-indigo-400"
              }`}
            >
              {solving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              )}
              {solving ? "Solving..." : rulesDirty ? "Re-Solve Schedule" : "Solve Schedule"}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
