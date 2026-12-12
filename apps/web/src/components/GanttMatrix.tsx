import { Calendar, CheckCircle2, Clock, Download, ShieldCheck, XCircle } from "lucide-react";
import { downloadScheduleCsv, downloadScheduleIcs } from "../lib/export";
import type { ScenarioTemplate, SolveResponse, Task } from "../types/cadence";

interface GanttMatrixProps {
  template: ScenarioTemplate;
  solveResult: SolveResponse | null;
  solving: boolean;
}

const STATUS_BADGE: Record<string, string> = {
  OPTIMAL: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
  FEASIBLE: "bg-sky-500/15 text-sky-300 ring-sky-500/30",
  INFEASIBLE: "bg-rose-500/15 text-rose-300 ring-rose-500/30",
  MODEL_INVALID: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
  UNKNOWN: "bg-slate-700/40 text-slate-300 ring-slate-600",
};

export function GanttMatrix({ template, solveResult, solving }: GanttMatrixProps) {
  const taskById = new Map<string, Task>(template.tasks.map((t) => [t.id, t]));
  const slotCount = template.slot_labels.length;

  const assignmentGrid = new Map<string, Task[]>();
  if (solveResult) {
    for (const item of solveResult.assignments) {
      const task = taskById.get(item.task_id);
      if (!task) continue;
      const key = `${item.resource_id}::${item.slot}`;
      const existing = assignmentGrid.get(key) ?? [];
      existing.push(task);
      assignmentGrid.set(key, existing);
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">
            {template.title} — Interactive Schedule Matrix
          </h2>
          <p className="text-xs text-slate-400">{template.description}</p>
        </div>

        {solveResult && (
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${
                STATUS_BADGE[solveResult.status] ?? STATUS_BADGE.UNKNOWN
              }`}
            >
              {solveResult.status}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-200">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              {solveResult.solve_time_ms} ms
            </span>
            {solveResult.verified_zero_violations ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/30">
                <ShieldCheck className="h-3.5 w-3.5" />0 Hard Violations Verified
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-300 ring-1 ring-rose-500/30">
                <XCircle className="h-3.5 w-3.5" />
                No Valid Schedule
              </span>
            )}
            <span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-300">
              Soft Penalty: {solveResult.soft_penalty_score}
            </span>
            {solveResult.assignments.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => downloadScheduleCsv(template, solveResult.assignments)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5 text-indigo-400" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => downloadScheduleIcs(template, solveResult.assignments)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
                >
                  <Calendar className="h-3.5 w-3.5 text-emerald-400" />
                  Export .ics
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="relative overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/80">
        {solving && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/60 backdrop-blur-[1px]">
            <span className="rounded-lg border border-indigo-500/30 bg-slate-900 px-4 py-2 text-xs font-medium text-indigo-300">
              Running OR-Tools CP-SAT...
            </span>
          </div>
        )}

        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-900/90 text-[11px] uppercase tracking-wider text-slate-400">
              <th className="sticky left-0 z-10 min-w-[180px] border-r border-slate-800 bg-slate-900 px-3 py-2.5">
                Resource & Skills
              </th>
              {template.slot_labels.map((label, slotIdx) => (
                <th
                  key={slotIdx}
                  className="min-w-[118px] border-r border-slate-800/60 px-2.5 py-2.5 text-center font-medium"
                >
                  <div>{label}</div>
                  <div className="text-[10px] font-normal text-slate-500">slot {slotIdx}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {template.resources.map((res) => {
              const availableSet = new Set(res.available_slots);
              const hasRestrictedAvail = res.available_slots.length > 0;
              const assignedCount = solveResult
                ? solveResult.assignments.filter((a) => a.resource_id === res.id).length
                : 0;

              return (
                <tr key={res.id} className="hover:bg-slate-900/40">
                  <td className="sticky left-0 z-10 border-r border-slate-800 bg-slate-950 px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-100">{res.name}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                        {assignedCount}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {res.skills.map((skill) => (
                        <span
                          key={skill}
                          className="rounded bg-indigo-500/10 px-1.5 py-0.5 text-[10px] text-indigo-300"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </td>

                  {Array.from({ length: slotCount }, (_, slotIdx) => {
                    const isBaseAvailable = !hasRestrictedAvail || availableSet.has(slotIdx);
                    const cellTasks = assignmentGrid.get(`${res.id}::${slotIdx}`) ?? [];

                    return (
                      <td
                        key={slotIdx}
                        className={`border-r border-slate-800/60 p-1.5 align-top ${
                          !isBaseAvailable ? "bg-slate-900/70" : ""
                        }`}
                      >
                        {cellTasks.length > 0 ? (
                          <div className="space-y-1">
                            {cellTasks.map((task) => (
                              <div
                                key={task.id}
                                title={`${task.name} (requires ${task.required_skills.join(", ")})`}
                                className="rounded-lg border border-indigo-500/30 bg-indigo-500/15 px-2 py-1.5 text-[11px] text-indigo-100"
                              >
                                <div className="flex items-center gap-1 font-medium">
                                  <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
                                  <span className="truncate">{task.name}</span>
                                </div>
                                {task.required_skills.length > 0 && (
                                  <div className="mt-0.5 truncate text-[10px] text-indigo-300/80">
                                    {task.required_skills.join(" · ")}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : !isBaseAvailable ? (
                          <div className="py-2 text-center text-[10px] text-slate-600">Off</div>
                        ) : null}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
