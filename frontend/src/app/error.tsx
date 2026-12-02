'use client';

import React from 'react';
import { AlertTriangle, RefreshCw } from '@/components/icons/lucide-fallback';
import { Button } from '@/components/ui/button';

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-surface">
      <div className="text-center max-w-md">
        <div className="w-16 h-16 bg-danger-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
          <AlertTriangle className="w-8 h-8 text-danger-500" />
        </div>
        <h2 className="text-xl font-bold text-text mb-2">Something went wrong</h2>
        <p className="text-sm text-text-muted mb-6">
          An unexpected error occurred. Please try again.
        </p>
        <Button onClick={reset} leftIcon={<RefreshCw className="w-4 h-4" />}>
          Try Again
        </Button>
      </div>
    </div>
  );
}
