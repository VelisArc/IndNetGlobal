import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'AI Decision Intelligence | IndNetGlobal',
  description: 'Machine learning-powered insights, predictions, and automated recommendations',
};

export default function AIDecisionIntelligenceLayout({ children }: { children: ReactNode }) {
  return children;
}
