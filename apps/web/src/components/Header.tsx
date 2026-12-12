import { Cpu, Play, RotateCcw, Stethoscope, Truck } from "lucide-react";
import type { HealthResponse, ScenarioTemplate } from "../types/cadence";

interface HeaderProps {
  templates: ScenarioTemplate[];
  selectedTemplateId: string;
  onSelectTemplate: (templateId: string) => void;
  onResetRules: () => void;
  onSolve: () => void;
  solving: boolean;
  health: HealthResponse | null;
}

export function Header({
  templates,
  selectedTemplateId,
  onSelectTemplate,
  onResetRules,
  onSolve,
  solving,
  health,
}: HeaderProps) {
  return (
    <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
            <Cpu className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-lg font-semibold tracking-tight text-white">CadenceSAT</h1>
              <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-400 ring-1 ring-emerald-500/25">
                {health ? `OR-Tools CP-SAT v${health.version}` : "Connecting..."}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Neuro-Symbolic Constraint Scheduler · Natural Language → Exact Solver
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-1">
            {templates.map((tpl) => {
              const active = tpl.id === selectedTemplateId;
              const Icon = tpl.domain === "freight" ? Truck : Stethoscope;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onSelectTemplate(tpl.id)}
                  className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-200"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tpl.title}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onResetRules}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Baseline
          </button>

          <button
            type="button"
            onClick={onSolve}
            disabled={solving}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {solving ? "Solving CP-SAT..." : "Solve Schedule"}
          </button>
        </div>
      </div>
    </header>
  );
}
