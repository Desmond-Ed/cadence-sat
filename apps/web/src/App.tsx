import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { ColdStartSkeleton } from "./components/ColdStartSkeleton";
import { ConflictExplainer } from "./components/ConflictExplainer";
import { Footer } from "./components/Footer";
import { GanttMatrix } from "./components/GanttMatrix";
import { Header } from "./components/Header";
import { QuickstartStrip } from "./components/QuickstartStrip";
import { RecentSchedules } from "./components/RecentSchedules";
import { RuleComposer } from "./components/RuleComposer";
import {
  fetchHealth,
  fetchSchedules,
  fetchTemplates,
  solveSchedule,
  translateRules,
} from "./lib/api";
import type {
  HealthResponse,
  ScenarioTemplate,
  ScheduleRecord,
  SolveResponse,
  UIRuleItem,
} from "./types/cadence";

function getConflictDemoPrompt(template: ScenarioTemplate | null): string | null {
  if (!template || template.sample_prompts.length === 0) return null;
  // In both seeded templates, the last sample prompt intentionally contradicts a baseline hard rule.
  return template.sample_prompts[template.sample_prompts.length - 1] ?? null;
}

export function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [templates, setTemplates] = useState<ScenarioTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [rules, setRules] = useState<UIRuleItem[]>([]);
  const [solveResult, setSolveResult] = useState<SolveResponse | null>(null);
  const [recentSchedules, setRecentSchedules] = useState<ScheduleRecord[]>([]);
  const [compilerMode, setCompilerMode] = useState<"llm" | "deterministic_fallback" | null>(null);
  const [translateWarnings, setTranslateWarnings] = useState<string[]>([]);
  const [solving, setSolving] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [rulesDirty, setRulesDirty] = useState(false);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Walkthrough progress state
  const [showQuickstart, setShowQuickstart] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem("cadencesat_hide_quickstart") !== "1";
    } catch {
      return true;
    }
  });
  const [hasCompiledRule, setHasCompiledRule] = useState(false);
  const [hasSeenConflict, setHasSeenConflict] = useState(false);
  const [hasExported, setHasExported] = useState(false);

  const solveSeqRef = useRef(0);

  const selectedTemplate = templates.find((t) => t.id === selectedTemplateId) ?? null;
  const conflictPrompt = getConflictDemoPrompt(selectedTemplate);

  const runSolve = useCallback(async (tpl: ScenarioTemplate, nextRules: UIRuleItem[]) => {
    const seq = ++solveSeqRef.current;
    setSolving(true);
    setErrorMsg(null);
    setRulesDirty(false);
    try {
      const activeRules = nextRules.filter((r) => r.enabled).map((r) => r.rule);
      const result = await solveSchedule({
        scenario_name: tpl.title,
        domain: tpl.domain,
        resources: tpl.resources,
        tasks: tpl.tasks,
        rules: activeRules,
        time_limit_seconds: 3.0,
      });
      if (seq !== solveSeqRef.current) return;
      setSolveResult(result);
      if (result.status === "INFEASIBLE" && result.conflicts.length > 0) {
        setHasSeenConflict(true);
      }
      const history = await fetchSchedules(8);
      if (seq !== solveSeqRef.current) return;
      setRecentSchedules(history);
    } catch (err) {
      if (seq !== solveSeqRef.current) return;
      setErrorMsg(err instanceof Error ? err.message : "Failed to solve schedule");
    } finally {
      if (seq === solveSeqRef.current) {
        setSolving(false);
      }
    }
  }, []);

  const bootstrap = useCallback(async () => {
    setBootstrapError(null);
    setErrorMsg(null);
    try {
      const [h, tpls, hist] = await Promise.all([
        fetchHealth(),
        fetchTemplates(),
        fetchSchedules(8),
      ]);
      setHealth(h);
      setTemplates(tpls);
      setRecentSchedules(hist);
      const first = tpls[0];
      if (first) {
        const initialRules = first.rules.map((rule) => ({ rule, enabled: true }));
        setSelectedTemplateId(first.id);
        setRules(initialRules);
        setSolveResult(null);
        await runSolve(first, initialRules);
      }
    } catch (err) {
      setBootstrapError(
        err instanceof Error ? err.message : "Failed to connect to CadenceSAT API",
      );
    }
  }, [runSolve]);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  function handleSelectTemplate(templateId: string) {
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl || tpl.id === selectedTemplateId) return;
    const initialRules = tpl.rules.map((rule) => ({ rule, enabled: true }));
    setSelectedTemplateId(tpl.id);
    setRules(initialRules);
    setSolveResult(null);
    setTranslateWarnings([]);
    setCompilerMode(null);
    setRulesDirty(false);
    setErrorMsg(null);
    void runSolve(tpl, initialRules);
  }

  function handleResetRules() {
    if (!selectedTemplate) return;
    const initialRules = selectedTemplate.rules.map((rule) => ({ rule, enabled: true }));
    setRules(initialRules);
    setTranslateWarnings([]);
    setRulesDirty(false);
    void runSolve(selectedTemplate, initialRules);
  }

  async function handleTranslateAndAdd(text: string) {
    if (!selectedTemplate) return;
    setTranslating(true);
    setErrorMsg(null);
    try {
      const resp = await translateRules({
        natural_language: text,
        resources: selectedTemplate.resources,
        tasks: selectedTemplate.tasks,
      });
      setCompilerMode(resp.compiler_mode);
      setTranslateWarnings(resp.warnings);
      if (resp.rules.length > 0) {
        setHasCompiledRule(true);
        const stamp = Date.now();
        const appended: UIRuleItem[] = resp.rules.map((r, idx) => ({
          rule: { ...r, rule_id: `${r.rule_id}-${stamp}-${idx}` },
          enabled: true,
        }));
        const nextRules = [...rules, ...appended];
        setRules(nextRules);
        await runSolve(selectedTemplate, nextRules);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Rule translation failed");
    } finally {
      setTranslating(false);
    }
  }

  function handleToggleEnabled(ruleId: string) {
    setRules((prev) =>
      prev.map((item) =>
        item.rule.rule_id === ruleId ? { ...item, enabled: !item.enabled } : item,
      ),
    );
    setRulesDirty(true);
  }

  function handleToggleHard(ruleId: string) {
    setRules((prev) =>
      prev.map((item) =>
        item.rule.rule_id === ruleId
          ? { ...item, rule: { ...item.rule, hard: !item.rule.hard } }
          : item,
      ),
    );
    setRulesDirty(true);
  }

  function handleDeleteRule(ruleId: string) {
    setRules((prev) => prev.filter((item) => item.rule.rule_id !== ruleId));
    setRulesDirty(true);
  }

  function handleDisableAndResolve(ruleId: string) {
    if (!selectedTemplate) return;
    const nextRules = rules.map((item) =>
      item.rule.rule_id === ruleId ? { ...item, enabled: false } : item,
    );
    setRules(nextRules);
    void runSolve(selectedTemplate, nextRules);
  }

  function handleRelaxAndResolve(ruleId: string) {
    if (!selectedTemplate) return;
    const nextRules = rules.map((item) =>
      item.rule.rule_id === ruleId ? { ...item, rule: { ...item.rule, hard: false } } : item,
    );
    setRules(nextRules);
    void runSolve(selectedTemplate, nextRules);
  }

  function handleDismissQuickstart() {
    setShowQuickstart(false);
    try {
      window.sessionStorage.setItem("cadencesat_hide_quickstart", "1");
    } catch {
      // Ignore storage errors
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-xl"
      >
        Skip to main content
      </a>

      <Header
        templates={templates}
        selectedTemplateId={selectedTemplateId}
        onSelectTemplate={handleSelectTemplate}
        onResetRules={handleResetRules}
        onSolve={() => {
          if (selectedTemplate) void runSolve(selectedTemplate, rules);
        }}
        solving={solving}
        rulesDirty={rulesDirty}
        health={health}
        apiOffline={Boolean(bootstrapError)}
      />

      <main
        id="main-content"
        className="mx-auto w-full max-w-[1440px] flex-1 space-y-5 px-4 py-5 sm:px-6 sm:py-6"
      >
        {errorMsg && (
          <div
            role="alert"
            aria-live="assertive"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/45 bg-rose-500/10 px-4 py-3 text-xs text-rose-100"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
            {selectedTemplate && (
              <button
                type="button"
                onClick={() => void runSolve(selectedTemplate, rules)}
                className="inline-flex min-h-[28px] items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/20 px-2.5 py-1 text-xs font-medium text-rose-100 transition hover:bg-rose-500/30"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Retry Solve
              </button>
            )}
          </div>
        )}

        {selectedTemplate ? (
          <>
            {showQuickstart && (
              <QuickstartStrip
                hasCompiledRule={hasCompiledRule}
                hasSeenConflict={hasSeenConflict}
                hasExported={hasExported}
                conflictPrompt={conflictPrompt}
                busy={translating || solving}
                onTriggerConflictDemo={() => {
                  if (conflictPrompt) void handleTranslateAndAdd(conflictPrompt);
                }}
                onDismiss={handleDismissQuickstart}
              />
            )}

            {solveResult?.status === "INFEASIBLE" && (
              <ConflictExplainer
                conflicts={solveResult.conflicts}
                suggestions={solveResult.suggested_relaxations}
                rules={rules}
                onDisableRuleAndResolve={handleDisableAndResolve}
                onRelaxRuleAndResolve={handleRelaxAndResolve}
              />
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-4 lg:col-start-1 lg:row-start-1">
                <RuleComposer
                  templateId={selectedTemplate.id}
                  samplePrompts={selectedTemplate.sample_prompts}
                  conflictPrompt={conflictPrompt}
                  rules={rules}
                  conflicts={solveResult?.conflicts ?? []}
                  compilerMode={compilerMode}
                  translateWarnings={translateWarnings}
                  translating={translating}
                  solving={solving}
                  rulesDirty={rulesDirty}
                  onTranslateAndAdd={handleTranslateAndAdd}
                  onToggleEnabled={handleToggleEnabled}
                  onToggleHard={handleToggleHard}
                  onDeleteRule={handleDeleteRule}
                  onSolveNow={() => {
                    void runSolve(selectedTemplate, rules);
                  }}
                />
              </div>

              <div className="lg:col-span-8 lg:col-start-5 lg:row-span-2 lg:row-start-1">
                <GanttMatrix
                  template={selectedTemplate}
                  solveResult={solveResult}
                  solving={solving}
                  rulesDirty={rulesDirty}
                  onExported={() => setHasExported(true)}
                />
              </div>

              <div className="lg:col-span-4 lg:col-start-1 lg:row-start-2">
                <RecentSchedules records={recentSchedules} />
              </div>
            </div>
          </>
        ) : (
          <ColdStartSkeleton error={bootstrapError} onRetry={() => void bootstrap()} />
        )}
      </main>

      <Footer />
    </div>
  );
}

export default App;
