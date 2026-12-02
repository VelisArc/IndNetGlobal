'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle, ThumbsUp, ThumbsDown, Eye, FileText, Clock, ShieldCheck, Users } from '@/components/icons/lucide-fallback';
import { apiGet, apiPost } from '@/lib/api';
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
  const [selected, setSelected] = useState<Approval | null>(null);
  const [approvalComment, setApprovalComment] = useState('');

  // Customizer state
  const [config, setConfig] = useState({
    limit: 100000,
    strict: false
  });

  const loadConfig = () => {
    if (typeof window !== 'undefined') {
      setConfig({
        limit: Number(localStorage.getItem('indnet_approvals_limit') || 100000),
        strict: localStorage.getItem('indnet_approvals_strict') === 'true'
      });
    }
  };

  const fetchApprovals = async () => {
    try { const data = await apiGet<Approval[]>('/private/procurement/approvals'); setApprovals(data); }
    catch { toast.error('Failed to load approvals'); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    fetchApprovals();
    loadConfig();

    const handleUpdate = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail?.reset || ['approvalsLimit', 'approvalsStrict'].includes(customEvent.detail?.key)) {
        loadConfig();
      }
    };
    window.addEventListener('indnet-ecosystem-update', handleUpdate);
    return () => window.removeEventListener('indnet-ecosystem-update', handleUpdate);
  }, []);

  const decide = async (id: string, status: 'approved' | 'rejected', comment?: string) => {
    try { await apiPost(`/private/procurement/approvals/${id}/decision`, { status, comment });
      toast.success(`Approval ${status}`); setSelected(null); setApprovalComment(''); fetchApprovals(); }
    catch { toast.error('Failed to process decision'); }
  };

  return (
    <div className="space-y-6">
      <Toaster position="top-right" />
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-text">Approvals</h2>
          <p className="text-sm text-text-muted mt-1">
            Review and approve procurement requests &mdash;{' '}
            <span className="font-semibold text-primary-600">
              Dual-Approval Cap: ₹{config.limit.toLocaleString()}, Audits: {config.strict ? 'MANDATORY' : 'STANDARD'}
            </span>
          </p>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">{[1, 2, 3].map((i) => (<Card key={i}><Skeleton variant="text" className="w-1/3 mb-3" /><Skeleton variant="text" className="w-1/2" /></Card>))}</div>
      ) : approvals.length === 0 ? (
        <EmptyState icon={<CheckCircle className="w-8 h-8 text-text-light" />} title="No pending approvals"
          description="All caught up! Approval requests will appear here." />
      ) : (
        <div className="space-y-4">
          {approvals.map((a) => {
            const amount = Number(a.metadata?.amount || 0);
            const currency = a.metadata?.currency || 'INR';
            const hasAmount = Number.isFinite(amount) && amount > 0;
            const requiresDualApproval = hasAmount && amount > config.limit;
            const resourceLabel = a.resource_type === 'purchase_order' || a.resource_type === 'po' 
              ? 'Purchase Order' 
              : a.resource_type === 'quote' 
                ? 'Supplier Quote' 
                : a.resource_type;

            return (
              <Card key={a.id} hover className={`relative border transition-all ${requiresDualApproval ? 'border-amber-400 bg-amber-50/10' : 'border-border'}`}>
                <div className="flex items-center justify-between">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <h3 className="font-semibold text-text">{resourceLabel} Approval</h3>
                      {getStatusBadge(a.status)}
                      <Badge variant={a.priority === 'high' ? 'danger' : a.priority === 'medium' ? 'warning' : 'default'}>{a.priority}</Badge>
                      {requiresDualApproval && (
                        <Badge variant="warning" size="sm" className="font-bold"><Users className="h-3.5 w-3.5 mr-0.5 inline" /> Dual approval</Badge>
                      )}
                      {config.strict && (
                        <Badge variant="success" size="sm"><ShieldCheck className="h-3.5 w-3.5 mr-0.5 inline" /> Audit required</Badge>
                      )}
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
                    <Button variant="ghost" size="sm" onClick={() => setSelected({ ...a, amount: hasAmount ? amount : null } as any)}
                      leftIcon={<Eye className="w-3 h-3" />}>Review</Button>
                    {a.status === 'pending' && (
                      <>
                        <Button size="sm" variant="danger" onClick={() => decide(a.id, 'rejected')}
                          leftIcon={<ThumbsDown className="w-3 h-3" />}>Reject</Button>
                        <Button size="sm" onClick={() => decide(a.id, 'approved')}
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
              <div><span className="text-text-muted">Requested by</span><p className="font-medium text-text">{(selected as any).requested_by_name || 'N/A'}</p></div>
              <div><span className="text-text-muted">Date</span><p className="font-medium text-text">{new Date(selected.created_at).toLocaleDateString()}</p></div>
              <div><span className="text-text-muted">Sourcing Value</span><p className="font-medium text-text font-semibold text-primary-700">{(selected as any).amount ? `${(selected as any).metadata?.currency || 'INR'} ${(selected as any).amount.toLocaleString()}` : 'Not available'}</p></div>
              <div><span className="text-text-muted">Compliance Gate Status</span><p className="font-medium text-text">{config.strict ? 'Mandatory Verification Verified' : 'Standard Auto-Approve'}</p></div>
              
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

            {(selected as any).amount && (selected as any).amount > config.limit && selected.status === 'pending' && (
              <div className="p-3 bg-amber-50 border border-amber-300 rounded text-xs text-amber-800 space-y-1">
                <p className="font-bold">Dual-approval validation</p>
                <p>This transaction value exceeds the configured threshold of {(selected as any).metadata?.currency || 'INR'} {config.limit.toLocaleString()}. A secondary department lead approval is required upon sign-off.</p>
              </div>
            )}

            {selected.status === 'pending' && (
              <div className="space-y-3 pt-4 border-t border-border">
                <Textarea label="Approval Note (optional)" value={approvalComment} onChange={(e) => setApprovalComment(e.target.value)}
                  placeholder="Add a note to your decision..." />
                <div className="flex justify-end gap-3">
                  <Button variant="danger" onClick={() => decide(selected.id, 'rejected', approvalComment)}
                    leftIcon={<ThumbsDown className="w-4 h-4" />}>Reject</Button>
                  <Button onClick={() => decide(selected.id, 'approved', approvalComment)}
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
