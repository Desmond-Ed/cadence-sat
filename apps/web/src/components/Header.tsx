import { Loader2, Play, RotateCcw, Stethoscope, Truck } from "lucide-react";
import type { HealthResponse, ScenarioTemplate, SolveResponse } from "../types/cadence";

interface HeaderProps {
  templates: ScenarioTemplate[];
  selectedTemplateId: string;
  onSelectTemplate: (templateId: string) => void;
  onResetRules: () => void;
  onSolve: () => void;
  solving: boolean;
  rulesDirty: boolean;
  health: HealthResponse | null;
  solveResult: SolveResponse | null;
  apiOffline: boolean;
}

function getSolverStatusDisplay(
  solveResult: SolveResponse | null,
  solving: boolean,
  rulesDirty: boolean,
) {
  if (solving) {
    return {
      dot: "bg-indigo-400 animate-pulse",
      text: "text-slate-300",
      label: "Solving...",
    };
  }
  if (!solveResult) return null;

  if (solveResult.status === "INFEASIBLE") {
    return {
      dot: "bg-rose-400",
      text: "text-rose-200",
      label: `Infeasible · ${solveResult.solve_time_ms} ms`,
    };
  }
  if (rulesDirty) {
    return {
      dot: "bg-amber-400",
      text: "text-amber-200",
      label: `Modified · ${solveResult.solve_time_ms} ms`,
    };
  }
  const statusLabel =
    solveResult.status === "OPTIMAL"
      ? "Optimal"
      : solveResult.status === "FEASIBLE"
        ? "Feasible"
        : solveResult.status;

  return {
    dot: "bg-emerald-400",
    text: "text-emerald-200",
    label: `${statusLabel} · ${solveResult.solve_time_ms} ms`,
  };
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
  solveResult,
  apiOffline,
}: HeaderProps) {
  const hasTemplate = Boolean(selectedTemplateId);
  const statusDisplay = getSolverStatusDisplay(solveResult, solving, rulesDirty);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-900/90 backdrop-blur-md">
      <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-center gap-3 px-4 py-2.5 sm:px-6 lg:grid-cols-[1fr_auto_1fr]">
        {/* Left: Brand + Compact Solver Badge */}
        <div className="flex min-w-0 items-center gap-2.5">
          <img
            src="/logo.png"
            alt="CadenceSAT"
            width={24}
            height={24}
            className="h-6 w-6 shrink-0 rounded-md object-contain"
          />
          <h1 className="text-base font-semibold tracking-tight text-white">CadenceSAT</h1>
          {health ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-800/70 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
              OR-Tools CP-SAT v{health.version}
            </span>
          ) : apiOffline ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/10 px-2.5 py-0.5 text-[11px] font-medium text-rose-300 ring-1 ring-rose-500/30">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-400" aria-hidden="true" />
              API Offline
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-800/70 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
              <span
                className="h-1.5 w-1.5 animate-pulse rounded-full bg-indigo-400"
                aria-hidden="true"
              />
              Connecting...
            </span>
          )}
        </div>

        {/* Center: Scenario Toggle */}
        <div className="flex justify-start lg:justify-center">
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
                    className={`flex min-h-[30px] flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition sm:flex-initial ${
                      active
                        ? "bg-[#6366F1] text-white shadow-sm"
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
              className="hidden h-9 w-64 animate-pulse rounded-lg border border-slate-800 bg-slate-950 sm:block"
            />
          )}
        </div>

        {/* Right: Solver Status + Reset Schedule + Solve Schedule */}
        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
          {statusDisplay && (
            <span
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-950/80 px-2.5 py-1 font-mono text-[11px] font-medium ${statusDisplay.text}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${statusDisplay.dot}`} aria-hidden="true" />
              {statusDisplay.label}
            </span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onResetRules}
              disabled={!hasTemplate || solving}
              className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/70 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Schedule
            </button>

            <button
              type="button"
              onClick={onSolve}
              disabled={!hasTemplate || solving}
              className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg bg-[#6366F1] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm shadow-indigo-500/20 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {solving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              )}
              {solving ? "Solving..." : "Solve Schedule"}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
