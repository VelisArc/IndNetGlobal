'use client';

import React from 'react';
import { AlertTriangle, RefreshCw } from '@/components/icons/lucide-fallback';
import { Button } from '@/components/ui/button';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-900 font-sans p-4">
        <div className="text-center max-w-md w-full bg-white rounded-2xl shadow-xl p-8 border border-gray-100">
          <div className="w-16 h-16 bg-red-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-8 h-8 text-red-500" />
          </div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">Something went critically wrong</h2>
          <p className="text-sm text-gray-600 mb-6">
            An unexpected error occurred in the application shell. Please try refreshing the page or restarting the session.
          </p>
          <div className="flex gap-3 justify-center">
            <Button onClick={() => reset()} leftIcon={<RefreshCw className="w-4 h-4" />}>
              Try Again
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.location.href = '/';
                }
              }}
            >
              Back to Safety
            </Button>
          </div>
        </div>
      </body>
    </html>
  );
}
