'use client';

import React from 'react';
import { Check } from 'lucide-react';

interface Step {
  id: string;
  label: string;
  description?: string;
}

interface StepperProps {
  steps: Step[];
  currentStep: number;
  onChange?: (step: number) => void;
}

export function Stepper({ steps, currentStep, onChange }: StepperProps) {
  return (
    <div className="flex items-start">
      {steps.map((step, index) => {
        const isCompleted = index < currentStep;
        const isCurrent = index === currentStep;
        const isClickable = index <= currentStep && onChange;

        return (
          <React.Fragment key={step.id}>
            <div className="flex flex-col items-center flex-1">
              <button
                type="button"
                disabled={!isClickable}
                onClick={() => isClickable && onChange?.(index)}
                className={`w-8 h-8  flex items-center justify-center text-sm font-semibold transition-all ${
                  isCompleted
                    ? 'bg-success-500 text-white'
                    : isCurrent
                    ? 'bg-primary-600 text-white shadow-sm'
                    : 'bg-surface-active text-text-muted'
                } ${isClickable ? 'cursor-pointer hover:ring-2 hover:ring-primary-300' : 'cursor-default'}`}
              >
                {isCompleted ? <Check className="w-4 h-4" /> : index + 1}
              </button>
              <div className="text-center mt-2">
                <p className={`text-xs font-medium ${isCurrent ? 'text-primary-600' : 'text-text-muted'}`}>
                  {step.label}
                </p>
                {step.description && (
                  <p className="text-xs text-text-light mt-0.5 hidden sm:block">{step.description}</p>
                )}
              </div>
            </div>
            {index < steps.length - 1 && (
              <div className={`flex-1 h-px mt-4 mx-2 ${index < currentStep ? 'bg-success-500' : 'bg-border'}`} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
