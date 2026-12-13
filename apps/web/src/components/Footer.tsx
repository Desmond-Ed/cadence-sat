import { ExternalLink, Github, ShieldCheck } from "lucide-react";
import { API_HEALTH_URL } from "../lib/api";

export function Footer() {
  return (
    <footer className="mt-10 border-t border-slate-800/80 bg-slate-950/80">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-5 text-xs text-slate-400 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
            CadenceSAT
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span>
            Neuro-Symbolic Separation: LLM compiles ConstraintIR JSON → Google OR-Tools CP-SAT
            solves &amp; verifies 0 hard violations
          </span>
        </div>

        <nav aria-label="Project links" className="flex flex-wrap items-center gap-4">
          <a
            href={API_HEALTH_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[28px] items-center gap-1 text-slate-300 transition hover:text-white"
          >
            API Health
            <ExternalLink className="h-3 w-3 text-slate-400" aria-hidden="true" />
          </a>
          <a
            href="https://github.com/Desmond-Ed/cadence-sat"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[28px] items-center gap-1.5 text-slate-300 transition hover:text-white"
          >
            <Github className="h-3.5 w-3.5" aria-hidden="true" />
            Source on GitHub
          </a>
          <span className="text-slate-500">MIT License</span>
        </nav>
      </div>
    </footer>
  );
}
