'use client';

import React from 'react';
import { AlertTriangle, Info, Trash2 } from '@/components/icons/lucide-fallback';
import { Modal } from './modal';
import { Button } from './button';

interface ConfirmationDialogProps {
  isOpen?: boolean;
  open?: boolean;
  onClose?: () => void;
  onCancel?: () => void;
  onConfirm: () => void;
  title: string;
  message?: string;
  content?: string;
  confirmLabel?: string;
  okText?: string;
  okDanger?: boolean;
  variant?: 'danger' | 'warning' | 'info';
  isLoading?: boolean;
}

const config = {
  danger: { icon: Trash2, iconColor: 'text-danger-600', bgColor: 'bg-danger-50', btnVariant: 'danger' as const },
  warning: { icon: AlertTriangle, iconColor: 'text-warning-600', bgColor: 'bg-warning-50', btnVariant: 'primary' as const },
  info: { icon: Info, iconColor: 'text-primary-600', bgColor: 'bg-primary-50', btnVariant: 'primary' as const },
};

export function ConfirmationDialog({
  isOpen,
  open,
  onClose,
  onCancel,
  onConfirm,
  title,
  message,
  content,
  confirmLabel,
  okText,
  okDanger,
  variant,
  isLoading = false,
}: ConfirmationDialogProps) {
  const effectiveVariant = variant ?? (okDanger ? 'danger' : 'info');
  const c = config[effectiveVariant];
  const Icon = c.icon;
  const effectiveOpen = isOpen ?? open ?? false;
  const handleClose = onClose ?? onCancel ?? (() => {});
  const effectiveMsg = message ?? content ?? '';
  const effectiveLabel = confirmLabel ?? okText ?? 'Confirm';

  return (
    <Modal isOpen={effectiveOpen} onClose={handleClose} size="sm">
      <div className="text-center">
        <div className={`w-12 h-12 ${c.bgColor} rounded-none flex items-center justify-center mx-auto mb-4`}>
          <Icon className={`w-6 h-6 ${c.iconColor}`} />
        </div>
        <h3 className="text-lg font-semibold text-text mb-2">{title}</h3>
        <p className="text-sm text-text-muted mb-6">{effectiveMsg}</p>
        <div className="flex gap-3 justify-center">
          <Button variant="outline" onClick={handleClose} disabled={isLoading}>
            Cancel
          </Button>
          <Button variant={c.btnVariant} onClick={onConfirm} isLoading={isLoading}>
            {effectiveLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
