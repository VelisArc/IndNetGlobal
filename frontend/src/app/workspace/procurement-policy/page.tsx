'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { procurementPolicyApi } from '@/lib/procurement-policy';
import { apiErrorMessage } from '@/lib/api';
import { RefreshCw, Trash2, Shield, Loader2, Plus, CheckCircle2, XCircle } from '@/components/icons/lucide-fallback';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Modal, ModalHeader, ModalTitle, ModalContent, ModalFooter } from '@/components/ui/modal';

export default function ProcurementPolicyPage() {
  const [policies, setPolicies] = useState<any[]>([]);
  const [matrices, setMatrices] = useState<any[]>([]);
  const [delegations, setDelegations] = useState<any[]>([]);
  const [evaluations, setEvaluations] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'policies' | 'matrices' | 'delegations' | 'evaluate' | 'evaluations'>('policies');

  const [policyOpen, setPolicyOpen] = useState(false);
  const [matrixOpen, setMatrixOpen] = useState(false);
  const [delegationOpen, setDelegationOpen] = useState(false);
  const [evalOpen, setEvalOpen] = useState(false);

  const [policyForm, setPolicyForm] = useState<any>({ name: '', policy_type: 'spend_threshold', scope: 'global', threshold_amount: '', currency: 'USD', action: 'require_approval', severity: 'warning', status: 'draft' });
  const [matrixForm, setMatrixForm] = useState<any>({ name: '', currency: 'USD', min_amount: '', max_amount: '', approver_role: '', sequence_order: 1, approval_type: 'sequential', escalation_hours: 48, status: 'draft' });
  const [delegationForm, setDelegationForm] = useState<any>({ delegator_id: '', delegate_id: '', max_amount: '', currency: 'USD', scope: 'global', start_date: '', end_date: '', status: 'draft' });
  const [evalForm, setEvalForm] = useState<any>({ entity_type: 'purchase_order', entity_id: '', amount: '', currency: 'USD', category: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, m, d, e, s] = await Promise.all([
        procurementPolicyApi.listPolicies(),
        procurementPolicyApi.listMatrices(),
        procurementPolicyApi.listDelegations(),
        procurementPolicyApi.listEvaluations(),
        procurementPolicyApi.summary(),
      ]);
      setPolicies(p ?? []);
      setMatrices(m ?? []);
      setDelegations(d ?? []);
      setEvaluations(e ?? []);
      setSummary(s);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load procurement policy data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreatePolicy = async () => {
    try {
      await procurementPolicyApi.createPolicy(policyForm);
      setPolicyOpen(false);
      setPolicyForm({ name: '', policy_type: 'spend_threshold', scope: 'global', threshold_amount: '', currency: 'USD', action: 'require_approval', severity: 'warning', status: 'draft' });
      await load();
      toast.success('Policy created');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to create policy'));
    }
  };

  const handleCreateMatrix = async () => {
    try {
      await procurementPolicyApi.createMatrix(matrixForm);
      setMatrixOpen(false);
      setMatrixForm({ name: '', currency: 'USD', min_amount: '', max_amount: '', approver_role: '', sequence_order: 1, approval_type: 'sequential', escalation_hours: 48, status: 'draft' });
      await load();
      toast.success('Approval matrix created');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to create matrix'));
    }
  };

  const handleCreateDelegation = async () => {
    try {
      await procurementPolicyApi.createDelegation(delegationForm);
      setDelegationOpen(false);
      setDelegationForm({ delegator_id: '', delegate_id: '', max_amount: '', currency: 'USD', scope: 'global', start_date: '', end_date: '', status: 'draft' });
      await load();
      toast.success('Delegation created');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to create delegation'));
    }
  };

  const handleEvaluate = async () => {
    try {
      const res = await procurementPolicyApi.evaluate(evalForm);
      setEvalOpen(false);
      toast.success(`Evaluation result: ${res?.result}`);
      await load();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to evaluate'));
    }
  };

  const handleDeletePolicy = async (id: string) => {
    try {
      await procurementPolicyApi.deletePolicy(id);
      await load();
      toast.success('Policy deleted');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to delete policy'));
    }
  };

  const handleDeleteMatrix = async (id: string) => {
    try {
      await procurementPolicyApi.deleteMatrix(id);
      await load();
      toast.success('Matrix deleted');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to delete matrix'));
    }
  };

  const handleRevokeDelegation = async (id: string) => {
    try {
      await procurementPolicyApi.revokeDelegation(id);
      await load();
      toast.success('Delegation revoked');
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to revoke delegation'));
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <Toaster />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Shield className="h-6 w-6" /> Procurement Policy & Approval Matrix</h1>
          <p className="text-sm text-muted-foreground">Spend thresholds, category/supplier restrictions, approval routing, delegation of authority and policy evaluation.</p>
        </div>
        <Button variant="outline" onClick={load}><RefreshCw className="h-4 w-4 mr-2" /> Refresh</Button>
      </div>

      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Active Policies</div><div className="text-2xl font-bold">{summary.policies?.active ?? 0}</div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Active Matrices</div><div className="text-2xl font-bold">{summary.matrices?.active ?? 0}</div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Active Delegations</div><div className="text-2xl font-bold">{summary.delegations?.active ?? 0}</div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Evaluations</div><div className="text-2xl font-bold">{summary.evaluations?.total ?? 0}</div></CardContent></Card>
        </div>
      )}

      <div className="flex gap-2 flex-wrap">
        {(['policies', 'matrices', 'delegations', 'evaluate', 'evaluations'] as const).map((t) => (
          <Button key={t} variant={tab === t ? 'default' : 'outline'} size="sm" onClick={() => setTab(t)}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </Button>
        ))}
      </div>

      {tab === 'policies' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Policies</CardTitle>
            <Button size="sm" onClick={() => setPolicyOpen(true)}><Plus className="h-4 w-4 mr-1" /> New Policy</Button>
          </CardHeader>
          <CardContent>
            {policies.length === 0 ? <EmptyState title="No policies" description="Create a policy to get started." /> : (
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Name</TableHead><TableHead>Type</TableHead><TableHead>Scope</TableHead><TableHead>Threshold</TableHead><TableHead>Action</TableHead><TableHead>Severity</TableHead><TableHead>Status</TableHead><TableHead></TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {policies.map((p: any) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">{p.name}</TableCell>
                      <TableCell>{p.policy_type}</TableCell>
                      <TableCell>{p.scope}{p.scope_ref ? `: ${p.scope_ref}` : ''}</TableCell>
                      <TableCell>{p.threshold_amount ?? '—'}</TableCell>
                      <TableCell><Badge>{p.action}</Badge></TableCell>
                      <TableCell>{p.severity}</TableCell>
                      <TableCell>{p.status}</TableCell>
                      <TableCell><Button size="icon" variant="ghost" onClick={() => handleDeletePolicy(p.id)}><Trash2 className="h-4 w-4" /></Button></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'matrices' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Approval Matrices</CardTitle>
            <Button size="sm" onClick={() => setMatrixOpen(true)}><Plus className="h-4 w-4 mr-1" /> New Matrix</Button>
          </CardHeader>
          <CardContent>
            {matrices.length === 0 ? <EmptyState title="No matrices" description="Create an approval matrix." /> : (
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Name</TableHead><TableHead>Currency</TableHead><TableHead>Min</TableHead><TableHead>Max</TableHead><TableHead>Approver</TableHead><TableHead>Seq</TableHead><TableHead>Type</TableHead><TableHead>Status</TableHead><TableHead></TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {matrices.map((m: any) => (
                    <TableRow key={m.id}>
                      <TableCell className="font-medium">{m.name}</TableCell>
                      <TableCell>{m.currency}</TableCell>
                      <TableCell>{m.min_amount}</TableCell>
                      <TableCell>{m.max_amount ?? '∞'}</TableCell>
                      <TableCell>{m.approver_role || m.approver_user_id || '—'}</TableCell>
                      <TableCell>{m.sequence_order}</TableCell>
                      <TableCell>{m.approval_type}</TableCell>
                      <TableCell>{m.status}</TableCell>
                      <TableCell><Button size="icon" variant="ghost" onClick={() => handleDeleteMatrix(m.id)}><Trash2 className="h-4 w-4" /></Button></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'delegations' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Delegations of Authority</CardTitle>
            <Button size="sm" onClick={() => setDelegationOpen(true)}><Plus className="h-4 w-4 mr-1" /> New Delegation</Button>
          </CardHeader>
          <CardContent>
            {delegations.length === 0 ? <EmptyState title="No delegations" description="Create a delegation." /> : (
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Delegator</TableHead><TableHead>Delegate</TableHead><TableHead>Max Amount</TableHead><TableHead>Currency</TableHead><TableHead>Scope</TableHead><TableHead>Window</TableHead><TableHead>Status</TableHead><TableHead></TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {delegations.map((d: any) => (
                    <TableRow key={d.id}>
                      <TableCell>{d.delegator_id}</TableCell>
                      <TableCell>{d.delegate_id}</TableCell>
                      <TableCell>{d.max_amount}</TableCell>
                      <TableCell>{d.currency}</TableCell>
                      <TableCell>{d.scope}{d.scope_ref ? `: ${d.scope_ref}` : ''}</TableCell>
                      <TableCell>{d.start_date} → {d.end_date}</TableCell>
                      <TableCell>{d.status}</TableCell>
                      <TableCell>
                        {d.status === 'active' && <Button size="sm" variant="outline" onClick={() => handleRevokeDelegation(d.id)}>Revoke</Button>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'evaluate' && (
        <Card>
          <CardHeader><CardTitle>Evaluate a Transaction</CardTitle></CardHeader>
          <CardContent className="space-y-4 max-w-lg">
            <div>
              <label className="text-sm font-medium">Entity Type</label>
              <Input value={evalForm.entity_type} onChange={(e) => setEvalForm({ ...evalForm, entity_type: e.target.value })} />
            </div>
            <div>
              <label className="text-sm font-medium">Entity ID</label>
              <Input value={evalForm.entity_id} onChange={(e) => setEvalForm({ ...evalForm, entity_id: e.target.value })} />
            </div>
            <div>
              <label className="text-sm font-medium">Amount</label>
              <Input type="number" value={evalForm.amount} onChange={(e) => setEvalForm({ ...evalForm, amount: e.target.value })} />
            </div>
            <div>
              <label className="text-sm font-medium">Currency</label>
              <Input value={evalForm.currency} onChange={(e) => setEvalForm({ ...evalForm, currency: e.target.value })} />
            </div>
            <div>
              <label className="text-sm font-medium">Category (optional)</label>
              <Input value={evalForm.category} onChange={(e) => setEvalForm({ ...evalForm, category: e.target.value })} />
            </div>
            <Button onClick={handleEvaluate}>Evaluate</Button>
          </CardContent>
        </Card>
      )}

      {tab === 'evaluations' && (
        <Card>
          <CardHeader><CardTitle>Policy Evaluations</CardTitle></CardHeader>
          <CardContent>
            {evaluations.length === 0 ? <EmptyState title="No evaluations" description="Run an evaluation to see results." /> : (
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Entity</TableHead><TableHead>Amount</TableHead><TableHead>Result</TableHead><TableHead>When</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {evaluations.map((e: any) => (
                    <TableRow key={e.id}>
                      <TableCell>{e.entity_type}: {e.entity_id}</TableCell>
                      <TableCell>{e.amount} {e.currency}</TableCell>
                      <TableCell>
                        <Badge variant={e.result === 'allowed' ? 'default' : 'destructive'}>{e.result}</Badge>
                      </TableCell>
                      <TableCell>{new Date(e.evaluated_at).toLocaleString()}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* Policy modal */}
      <Modal open={policyOpen} onOpenChange={setPolicyOpen}>
        <ModalHeader><ModalTitle>New Policy</ModalTitle></ModalHeader>
        <ModalContent className="space-y-3">
          <Input placeholder="Name" value={policyForm.name} onChange={(e) => setPolicyForm({ ...policyForm, name: e.target.value })} />
          <select className="w-full border rounded p-2" value={policyForm.policy_type} onChange={(e) => setPolicyForm({ ...policyForm, policy_type: e.target.value })}>
            {['spend_threshold', 'category_restriction', 'supplier_restriction', 'approval_required', 'delegation', 'escalation'].map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          <select className="w-full border rounded p-2" value={policyForm.scope} onChange={(e) => setPolicyForm({ ...policyForm, scope: e.target.value })}>
            {['global', 'category', 'supplier', 'department', 'cost_center'].map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          <Input placeholder="Scope ref (optional)" value={policyForm.scope_ref || ''} onChange={(e) => setPolicyForm({ ...policyForm, scope_ref: e.target.value })} />
          <Input type="number" placeholder="Threshold amount" value={policyForm.threshold_amount} onChange={(e) => setPolicyForm({ ...policyForm, threshold_amount: e.target.value })} />
          <Input placeholder="Currency" value={policyForm.currency} onChange={(e) => setPolicyForm({ ...policyForm, currency: e.target.value })} />
          <select className="w-full border rounded p-2" value={policyForm.action} onChange={(e) => setPolicyForm({ ...policyForm, action: e.target.value })}>
            {['allow', 'block', 'require_approval', 'escalate', 'warn'].map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          <select className="w-full border rounded p-2" value={policyForm.severity} onChange={(e) => setPolicyForm({ ...policyForm, severity: e.target.value })}>
            {['info', 'warning', 'critical'].map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          <select className="w-full border rounded p-2" value={policyForm.status} onChange={(e) => setPolicyForm({ ...policyForm, status: e.target.value })}>
            {['draft', 'active', 'suspended', 'archived'].map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setPolicyOpen(false)}>Cancel</Button>
          <Button onClick={handleCreatePolicy}>Create</Button>
        </ModalFooter>
      </Modal>

      {/* Matrix modal */}
      <Modal open={matrixOpen} onOpenChange={setMatrixOpen}>
        <ModalHeader><ModalTitle>New Approval Matrix</ModalTitle></ModalHeader>
        <ModalContent className="space-y-3">
          <Input placeholder="Name" value={matrixForm.name} onChange={(e) => setMatrixForm({ ...matrixForm, name: e.target.value })} />
          <Input placeholder="Currency" value={matrixForm.currency} onChange={(e) => setMatrixForm({ ...matrixForm, currency: e.target.value })} />
          <Input type="number" placeholder="Min amount" value={matrixForm.min_amount} onChange={(e) => setMatrixForm({ ...matrixForm, min_amount: e.target.value })} />
          <Input type="number" placeholder="Max amount (blank = unlimited)" value={matrixForm.max_amount} onChange={(e) => setMatrixForm({ ...matrixForm, max_amount: e.target.value })} />
          <Input placeholder="Approver role" value={matrixForm.approver_role} onChange={(e) => setMatrixForm({ ...matrixForm, approver_role: e.target.value })} />
          <Input type="number" placeholder="Sequence order" value={matrixForm.sequence_order} onChange={(e) => setMatrixForm({ ...matrixForm, sequence_order: e.target.value })} />
          <select className="w-full border rounded p-2" value={matrixForm.approval_type} onChange={(e) => setMatrixForm({ ...matrixForm, approval_type: e.target.value })}>
            {['sequential', 'parallel', 'any_one'].map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          <Input type="number" placeholder="Escalation hours" value={matrixForm.escalation_hours} onChange={(e) => setMatrixForm({ ...matrixForm, escalation_hours: e.target.value })} />
          <select className="w-full border rounded p-2" value={matrixForm.status} onChange={(e) => setMatrixForm({ ...matrixForm, status: e.target.value })}>
            {['draft', 'active', 'suspended', 'archived'].map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setMatrixOpen(false)}>Cancel</Button>
          <Button onClick={handleCreateMatrix}>Create</Button>
        </ModalFooter>
      </Modal>

      {/* Delegation modal */}
      <Modal open={delegationOpen} onOpenChange={setDelegationOpen}>
        <ModalHeader><ModalTitle>New Delegation</ModalTitle></ModalHeader>
        <ModalContent className="space-y-3">
          <Input placeholder="Delegator user id" value={delegationForm.delegator_id} onChange={(e) => setDelegationForm({ ...delegationForm, delegator_id: e.target.value })} />
          <Input placeholder="Delegate user id" value={delegationForm.delegate_id} onChange={(e) => setDelegationForm({ ...delegationForm, delegate_id: e.target.value })} />
          <Input type="number" placeholder="Max amount" value={delegationForm.max_amount} onChange={(e) => setDelegationForm({ ...delegationForm, max_amount: e.target.value })} />
          <Input placeholder="Currency" value={delegationForm.currency} onChange={(e) => setDelegationForm({ ...delegationForm, currency: e.target.value })} />
          <select className="w-full border rounded p-2" value={delegationForm.scope} onChange={(e) => setDelegationForm({ ...delegationForm, scope: e.target.value })}>
            {['global', 'category', 'supplier', 'department', 'cost_center'].map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
          <Input type="date" placeholder="Start date" value={delegationForm.start_date} onChange={(e) => setDelegationForm({ ...delegationForm, start_date: e.target.value })} />
          <Input type="date" placeholder="End date" value={delegationForm.end_date} onChange={(e) => setDelegationForm({ ...delegationForm, end_date: e.target.value })} />
          <select className="w-full border rounded p-2" value={delegationForm.status} onChange={(e) => setDelegationForm({ ...delegationForm, status: e.target.value })}>
            {['draft', 'active', 'expired', 'revoked'].map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setDelegationOpen(false)}>Cancel</Button>
          <Button onClick={handleCreateDelegation}>Create</Button>
        </ModalFooter>
      </Modal>
    </div>
  );
}
