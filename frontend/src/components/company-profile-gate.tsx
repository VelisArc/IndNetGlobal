'use client';

import React from 'react';
import { apiGet } from '@/lib/api';
import { CompanyProfileRequiredModal } from './company-profile-required-modal';

interface CompanyProfileGateProps {
  organizationId?: string | null;
  children: React.ReactNode;
  className?: string;
  onBeforeOpen?: () => void;
}

export function CompanyProfileGate({
  organizationId,
  children,
  className,
  onBeforeOpen,
}: CompanyProfileGateProps) {
  const [open, setOpen] = React.useState(false);
  const [checking, setChecking] = React.useState(false);

  const handleViewProfile = async () => {
    setChecking(true);
    try {
      if (!organizationId) {
        setOpen(true);
        return;
      }

      const organization = await apiGet<any>(`/public/organizations/${organizationId}`);
      if (organization && organization.type !== 'personal') {
        onBeforeOpen?.();
        window.open(`/supplier/${organizationId}`, '_blank', 'noopener,noreferrer');
        return;
      }

      setOpen(true);
    } catch {
      setOpen(true);
    } finally {
      setChecking(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleViewProfile}
        disabled={checking}
        className={className}
      >
        {children}
      </button>

      <CompanyProfileRequiredModal isOpen={open} onClose={() => setOpen(false)} />
    </>
  );
}
