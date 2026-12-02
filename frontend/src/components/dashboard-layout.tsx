'use client';

import React from 'react';

export function DashboardLayout({
  children,
  className = '',
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return <div className={`min-h-screen bg-slate-50 ${className}`}>{children}</div>;
}

export default DashboardLayout;
