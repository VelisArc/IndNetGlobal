'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle } from '@/components/icons/lucide-fallback';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';

type AdminAction = { method: string; url: string; data?: unknown };
type PendingAction = { action: AdminAction; resolve: (confirmed: boolean) => void };

declare global {
  interface Window {
    __indnetAdminConfirm?: (action: AdminAction) => Promise<boolean>;
  }
}

function describeAction({ method, url, data }: AdminAction) {
  const verb = method.toUpperCase();
  const path = (url || '').split('?')[0].replace(/\/$/, '');
  const parts = path.split('/').filter(Boolean);
  const last = parts[parts.length - 1] || 'platform data';
  const resource = /^[\da-f-]{16,}$/i.test(last) || /^\d+$/.test(last)
    ? parts[parts.length - 2] || 'record'
    : last;
  let changes: Record<string, unknown> = {};
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    changes = data as Record<string, unknown>;
  } else if (typeof data === 'string') {
    try {
      const parsed = JSON.parse(data);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) changes = parsed;
    } catch {
      // Keep the generic description for non-JSON request bodies.
    }
  }
  const key = resource.toLowerCase();
  const labels: Record<string, string> = {
    organizations: 'organization', companies: 'company', users: 'user',
    team: 'team', members: 'team member', invitations: 'invitation',
    products: 'product listing', feedback: 'feedback item', reports: 'report', plans: 'plan',
    payments: 'payment', features: 'feature setting', ecosystem: 'ecosystem setting',
  };
  const noun = labels[key] || resource.replace(/[-_]/g, ' ');
  if (/\/api-keys(?:\/|$)/i.test(path)) {
    if (verb === 'DELETE') return { title: 'Revoke API key?', description: 'This key will be permanently invalidated. Any integration using it will stop working.' };
    if (verb === 'POST' && /\/rotate$/i.test(path)) return { title: 'Rotate API key?', description: 'The current secret will stop working immediately. The new secret will be shown once.' };
    if (verb === 'POST' && /\/enable$/i.test(path)) return changes.enabled === false
      ? { title: 'Disable API key?', description: 'Requests using this key will stop working until an authorized manager enables it again.' }
      : { title: 'Enable API key?', description: 'This will allow integrations using this key to make requests again.' };
    if (verb === 'PATCH') return { title: 'Save API key settings?', description: 'This will apply the name, expiry, and permission changes shown for this key.' };
    if (verb === 'POST') return { title: 'Create API key?', description: 'A new secret will be generated and displayed once. It will receive only the selected permissions.' };
  }
  if (verb === 'DELETE' && /\/users\/[^/]+\/sessions\//i.test(path)) {
    return { title: 'Revoke user session?', description: 'This will sign the user out of this device and invalidate its active session.' };
  }
  if (key === 'organizations' || key === 'companies') {
    if (changes.verification_status === 'verified') return { title: 'Verify organization?', description: 'This will mark the organization as verified.' };
    if (changes.verification_status === 'unverified') return { title: 'Remove organization verification?', description: 'This will remove the verified status from the organization.' };
    if (changes.verification_status === 'rejected') return { title: 'Reject organization verification?', description: 'This will mark the organization verification as rejected.' };
    if (changes.verification_status === 'pending') return { title: 'Set verification to pending?', description: 'This will mark the organization verification as pending.' };
    if (changes.status === 'blocked') return { title: 'Block organization?', description: 'This will block the organization.' };
    if (changes.is_active === false || changes.status === 'suspended') return { title: 'Suspend organization?', description: 'This will suspend the organization and restrict its access.' };
    if (changes.is_active === true || changes.status === 'active') return { title: 'Activate organization?', description: 'This will activate the organization.' };
    if (changes.status === 'verified') return { title: 'Verify organization?', description: 'This will mark the organization as verified.' };
    if (Object.keys(changes).length) return { title: 'Save organization changes?', description: 'This will update the organization details you changed.' };
  }
  if (key === 'users' || key === 'members') {
    if (changes.status === 'blocked') return { title: 'Block user?', description: 'This will block the user account.' };
    if (changes.status === 'suspended' || changes.is_active === false) return { title: 'Suspend user?', description: 'This will suspend the user account.' };
    if (changes.status === 'active' || changes.is_active === true) return { title: 'Activate user?', description: 'This will activate the user account.' };
    if (Object.keys(changes).length) return { title: 'Save user changes?', description: 'This will update the user details you changed.' };
  }
  if (key === 'products' || key === 'catalog') {
    if (changes.status === 'active') return { title: 'Approve product listing?', description: 'This will publish the product listing in the marketplace.' };
    if (changes.status === 'rejected') return { title: 'Reject product listing?', description: 'This will hide the listing and mark it as rejected.' };
    if (changes.is_active === false) return { title: 'Deactivate product listing?', description: 'This will remove the listing from public product discovery.' };
    if (changes.is_active === true) return { title: 'Activate product listing?', description: 'This will make the listing available according to its visibility setting.' };
    if (Object.keys(changes).length) return { title: 'Update product listing?', description: 'This will apply the product moderation changes shown.' };
  }
  if (verb === 'DELETE') return { title: `Delete ${noun}?`, description: `Are you sure you want to delete this ${noun}?` };
  if (verb === 'POST' && /invite/i.test(path)) return { title: 'Send invitation?', description: 'This will send an invitation to the selected person.' };
  if (verb === 'POST' && /verify/i.test(path)) return { title: `Verify ${noun}?`, description: `This will verify the selected ${noun}.` };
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
