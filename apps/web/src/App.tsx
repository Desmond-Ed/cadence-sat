import { useCallback, useEffect, useState } from "react";
import { ConflictExplainer } from "./components/ConflictExplainer";
import { GanttMatrix } from "./components/GanttMatrix";
import { Header } from "./components/Header";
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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedTemplate = templates.find((t) => t.id === selectedTemplateId) ?? null;

  const runSolve = useCallback(
    async (tpl: ScenarioTemplate, nextRules: UIRuleItem[]) => {
      setSolving(true);
      setErrorMsg(null);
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
        setSolveResult(result);
        const history = await fetchSchedules(8);
        setRecentSchedules(history);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Failed to solve schedule");
      } finally {
        setSolving(false);
      }
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      try {
        const [h, tpls, hist] = await Promise.all([
          fetchHealth(),
          fetchTemplates(),
          fetchSchedules(8),
        ]);
        if (cancelled) return;
        setHealth(h);
        setTemplates(tpls);
        setRecentSchedules(hist);
        const first = tpls[0];
        if (first) {
          const initialRules = first.rules.map((rule) => ({ rule, enabled: true }));
          setSelectedTemplateId(first.id);
          setRules(initialRules);
          await runSolve(first, initialRules);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : "Failed to connect to CadenceSAT API");
        }
      }
    }
    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [runSolve]);

  function handleSelectTemplate(templateId: string) {
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl) return;
    const initialRules = tpl.rules.map((rule) => ({ rule, enabled: true }));
    setSelectedTemplateId(tpl.id);
    setRules(initialRules);
    setTranslateWarnings([]);
    setCompilerMode(null);
    void runSolve(tpl, initialRules);
  }

  function handleResetRules() {
    if (!selectedTemplate) return;
    const initialRules = selectedTemplate.rules.map((rule) => ({ rule, enabled: true }));
    setRules(initialRules);
    setTranslateWarnings([]);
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
  }

  function handleToggleHard(ruleId: string) {
    setRules((prev) =>
      prev.map((item) =>
        item.rule.rule_id === ruleId
          ? { ...item, rule: { ...item.rule, hard: !item.rule.hard } }
          : item,
      ),
    );
  }

  function handleDeleteRule(ruleId: string) {
    setRules((prev) => prev.filter((item) => item.rule.rule_id !== ruleId));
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

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Header
        templates={templates}
        selectedTemplateId={selectedTemplateId}
        onSelectTemplate={handleSelectTemplate}
        onResetRules={handleResetRules}
        onSolve={() => {
          if (selectedTemplate) void runSolve(selectedTemplate, rules);
        }}
        solving={solving}
        health={health}
      />

      <main className="mx-auto max-w-[1440px] space-y-6 px-6 py-6">
        {errorMsg && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            {errorMsg}
          </div>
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

        {selectedTemplate ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-4">
              <RuleComposer
                samplePrompts={selectedTemplate.sample_prompts}
                rules={rules}
                conflicts={solveResult?.conflicts ?? []}
                compilerMode={compilerMode}
                translateWarnings={translateWarnings}
                translating={translating}
                onTranslateAndAdd={handleTranslateAndAdd}
                onToggleEnabled={handleToggleEnabled}
                onToggleHard={handleToggleHard}
                onDeleteRule={handleDeleteRule}
              />
              <RecentSchedules records={recentSchedules} />
            </div>

            <div className="lg:col-span-8">
              <GanttMatrix
                template={selectedTemplate}
                solveResult={solveResult}
                solving={solving}
              />
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
            Loading CadenceSAT templates...
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
