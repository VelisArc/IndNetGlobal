import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Supply Chain Control Tower | IndNetGlobal',
  description: 'Real-time supply chain visibility, risk intelligence, and predictive analytics',
};

export default function ControlTowerLayout({ children }: { children: ReactNode }) {
  return children;
}
