import { useEffect, useState } from "react";
import { AlertCircle, ExternalLink, RefreshCw, Server } from "lucide-react";
import { API_HEALTH_URL } from "../lib/api";

interface ColdStartSkeletonProps {
  error: string | null;
  onRetry: () => void;
}

export function ColdStartSkeleton({ error, onRetry }: ColdStartSkeletonProps) {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (error) return;
    setElapsedSec(0);
    const interval = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [error]);

  const stage =
    elapsedSec < 3
      ? {
          title: "Connecting to CadenceSAT Solver API...",
          detail: "Fetching Freight Dispatch and Clinic ICU templates.",
          progress: 22,
        }
      : elapsedSec < 9
        ? {
            title: "Waking Render free-tier solver container...",
            detail:
              "OR-Tools CP-SAT scales to zero after inactivity. First wake-up typically takes 20–30 seconds.",
            progress: 52,
          }
        : {
            title: "Still warming up the OR-Tools CP-SAT backend...",
            detail:
              "Container boot and FastAPI initialization are in progress. Once awake, solves complete in ~50 ms.",
            progress: Math.min(92, 52 + (elapsedSec - 8) * 2),
          };

  if (error) {
    return (
      <section
        role="alert"
        aria-live="assertive"
        className="mx-auto max-w-2xl rounded-2xl border border-rose-500/40 bg-slate-900/90 p-6 shadow-xl shadow-slate-950/50"
      >
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400 ring-1 ring-rose-500/30">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Solver API is still waking up or unreachable
              </h2>
              <p className="mt-1 text-sm text-slate-300">{error}</p>
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              CadenceSAT&apos;s FastAPI + OR-Tools CP-SAT backend runs on Render&apos;s free tier,
              which spins down after 15 minutes of idle time and takes ~20–30 seconds on cold start.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex min-h-[36px] items-center gap-2 rounded-lg bg-indigo-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-400"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry Connection
              </button>
              <a
                href={API_HEALTH_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
              >
                Check API Health
                <ExternalLink className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6" role="status" aria-live="polite" aria-busy="true">
      {/* Progressive cold-start status banner */}
      <div className="rounded-2xl border border-indigo-500/30 bg-slate-900/90 p-5 shadow-lg shadow-slate-950/40">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30">
              <Server className="h-4 w-4 animate-pulse" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">{stage.title}</p>
              <p className="text-xs text-slate-300">{stage.detail}</p>
            </div>
          </div>
          <span className="rounded-full border border-slate-700 bg-slate-950 px-3 py-1 font-mono text-xs text-slate-300">
            {elapsedSec}s elapsed
          </span>
        </div>
        <div
          className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-800"
          aria-hidden="true"
        >
          <div
            className="h-full rounded-full bg-indigo-500 transition-all duration-700"
            style={{ width: `${stage.progress}%` }}
          />
        </div>
      </div>

      {/* Structural 12-col workspace skeleton to prevent layout shift */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12" aria-hidden="true">
        <div className="space-y-6 lg:col-span-4">
          <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="h-5 w-48 animate-pulse rounded bg-slate-800" />
            <div className="flex gap-2">
              <div className="h-9 flex-1 animate-pulse rounded-lg bg-slate-800" />
              <div className="h-9 w-24 animate-pulse rounded-lg bg-slate-800" />
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="h-6 w-40 animate-pulse rounded-md bg-slate-800/80" />
              <div className="h-6 w-44 animate-pulse rounded-md bg-slate-800/80" />
            </div>
            <div className="space-y-2.5 pt-2">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-16 animate-pulse rounded-xl border border-slate-800/70 bg-slate-950/60"
                />
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-8">
          <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-2">
                <div className="h-5 w-64 animate-pulse rounded bg-slate-800" />
                <div className="h-3.5 w-96 max-w-full animate-pulse rounded bg-slate-800/70" />
              </div>
              <div className="flex gap-2">
                <div className="h-7 w-20 animate-pulse rounded-full bg-slate-800" />
                <div className="h-7 w-24 animate-pulse rounded-full bg-slate-800" />
              </div>
            </div>
            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/80 p-3">
              <div className="h-8 w-full animate-pulse rounded bg-slate-900" />
              {[0, 1, 2, 3, 4, 5].map((row) => (
                <div key={row} className="grid grid-cols-8 gap-2">
                  <div className="col-span-2 h-11 animate-pulse rounded bg-slate-900" />
                  <div className="col-span-6 h-11 animate-pulse rounded bg-slate-900/60" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
