'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';

type AdminAction = { method: string; url: string };
type PendingAction = { action: AdminAction; resolve: (confirmed: boolean) => void };

declare global {
  interface Window {
    __indnetAdminConfirm?: (action: AdminAction) => Promise<boolean>;
  }
}

function describeAction({ method, url }: AdminAction) {
  const verb = method.toUpperCase();
  const path = (url || '').split('?')[0].replace(/\/$/, '');
  const parts = path.split('/').filter(Boolean);
  const last = parts[parts.length - 1] || 'platform data';
  const resource = /^[\da-f-]{16,}$/i.test(last) || /^\d+$/.test(last)
    ? parts[parts.length - 2] || 'record'
    : last;
  const labels: Record<string, string> = {
    organizations: 'organization', companies: 'company', users: 'user',
    team: 'team', members: 'team member', invitations: 'invitation',
    feedback: 'feedback item', reports: 'report', plans: 'plan',
    payments: 'payment', features: 'feature setting', ecosystem: 'ecosystem setting',
  };
  const noun = labels[resource.toLowerCase()] || resource.replace(/[-_]/g, ' ');
  if (verb === 'DELETE') return { title: `Delete ${noun}?`, description: `Are you sure you want to delete this ${noun}?` };
  if (verb === 'POST') return { title: `Confirm ${noun} action?`, description: `Are you sure you want to continue with this ${noun} action?` };
  return { title: `Update ${noun}?`, description: `Are you sure you want to save this change?` };
}

export function AdminActionConfirmProvider({ children }: { children: React.ReactNode }) {
  const queue = useRef<PendingAction[]>([]);
  const active = useRef<PendingAction | null>(null);
  const [current, setCurrent] = useState<AdminAction | null>(null);

  const showNext = useCallback(() => {
    if (active.current || queue.current.length === 0) return;
    const next = queue.current.shift()!;
    active.current = next;
    setCurrent(next.action);
  }, []);

  const requestConfirmation = useCallback((action: AdminAction) => new Promise<boolean>((resolve) => {
    queue.current.push({ action, resolve });
    showNext();
  }), [showNext]);

  const finish = useCallback((confirmed: boolean) => {
    const pending = active.current;
    if (!pending) return;
    active.current = null;
    setCurrent(null);
    pending.resolve(confirmed);
    showNext();
  }, [showNext]);

  useEffect(() => {
    window.__indnetAdminConfirm = requestConfirmation;
    return () => {
      if (window.__indnetAdminConfirm === requestConfirmation) delete window.__indnetAdminConfirm;
      active.current?.resolve(false);
      active.current = null;
      queue.current.splice(0).forEach((pending) => pending.resolve(false));
    };
  }, [requestConfirmation]);

  const summary = current ? describeAction(current) : null;

  return (
    <>
      {children}
      <Modal
        isOpen={Boolean(current)}
        onClose={() => finish(false)}
        title={summary?.title || 'Confirm action'}
        size="md"
        className="border border-slate-200 shadow-2xl"
      >
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
            <span className="mt-0.5 rounded-full bg-white p-2 text-amber-600 shadow-sm">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="mt-1 text-sm leading-5 text-slate-600">{summary?.description}</p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => finish(false)}>Cancel</Button>
            <Button variant={current?.method.toLowerCase() === 'delete' ? 'danger' : 'primary'} onClick={() => finish(true)}>
              Confirm
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
