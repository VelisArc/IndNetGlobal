'use client';

import React, { useEffect, useState } from 'react';
import { RiskRadarDashboard } from '@/components/risk/RiskRadarDashboard';
import { useAuthStore } from '@/stores/auth-store';
import { APIProvider } from '@/hooks/use-api';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Risk Radar | IndNetGlobal',
  description: 'Unified risk intelligence, early warning system & threat analysis',
};

export default function RiskRadarPage() {
  const { user } = useAuthStore();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Mark as ready when auth is loaded
    if (user || true) setReady(true);
  }, [user]);

  if (!ready) {
    return (
      <div className="h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-900" />
      </div>
    );
  }

  return (
    <APIProvider>
      <div className="h-screen w-full">
        <RiskRadarDashboard />
      </div>
    </APIProvider>
  );
}