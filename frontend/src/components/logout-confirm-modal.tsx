'use client';

import React from 'react';
import { LogOut } from 'lucide-react';
import { Button } from './ui/button';

interface LogoutConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function LogoutConfirmModal({
  isOpen,
  onClose,
  onConfirm,
}: LogoutConfirmModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity animate-fade-in"
        onClick={onClose}
      />

      {/* Modal Content */}
      <div role="dialog" aria-modal="true" aria-labelledby="logout-modal-title" className="relative w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl border border-border animate-fade-in z-10">
        <div className="flex flex-col items-center text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-danger-50 text-danger-600 ring-8 ring-danger-50/50">
            <LogOut className="h-5 w-5" />
          </div>
          
          <h3 id="logout-modal-title" className="text-lg font-bold text-text">Sign Out Confirmation</h3>
          <p className="mt-2 text-sm text-text-muted">
            Are you sure you want to sign out of your IndNetGlobal account? Unsaved changes may be lost.
          </p>
        </div>

        <div className="mt-6 flex gap-3">
          <Button 
            variant="outline" 
            className="flex-1" 
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button 
            variant="danger" 
            className="flex-1" 
            onClick={onConfirm}
          >
            Sign Out
          </Button>
        </div>
      </div>
    </div>
  );
}
