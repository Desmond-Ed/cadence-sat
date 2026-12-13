import { Check, Flame, X } from "lucide-react";

interface QuickstartStripProps {
  hasCompiledRule: boolean;
  hasSeenConflict: boolean;
  hasExported: boolean;
  conflictPrompt: string | null;
  busy: boolean;
  onTriggerConflictDemo: () => void;
  onDismiss: () => void;
}

export function QuickstartStrip({
  hasCompiledRule,
  hasSeenConflict,
  hasExported,
  conflictPrompt,
  busy,
  onTriggerConflictDemo,
  onDismiss,
}: QuickstartStripProps) {
  const steps = [
    { label: "1. Scenario loaded", done: true },
    { label: "2. Compile NL rule", done: hasCompiledRule },
    { label: "3. Inspect conflict core", done: hasSeenConflict },
    { label: "4. Export CSV / .ics", done: hasExported },
  ];

  return (
    <aside
      aria-label="60-second walkthrough guide"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-2.5 text-xs"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="font-semibold text-slate-200">Quick Walkthrough:</span>
        <ol className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {steps.map((step) => (
            <li key={step.label} className="inline-flex items-center gap-1.5">
              <span
                className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] ${
                  step.done
                    ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                    : "bg-slate-800 text-slate-400 ring-1 ring-slate-700"
                }`}
                aria-hidden="true"
              >
                {step.done ? <Check className="h-2.5 w-2.5" /> : "·"}
              </span>
              <span className={step.done ? "text-slate-200" : "text-slate-400"}>{step.label}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="flex items-center gap-2">
        {conflictPrompt && !hasSeenConflict && (
          <button
            type="button"
            disabled={busy}
            onClick={onTriggerConflictDemo}
            className="inline-flex min-h-[28px] items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-xs font-medium text-rose-200 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Flame className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
            Try Conflict Core Demo
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss walkthrough bar"
          className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-800 hover:text-slate-200"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
