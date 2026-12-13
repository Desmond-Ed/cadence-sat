import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Flame,
  Loader2,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { ConflictItem, UIRuleItem } from "../types/cadence";

interface RuleComposerProps {
  templateId: string;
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

export function RuleComposer({
  templateId,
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
      className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-400" aria-hidden="true" />
          <h2 id="rule-compiler-heading" className="text-sm font-semibold text-white">
            Natural Language Rule Compiler
          </h2>
        </div>
        {compilerMode && (
          <span className="rounded-md border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-200">
            Compiler: {compilerMode === "llm" ? "LLM JSON" : "Deterministic Parser"}
          </span>
        )}
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3">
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
              aria-describedby="nl-rule-hint"
              placeholder={
                conflictPrompt
                  ? `e.g. ${conflictPrompt}`
                  : "e.g. Driver Sam can only work Mon-Wed"
              }
              className="min-h-[38px] w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder-slate-400 transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/30"
            />
            <button
              type="submit"
              disabled={translating || !prompt.trim()}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {translating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {translating ? "Compiling..." : "Compile IR"}
            </button>
          </div>
          <p id="nl-rule-hint" className="mt-1.5 text-[11px] text-slate-400">
            Click a sample below to prefill, or type any availability, cap, or assignment rule.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Sample constraint prompts">
          {samplePrompts.map((sample) => {
            const isConflictDemo = conflictPrompt === sample;
            return (
              <button
                key={sample}
                type="button"
                onClick={() => handleSelectSample(sample)}
                className={`inline-flex min-h-[28px] items-center gap-1.5 rounded-md border px-2.5 py-1 text-left text-[11px] transition ${
                  isConflictDemo
                    ? "border-rose-500/35 bg-rose-950/35 text-rose-200 hover:border-rose-400/60 hover:bg-rose-950/60"
                    : "border-slate-700/80 bg-slate-950/75 text-slate-300 hover:border-indigo-500/50 hover:text-indigo-200"
                }`}
              >
                {isConflictDemo && (
                  <Flame className="h-3 w-3 shrink-0 text-rose-400" aria-hidden="true" />
                )}
                <span>{sample}</span>
                {isConflictDemo && (
                  <span className="rounded bg-rose-500/20 px-1 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-rose-300">
                    Conflict
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </form>

      {translateWarnings.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-100"
        >
          <div className="mb-1 flex items-center gap-1.5 font-medium text-amber-200">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            Compiler Notices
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
          <span>Rules modified since last solve.</span>
          <button
            type="button"
            disabled={solving}
            onClick={onSolveNow}
            className="inline-flex min-h-[28px] items-center gap-1 rounded-md bg-amber-400 px-2.5 py-1 text-[11px] font-semibold text-slate-950 transition hover:bg-amber-300 disabled:opacity-60"
          >
            <Play className="h-3 w-3 fill-current" aria-hidden="true" />
            Re-Solve Now
          </button>
        </div>
      )}

      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
          <span>
            Active ConstraintIR Rules ({rules.filter((r) => r.enabled).length}/{rules.length})
          </span>
          <button
            type="button"
            aria-expanded={showIr}
            onClick={() => setShowIr((prev) => !prev)}
            className="inline-flex min-h-[28px] items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-indigo-300 transition hover:bg-slate-800 hover:text-indigo-200"
          >
            {showIr ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            {showIr ? "Hide IR JSON" : "Inspect IR JSON"}
          </button>
        </div>

        {rules.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/50 p-4 text-center text-xs text-slate-400">
            No constraint rules configured. Add a rule above or click{" "}
            <span className="font-medium text-slate-200">Reset Baseline</span> in the header.
          </div>
        ) : (
          <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
            {rules.map(({ rule, enabled }) => {
              const inConflict = conflictIds.has(rule.rule_id);
              const checkboxId = `rule-toggle-${rule.rule_id}`;
              return (
                <div
                  key={rule.rule_id}
                  className={`rounded-xl border p-3 transition ${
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
                      <span className="inline-flex min-h-[24px] min-w-[24px] shrink-0 items-center justify-center">
                        <input
                          id={checkboxId}
                          type="checkbox"
                          checked={enabled}
                          onChange={() => onToggleEnabled(rule.rule_id)}
                          className="h-4 w-4 cursor-pointer rounded border-slate-500 bg-slate-900 accent-indigo-500"
                        />
                      </span>
                      <div className="min-w-0 space-y-1 pt-0.5">
                        <p className="text-xs font-medium leading-snug text-slate-100">
                          {rule.source_text || rule.rule_id}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-slate-200">
                            {rule.kind}
                          </span>
                          <span className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-slate-300">
                            {rule.rule_id}
                          </span>
                          {inConflict && (
                            <span className="rounded bg-rose-500/25 px-1.5 py-0.5 font-semibold text-rose-200">
                              CONFLICT CORE
                            </span>
                          )}
                        </div>
                      </div>
                    </label>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleHard(rule.rule_id)}
                        title={
                          rule.hard
                            ? "Click to relax to a soft preference"
                            : "Click to enforce as a hard constraint"
                        }
                        className={`min-h-[28px] rounded-md px-2.5 py-1 text-[10px] font-semibold transition ${
                          rule.hard
                            ? "bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-500/35 hover:bg-indigo-500/30"
                            : "bg-amber-500/15 text-amber-200 ring-1 ring-amber-500/35 hover:bg-amber-500/25"
                        }`}
                      >
                        {rule.hard ? "HARD" : `SOFT (${rule.weight})`}
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove rule ${rule.source_text || rule.rule_id}`}
                        onClick={() => onDeleteRule(rule.rule_id)}
                        className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-800 hover:text-rose-300"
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

        {showIr && (
          <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
            <div className="flex items-center justify-between border-b border-slate-800/80 px-3 py-1.5 text-[11px] text-slate-400">
              <span className="font-mono">ConstraintIR JSON</span>
              <button
                type="button"
                onClick={() => void handleCopyIr()}
                className="inline-flex min-h-[26px] items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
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
            <pre className="max-h-60 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
              {JSON.stringify(
                rules.filter((r) => r.enabled).map((r) => r.rule),
                null,
                2,
              )}
            </pre>
          </div>
        )}
      </div>
    </section>
  );
}
