import { History } from "lucide-react";
import type { ScheduleRecord } from "../types/cadence";

interface RecentSchedulesProps {
  records: ScheduleRecord[];
}

export function RecentSchedules({ records }: RecentSchedulesProps) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="mb-3 flex items-center gap-2">
        <History className="h-4 w-4 text-slate-400" />
        <h3 className="text-sm font-semibold text-white">Recent Solver Runs</h3>
      </div>

      {records.length === 0 ? (
        <p className="text-xs text-slate-500">No solver runs recorded yet.</p>
      ) : (
        <div className="space-y-2">
          {records.map((rec) => (
            <div
              key={rec.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <div className="truncate font-medium text-slate-200">{rec.scenario_name}</div>
                <div className="text-[11px] text-slate-500">
                  {rec.domain} · {rec.assignment_count} assignments · {rec.conflict_count} conflicts
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                    rec.status === "OPTIMAL" || rec.status === "FEASIBLE"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-rose-500/15 text-rose-300"
                  }`}
                >
                  {rec.status}
                </span>
                <span className="font-mono text-[11px] text-slate-400">{rec.solve_time_ms}ms</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
