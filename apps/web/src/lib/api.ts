import type {
  HealthResponse,
  ScenarioTemplate,
  ScheduleRecord,
  SolveRequest,
  SolveResponse,
  TranslateRequest,
  TranslateResponse,
} from "../types/cadence";

const API_BASE =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";

export const API_HEALTH_URL = `${API_BASE}/api/v1/health`;

interface RequestOptions extends RequestInit {
  timeoutMs?: number;
}

async function requestJson<T>(path: string, options?: RequestOptions): Promise<T> {
  const { timeoutMs = 45_000, ...init } = options ?? {};
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
    });

    if (!response.ok) {
      const rawDetail = await response.text();
      let message = rawDetail || response.statusText;
      try {
        const parsed = JSON.parse(rawDetail) as { detail?: unknown };
        if (typeof parsed.detail === "string") {
          message = parsed.detail;
        }
      } catch {
        // Keep rawDetail when response body is not JSON
      }
      throw new Error(`Solver API returned ${response.status}: ${message}`);
    }
    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new Error(
        "The solver API took too long to respond (Render free tier cold starts can take up to 30–45s). Please retry.",
      );
    }
    if (err instanceof TypeError) {
      throw new Error(
        "Unable to reach the CadenceSAT solver API. The free-tier container may still be waking up — retry in a few seconds.",
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/api/v1/health", { timeoutMs: 45_000 });
}

export function fetchTemplates(): Promise<ScenarioTemplate[]> {
  return requestJson<ScenarioTemplate[]>("/api/v1/templates", { timeoutMs: 45_000 });
}

export function translateRules(payload: TranslateRequest): Promise<TranslateResponse> {
  return requestJson<TranslateResponse>("/api/v1/translate", {
    method: "POST",
    body: JSON.stringify(payload),
    timeoutMs: 30_000,
  });
}

export function solveSchedule(payload: SolveRequest): Promise<SolveResponse> {
  return requestJson<SolveResponse>("/api/v1/solve", {
    method: "POST",
    body: JSON.stringify(payload),
    timeoutMs: 30_000,
  });
}

export function fetchSchedules(limit = 10): Promise<ScheduleRecord[]> {
  return requestJson<ScheduleRecord[]>(`/api/v1/schedules?limit=${limit}`, {
    timeoutMs: 30_000,
  });
}
