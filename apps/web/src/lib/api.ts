import type {
  HealthResponse,
  ScenarioTemplate,
  ScheduleRecord,
  SolveRequest,
  SolveResponse,
  TranslateRequest,
  TranslateResponse,
} from "../types/cadence";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`API error (${response.status}): ${detail || response.statusText}`);
  }
  return (await response.json()) as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/api/v1/health");
}

export function fetchTemplates(): Promise<ScenarioTemplate[]> {
  return requestJson<ScenarioTemplate[]>("/api/v1/templates");
}

export function translateRules(payload: TranslateRequest): Promise<TranslateResponse> {
  return requestJson<TranslateResponse>("/api/v1/translate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function solveSchedule(payload: SolveRequest): Promise<SolveResponse> {
  return requestJson<SolveResponse>("/api/v1/solve", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchSchedules(limit = 10): Promise<ScheduleRecord[]> {
  return requestJson<ScheduleRecord[]>(`/api/v1/schedules?limit=${limit}`);
}
