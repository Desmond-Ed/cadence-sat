import { History } from "lucide-react";
import type { ScheduleRecord } from "../types/cadence";

interface RecentSchedulesProps {
  records: ScheduleRecord[];
}

export function RecentSchedules({ records }: RecentSchedulesProps) {
  return (
    <section
      aria-labelledby="recent-runs-heading"
      className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-slate-400" aria-hidden="true" />
          <h2 id="recent-runs-heading" className="text-sm font-semibold text-white">
            Recent Solver Runs
          </h2>
        </div>
        {records.length > 0 && (
          <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
            {records.length}
          </span>
        )}
      </div>

      {records.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-3.5 py-4 text-center text-xs text-slate-400">
          No solver runs recorded yet. Click <span className="font-medium text-slate-200">Solve Schedule</span> to log your first run.
        </p>
      ) : (
        <ul className="space-y-2">
          {records.map((rec) => (
            <li
              key={rec.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/65 px-3 py-2.5 text-xs"
            >
              <div className="min-w-0">
                <div className="truncate font-medium text-slate-100">{rec.scenario_name}</div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {rec.domain} · {rec.assignment_count} assignments · {rec.conflict_count} conflict
                  {rec.conflict_count === 1 ? "" : "s"}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                    rec.status === "OPTIMAL" || rec.status === "FEASIBLE"
                      ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25"
                      : "bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/25"
                  }`}
                >
                  {rec.status}
                </span>
                <span className="font-mono text-[11px] text-slate-300">{rec.solve_time_ms}ms</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
