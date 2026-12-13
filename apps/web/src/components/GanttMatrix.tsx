import { useState } from "react";
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Download,
  LayoutGrid,
  List,
  Loader2,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { downloadScheduleCsv, downloadScheduleIcs } from "../lib/export";
import type { Resource, ScenarioTemplate, SolveResponse, Task } from "../types/cadence";

interface GanttMatrixProps {
  template: ScenarioTemplate;
  solveResult: SolveResponse | null;
  solving: boolean;
  rulesDirty: boolean;
  onExported: () => void;
}

const STATUS_BADGE: Record<string, string> = {
  OPTIMAL: "bg-emerald-500/15 text-emerald-200 ring-emerald-500/35",
  FEASIBLE: "bg-sky-500/15 text-sky-200 ring-sky-500/35",
  INFEASIBLE: "bg-rose-500/15 text-rose-200 ring-rose-500/35",
  MODEL_INVALID: "bg-amber-500/15 text-amber-200 ring-amber-500/35",
  UNKNOWN: "bg-slate-700/40 text-slate-200 ring-slate-600",
};

interface TaskTone {
  card: string;
  subtext: string;
  dot: string;
}

function getTaskTone(template: ScenarioTemplate, task: Task): TaskTone {
  if (template.domain === "clinic") {
    const shiftPart = task.slot % 3;
    if (shiftPart === 0) {
      return {
        card: "border-sky-500/35 bg-sky-500/15 text-sky-100",
        subtext: "text-sky-200/85",
        dot: "bg-sky-400",
      };
    }
    if (shiftPart === 1) {
      return {
        card: "border-amber-500/35 bg-amber-500/15 text-amber-100",
        subtext: "text-amber-200/85",
        dot: "bg-amber-400",
      };
    }
    return {
      card: "border-violet-500/35 bg-violet-500/15 text-violet-100",
      subtext: "text-violet-200/85",
      dot: "bg-violet-400",
    };
  }

  if (task.required_skills.includes("Hazmat")) {
    return {
      card: "border-amber-500/35 bg-amber-500/15 text-amber-100",
      subtext: "text-amber-200/85",
      dot: "bg-amber-400",
    };
  }
  if (task.required_skills.includes("Reefer")) {
    return {
      card: "border-sky-500/35 bg-sky-500/15 text-sky-100",
      subtext: "text-sky-200/85",
      dot: "bg-sky-400",
    };
  }
  if (task.required_skills.includes("LongHaul")) {
    return {
      card: "border-indigo-500/35 bg-indigo-500/15 text-indigo-100",
      subtext: "text-indigo-200/85",
      dot: "bg-indigo-400",
    };
  }
  return {
    card: "border-emerald-500/35 bg-emerald-500/15 text-emerald-100",
    subtext: "text-emerald-200/85",
    dot: "bg-emerald-400",
  };
}

export function GanttMatrix({
  template,
  solveResult,
  solving,
  rulesDirty,
  onExported,
}: GanttMatrixProps) {
  const [viewMode, setViewMode] = useState<"matrix" | "agenda">("matrix");
  const [exportToast, setExportToast] = useState<"csv" | "ics" | null>(null);

  const taskById = new Map<string, Task>(template.tasks.map((t) => [t.id, t]));
  const resourceById = new Map<string, Resource>(template.resources.map((r) => [r.id, r]));
  const slotCount = template.slot_labels.length;
  const isCompactWeek = slotCount <= 7;

  const assignmentGrid = new Map<string, Task[]>();
  const assignmentsBySlot = new Map<number, Array<{ task: Task; resource: Resource }>>();

  if (solveResult) {
    for (const item of solveResult.assignments) {
      const task = taskById.get(item.task_id);
      const resource = resourceById.get(item.resource_id);
      if (!task) continue;
      const key = `${item.resource_id}::${item.slot}`;
      const existing = assignmentGrid.get(key) ?? [];
      existing.push(task);
      assignmentGrid.set(key, existing);

      if (resource) {
        const slotEntries = assignmentsBySlot.get(item.slot) ?? [];
        slotEntries.push({ task, resource });
        assignmentsBySlot.set(item.slot, slotEntries);
      }
    }
  }

  function handleExportCsv() {
    if (!solveResult) return;
    downloadScheduleCsv(template, solveResult.assignments);
    onExported();
    setExportToast("csv");
    window.setTimeout(() => setExportToast(null), 2200);
  }

  function handleExportIcs() {
    if (!solveResult) return;
    downloadScheduleIcs(template, solveResult.assignments);
    onExported();
    setExportToast("ics");
    window.setTimeout(() => setExportToast(null), 2200);
  }

  const legendItems =
    template.domain === "clinic"
      ? [
          { label: "Morning (AM)", dot: "bg-sky-400" },
          { label: "Evening (PM)", dot: "bg-amber-400" },
          { label: "Night", dot: "bg-violet-400" },
        ]
      : [
          { label: "Hazmat", dot: "bg-amber-400" },
          { label: "Reefer", dot: "bg-sky-400" },
          { label: "LongHaul", dot: "bg-indigo-400" },
          { label: "Standard CDL", dot: "bg-emerald-400" },
        ];

  return (
    <section
      aria-labelledby="schedule-matrix-heading"
      className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5"
    >
      {/* Header & Metrics */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="schedule-matrix-heading" className="text-sm font-semibold text-white">
            {template.title} — Schedule {viewMode === "matrix" ? "Matrix" : "Agenda"}
          </h2>
          <p className="mt-0.5 text-xs text-slate-300">{template.description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2" role="status" aria-live="polite">
          {solveResult ? (
            <>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${
                  STATUS_BADGE[solveResult.status] ?? STATUS_BADGE.UNKNOWN
                }`}
              >
                {solveResult.status}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-1 font-mono text-xs text-slate-200">
                <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                {solveResult.solve_time_ms} ms
              </span>
              {solveResult.verified_zero_violations ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-200 ring-1 ring-emerald-500/35">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />0 Hard Violations
                  Verified
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-200 ring-1 ring-rose-500/35">
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  No Valid Schedule
                </span>
              )}
              <span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs text-slate-200">
                Soft Penalty: <span className="font-mono">{solveResult.soft_penalty_score}</span>
              </span>
              {rulesDirty && (
                <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-200 ring-1 ring-amber-500/35">
                  Out of sync
                </span>
              )}
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" aria-hidden="true" />
              Solving scenario...
            </span>
          )}
        </div>
      </div>

      {/* Toolbar: Legend + View Toggle + Exports */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-y border-slate-800/80 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] text-slate-300">
          {legendItems.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${item.dot}`} aria-hidden="true" />
              {item.label}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5 text-slate-400">
            <span
              className="inline-block h-2.5 w-2.5 rounded-sm border border-slate-700 bg-slate-900"
              aria-hidden="true"
            />
            Off / Unavailable
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Schedule view mode"
            className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5"
          >
            <button
              type="button"
              aria-pressed={viewMode === "matrix"}
              onClick={() => setViewMode("matrix")}
              className={`inline-flex min-h-[28px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                viewMode === "matrix"
                  ? "bg-slate-800 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              Matrix
            </button>
            <button
              type="button"
              aria-pressed={viewMode === "agenda"}
              onClick={() => setViewMode("agenda")}
              className={`inline-flex min-h-[28px] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                viewMode === "agenda"
                  ? "bg-slate-800 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              Agenda
            </button>
          </div>

          {solveResult && solveResult.assignments.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-100 transition hover:bg-slate-800"
              >
                {exportToast === "csv" ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
                )}
                {exportToast === "csv" ? "CSV Exported" : "Export CSV"}
              </button>
              <button
                type="button"
                onClick={handleExportIcs}
                className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-100 transition hover:bg-slate-800"
              >
                {exportToast === "ics" ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Calendar className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                )}
                {exportToast === "ics" ? ".ics Exported" : "Export .ics"}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Matrix or Agenda View */}
      {viewMode === "matrix" ? (
        <div className="space-y-1.5">
          {!isCompactWeek && (
            <p className="text-[11px] text-slate-400">
              Tip: Scroll horizontally to inspect all {slotCount} shift slots, or switch to{" "}
              <button
                type="button"
                onClick={() => setViewMode("agenda")}
                className="font-medium text-indigo-300 underline decoration-indigo-500/50 underline-offset-2 hover:text-indigo-200"
              >
                Agenda view
              </button>{" "}
              for a slot-by-slot list.
            </p>
          )}
          <div className="relative overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/85">
            {solving && (
              <div
                role="status"
                aria-live="polite"
                className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/65 backdrop-blur-[1px]"
              >
                <span className="inline-flex items-center gap-2 rounded-lg border border-indigo-500/40 bg-slate-900 px-4 py-2 text-xs font-medium text-indigo-200 shadow-lg">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" aria-hidden="true" />
                  Running OR-Tools CP-SAT...
                </span>
              </div>
            )}

            <table className="w-full border-collapse text-left text-xs">
              <caption className="sr-only">
                {template.title} schedule assignments across {template.resources.length} resources
                and {slotCount} time slots
              </caption>
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/95 text-[11px] uppercase tracking-wider text-slate-300">
                  <th
                    scope="col"
                    className={`sticky left-0 z-10 border-r border-slate-800 bg-slate-900 px-3 py-2.5 ${
                      isCompactWeek ? "min-w-[152px]" : "min-w-[172px]"
                    }`}
                  >
                    Resource &amp; Skills
                  </th>
                  {template.slot_labels.map((label, slotIdx) => (
                    <th
                      key={slotIdx}
                      scope="col"
                      className={`border-r border-slate-800/60 px-2 py-2.5 text-center font-medium ${
                        isCompactWeek ? "min-w-[94px]" : "min-w-[116px]"
                      }`}
                    >
                      <div className="text-slate-100">{label}</div>
                      <div className="font-mono text-[10px] font-normal text-slate-400">
                        slot {slotIdx}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/75">
                {template.resources.map((res) => {
                  const availableSet = new Set(res.available_slots);
                  const hasRestrictedAvail = res.available_slots.length > 0;
                  const assignedCount = solveResult
                    ? solveResult.assignments.filter((a) => a.resource_id === res.id).length
                    : 0;

                  return (
                    <tr key={res.id} className="hover:bg-slate-900/45">
                      <th
                        scope="row"
                        className="sticky left-0 z-10 border-r border-slate-800 bg-slate-950 px-3 py-2.5 text-left font-normal"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-100">{res.name}</span>
                          <span
                            title={`${assignedCount} assigned`}
                            className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-200"
                          >
                            {assignedCount}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {res.skills.map((skill) => (
                            <span
                              key={skill}
                              className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] text-indigo-200"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      </th>

                      {Array.from({ length: slotCount }, (_, slotIdx) => {
                        const isBaseAvailable = !hasRestrictedAvail || availableSet.has(slotIdx);
                        const cellTasks = assignmentGrid.get(`${res.id}::${slotIdx}`) ?? [];

                        return (
                          <td
                            key={slotIdx}
                            className={`border-r border-slate-800/60 p-1.5 align-top ${
                              !isBaseAvailable ? "bg-slate-900/75" : ""
                            }`}
                          >
                            {cellTasks.length > 0 ? (
                              <div className="space-y-1">
                                {cellTasks.map((task) => {
                                  const tone = getTaskTone(template, task);
                                  return (
                                    <div
                                      key={task.id}
                                      title={`${task.name} (requires ${task.required_skills.join(", ")})`}
                                      className={`rounded-lg border px-2 py-1.5 text-[11px] ${tone.card}`}
                                    >
                                      <div className="flex items-center gap-1 font-medium">
                                        <CheckCircle2
                                          className="h-3 w-3 shrink-0 text-emerald-400"
                                          aria-hidden="true"
                                        />
                                        <span className="truncate">{task.name}</span>
                                      </div>
                                      {task.required_skills.length > 0 && (
                                        <div className={`mt-0.5 truncate text-[10px] ${tone.subtext}`}>
                                          {task.required_skills.join(" · ")}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            ) : !isBaseAvailable ? (
                              <div className="py-2 text-center text-[10px] font-medium text-slate-400">
                                Off
                              </div>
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
        </div>
      ) : (
        /* Slot-by-Slot Agenda View (mobile-friendly & scannable) */
        <div className="space-y-2.5">
          {solveResult && solveResult.assignments.length === 0 ? (
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-6 text-center text-xs text-slate-300">
              No assignments generated for the current constraints.
            </div>
          ) : (
            template.slot_labels.map((label, slotIdx) => {
              const entries = assignmentsBySlot.get(slotIdx) ?? [];
              if (entries.length === 0) return null;
              return (
                <div
                  key={slotIdx}
                  className="rounded-xl border border-slate-800 bg-slate-950/75 p-3.5"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-white">{label}</h3>
                    <span className="font-mono text-[11px] text-slate-400">
                      slot {slotIdx} · {entries.length} assigned
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {entries.map(({ task, resource }) => {
                      const tone = getTaskTone(template, task);
                      return (
                        <div
                          key={`${task.id}-${resource.id}`}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${tone.card}`}
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium">{task.name}</div>
                            <div className={`text-[11px] ${tone.subtext}`}>
                              {task.required_skills.join(" · ")}
                            </div>
                          </div>
                          <span className="shrink-0 rounded-md bg-slate-950/60 px-2 py-1 text-[11px] font-medium text-slate-100">
                            {resource.name}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </section>
  );
}
