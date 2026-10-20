'use client';
import { Check } from 'lucide-react';

interface Step {
  id: number;
  label: string;
  description?: string;
}

interface StepIndicatorProps {
  steps: Step[];
  currentStep: number;
}

export function StepIndicator({ steps, currentStep }: StepIndicatorProps) {
  return (
    <div className="flex items-center w-full mb-8">
      {steps.map((step, index) => (
        <div key={step.id} className="flex items-center flex-1 last:flex-none">
          <div className="flex flex-col items-center relative z-10">
            <div className={`
              w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold
              transition-all duration-500 border-2
              ${
                currentStep > step.id
                  ? 'bg-emerald-500 border-emerald-500 text-white shadow-[0_0_15px_rgba(16,185,129,0.4)]'
                  : currentStep === step.id
                  ? 'bg-blue-600 border-blue-600 text-white shadow-[0_0_20px_rgba(37,99,235,0.5)]'
                  : 'bg-primary-bg border-slate-700 text-slate-500'
              }
            `}>
              {currentStep > step.id ? <Check size={16} /> : step.id}
            </div>
            <div className={`mt-3 text-xs font-medium text-center absolute top-10 w-24 -ml-7 ${
              currentStep >= step.id ? 'text-slate-200' : 'text-slate-600'
            }`}>
              {step.label}
            </div>
          </div>
          {index < steps.length - 1 && (
            <div className="flex-1 h-0.5 mx-2 relative top-[-10px]">
              <div className="absolute inset-0 bg-slate-700 rounded-full"></div>
              <div 
                className="absolute inset-0 bg-emerald-500 rounded-full transition-all duration-500"
                style={{ width: currentStep > step.id ? '100%' : '0%' }}
              ></div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
