import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export interface StepItem {
  number: number;
  title: string;
  description: string;
}

interface StepIndicatorProps {
  steps: StepItem[];
  currentStep: number;
  onStepClick?: (step: number) => void;
}

export function StepIndicator({
  steps,
  currentStep,
  onStepClick,
}: StepIndicatorProps) {
  return (
    <nav aria-label="Progress" className="w-full">
      <ol className="grid gap-3 sm:grid-cols-3">
        {steps.map((step) => {
          const isCompleted = step.number < currentStep;
          const isActive = step.number === currentStep;
          const canClick = Boolean(onStepClick && step.number <= currentStep);

          return (
            <li key={step.number}>
              <button
                type="button"
                disabled={!canClick}
                onClick={() => canClick && onStepClick?.(step.number)}
                className={cn(
                  "flex w-full items-start gap-3 rounded-lg border p-3.5 text-left transition-colors",
                  isActive &&
                    "border-navy-700 bg-navy-50/70 dark:border-navy-400 dark:bg-navy-900/50",
                  isCompleted &&
                    "border-emerald-200 bg-emerald-50/50 dark:border-emerald-800/50 dark:bg-emerald-950/30",
                  !isActive && !isCompleted && "bg-card opacity-75",
                  canClick && "cursor-pointer hover:border-navy-500"
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                    isActive && "bg-navy-800 text-white dark:bg-navy-400 dark:text-navy-950",
                    isCompleted && "bg-emerald-600 text-white",
                    !isActive &&
                      !isCompleted &&
                      "border border-border bg-muted text-muted-foreground"
                  )}
                >
                  {isCompleted ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    step.number
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    {step.title}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {step.description}
                  </p>
                </div>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
