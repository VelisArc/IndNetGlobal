'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Building2 } from 'lucide-react';
import { Button } from './ui/button';
import { Modal } from './ui/modal';

interface CompanyProfileRequiredModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  missingRequired?: string[];
}

export function CompanyProfileRequiredModal({
  isOpen,
  onClose,
  title = 'Company Profile Required',
  missingRequired = ['Business Identity profile'],
}: CompanyProfileRequiredModalProps) {
  const router = useRouter();

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title}>
      <div className="text-center py-4 space-y-4">
        <div className="mx-auto w-16 h-16 rounded-full bg-amber-50 border-2 border-amber-200 flex items-center justify-center">
          <Building2 className="w-9 h-9 text-amber-500" />
        </div>
        <div className="space-y-2">
          <h3 className="text-lg font-extrabold text-text font-display tracking-tight">
            Create Your Business Identity
          </h3>
          <p className="text-sm text-text-muted leading-relaxed max-w-sm mx-auto">
            Register your business to unlock company actions. After registration, you can list a product or service with a guided form.
          </p>
          <p className="text-xs text-text-light">
            {missingRequired.length
              ? `Complete ${missingRequired.join(' and ')} in Business Identity to unlock this action.`
              : 'Your company profile is saved. Add the suggested details shown in Business Identity when ready.'}
          </p>
        </div>
        <div className="flex flex-col gap-2 pt-2">
          <Button
            className="w-full"
            size="lg"
            onClick={() => {
              onClose();
              router.push('/workspace/account?tab=business&next=listing');
            }}
            leftIcon={<ArrowRight className="w-4 h-4" />}
          >
            Register business
          </Button>
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-text-muted hover:text-text transition-colors py-1"
          >
            Cancel
          </button>
        </div>
      </div>
    </Modal>
  );
}
