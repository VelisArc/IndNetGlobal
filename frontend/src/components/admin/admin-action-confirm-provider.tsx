'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, ShieldCheck } from 'lucide-react';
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
  if (verb === 'DELETE') return { title: `Delete ${noun}`, description: `This will permanently remove the selected ${noun} if the server allows deletion.` };
  if (verb === 'POST') return { title: `Create or process ${noun}`, description: `This will send a request to create or process ${noun} in the platform.` };
  return { title: `Update ${noun}`, description: `This will save a change to ${noun} in the platform.` };
}

export function AdminActionConfirmProvider({ children }: { children: React.ReactNode }) {
  const queue = useRef<PendingAction[]>([]);
  const active = useRef<PendingAction | null>(null);
  const [current, setCurrent] = useState<AdminAction | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [acknowledged, setAcknowledged] = useState(false);

  const showNext = useCallback(() => {
    if (active.current || queue.current.length === 0) return;
    const next = queue.current.shift()!;
    active.current = next;
    setCurrent(next.action);
    setStep(1);
    setAcknowledged(false);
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
        title={step === 1 ? 'Review admin action' : 'Confirm this change'}
        size="md"
        className="border border-slate-200 shadow-2xl"
      >
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
            <span className="mt-0.5 rounded-full bg-white p-2 text-amber-600 shadow-sm">
              {step === 1 ? <AlertTriangle className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
            </span>
            <div className="min-w-0">
              <h4 className="font-semibold text-slate-900">{summary?.title}</h4>
              <p className="mt-1 text-sm leading-5 text-slate-600">{summary?.description}</p>
              <p className="mt-2 break-all text-xs text-slate-500">Request: {current?.method.toUpperCase()} {current?.url}</p>
            </div>
          </div>

          {step === 1 ? (
            <>
              <p className="text-sm text-slate-600">Admin actions affect shared platform data. Review the request before continuing.</p>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => finish(false)}>Cancel</Button>
                <Button rightIcon={<ArrowRight className="h-4 w-4" />} onClick={() => setStep(2)}>Review and continue</Button>
              </div>
            </>
          ) : (
            <>
              <label className="flex cursor-pointer items-start gap-3 rounded-md border border-slate-200 p-3 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(event) => setAcknowledged(event.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-slate-900"
                />
                <span>I reviewed this action and want to submit it.</span>
              </label>
              <div className="flex justify-between gap-2">
                <Button variant="ghost" onClick={() => { setStep(1); setAcknowledged(false); }}>Back</Button>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => finish(false)}>Cancel</Button>
                  <Button variant={current?.method.toLowerCase() === 'delete' ? 'danger' : 'primary'} disabled={!acknowledged} onClick={() => finish(true)}>
                    Confirm and submit
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </Modal>
    </>
  );
}
