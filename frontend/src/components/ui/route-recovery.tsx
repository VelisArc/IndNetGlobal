'use client';

import Link from 'next/link';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export function RouteRecovery({ reset, home, label }: { reset: () => void; home: string; label: string }) {
  return (
    <section role="alert" className="mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-16 text-center">
      <AlertTriangle aria-hidden="true" className="h-8 w-8 text-amber-600" />
      <h2 className="text-lg font-semibold text-slate-900">This page could not be loaded</h2>
      <p className="text-sm text-slate-600">Try loading the page again or return to the overview.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" onClick={reset} className="inline-flex items-center gap-2 bg-slate-900 px-4 py-2 text-sm font-semibold text-white">
          <RefreshCw aria-hidden="true" className="h-4 w-4" /> Try again
        </button>
        <Link href={home} className="border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800">{label}</Link>
      </div>
    </section>
  );
}
