'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle, ThumbsUp, ThumbsDown, Eye, FileText, Clock } from 'lucide-react';
import { ApprovalPolicyManager } from '@/components/approval-policy-manager';
import { apiErrorMessage, apiGet, apiPost } from '@/lib/api';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge, getStatusBadge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import type { Approval } from '@/lib/types';

export default function ApprovalsPage() {
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState<Approval | null>(null);
  const [approvalComment, setApprovalComment] = useState('');
  const [busy, setBusy] = useState(false);
  const decisionInFlight = useRef(false);
  const loadSequence = useRef(0);

  const fetchApprovals = useCallback(async () => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    setLoadError('');
    try {
      const data = await apiGet<Approval[]>('/private/procurement/approvals');
      if (!Array.isArray(data)) throw new Error('Invalid approvals response');
      if (sequence === loadSequence.current) setApprovals(data);
    } catch (error) {
      if (sequence === loadSequence.current) setLoadError(apiErrorMessage(error, 'Failed to load approvals'));
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchApprovals();
  }, [fetchApprovals]);

  const decide = async (id: string, status: 'approved' | 'rejected', comment?: string) => {
    if (decisionInFlight.current) return;
    decisionInFlight.current = true;
    setBusy(true);
    try { const result = await apiPost<Approval>(`/private/procurement/approvals/${id}/decision`, { status, comment });
      toast.success(result.status === 'approved' || result.status === 'rejected' ? `Approval ${result.status}` : 'Approval vote recorded');
      setSelected(null); setApprovalComment(''); await fetchApprovals(); }
    catch (error) { toast.error(apiErrorMessage(error, 'Failed to process decision')); }
    finally { decisionInFlight.current = false; setBusy(false); }
  };

  const escalate = async (id: string) => {
    if (decisionInFlight.current || !approvalComment.trim()) return;
    decisionInFlight.current = true;
    setBusy(true);
    try {
      await apiPost(`/private/procurement/approvals/${id}/escalate`, { reason: approvalComment.trim() });
      toast.success('Approval escalated'); setSelected(null); setApprovalComment(''); await fetchApprovals();
    } catch (error) { toast.error(apiErrorMessage(error, 'Failed to escalate approval')); }
    finally { decisionInFlight.current = false; setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-text">Approvals</h2>
          <p className="text-sm text-text-muted mt-1">
            Review and approve procurement requests &mdash;{' '}
            Decisions are recorded for the workspace.
          </p>
        </div>
      </div>

      <ApprovalPolicyManager />

      {loading ? (
        <div className="space-y-4">{[1, 2, 3].map((i) => (<Card key={i}><Skeleton variant="text" className="w-1/3 mb-3" /><Skeleton variant="text" className="w-1/2" /></Card>))}</div>
      ) : loadError ? (
        <Card>
          <div role="alert" className="space-y-3">
            <p className="text-sm text-text">{loadError}</p>
            <Button variant="outline" onClick={() => void fetchApprovals()}>Retry loading approvals</Button>
          </div>
        </Card>
      ) : approvals.length === 0 ? (
        <EmptyState icon={<CheckCircle className="w-8 h-8 text-text-light" />} title="No pending approvals"
          description="All caught up! Approval requests will appear here." />
      ) : (
        <div className="space-y-4">
          {approvals.map((a) => {
            const amount = Number(a.metadata?.amount || 0);
            const currency = a.metadata?.currency || 'INR';
            const hasAmount = Number.isFinite(amount) && amount > 0;
            const requiredApprovers = Number(a.metadata?.required_approvers || 1);
            const votes = Array.isArray(a.metadata?.approval_votes) ? a.metadata.approval_votes.length : 0;
            const resourceLabel = a.resource_type === 'purchase_order' || a.resource_type === 'po' 
              ? 'Purchase Order' 
              : a.resource_type === 'quote' 
                ? 'Supplier Quote' 
                : a.resource_type;

            return (
              <Card key={a.id} hover className="relative border border-border transition-all">
                <div className="flex items-center justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <h3 className="font-semibold text-text">{resourceLabel} Approval</h3>
                      {getStatusBadge(a.status)}
                      <Badge variant={a.priority === 'high' ? 'danger' : a.priority === 'medium' ? 'warning' : 'default'}>{a.priority}</Badge>
                      {requiredApprovers > 1 && <Badge variant="warning">{votes}/{requiredApprovers} approvals</Badge>}
                    </div>
                    
                    {/* Extra context metadata */}
                    <div className="flex flex-wrap items-center gap-3 text-xs text-text-muted mt-1.5">
                      {a.metadata?.po_number && (
                        <span>PO Ref: <strong className="text-primary-700">{a.metadata.po_number}</strong></span>
                      )}
                      {a.metadata?.supplier_name && (
                        <span>Supplier: <strong>{a.metadata.supplier_name}</strong></span>
                      )}
                      {a.metadata?.quote_request_id && (
                        <span>Quote Context: <strong className="text-primary-700">{a.metadata.quote_request_id.slice(0, 8)}</strong></span>
                      )}
                    </div>

                    <div className="flex items-center gap-4 text-xs text-text-muted mt-2 border-t border-dashed border-border/50 pt-2">
                      <span>Value: <strong className="text-primary-700">{hasAmount ? `${currency} ${amount.toLocaleString()}` : 'Not available'}</strong></span>
                      <span><Clock className="w-3.5 h-3.5 inline mr-1 text-text-light" />{new Date(a.created_at).toLocaleDateString()}</span>
                      {a.comment && <span className="line-clamp-1 italic text-text-light">&quot;{a.comment}&quot;</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 ml-4 shrink-0">
                    <Button variant="ghost" size="sm" onClick={() => setSelected(a)}
                      leftIcon={<Eye className="w-3 h-3" />}>Review</Button>
                    {['pending', 'escalated'].includes(a.status) && (
                      <>
                        <Button size="sm" disabled={busy} variant="danger" onClick={() => decide(a.id, 'rejected')}
                          leftIcon={<ThumbsDown className="w-3 h-3" />}>Reject</Button>
                        <Button size="sm" disabled={busy} onClick={() => decide(a.id, 'approved')}
                          leftIcon={<ThumbsUp className="w-3 h-3" />}>Approve</Button>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal isOpen={!!selected} onClose={() => { setSelected(null); setApprovalComment(''); }} title="Approval Review" size="lg">
        {selected && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <FileText className="w-6 h-6 text-primary-600" />
                <div>
                  <p className="text-lg font-semibold text-text">
                    {selected.resource_type === 'purchase_order' || selected.resource_type === 'po' 
                      ? 'Purchase Order' 
                      : selected.resource_type === 'quote' 
                        ? 'Supplier Quote' 
                        : selected.resource_type} Approval
                  </p>
                  <p className="text-sm text-text-muted">ID: {selected.id.slice(0, 8)}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {getStatusBadge(selected.status)}
                <Badge variant={selected.priority === 'high' ? 'danger' : selected.priority === 'medium' ? 'warning' : 'default'}>{selected.priority}</Badge>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 p-4 bg-surface-muted rounded-lg text-sm">
              <div><span className="text-text-muted">Requested by</span><p className="font-medium text-text">{selected.requested_by_name || selected.requested_by_user_id || 'Not recorded'}</p></div>
              <div><span className="text-text-muted">Date</span><p className="font-medium text-text">{new Date(selected.created_at).toLocaleDateString()}</p></div>
              <div><span className="text-text-muted">Sourcing Value</span><p className="font-medium text-text font-semibold text-primary-700">{Number.isFinite(Number(selected.metadata?.amount)) && selected.metadata?.amount != null ? `${selected.metadata?.currency || 'INR'} ${Number(selected.metadata.amount).toLocaleString()}` : 'Not available'}</p></div>
              <div><span className="text-text-muted">Decision status</span><p className="font-medium text-text">{selected.status}</p></div>
              {Number(selected.metadata?.required_approvers || 1) > 1 && (
                <div><span className="text-text-muted">Approvals received</span><p className="font-medium text-text">
                  {Array.isArray(selected.metadata?.approval_votes) ? selected.metadata.approval_votes.length : 0}/{selected.metadata?.required_approvers}
                </p></div>
              )}
              
              {selected.metadata?.po_number && (
                <div><span className="text-text-muted">PO Number</span><p className="font-medium text-text font-semibold text-primary-700">{selected.metadata.po_number}</p></div>
              )}
              {selected.metadata?.supplier_name && (
                <div><span className="text-text-muted">Supplier Name</span><p className="font-medium text-text">{selected.metadata.supplier_name}</p></div>
              )}
              {selected.metadata?.quote_request_id && (
                <div className="col-span-2"><span className="text-text-muted">Quote Context Reference</span><p className="font-medium text-text font-mono text-xs">{selected.metadata.quote_request_id}</p></div>
              )}

              {selected.comment && <div className="col-span-2"><span className="text-text-muted">Comment</span><p className="font-medium text-text">{selected.comment}</p></div>}
            </div>

            {['pending', 'escalated'].includes(selected.status) && (
              <div className="space-y-3 pt-4 border-t border-border">
                <Textarea label="Decision note or escalation reason" value={approvalComment} onChange={(e) => setApprovalComment(e.target.value)}
                  placeholder="Add a note to your decision..." />
                <div className="flex justify-end gap-3">
                  {selected.status === 'pending' && <Button variant="outline" disabled={busy || !approvalComment.trim()}
                    onClick={() => void escalate(selected.id)}>Escalate</Button>}
                  <Button disabled={busy} variant="danger" onClick={() => decide(selected.id, 'rejected', approvalComment)}
                    leftIcon={<ThumbsDown className="w-4 h-4" />}>Reject</Button>
                  <Button disabled={busy} onClick={() => decide(selected.id, 'approved', approvalComment)}
                    leftIcon={<ThumbsUp className="w-4 h-4" />}>Approve</Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
