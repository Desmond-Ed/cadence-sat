export interface Resource {
  id: string;
  name: string;
  skills: string[];
  available_slots: number[];
}

export interface Task {
  id: string;
  name: string;
  slot: number;
  required_skills: string[];
  required_resources: number;
}

export interface AvailabilityRule {
  rule_id: string;
  kind: "AVAILABILITY";
  resource_id: string;
  allowed_slots: number[];
  hard: boolean;
  weight: number;
  source_text: string;
}

export interface MaxTasksRule {
  rule_id: string;
  kind: "MAX_TASKS";
  resource_id: string;
  max_tasks: number;
  hard: boolean;
  weight: number;
  source_text: string;
}

export interface AssignPairRule {
  rule_id: string;
  kind: "REQUIRE_ASSIGNMENT" | "FORBID_ASSIGNMENT";
  resource_id: string;
  task_id: string;
  hard: boolean;
  weight: number;
  source_text: string;
}

export interface NoBackToBackRule {
  rule_id: string;
  kind: "NO_BACK_TO_BACK";
  resource_id: string;
  min_gap_slots: number;
  hard: boolean;
  weight: number;
  source_text: string;
}

export type ConstraintRule =
  | AvailabilityRule
  | MaxTasksRule
  | AssignPairRule
  | NoBackToBackRule;

export interface UIRuleItem {
  rule: ConstraintRule;
  enabled: boolean;
}

export interface ScenarioTemplate {
  id: string;
  title: string;
  description: string;
  domain: "freight" | "clinic";
  slot_labels: string[];
  resources: Resource[];
  tasks: Task[];
  rules: ConstraintRule[];
  sample_prompts: string[];
}

export interface TranslateRequest {
  natural_language: string;
  resources: Resource[];
  tasks: Task[];
}

export interface TranslateResponse {
  rules: ConstraintRule[];
  warnings: string[];
  compiler_mode: "llm" | "deterministic_fallback";
  retries_used: number;
}

export interface SolveRequest {
  scenario_name: string;
  domain: "freight" | "clinic" | "custom";
  resources: Resource[];
  tasks: Task[];
  rules: ConstraintRule[];
  time_limit_seconds: number;
}

export interface Assignment {
  task_id: string;
  resource_id: string;
  slot: number;
}

export interface ConflictItem {
  rule_id: string;
  source_text: string;
  explanation: string;
}

export type SolveStatus = "OPTIMAL" | "FEASIBLE" | "INFEASIBLE" | "MODEL_INVALID" | "UNKNOWN";

export interface SolveResponse {
  status: SolveStatus;
  solve_time_ms: number;
  verified_zero_violations: boolean;
  assignments: Assignment[];
  soft_penalty_score: number;
  conflicts: ConflictItem[];
  suggested_relaxations: string[];
}

export interface ScheduleRecord {
  id: string;
  scenario_name: string;
  domain: "freight" | "clinic" | "custom";
  status: SolveStatus;
  solve_time_ms: number;
  verified_zero_violations: boolean;
  assignment_count: number;
  conflict_count: number;
  created_at: string;
}

export interface HealthResponse {
  status: string;
  solver: string;
  version: string;
}
