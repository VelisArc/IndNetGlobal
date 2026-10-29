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

      // Personal accounts have no company profile: send them to the person
      // card instead of the "create a company profile" gate.
      try {
        const identity = await apiGet<any>(
          `/public/orgs/${encodeURIComponent(organizationId)}/identity`,
          undefined,
          { silentStatuses: [404] },
        );
        if (identity?.kind === 'personal') {
          onBeforeOpen?.();
          window.open(`/person/${encodeURIComponent(organizationId)}`, '_blank', 'noopener,noreferrer');
          return;
        }
      } catch {
        // Fall through to the company profile setup check.
      }

      const setup = await apiGet<any>('/me/profile/setup-status');
      if (setup?.exists) {
        onBeforeOpen?.();
        window.open(`/company-profile?id=${encodeURIComponent(organizationId)}`, '_blank', 'noopener,noreferrer');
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

      <CompanyProfileRequiredModal
        isOpen={open}
        onClose={() => setOpen(false)}
        missingRequired={['Business Identity profile']}
      />
    </>
  );
}
