import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Loader2,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { ConflictItem, ConstraintRule, Resource, UIRuleItem } from "../types/cadence";

interface RuleComposerProps {
  templateId: string;
  resources: Resource[];
  slotLabels: string[];
  samplePrompts: string[];
  conflictPrompt: string | null;
  rules: UIRuleItem[];
  conflicts: ConflictItem[];
  compilerMode: "llm" | "deterministic_fallback" | null;
  translateWarnings: string[];
  translating: boolean;
  solving: boolean;
  rulesDirty: boolean;
  onTranslateAndAdd: (text: string) => Promise<void>;
  onToggleEnabled: (ruleId: string) => void;
  onToggleHard: (ruleId: string) => void;
  onDeleteRule: (ruleId: string) => void;
  onSolveNow: () => void;
}

function getHumanRuleTitle(
  rule: ConstraintRule,
  resourceById: Map<string, Resource>,
): string {
  const resourceName =
    rule.resource_id !== "*" ? resourceById.get(rule.resource_id)?.name : undefined;

  switch (rule.kind) {
    case "NO_BACK_TO_BACK":
      return resourceName ? `${resourceName} Rest Gap` : "Rest Gap Policy";
    case "MAX_TASKS":
      return resourceName
        ? `${resourceName} ${rule.hard ? "Workload Cap" : "Workload Preference"}`
        : "Weekly Workload Cap";
    case "AVAILABILITY":
      return resourceName ? `${resourceName} Availability` : "Availability Window";
    case "REQUIRE_ASSIGNMENT":
      return resourceName ? `${resourceName} Required Assignment` : "Required Assignment";
    case "FORBID_ASSIGNMENT":
      return resourceName ? `${resourceName} Assignment Restriction` : "Assignment Restriction";
  }
}

export function RuleComposer({
  templateId,
  resources,
  slotLabels,
  samplePrompts,
  conflictPrompt,
  rules,
  conflicts,
  compilerMode,
  translateWarnings,
  translating,
  solving,
  rulesDirty,
  onTranslateAndAdd,
  onToggleEnabled,
  onToggleHard,
  onDeleteRule,
  onSolveNow,
}: RuleComposerProps) {
  const [prompt, setPrompt] = useState("");
  const [showIr, setShowIr] = useState(false);
  const [copiedIr, setCopiedIr] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPrompt("");
  }, [templateId]);

  const conflictIds = new Set(conflicts.map((c) => c.rule_id));
  const resourceById = new Map<string, Resource>(resources.map((r) => [r.id, r]));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) return;
    await onTranslateAndAdd(trimmed);
    setPrompt("");
  }

  function handleSelectSample(sample: string) {
    setPrompt(sample);
    inputRef.current?.focus();
  }

  async function handleCopyIr() {
    const payload = JSON.stringify(
      rules.filter((r) => r.enabled).map((r) => r.rule),
      null,
      2,
    );
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedIr(true);
      window.setTimeout(() => setCopiedIr(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  }

  return (
    <section
      aria-labelledby="rule-compiler-heading"
      className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-400" aria-hidden="true" />
          <h2 id="rule-compiler-heading" className="text-sm font-semibold text-white">
            Scheduling Constraints
          </h2>
        </div>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-2.5">
        <div>
          <label htmlFor="nl-rule-input" className="sr-only">
            Natural language scheduling constraint
          </label>
          <div className="flex gap-2">
            <input
              ref={inputRef}
              id="nl-rule-input"
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                conflictPrompt
                  ? `e.g. ${conflictPrompt}`
                  : "e.g. Driver Sam can only work Mon-Wed"
              }
              className="min-h-[36px] w-full min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 placeholder-slate-400 transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/30"
            />
            <button
              type="submit"
              disabled={translating || !prompt.trim()}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg bg-[#6366F1] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {translating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {translating ? "Adding..." : "Add Constraint"}
            </button>
          </div>
        </div>

        {samplePrompts.length > 0 && (
          <div className="flex items-center gap-2">
            <label
              htmlFor="sample-preset-select"
              className="shrink-0 text-[11px] font-medium text-slate-400"
            >
              Try:
            </label>
            <select
              id="sample-preset-select"
              value=""
              onChange={(e) => {
                if (e.target.value) handleSelectSample(e.target.value);
              }}
              className="min-h-[30px] w-full min-w-0 cursor-pointer truncate rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-slate-600 focus:border-indigo-400"
            >
              <option value="" disabled>
                Choose a sample rule or conflict demo...
              </option>
              {samplePrompts.map((sample) => {
                const isConflictDemo = conflictPrompt === sample;
                return (
                  <option key={sample} value={sample}>
                    {isConflictDemo ? `Conflict Demo — ${sample}` : sample}
                  </option>
                );
              })}
            </select>
          </div>
        )}
      </form>

      {translateWarnings.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-100"
        >
          <div className="mb-1 flex items-center gap-1.5 font-medium text-amber-200">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            Rule Notices
          </div>
          <ul className="list-inside list-disc space-y-0.5 text-[11px] text-amber-100/90">
            {translateWarnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {rulesDirty && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-100"
        >
          <span>Constraints updated since last solve.</span>
          <button
            type="button"
            disabled={solving}
            onClick={onSolveNow}
            className="inline-flex min-h-[28px] items-center gap-1 rounded-md bg-[#6366F1] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
          >
            <Play className="h-3 w-3 fill-current" aria-hidden="true" />
            Solve Now
          </button>
        </div>
      )}

      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
          <span className="font-medium">
            Active Constraints ({rules.filter((r) => r.enabled).length}/{rules.length})
          </span>
        </div>

        {rules.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/50 p-4 text-center text-xs text-slate-400">
            No constraints active. Add a rule above or click{" "}
            <span className="font-medium text-slate-200">Reset Schedule</span> in the header.
          </div>
        ) : (
          <div className="space-y-2">
            {rules.map(({ rule, enabled }) => {
              const inConflict = conflictIds.has(rule.rule_id);
              const checkboxId = `rule-toggle-${rule.rule_id}`;
              const displayTitle = getHumanRuleTitle(rule, resourceById);
              return (
                <div
                  key={rule.rule_id}
                  className={`rounded-xl border p-2.5 transition ${
                    inConflict
                      ? "border-rose-500/60 bg-rose-500/10"
                      : enabled
                        ? "border-slate-800 bg-slate-950/75"
                        : "border-slate-800/60 bg-slate-950/35 opacity-65"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <label
                      htmlFor={checkboxId}
                      className="flex min-w-0 flex-1 cursor-pointer items-start gap-2"
                    >
                      <span className="inline-flex min-h-[22px] min-w-[20px] shrink-0 items-center justify-center pt-0.5">
                        <input
                          id={checkboxId}
                          type="checkbox"
                          checked={enabled}
                          onChange={() => onToggleEnabled(rule.rule_id)}
                          className="h-3.5 w-3.5 cursor-pointer rounded border-slate-500 bg-slate-900 accent-[#6366F1]"
                        />
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold leading-snug text-slate-100">
                            {displayTitle}
                          </span>
                          {inConflict && (
                            <span className="rounded bg-rose-500/25 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-rose-200">
                              Conflict
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] leading-snug text-slate-400">
                          {rule.source_text}
                        </p>
                      </div>
                    </label>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleHard(rule.rule_id)}
                        title={
                          rule.hard
                            ? "Click to relax to a soft preference"
                            : "Click to enforce as a hard constraint"
                        }
                        className={`min-h-[26px] rounded-md px-2 py-0.5 text-[10px] font-semibold transition ${
                          rule.hard
                            ? "bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-500/35 hover:bg-indigo-500/30"
                            : "bg-slate-800 text-slate-300 ring-1 ring-slate-700 hover:bg-slate-700"
                        }`}
                      >
                        {rule.hard ? "Hard" : `Soft (${rule.weight})`}
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove constraint ${displayTitle}`}
                        onClick={() => onDeleteRule(rule.rule_id)}
                        className="inline-flex min-h-[26px] min-w-[26px] items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-800 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Engineering Internals Drawer: SAT Clauses, Rule IDs, Slot Indices & ConstraintIR JSON */}
        <div className="border-t border-slate-800/80 pt-2">
          <button
            type="button"
            aria-expanded={showIr}
            onClick={() => setShowIr((prev) => !prev)}
            className="inline-flex min-h-[28px] w-full items-center justify-between rounded-lg px-2 py-1 text-xs font-medium text-slate-300 transition hover:bg-slate-800/70 hover:text-white"
          >
            <span className="inline-flex items-center gap-1.5">
              <Code2 className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
              {showIr ? "Hide SAT Clauses & JSON" : "Inspect SAT Clauses & JSON"}
            </span>
            {showIr ? (
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            )}
          </button>

          {showIr && (
            <div className="mt-2 space-y-2.5 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 p-3">
              {compilerMode && (
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Compiler Mode</span>
                  <span className="font-mono text-slate-200">
                    {compilerMode === "llm" ? "LLM JSON" : "Deterministic Parser"}
                  </span>
                </div>
              )}

              <div className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  SAT Clause Identifiers
                </div>
                <ul className="space-y-1 font-mono text-[10px] text-slate-300">
                  {rules.map(({ rule, enabled }) => (
                    <li
                      key={rule.rule_id}
                      className={`flex flex-wrap items-center gap-1.5 ${enabled ? "" : "opacity-50"}`}
                    >
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-indigo-300">
                        {rule.kind}
                      </span>
                      <span className="text-slate-400">{rule.rule_id}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {slotLabels.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Slot Index Map
                  </div>
                  <div className="flex flex-wrap gap-1 font-mono text-[10px] text-slate-400">
                    {slotLabels.map((label, idx) => (
                      <span
                        key={idx}
                        className="rounded border border-slate-800 bg-slate-900/80 px-1.5 py-0.5"
                      >
                        SLOT {idx}: {label}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-900/60">
                <div className="flex items-center justify-between border-b border-slate-800/80 px-2.5 py-1.5 text-[11px] text-slate-400">
                  <span className="font-mono">ConstraintIR JSON</span>
                  <button
                    type="button"
                    onClick={() => void handleCopyIr()}
                    className="inline-flex min-h-[24px] items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
                  >
                    {copiedIr ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        Copy JSON
                      </>
                    )}
                  </button>
                </div>
                <pre className="max-h-56 overflow-auto p-2.5 font-mono text-[10px] leading-relaxed text-emerald-300">
                  {JSON.stringify(
                    rules.filter((r) => r.enabled).map((r) => r.rule),
                    null,
                    2,
                  )}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
