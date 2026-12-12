import { useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Code2,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { ConflictItem, UIRuleItem } from "../types/cadence";

interface RuleComposerProps {
  samplePrompts: string[];
  rules: UIRuleItem[];
  conflicts: ConflictItem[];
  compilerMode: "llm" | "deterministic_fallback" | null;
  translateWarnings: string[];
  translating: boolean;
  onTranslateAndAdd: (text: string) => Promise<void>;
  onToggleEnabled: (ruleId: string) => void;
  onToggleHard: (ruleId: string) => void;
  onDeleteRule: (ruleId: string) => void;
}

export function RuleComposer({
  samplePrompts,
  rules,
  conflicts,
  compilerMode,
  translateWarnings,
  translating,
  onTranslateAndAdd,
  onToggleEnabled,
  onToggleHard,
  onDeleteRule,
}: RuleComposerProps) {
  const [prompt, setPrompt] = useState("");
  const [showIr, setShowIr] = useState(false);

  const conflictIds = new Set(conflicts.map((c) => c.rule_id));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) return;
    await onTranslateAndAdd(trimmed);
    setPrompt("");
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-400" />
          <h2 className="text-sm font-semibold text-white">Natural Language Rule Compiler</h2>
        </div>
        {compilerMode && (
          <span className="rounded-md bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
            Compiler: {compilerMode === "llm" ? "LLM JSON" : "Deterministic Parser"}
          </span>
        )}
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-2.5">
        <div className="flex gap-2">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g. Driver Sam must take Fri Hazmat Priority"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={translating || !prompt.trim()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-900 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {translating ? "Compiling..." : "Compile IR"}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {samplePrompts.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setPrompt(sample)}
              className="rounded-md border border-slate-800 bg-slate-950/70 px-2 py-1 text-[11px] text-slate-400 transition hover:border-indigo-500/40 hover:text-indigo-300"
            >
              + {sample}
            </button>
          ))}
        </div>
      </form>

      {translateWarnings.length > 0 && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          <div className="mb-1 flex items-center gap-1.5 font-medium text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            Compiler Notices
          </div>
          <ul className="list-inside list-disc space-y-0.5 text-[11px]">
            {translateWarnings.map((w, idx) => (
              <li key={idx}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Active ConstraintIR Rules ({rules.filter((r) => r.enabled).length}/{rules.length})</span>
          <button
            type="button"
            onClick={() => setShowIr((prev) => !prev)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-400 hover:text-indigo-300"
          >
            {showIr ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            <Code2 className="h-3.5 w-3.5" />
            {showIr ? "Hide IR JSON" : "Inspect IR JSON"}
          </button>
        </div>

        <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
          {rules.map(({ rule, enabled }) => {
            const inConflict = conflictIds.has(rule.rule_id);
            return (
              <div
                key={rule.rule_id}
                className={`rounded-xl border p-3 transition ${
                  inConflict
                    ? "border-rose-500/60 bg-rose-500/10"
                    : enabled
                      ? "border-slate-800 bg-slate-950/70"
                      : "border-slate-800/50 bg-slate-950/30 opacity-55"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <label className="flex cursor-pointer items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => onToggleEnabled(rule.rule_id)}
                      className="mt-0.5 h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 text-indigo-500"
                    />
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-slate-100">
                        {rule.source_text || rule.rule_id}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-slate-300">
                          {rule.kind}
                        </span>
                        <span className="rounded bg-slate-800/80 px-1.5 py-0.5 font-mono text-slate-400">
                          {rule.rule_id}
                        </span>
                        {inConflict && (
                          <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-semibold text-rose-300">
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
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold transition ${
                        rule.hard
                          ? "bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/30"
                          : "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30"
                      }`}
                    >
                      {rule.hard ? "HARD" : `SOFT (${rule.weight})`}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${rule.rule_id}`}
                      onClick={() => onDeleteRule(rule.rule_id)}
                      className="rounded p-1 text-slate-500 transition hover:bg-slate-800 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {showIr && (
          <pre className="max-h-60 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-3 text-[11px] leading-relaxed text-emerald-300">
            {JSON.stringify(
              rules.filter((r) => r.enabled).map((r) => r.rule),
              null,
              2,
            )}
          </pre>
        )}
      </div>
    </section>
  );
}
