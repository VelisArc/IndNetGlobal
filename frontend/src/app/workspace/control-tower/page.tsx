'use client';

import React from 'react';
import { ControlTowerDashboard } from '@/components/supply-chain/ControlTowerDashboard';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Supply Chain Control Tower | IndNetGlobal',
  description: 'Real-time supply chain visibility, risk intelligence, and predictive analytics',
};

export default function ControlTowerPage() {
  return (
    <div className="h-screen w-full">
      <ControlTowerDashboard />
    </div>
  );
}