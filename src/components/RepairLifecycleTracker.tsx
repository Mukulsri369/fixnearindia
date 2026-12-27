import { motion } from "framer-motion";
import { Check } from "lucide-react";

export interface LifecycleStep {
  key: string;
  label: string;
}

export const TECHNICIAN_LIFECYCLE_STEPS: readonly LifecycleStep[] = [
  { key: "accepted", label: "Assigned" },
  { key: "in_progress", label: "In Progress" },
  { key: "completed", label: "Completed" },
];

export const CUSTOMER_LIFECYCLE_STEPS: readonly LifecycleStep[] = [
  { key: "open", label: "Open" },
  { key: "assigned", label: "Assigned" },
  { key: "in_progress", label: "In Progress" },
  { key: "completed", label: "Completed" },
];

export function RepairLifecycleTracker({
  steps,
  currentStep,
}: {
  steps: readonly LifecycleStep[];
  currentStep: number;
}) {
  if (currentStep < 0) return null;
  const maxIndex = Math.max(1, steps.length - 1);
  const progress = Math.min(1, Math.max(0, currentStep / maxIndex));

  return (
    <div
      className="relative rounded-xl border border-border/60 bg-background/45 px-3 py-3 backdrop-blur-sm sm:px-4"
      role="group"
      aria-label="Repair progress"
    >
      <div className="relative flex items-start justify-between gap-2">
        {/* Background track */}
        <div
          className="absolute left-3 right-3 top-3 h-0.5 rounded-full bg-border/80"
          aria-hidden="true"
        >
          <motion.div
            className="h-full origin-left rounded-full bg-primary"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: progress }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
          />
        </div>

        {steps.map((step, idx) => {
          const isReached = idx <= currentStep;
          const isCompletedStep = idx < currentStep;
          const isCurrent = idx === currentStep;
          return (
            <div key={step.key} className="relative z-10 flex flex-1 flex-col items-center text-center">
              <motion.div
                initial={false}
                animate={{
                  scale: isCurrent ? 1.08 : 1,
                }}
                transition={{ type: "spring", stiffness: 360, damping: 26 }}
                className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                  isReached
                    ? "bg-primary text-primary-foreground shadow-sm shadow-primary/30"
                    : "border border-border bg-background text-muted-foreground"
                }`}
              >
                {isCompletedStep ? <Check className="h-3.5 w-3.5" /> : idx + 1}
              </motion.div>
              <span
                className={`mt-1.5 text-[11px] font-medium leading-tight sm:text-xs ${
                  isReached ? "text-foreground" : "text-muted-foreground"
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
