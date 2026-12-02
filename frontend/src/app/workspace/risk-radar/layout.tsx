import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Risk Radar | IndNetGlobal',
  description: 'Unified risk intelligence, early warning system & threat analysis',
};

export default function RiskRadarLayout({ children }: { children: ReactNode }) {
  return children;
}
