import { CheckCircle2, FileSearch, ScanText, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { HealthStatus } from "@/types/ats";

export type WorkflowStep = 1 | 2 | 3 | 4;

interface StepHeaderProps {
  activeStep: WorkflowStep;
  onStepSelect: (step: WorkflowStep) => void;
  completedSteps: Record<WorkflowStep, boolean>;
  health: HealthStatus | null;
}

const STEPS: Array<{ id: WorkflowStep; label: string; hint: string }> = [
  { id: 1, label: "Upload Resumes", hint: "Server store + Datalab JSON OCR" },
  { id: 2, label: "Job Criteria", hint: "Role, skills & experience" },
  { id: 3, label: "Review Keywords", hint: "Edit AI keywords & % threshold" },
  { id: 4, label: "Shortlist & Export", hint: "AI summaries & ZIP download" },
];

export function StepHeader({
  activeStep,
  onStepSelect,
  completedSteps,
  health,
}: StepHeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <FileSearch className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight">
                Resume ATS Filter
              </h1>
              <p className="text-xs text-muted-foreground">
                Bulk PDF screening with Gemini keyword expansion &amp; candidate summaries
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {health ? (
              <>
                <Badge variant={health.datalab_configured ? "success" : "warning"}>
                  <ScanText className="h-3 w-3" />
                  {health.datalab_configured
                    ? `Datalab OCR (${health.datalab_mode})`
                    : "OCR Unconfigured (Set DATALAB_API_KEY)"}
                </Badge>
                <Badge variant={health.gemini_configured ? "success" : "warning"}>
                  <Sparkles className="h-3 w-3" />
                  {health.gemini_configured
                    ? `Gemini Ready (${health.gemini_model})`
                    : "Local Fallback (Set GEMINI_API_KEY)"}
                </Badge>
              </>
            ) : (
              <Badge variant="outline">Connecting to API...</Badge>
            )}
          </div>
        </div>

        <nav aria-label="Screening workflow" className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {STEPS.map((step) => {
            const isActive = activeStep === step.id;
            const isDone = completedSteps[step.id];

            return (
              <button
                key={step.id}
                type="button"
                onClick={() => onStepSelect(step.id)}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer",
                  isActive
                    ? "border-primary bg-primary/5"
                    : "border-border bg-background hover:bg-muted/50",
                )}
              >
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                    isDone
                      ? "bg-emerald-600 text-white"
                      : isActive
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {isDone ? <CheckCircle2 className="h-3.5 w-3.5" /> : step.id}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium">{step.label}</div>
                  <div className="truncate text-[11px] text-muted-foreground">
                    {step.hint}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
