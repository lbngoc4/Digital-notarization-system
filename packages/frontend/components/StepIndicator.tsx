'use client';
import { Check } from 'lucide-react';

interface Step {
  id: number;
  label: string;
}

interface StepIndicatorProps {
  steps: Step[];
  currentStep: number;
}

export function StepIndicator({ steps, currentStep }: StepIndicatorProps) {
  return (
    <ol className="flex items-start w-full" aria-label="Steps">
      {steps.map((step, index) => {
        const done = currentStep > step.id;
        const active = currentStep === step.id;
        return (
          <li key={step.id} className="flex-1 flex flex-col items-center relative">
            {index > 0 && (
              <div
                className={'absolute top-4 right-1/2 w-full h-0.5 -z-0 ' + (currentStep >= step.id ? 'bg-status-success' : 'bg-border-default')}
                aria-hidden
              />
            )}
            <div
              aria-current={active ? 'step' : undefined}
              className={
                'relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold border-2 ' +
                (done
                  ? 'bg-status-success border-status-success'
                  : active
                    ? 'bg-accent-primary border-accent-primary'
                    : 'bg-primary-card border-border-default text-text-secondary')
              }
              style={active || done ? { color: 'var(--on-accent)' } : undefined}
            >
              {done ? <Check size={16} /> : step.id}
            </div>
            <span className={'mt-2 text-xs sm:text-sm text-center ' + (active || done ? 'font-medium text-text-primary' : 'text-text-secondary')}>
              {step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
