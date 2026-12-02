'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshCw,
  Package,
  Layers,
  Scale,
  FileCheck2,
  FlaskConical,
  GitBranch,
  Plus,
  Loader2,
  AlertTriangle,
  Leaf,
} from '@/components/icons/lucide-fallback';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { Skeleton } from '@/components/ui/skeleton';
import { Toaster, toast } from 'sonner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Modal, ModalHeader, ModalTitle, ModalContent, ModalFooter } from '@/components/ui/modal';
import { apiErrorMessage } from '@/lib/api';
import {
  packagingComplianceApi,
  type PackagingSummary,
  type PackagingMaterial,
  type PackagingSpec,
  type RegulationRule,
  type PackagingTest,
  type PackagingApproval,
  type PackagingChange,
} from '@/lib/packaging-compliance';

const MATERIAL_CATEGORIES = [
  'paper',
  'corrugated',
  'plastic',
  'glass',
  'metal',
  'foam',
  'wood',
  'composite',
  'bioplastic',
];
const EPR_CATEGORIES = ['A', 'B', 'C', 'D', 'none'];
const LEVELS = ['primary', 'secondary', 'tertiary', 'unit_load'];
const SPEC_STATUSES = ['draft', 'review', 'approved', 'active', 'obsolete'];
const REGULATIONS = [
  'FDA_food_contact',
  'EU_1935_2004',
  'REACH',
  'RoHS',
  'Prop65',
  'FSC',
  'EPR',
  'PPWR',
  'ISTA',
  'GMP',
  'child_resistant',
];
const RULE_STATUSES = ['draft', 'active', 'retired'];
const TEST_TYPES = [
  'ista_3a',
  'ista_6_fedex',
  'ista_1a',
  'drop',
  'vibration',
  'compression',
  'water_resistance',
  'temperature',
];
const TEST_RESULTS = ['pass', 'fail', 'conditional'];
const APPROVER_ROLES = ['marketing', 'regulatory', 'legal', 'production'];
const DECISIONS = ['approved', 'rejected', 'pending'];
const CHANGE_REASONS = [
  'cost_reduction',
  'sustainability',
  'supplier_switch',
  'regulatory',
  'design_change',
  'damage_reduction',
];
const CHANGE_STATES = [
  'draft',
  'submitted',
  'approved',
  'rejected',
  'activated',
  'rolled_back',
];

type Tab = 'board' | 'specs' | 'materials' | 'rules' | 'tests' | 'approvals' | 'changes';

const TABS: Array<{ key: Tab; label: string }> = [
  { key: 'board', label: 'Board' },
  { key: 'specs', label: 'Specifications' },
  { key: 'materials', label: 'Materials' },
  { key: 'rules', label: 'Regulatory Rules' },
  { key: 'tests', label: 'Tests' },
  { key: 'approvals', label: 'Approvals' },
  { key: 'changes', label: 'Changes' },
];

function fmtDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString();
}

function fmtMoney(value?: number | null, currency = 'INR'): string {
  const amount = Number(value) || 0;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency || 'INR',
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

function statusVariant(status: string): 'default' | 'secondary' | 'destructive' | 'outline' {
  if (['active', 'approved', 'pass', 'activated'].includes(status)) return 'default';
  if (['review', 'conditional', 'submitted', 'pending'].includes(status)) return 'secondary';
  if (['fail', 'rejected', 'obsolete', 'rolled_back'].includes(status)) return 'destructive';
  return 'outline';
}

export default function PackagingCompliancePage() {
  const [tab, setTab] = useState<Tab>('board');
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<PackagingSummary | null>(null);
  const [specs, setSpecs] = useState<PackagingSpec[]>([]);
  const [materials, setMaterials] = useState<PackagingMaterial[]>([]);
  const [rules, setRules] = useState<RegulationRule[]>([]);
  const [tests, setTests] = useState<PackagingTest[]>([]);
  const [approvals, setApprovals] = useState<PackagingApproval[]>([]);
  const [changes, setChanges] = useState<PackagingChange[]>([]);
  const [compliance, setCompliance] = useState<any>(null);
  const [complianceSpec, setComplianceSpec] = useState<PackagingSpec | null>(null);

  const [busy, setBusy] = useState<string | null>(null);
  const [specOpen, setSpecOpen] = useState(false);
  const [materialOpen, setMaterialOpen] = useState(false);
  const [ruleOpen, setRuleOpen] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [changeOpen, setChangeOpen] = useState(false);

  const [specForm, setSpecForm] = useState<any>({
    product_name: '',
    product_category: '',
    sku: '',
    level: 'primary',
    material_ids: '',
    markets: '',
    length_mm: 0,
    width_mm: 0,
    height_mm: 0,
    net_weight_g: 0,
    gross_weight_g: 0,
    cost_per_unit: 0,
    currency: 'INR',
    units_per_case: 0,
    cases_per_pallet: 0,
    food_contact: false,
    child_resistant: false,
    recycled_content_target_pct: 0,
    effective_date: '',
  });
  const [materialForm, setMaterialForm] = useState<any>({
    material_code: '',
    name: '',
    category: 'corrugated',
    recycled_content_pct: 0,
    recyclable: false,
    food_contact_grade: false,
    disposal_epr_category: 'none',
    disposal_fee_per_tonne: 0,
    supplier: '',
    certifications: '',
  });
  const [ruleForm, setRuleForm] = useState<any>({
    rule_code: '',
    regulation: 'EPR',
    jurisdiction: '',
    product_category: '*',
    market: '*',
    requirement: '',
    mandatory: true,
    evidence_required: false,
    effective_from: '',
  });
  const [testForm, setTestForm] = useState<any>({
    spec_id: '',
    test_type: 'ista_3a',
    standard: '',
    test_date: '',
    result: 'pass',
    measured_value: 0,
    threshold: 0,
    unit: '',
    lab: '',
    technician: '',
  });
  const [approvalForm, setApprovalForm] = useState<any>({
    spec_id: '',
    artwork_version: '',
    market: '',
    regulations: '',
    approver_role: 'regulatory',
    approver_name: '',
    comments: '',
    effective_date: '',
  });
  const [changeForm, setChangeForm] = useState<any>({
    spec_id: '',
    title: '',
    change_reason: 'cost_reduction',
    cost_delta: 0,
    weight_delta: 0,
    recyclability_delta: 0,
    effective_date: '',
    rollback_plan: '',
    notes: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, sp, mt, rl, ts, ap, ch] = await Promise.all([
        packagingComplianceApi.summary(),
        packagingComplianceApi.listSpecs(),
        packagingComplianceApi.listMaterials(),
        packagingComplianceApi.listRules(),
        packagingComplianceApi.listTests(),
        packagingComplianceApi.listApprovals(),
        packagingComplianceApi.listChanges(),
      ]);
      setSummary(s);
      setSpecs(sp ?? []);
      setMaterials(mt ?? []);
      setRules(rl ?? []);
      setTests(ts ?? []);
      setApprovals(ap ?? []);
      setChanges(ch ?? []);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to load packaging compliance data'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = useCallback(
    async (key: string, action: () => Promise<any>, successMessage: string) => {
      setBusy(key);
      try {
        await action();
        await load();
        toast.success(successMessage);
      } catch (err: any) {
        toast.error(apiErrorMessage(err, 'Action failed'));
      } finally {
        setBusy(null);
      }
    },
    [load],
  );

  const openCompliance = useCallback(async (spec: PackagingSpec) => {
    setComplianceSpec(spec);
    setCompliance(null);
    setBusy('compliance');
    try {
      const result = await packagingComplianceApi.specCompliance(spec.id);
      setCompliance(result);
    } catch (err: any) {
      toast.error(apiErrorMessage(err, 'Failed to evaluate compliance'));
    } finally {
      setBusy(null);
    }
  }, []);

  const handleCreateSpec = () =>
    run(
      'spec',
      () =>
        packagingComplianceApi.createSpec({
          ...specForm,
          material_ids: specForm.material_ids
            ? String(specForm.material_ids)
                .split(',')
                .map((v: string) => v.trim())
                .filter(Boolean)
            : [],
          markets: specForm.markets
            ? String(specForm.markets)
                .split(',')
                .map((v: string) => v.trim())
                .filter(Boolean)
            : [],
        }),
      'Packaging specification created',
    ).finally(() => setSpecOpen(false));

  const handleCreateMaterial = () =>
    run(
      'material',
      () =>
        packagingComplianceApi.createMaterial({
          ...materialForm,
          certifications: materialForm.certifications
            ? String(materialForm.certifications)
                .split(',')
                .map((v: string) => v.trim())
                .filter(Boolean)
            : [],
        }),
      'Material registered',
    ).finally(() => setMaterialOpen(false));

  const handleCreateRule = () =>
    run('rule', () => packagingComplianceApi.createRule(ruleForm), 'Regulation rule created').finally(() =>
      setRuleOpen(false),
    );

  const handleCreateTest = () =>
    run('test', () => packagingComplianceApi.recordTest(testForm), 'Test recorded').finally(() =>
      setTestOpen(false),
    );

  const handleCreateApproval = () =>
    run(
      'approval',
      () =>
        packagingComplianceApi.createApproval({
          ...approvalForm,
          regulations: approvalForm.regulations
            ? String(approvalForm.regulations)
                .split(',')
                .map((v: string) => v.trim())
                .filter(Boolean)
            : [],
        }),
      'Approval requested',
    ).finally(() => setApprovalOpen(false));

  const handleCreateChange = () =>
    run(
      'change',
      () => packagingComplianceApi.createChange(changeForm.spec_id, changeForm),
      'Change request raised',
    ).finally(() => setChangeOpen(false));

  const handleSpecStatus = (spec: PackagingSpec, status: string) =>
    run(`spec-${spec.id}`, () => packagingComplianceApi.setSpecStatus(spec.id, { status }), `Spec ${status}`);

  const handleRuleStatus = (rule: RegulationRule, status: string) =>
    run(`rule-${rule.id}`, () => packagingComplianceApi.setRuleStatus(rule.id, { status }), `Rule ${status}`);

  const handleDecide = (approval: PackagingApproval, decision: string) =>
    run(
      `approval-${approval.id}`,
      () =>
        packagingComplianceApi.decideApproval(approval.id, {
          decision,
          approver_name: 'Workspace owner',
          comments: `Decision recorded from the packaging workspace (${decision}).`,
        }),
      `Approval ${decision}`,
    );

  const handleChangeStatus = (change: PackagingChange, state: string) =>
    run(
      `change-${change.id}`,
      () =>
        packagingComplianceApi.setChangeStatus(change.id, {
          state,
          decided_by_name: 'Workspace owner',
        }),
      `Change ${state}`,
    );

  if (loading) {
    return (
      <div className="p-6 space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <Toaster />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Package className="h-6 w-6" /> Packaging Compliance
          </h1>
          <p className="text-sm text-muted-foreground">
            Substrates, engineered packaging specs, regulatory obligations, distribution tests, artwork approvals and
            change control.
          </p>
        </div>
        <Button variant="outline" onClick={load}>
          <RefreshCw className="h-4 w-4 mr-2" /> Refresh
        </Button>
      </div>

      {summary && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Specifications</div>
                <div className="text-2xl font-bold">{summary.totals?.specs ?? 0}</div>
                <div className="text-xs text-muted-foreground">
                  {summary.totals?.active_specs ?? 0} active
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Regulatory rules</div>
                <div className="text-2xl font-bold">{summary.totals?.rules ?? 0}</div>
                <div className="text-xs text-muted-foreground">
                  {summary.totals?.mandatory_rules ?? 0} mandatory
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Failed tests</div>
                <div className="text-2xl font-bold text-destructive">{summary.failed_tests ?? 0}</div>
                <div className="text-xs text-muted-foreground">{summary.totals?.tests ?? 0} total</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Pending approvals</div>
                <div className="text-2xl font-bold">{summary.pending_approvals ?? 0}</div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground flex items-center gap-1">
                  <Leaf className="h-3 w-3" /> Recyclable materials
                </div>
                <div className="text-2xl font-bold">
                  {summary.recyclability_mix?.recyclable_materials ?? 0}
                </div>
                <div className="text-xs text-muted-foreground">
                  avg {summary.recyclability_mix?.average_recycled_content_pct ?? 0}% recycled content
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Activated cost delta</div>
                <div className="text-2xl font-bold">{fmtMoney(summary.activated_cost_delta)}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Activated weight delta</div>
                <div className="text-2xl font-bold">{summary.activated_weight_delta_g ?? 0} g</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <div className="text-xs text-muted-foreground">Activated changes</div>
                <div className="text-2xl font-bold">{summary.approved_changes ?? 0}</div>
              </CardContent>
            </Card>
          </div>
        </>
      )}

      <div className="flex gap-2 flex-wrap">
        {TABS.map((item) => (
          <Button
            key={item.key}
            variant={tab === item.key ? 'default' : 'outline'}
            size="sm"
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </Button>
        ))}
      </div>

      {tab === 'specs' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Layers className="h-4 w-4" /> Packaging Specifications
            </CardTitle>
            <Button size="sm" onClick={() => setSpecOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> New Spec
            </Button>
          </CardHeader>
          <CardContent>
            {specs.length === 0 ? (
              <EmptyState title="No specifications" description="Engineer a packaging spec to start compliance checks." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Level</TableHead>
                    <TableHead>Markets</TableHead>
                    <TableHead>Dimensions (mm)</TableHead>
                    <TableHead>Cost</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {specs.map((spec) => (
                    <TableRow key={spec.id}>
                      <TableCell className="font-medium">{spec.spec_code}</TableCell>
                      <TableCell>
                        {spec.product_name || '—'}
                        <div className="text-xs text-muted-foreground">{spec.sku}</div>
                      </TableCell>
                      <TableCell>{spec.level}</TableCell>
                      <TableCell className="text-xs">{(spec.markets ?? []).join(', ') || '—'}</TableCell>
                      <TableCell className="text-xs">
                        {spec.length_mm}×{spec.width_mm}×{spec.height_mm}
                      </TableCell>
                      <TableCell>{fmtMoney(spec.cost_per_unit, spec.currency)}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(spec.status)}>{spec.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openCompliance(spec)}
                            disabled={busy === 'compliance'}
                          >
                            <Scale className="h-3 w-3 mr-1" /> Check
                          </Button>
                          <select
                            className="border rounded p-1 text-xs"
                            value={spec.status}
                            disabled={busy === `spec-${spec.id}`}
                            onChange={(e) => handleSpecStatus(spec, e.target.value)}
                          >
                            {SPEC_STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'materials' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Materials</CardTitle>
            <Button size="sm" onClick={() => setMaterialOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> New Material
            </Button>
          </CardHeader>
          <CardContent>
            {materials.length === 0 ? (
              <EmptyState title="No materials" description="Register substrates to reference them in packaging specs." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Recycled</TableHead>
                    <TableHead>Recyclable</TableHead>
                    <TableHead>Food grade</TableHead>
                    <TableHead>EPR</TableHead>
                    <TableHead>Supplier</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {materials.map((material) => (
                    <TableRow key={material.id}>
                      <TableCell className="font-medium">{material.material_code}</TableCell>
                      <TableCell>{material.name}</TableCell>
                      <TableCell>{material.category}</TableCell>
                      <TableCell>{material.recycled_content_pct}%</TableCell>
                      <TableCell>{material.recyclable ? 'Yes' : 'No'}</TableCell>
                      <TableCell>{material.food_contact_grade ? 'Yes' : 'No'}</TableCell>
                      <TableCell>{material.disposal_epr_category}</TableCell>
                      <TableCell>{material.supplier || '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'rules' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <FileCheck2 className="h-4 w-4" /> Regulatory Rules
            </CardTitle>
            <Button size="sm" onClick={() => setRuleOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> New Rule
            </Button>
          </CardHeader>
          <CardContent>
            {rules.length === 0 ? (
              <EmptyState title="No regulation rules" description="Declare the obligations each market imposes." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Regulation</TableHead>
                    <TableHead>Jurisdiction</TableHead>
                    <TableHead>Market</TableHead>
                    <TableHead>Mandatory</TableHead>
                    <TableHead>Evidence</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rules.map((rule) => (
                    <TableRow key={rule.id}>
                      <TableCell className="font-medium">{rule.rule_code}</TableCell>
                      <TableCell>{rule.regulation}</TableCell>
                      <TableCell>{rule.jurisdiction || '—'}</TableCell>
                      <TableCell>{rule.market}</TableCell>
                      <TableCell>{rule.mandatory ? 'Yes' : 'No'}</TableCell>
                      <TableCell>{rule.evidence_required ? 'Required' : '—'}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(rule.status)}>{rule.status}</Badge>
                      </TableCell>
                      <TableCell>
                        <select
                          className="border rounded p-1 text-xs"
                          value={rule.status}
                          disabled={busy === `rule-${rule.id}`}
                          onChange={(e) => handleRuleStatus(rule, e.target.value)}
                        >
                          {RULE_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'tests' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4" /> Distribution Tests
            </CardTitle>
            <Button size="sm" onClick={() => setTestOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> Record Test
            </Button>
          </CardHeader>
          <CardContent>
            {tests.length === 0 ? (
              <EmptyState title="No tests" description="Record ISTA or transit test results against a spec." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Number</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Standard</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Measured</TableHead>
                    <TableHead>Threshold</TableHead>
                    <TableHead>Result</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tests.map((test) => (
                    <TableRow key={test.id}>
                      <TableCell className="font-medium">{test.test_number}</TableCell>
                      <TableCell>{test.test_type}</TableCell>
                      <TableCell>{test.standard || '—'}</TableCell>
                      <TableCell>{fmtDate(test.test_date)}</TableCell>
                      <TableCell>
                        {test.measured_value} {test.unit}
                      </TableCell>
                      <TableCell>
                        {test.threshold} {test.unit}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(test.result)}>{test.result}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'approvals' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <FileCheck2 className="h-4 w-4" /> Artwork Approvals
            </CardTitle>
            <Button size="sm" onClick={() => setApprovalOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> Request Approval
            </Button>
          </CardHeader>
          <CardContent>
            {approvals.length === 0 ? (
              <EmptyState title="No approvals" description="Raise artwork review per market and approver role." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Number</TableHead>
                    <TableHead>Market</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Regulations</TableHead>
                    <TableHead>Decision</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {approvals.map((approval) => (
                    <TableRow key={approval.id}>
                      <TableCell className="font-medium">{approval.approval_number}</TableCell>
                      <TableCell>{approval.market || '—'}</TableCell>
                      <TableCell>{approval.approver_role}</TableCell>
                      <TableCell className="text-xs">{(approval.regulations ?? []).join(', ') || '—'}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(approval.decision)}>{approval.decision}</Badge>
                      </TableCell>
                      <TableCell>
                        {approval.decision === 'pending' && (
                          <div className="flex gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busy === `approval-${approval.id}`}
                              onClick={() => handleDecide(approval, 'approved')}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy === `approval-${approval.id}`}
                              onClick={() => handleDecide(approval, 'rejected')}
                            >
                              Reject
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'changes' && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <GitBranch className="h-4 w-4" /> Change Requests
            </CardTitle>
            <Button size="sm" onClick={() => setChangeOpen(true)}>
              <Plus className="h-4 w-4 mr-1" /> Raise Change
            </Button>
          </CardHeader>
          <CardContent>
            {changes.length === 0 ? (
              <EmptyState title="No change requests" description="Raise a change to evolve an approved specification." />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Number</TableHead>
                    <TableHead>Title</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Cost delta</TableHead>
                    <TableHead>Weight delta</TableHead>
                    <TableHead>State</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {changes.map((change) => (
                    <TableRow key={change.id}>
                      <TableCell className="font-medium">{change.change_number}</TableCell>
                      <TableCell>{change.title}</TableCell>
                      <TableCell>{change.change_reason}</TableCell>
                      <TableCell>{fmtMoney(change.cost_delta)}</TableCell>
                      <TableCell>{change.weight_delta} g</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant(change.approval_state)}>{change.approval_state}</Badge>
                      </TableCell>
                      <TableCell>
                        <select
                          className="border rounded p-1 text-xs"
                          value={change.approval_state}
                          disabled={busy === `change-${change.id}`}
                          onChange={(e) => handleChangeStatus(change, e.target.value)}
                        >
                          {CHANGE_STATES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {/* Spec modal */}
      <Modal open={specOpen} onOpenChange={setSpecOpen}>
        <ModalHeader>
          <ModalTitle>New Packaging Specification</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Product name"
            value={specForm.product_name}
            onChange={(e) => setSpecForm({ ...specForm, product_name: e.target.value })}
          />
          <Input
            placeholder="Product category"
            value={specForm.product_category}
            onChange={(e) => setSpecForm({ ...specForm, product_category: e.target.value })}
          />
          <Input
            placeholder="SKU"
            value={specForm.sku}
            onChange={(e) => setSpecForm({ ...specForm, sku: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={specForm.level}
            onChange={(e) => setSpecForm({ ...specForm, level: e.target.value })}
          >
            {LEVELS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            placeholder="Material ids (comma separated)"
            value={specForm.material_ids}
            onChange={(e) => setSpecForm({ ...specForm, material_ids: e.target.value })}
          />
          <Input
            placeholder="Markets (comma separated)"
            value={specForm.markets}
            onChange={(e) => setSpecForm({ ...specForm, markets: e.target.value })}
          />
          <div className="grid grid-cols-3 gap-2">
            <Input
              type="number"
              placeholder="Length mm"
              value={specForm.length_mm}
              onChange={(e) => setSpecForm({ ...specForm, length_mm: e.target.value })}
            />
            <Input
              type="number"
              placeholder="Width mm"
              value={specForm.width_mm}
              onChange={(e) => setSpecForm({ ...specForm, width_mm: e.target.value })}
            />
            <Input
              type="number"
              placeholder="Height mm"
              value={specForm.height_mm}
              onChange={(e) => setSpecForm({ ...specForm, height_mm: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="number"
              placeholder="Net weight g"
              value={specForm.net_weight_g}
              onChange={(e) => setSpecForm({ ...specForm, net_weight_g: e.target.value })}
            />
            <Input
              type="number"
              placeholder="Gross weight g"
              value={specForm.gross_weight_g}
              onChange={(e) => setSpecForm({ ...specForm, gross_weight_g: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="number"
              placeholder="Cost per unit"
              value={specForm.cost_per_unit}
              onChange={(e) => setSpecForm({ ...specForm, cost_per_unit: e.target.value })}
            />
            <Input
              placeholder="Currency"
              value={specForm.currency}
              onChange={(e) => setSpecForm({ ...specForm, currency: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="number"
              placeholder="Units per case"
              value={specForm.units_per_case}
              onChange={(e) => setSpecForm({ ...specForm, units_per_case: e.target.value })}
            />
            <Input
              type="number"
              placeholder="Cases per pallet"
              value={specForm.cases_per_pallet}
              onChange={(e) => setSpecForm({ ...specForm, cases_per_pallet: e.target.value })}
            />
          </div>
          <Input
            type="number"
            placeholder="Recycled content target %"
            value={specForm.recycled_content_target_pct}
            onChange={(e) => setSpecForm({ ...specForm, recycled_content_target_pct: e.target.value })}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!specForm.food_contact}
              onChange={(e) => setSpecForm({ ...specForm, food_contact: e.target.checked })}
            />
            Food contact
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!specForm.child_resistant}
              onChange={(e) => setSpecForm({ ...specForm, child_resistant: e.target.checked })}
            />
            Child resistant
          </label>
          <Input
            type="date"
            placeholder="Effective date"
            value={specForm.effective_date}
            onChange={(e) => setSpecForm({ ...specForm, effective_date: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setSpecOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateSpec} disabled={busy === 'spec'}>
            {busy === 'spec' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Create
          </Button>
        </ModalFooter>
      </Modal>

      {/* Material modal */}
      <Modal open={materialOpen} onOpenChange={setMaterialOpen}>
        <ModalHeader>
          <ModalTitle>New Material</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Material code"
            value={materialForm.material_code}
            onChange={(e) => setMaterialForm({ ...materialForm, material_code: e.target.value })}
          />
          <Input
            placeholder="Name"
            value={materialForm.name}
            onChange={(e) => setMaterialForm({ ...materialForm, name: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={materialForm.category}
            onChange={(e) => setMaterialForm({ ...materialForm, category: e.target.value })}
          >
            {MATERIAL_CATEGORIES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            type="number"
            placeholder="Recycled content %"
            value={materialForm.recycled_content_pct}
            onChange={(e) => setMaterialForm({ ...materialForm, recycled_content_pct: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={materialForm.disposal_epr_category}
            onChange={(e) => setMaterialForm({ ...materialForm, disposal_epr_category: e.target.value })}
          >
            {EPR_CATEGORIES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            type="number"
            placeholder="Disposal fee per tonne"
            value={materialForm.disposal_fee_per_tonne}
            onChange={(e) => setMaterialForm({ ...materialForm, disposal_fee_per_tonne: e.target.value })}
          />
          <Input
            placeholder="Supplier"
            value={materialForm.supplier}
            onChange={(e) => setMaterialForm({ ...materialForm, supplier: e.target.value })}
          />
          <Input
            placeholder="Certifications (comma separated)"
            value={materialForm.certifications}
            onChange={(e) => setMaterialForm({ ...materialForm, certifications: e.target.value })}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!materialForm.recyclable}
              onChange={(e) => setMaterialForm({ ...materialForm, recyclable: e.target.checked })}
            />
            Recyclable
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!materialForm.food_contact_grade}
              onChange={(e) => setMaterialForm({ ...materialForm, food_contact_grade: e.target.checked })}
            />
            Food contact grade
          </label>
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setMaterialOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateMaterial} disabled={busy === 'material'}>
            {busy === 'material' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Create
          </Button>
        </ModalFooter>
      </Modal>

      {/* Rule modal */}
      <Modal open={ruleOpen} onOpenChange={setRuleOpen}>
        <ModalHeader>
          <ModalTitle>New Regulatory Rule</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <Input
            placeholder="Rule code"
            value={ruleForm.rule_code}
            onChange={(e) => setRuleForm({ ...ruleForm, rule_code: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={ruleForm.regulation}
            onChange={(e) => setRuleForm({ ...ruleForm, regulation: e.target.value })}
          >
            {REGULATIONS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            placeholder="Jurisdiction"
            value={ruleForm.jurisdiction}
            onChange={(e) => setRuleForm({ ...ruleForm, jurisdiction: e.target.value })}
          />
          <Input
            placeholder="Product category (* = all)"
            value={ruleForm.product_category}
            onChange={(e) => setRuleForm({ ...ruleForm, product_category: e.target.value })}
          />
          <Input
            placeholder="Market (* = all)"
            value={ruleForm.market}
            onChange={(e) => setRuleForm({ ...ruleForm, market: e.target.value })}
          />
          <Input
            placeholder="Requirement"
            value={ruleForm.requirement}
            onChange={(e) => setRuleForm({ ...ruleForm, requirement: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Effective from"
            value={ruleForm.effective_from}
            onChange={(e) => setRuleForm({ ...ruleForm, effective_from: e.target.value })}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!ruleForm.mandatory}
              onChange={(e) => setRuleForm({ ...ruleForm, mandatory: e.target.checked })}
            />
            Mandatory
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={!!ruleForm.evidence_required}
              onChange={(e) => setRuleForm({ ...ruleForm, evidence_required: e.target.checked })}
            />
            Evidence required
          </label>
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setRuleOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateRule} disabled={busy === 'rule'}>
            {busy === 'rule' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Create
          </Button>
        </ModalFooter>
      </Modal>

      {/* Test modal */}
      <Modal open={testOpen} onOpenChange={setTestOpen}>
        <ModalHeader>
          <ModalTitle>Record Distribution Test</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <select
            className="w-full border rounded p-2"
            value={testForm.spec_id}
            onChange={(e) => setTestForm({ ...testForm, spec_id: e.target.value })}
          >
            <option value="">Select specification</option>
            {specs.map((spec) => (
              <option key={spec.id} value={spec.id}>
                {spec.spec_code} · {spec.product_name}
              </option>
            ))}
          </select>
          <select
            className="w-full border rounded p-2"
            value={testForm.test_type}
            onChange={(e) => setTestForm({ ...testForm, test_type: e.target.value })}
          >
            {TEST_TYPES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            placeholder="Standard"
            value={testForm.standard}
            onChange={(e) => setTestForm({ ...testForm, standard: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Test date"
            value={testForm.test_date}
            onChange={(e) => setTestForm({ ...testForm, test_date: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={testForm.result}
            onChange={(e) => setTestForm({ ...testForm, result: e.target.value })}
          >
            {TEST_RESULTS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="number"
              placeholder="Measured value"
              value={testForm.measured_value}
              onChange={(e) => setTestForm({ ...testForm, measured_value: e.target.value })}
            />
            <Input
              type="number"
              placeholder="Threshold"
              value={testForm.threshold}
              onChange={(e) => setTestForm({ ...testForm, threshold: e.target.value })}
            />
          </div>
          <Input
            placeholder="Unit"
            value={testForm.unit}
            onChange={(e) => setTestForm({ ...testForm, unit: e.target.value })}
          />
          <Input
            placeholder="Lab"
            value={testForm.lab}
            onChange={(e) => setTestForm({ ...testForm, lab: e.target.value })}
          />
          <Input
            placeholder="Technician"
            value={testForm.technician}
            onChange={(e) => setTestForm({ ...testForm, technician: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setTestOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateTest} disabled={busy === 'test' || !testForm.spec_id}>
            {busy === 'test' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Record
          </Button>
        </ModalFooter>
      </Modal>

      {/* Approval modal */}
      <Modal open={approvalOpen} onOpenChange={setApprovalOpen}>
        <ModalHeader>
          <ModalTitle>Request Artwork Approval</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <select
            className="w-full border rounded p-2"
            value={approvalForm.spec_id}
            onChange={(e) => setApprovalForm({ ...approvalForm, spec_id: e.target.value })}
          >
            <option value="">Select specification</option>
            {specs.map((spec) => (
              <option key={spec.id} value={spec.id}>
                {spec.spec_code} · {spec.product_name}
              </option>
            ))}
          </select>
          <Input
            placeholder="Artwork version"
            value={approvalForm.artwork_version}
            onChange={(e) => setApprovalForm({ ...approvalForm, artwork_version: e.target.value })}
          />
          <Input
            placeholder="Market"
            value={approvalForm.market}
            onChange={(e) => setApprovalForm({ ...approvalForm, market: e.target.value })}
          />
          <Input
            placeholder="Regulations (comma separated)"
            value={approvalForm.regulations}
            onChange={(e) => setApprovalForm({ ...approvalForm, regulations: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={approvalForm.approver_role}
            onChange={(e) => setApprovalForm({ ...approvalForm, approver_role: e.target.value })}
          >
            {APPROVER_ROLES.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            placeholder="Approver name"
            value={approvalForm.approver_name}
            onChange={(e) => setApprovalForm({ ...approvalForm, approver_name: e.target.value })}
          />
          <Input
            placeholder="Comments"
            value={approvalForm.comments}
            onChange={(e) => setApprovalForm({ ...approvalForm, comments: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Effective date"
            value={approvalForm.effective_date}
            onChange={(e) => setApprovalForm({ ...approvalForm, effective_date: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setApprovalOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateApproval} disabled={busy === 'approval' || !approvalForm.spec_id}>
            {busy === 'approval' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Request
          </Button>
        </ModalFooter>
      </Modal>

      {/* Change modal */}
      <Modal open={changeOpen} onOpenChange={setChangeOpen}>
        <ModalHeader>
          <ModalTitle>Raise Packaging Change</ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          <select
            className="w-full border rounded p-2"
            value={changeForm.spec_id}
            onChange={(e) => setChangeForm({ ...changeForm, spec_id: e.target.value })}
          >
            <option value="">Select specification</option>
            {specs.map((spec) => (
              <option key={spec.id} value={spec.id}>
                {spec.spec_code} · {spec.product_name}
              </option>
            ))}
          </select>
          <Input
            placeholder="Title"
            value={changeForm.title}
            onChange={(e) => setChangeForm({ ...changeForm, title: e.target.value })}
          />
          <select
            className="w-full border rounded p-2"
            value={changeForm.change_reason}
            onChange={(e) => setChangeForm({ ...changeForm, change_reason: e.target.value })}
          >
            {CHANGE_REASONS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
          <Input
            type="number"
            placeholder="Cost delta"
            value={changeForm.cost_delta}
            onChange={(e) => setChangeForm({ ...changeForm, cost_delta: e.target.value })}
          />
          <Input
            type="number"
            placeholder="Weight delta (g)"
            value={changeForm.weight_delta}
            onChange={(e) => setChangeForm({ ...changeForm, weight_delta: e.target.value })}
          />
          <Input
            type="number"
            placeholder="Recyclability delta %"
            value={changeForm.recyclability_delta}
            onChange={(e) => setChangeForm({ ...changeForm, recyclability_delta: e.target.value })}
          />
          <Input
            type="date"
            placeholder="Effective date"
            value={changeForm.effective_date}
            onChange={(e) => setChangeForm({ ...changeForm, effective_date: e.target.value })}
          />
          <Input
            placeholder="Rollback plan"
            value={changeForm.rollback_plan}
            onChange={(e) => setChangeForm({ ...changeForm, rollback_plan: e.target.value })}
          />
          <Input
            placeholder="Notes"
            value={changeForm.notes}
            onChange={(e) => setChangeForm({ ...changeForm, notes: e.target.value })}
          />
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setChangeOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreateChange} disabled={busy === 'change' || !changeForm.spec_id}>
            {busy === 'change' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Raise
          </Button>
        </ModalFooter>
      </Modal>

      {/* Compliance detail modal */}
      <Modal open={!!complianceSpec} onOpenChange={(open) => !open && setComplianceSpec(null)}>
        <ModalHeader>
          <ModalTitle>
            Compliance check{complianceSpec ? ` — ${complianceSpec.spec_code}` : ''}
          </ModalTitle>
        </ModalHeader>
        <ModalContent className="space-y-3">
          {compliance == null ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Evaluating rules…
            </div>
          ) : (
            <pre className="text-xs overflow-auto max-h-96 whitespace-pre-wrap break-words rounded border p-3 bg-muted/30">
              {JSON.stringify(compliance, null, 2)}
            </pre>
          )}
        </ModalContent>
        <ModalFooter>
          <Button variant="outline" onClick={() => setComplianceSpec(null)}>
            Close
          </Button>
        </ModalFooter>
      </Modal>

      {summary && summary.failed_tests > 0 && tab === 'board' && (
        <Card className="border-destructive/50">
          <CardContent className="p-4 flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 text-destructive" />
            <div className="text-sm">
              <span className="font-medium">{summary.failed_tests}</span> packaging tests failed and need a corrective
              specification.
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
