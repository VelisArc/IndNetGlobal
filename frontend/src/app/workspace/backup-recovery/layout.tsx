import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Backup & Recovery | IndNetGlobal',
  description: 'Data backup management, recovery operations, and disaster recovery planning',
};

export default function BackupRecoveryLayout({ children }: { children: ReactNode }) {
  return children;
}
