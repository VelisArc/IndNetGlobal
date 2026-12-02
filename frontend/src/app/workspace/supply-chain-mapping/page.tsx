'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { apiErrorMessage } from '@/lib/api';
import {
  scmListNodes,
  scmCreateNode,
  scmGetNode,
  scmAssessRisk,
  scmGetTierGraph,
  scmGetRiskSummary,
  scmGetHeatmap,
  scmGetCriticalPath,
  scmCreateRelationship,
  SupplyChainNode,
  SupplyChainTierGraph,
  SupplyChainRiskSummary,
  SupplyChainHeatmap,
  SupplyChainCriticalPath,
} from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

const NODE_LABELS: Record<string, string> = {
  buyer: 'Buyer',
  supplier_tier1: 'Tier 1 Supplier',
  supplier_tier2: 'Tier 2 Supplier',
  supplier_tier3: 'Tier 3 Supplier',
  supplier_tier_n: 'Tier N Supplier',
  manufacturer: 'Manufacturer',
  distributor: 'Distributor',
  logistics_provider: 'Logistics Provider',
  raw_material_source: 'Raw Material Source',
};

const RISK_LABELS: Record<string, { label: string; color: string }> = {
  critical: { label: 'Critical', color: 'bg-red-100 text-red-700 border border-red-200' },
  high: { label: 'High', color: 'bg-orange-100 text-orange-700 border border-orange-200' },
  medium: { label: 'Medium', color: 'bg-amber-100 text-amber-700 border border-amber-200' },
  low: { label: 'Low', color: 'bg-emerald-100 text-emerald-700 border border-emerald-200' },
  unknown: { label: 'Unknown', color: 'bg-slate-100 text-slate-700 border border-slate-200' },
};

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  active: { label: 'Active', color: 'bg-emerald-100 text-emerald-700 border border-emerald-200' },
  draft: { label: 'Draft', color: 'bg-slate-100 text-slate-700 border border-slate-200' },
  archived: { label: 'Archived', color: 'bg-slate-50 text-slate-500 border border-slate-200' },
};

const TIER_LABELS: Record<number, string> = {
  0: 'Buyer (Tier 0)',
  1: 'Tier 1',
  2: 'Tier 2',
  3: 'Tier 3',
  4: 'Tier 4+',
};

function formatMoney(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

export default function SupplyChainMappingPage() {
  const orgId =
    typeof localStorage !== 'undefined'
      ? localStorage.getItem('organization_id') || ''
      : '';

  const [nodes, setNodes] = useState<SupplyChainNode[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 50,
    total: 0,
    total_pages: 1,
  });
  const [graph, setGraph] = useState<SupplyChainTierGraph | null>(null);
  const [riskSummary, setRiskSummary] = useState<SupplyChainRiskSummary | null>(null);
  const [heatmap, setHeatmap] = useState<SupplyChainHeatmap | null>(null);
  const [criticalPath, setCriticalPath] = useState<SupplyChainCriticalPath | null>(null);
  const [loading, setLoading] = useState(true);
  const [nodeLoading, setNodeLoading] = useState(false);
  const [openNodeDialog, setOpenNodeDialog] = useState(false);
  const [nodeForm, setNodeForm] = useState({
    node_name: '',
    node_type: 'supplier_tier1',
    tier_level: '1',
    legal_entity_name: '',
    tax_id: '',
    country_code: '',
    state_code: '',
    city: '',
    contact_person: '',
    contact_email: '',
    contact_phone: '',
    categories_supplied: '',
    annual_spend_usd: '',
    risk_level: 'unknown',
    risk_score: '0',
    parent_node_id: '',
    status: 'draft',
  });
  const [nodeTypeFilter, setNodeTypeFilter] = useState<string>('');
  const [tierFilter, setTierFilter] = useState<string>('');
  const [riskFilter, setRiskFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [nodesRes, graphRes, riskRes, heatmapRes, criticalRes] =
        await Promise.all([
          scmListNodes(orgId, {
            node_type: nodeTypeFilter || undefined,
            tier_level: tierFilter ? Number(tierFilter) : undefined,
            risk_level: riskFilter || undefined,
            status: statusFilter || undefined,
            page: pagination.page,
            limit: pagination.limit,
          }),
          scmGetTierGraph(orgId, { max_depth: 10 }),
          scmGetRiskSummary(orgId),
          scmGetHeatmap(orgId),
          scmGetCriticalPath(orgId),
        ]);
      setNodes(Array.isArray(nodesRes.data) ? nodesRes.data : []);
      setPagination((p) => ({
        ...p,
        total: nodesRes.total,
        total_pages: nodesRes.total_pages,
      }));
      setGraph(graphRes);
      setRiskSummary(riskRes);
      setHeatmap(heatmapRes);
      setCriticalPath(criticalRes);
    } catch (caught) {
      setError(apiErrorMessage(caught, 'Could not load supply chain data.'));
      toast.error(apiErrorMessage(caught, 'Failed to load data'));
    } finally {
      setLoading(false);
    }
  }, [orgId, nodeTypeFilter, tierFilter, riskFilter, statusFilter, pagination.page, pagination.limit]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  const openNodes = useMemo(() => {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const childrenMap = new Map<string, SupplyChainNode[]>();
    for (const n of nodes) {
      if (n.parent_node_id) {
        const arr = childrenMap.get(n.parent_node_id) || [];
        arr.push(n);
        childrenMap.set(n.parent_node_id, arr);
      }
    }
    const roots = nodes.filter((n) => !n.parent_node_id);
    return { roots, childrenMap, byId };
  }, [nodes]);

  const handleCreateNode = async () => {
    setNodeLoading(true);
    try {
      await scmCreateNode(orgId, {
        node_name: nodeForm.node_name,
        node_type: nodeForm.node_type,
        tier_level: Number(nodeForm.tier_level),
        legal_entity_name: nodeForm.legal_entity_name || undefined,
        tax_id: nodeForm.tax_id || undefined,
        country_code: nodeForm.country_code || undefined,
        state_code: nodeForm.state_code || undefined,
        city: nodeForm.city || undefined,
        contact_person: nodeForm.contact_person || undefined,
        contact_email: nodeForm.contact_email || undefined,
        contact_phone: nodeForm.contact_phone || undefined,
        categories_supplied: nodeForm.categories_supplied
          ? nodeForm.categories_supplied.split(',').map((s) => s.trim()).filter(Boolean)
          : undefined,
        annual_spend_usd: nodeForm.annual_spend_usd
          ? Number(nodeForm.annual_spend_usd)
          : undefined,
        risk_level: nodeForm.risk_level,
        risk_score: Number(nodeForm.risk_score),
        parent_node_id: nodeForm.parent_node_id || undefined,
        status: nodeForm.status,
      });
      toast.success('Supply chain node created');
      setOpenNodeDialog(false);
      setNodeForm({
        node_name: '',
        node_type: 'supplier_tier1',
        tier_level: '1',
        legal_entity_name: '',
        tax_id: '',
        country_code: '',
        state_code: '',
        city: '',
        contact_person: '',
        contact_email: '',
        contact_phone: '',
        categories_supplied: '',
        annual_spend_usd: '',
        risk_level: 'unknown',
        risk_score: '0',
        parent_node_id: '',
        status: 'draft',
      });
      void loadAll();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Failed to create node'));
    } finally {
      setNodeLoading(false);
    }
  };

  const handleAssessRisk = async (nodeId: string) => {
    const riskLevel = window.prompt('Risk level (low/medium/high/critical/unknown)');
    if (!riskLevel) return;
    const riskScore = window.prompt('Risk score (0-100)');
    if (!riskScore) return;
    try {
      await scmAssessRisk(orgId, nodeId, {
        risk_level: riskLevel,
        risk_score: Number(riskScore),
        risk_factors: {},
        assessment_notes: 'Manual assessment from dashboard',
        next_assessment_due: undefined,
      });
      toast.success('Risk assessment saved');
      void loadAll();
    } catch (caught) {
      toast.error(apiErrorMessage(caught, 'Risk assessment failed'));
    }
  };

  const tierIcon = (tier: number) => {
    switch (tier) {
      case 0: return 'B';
      case 1: return 'T1';
      case 2: return 'T2';
      case 3: return 'T3';
      default: return `T${tier}`;
    }
  };

  const renderTree = (node: SupplyChainNode, depth: number) => {
    const children = openNodes.childrenMap.get(node.id) || [];
    return (
      <Collapsible key={node.id} defaultOpen={depth <= 1}>
        <CollapsibleTrigger asChild>
          <TableRow className="group hover:bg-slate-50" style={{ paddingLeft: depth * 18 }}>
            <TableCell className="pb-3">
              <div className="flex items-center gap-2">
                <span className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold border ${
                  node.tier_level === 0 ? 'bg-blue-100 border-blue-300 text-blue-800' :
                  node.tier_level === 1 ? 'bg-emerald-100 border-emerald-300 text-emerald-800' :
                  'bg-slate-100 border-slate-300 text-slate-600'
                }`}>
                  {tierIcon(node.tier_level)}
                </span>
                <span className="font-medium text-slate-900 text-xs">{node.node_name}</span>
              </div>
              <div className="text-[10px] text-slate-500">
                {NODE_LABELS[node.node_type] || node.node_type} • {formatMoney(node.annual_spend_usd)}
              </div>
            </TableCell>
            <TableCell className="pb-3 text-slate-500 text-xs">{node.country_code || '—'}</TableCell>
            <TableCell className="pb-3">
              <Badge variant="outline" className={RISK_LABELS[node.risk_level]?.color}>
                {RISK_LABELS[node.risk_level]?.label ?? node.risk_level}
              </Badge>
            </TableCell>
            <TableCell className="pb-3">
              <Badge variant="outline" className={STATUS_LABELS[node.status]?.color}>
                {STATUS_LABELS[node.status]?.label ?? node.status}
              </Badge>
            </TableCell>
            <TableCell className="pb-3 text-right">
              <Button size="sm" onClick={() => handleAssessRisk(node.id)} variant="outline" className="h-6 p-1">
                Assess
              </Button>
              {children.length > 0 && (
                <Button size="sm" variant="ghost" className="h-6 p-1 ml-1" title="Toggle children">
                  {depth <= 1 ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                </Button>
              )}
            </TableCell>
          </TableRow>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <TableBody>
            {children.map((c) => renderTree(c, depth + 1))}
          </TableBody>
        </CollapsibleContent>
      </Collapsible>
    );
  };

  return (
    <div className="space-y-5">
      <Toaster position="top-right" richColors />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Multi-Tier Supply Chain Mapping</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Map tier-n supplier networks, visualize the tier graph, assess node risk,
            and identify critical-path exposure across your supply base.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => void loadAll()} disabled={loading}
            leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>
            Refresh
          </Button>
          <Button size="sm" onClick={() => setOpenNodeDialog(true)} leftIcon={<ArrowRight className="h-3.5 w-3.5" />}>
            Add Node
          </Button>
        </div>
      </header>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>
      )}

      {/* Risk summary cards */}
      {riskSummary && (
        <div className="grid gap-3 sm:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Total Nodes</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900">{riskSummary.total_nodes}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Critical Risk</p>
              <p className="mt-1 text-2xl font-semibold text-red-700">{riskSummary.critical_risk_nodes}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">High Risk</p>
              <p className="mt-1 text-2xl font-semibold text-orange-700">{riskSummary.high_risk_nodes}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-[10px] font-medium text-slate-500 uppercase tracking-wide">Critical Spend</p>
              <p className="mt-1 text-2xl font-semibold text-red-700">${formatMoney(riskSummary.critical_risk_spend_usd)}</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <Select value={nodeTypeFilter} onValueChange={(v) => { setNodeTypeFilter(v); setPagination((p) => ({ ...p, page: 1 })); }}>
          <SelectTrigger className="w-48"><SelectValue placeholder="Node type" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="">All</SelectItem>
            {Object.entries(NODE_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={tierFilter} onValueChange={(v) => { setTierFilter(v); setPagination((p) => ({ ...p, page: 1 })); }}>
          <SelectTrigger className="w-32"><SelectValue placeholder="Tier" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="">All</SelectItem>
            {[0, 1, 2, 3, 4].map((t) => <SelectItem key={t} value={String(t)}>{TIER_LABELS[t]}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={riskFilter} onValueChange={(v) => { setRiskFilter(v); setPagination((p) => ({ ...p, page: 1 })); }}>
          <SelectTrigger className="w-36"><SelectValue placeholder="Risk level" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="">All</SelectItem>
            {Object.entries(RISK_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPagination((p) => ({ ...p, page: 1 })); }}>
          <SelectTrigger className="w-36"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="">All</SelectItem>
            {Object.entries(STATUS_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Tier network tree */}
      <section className="border border-slate-200 rounded-lg bg-white p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900">Tier Network</h2>
          <p className="text-[10px] text-slate-500">{nodes.length} nodes across {openNodes.roots.length} root(s)</p>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-[10px] font-medium text-slate-500">Node</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500">Location</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500">Risk</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500">Status</TableHead>
                <TableHead className="text-[10px] font-medium text-slate-500 text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {openNodes.roots.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="pb-8 text-center text-slate-400 text-xs">
                    No supply chain nodes mapped yet. Add your first node to build the tier network.
                  </TableCell>
                </TableRow>
              )}
              {openNodes.roots.map((n) => renderTree(n, 0))}
            </TableBody>
          </Table>
        </div>
        {pagination.total > nodes.length && (
          <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
            <span>Showing {nodes.length} of {pagination.total} nodes</span>
            <div className="flex items-center gap-2">
              <Button size="sm" disabled={pagination.page === 1} onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}>Prev</Button>
              <Button size="sm" disabled={pagination.page >= pagination.total_pages} onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}>Next</Button>
            </div>
          </div>
        )}
      </section>

      {/* Risk heatmap */}
      {heatmap && (
        <section className="border border-slate-200 rounded-lg bg-white p-5 mt-4">
          <CardHeader>
            <CardTitle>Risk Heatmap (Tier × Risk)</CardTitle>
          </CardHeader>
          <CardContent className="p-4">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-[10px] font-medium text-slate-500">Tier \ Risk</TableHead>
                    {heatmap.risk_levels.map((r) => (
                      <TableHead key={r} className="text-[10px] font-medium text-slate-500 text-center">{r}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {heatmap.tiers.map((tier) => (
                    <TableRow key={tier}>
                      <TableCell className="pb-3 font-medium text-slate-900 text-xs">{TIER_LABELS[tier] ?? `Tier ${tier}`}</TableCell>
                      {heatmap.risk_levels.map((risk) => {
                        const cell = heatmap.matrix.find((m) => m.tier === tier && m.risk_level === risk);
                        const intensity = cell ? Math.min(100, (cell.avg_risk_score / 100) * 100) : 0;
                        return (
                          <TableCell key={risk} className={`text-center py-3 ${intensity > 0 ? `bg-red-${Math.min(100, Math.max(50, intensity))}` : 'bg-slate-50'}`}>
                            <span className="text-[10px] font-medium block">{cell ? cell.node_count : 0}</span>
                            <span className="text-[10px] text-slate-500 block">${formatMoney(cell ? cell.total_spend_usd : 0)}</span>
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </section>
      )}

      {/* Critical path */}
      {criticalPath && (
        <section className="border border-slate-200 rounded-lg bg-white p-5 mt-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Critical Path Exposure</h2>
            <p className="text-[10px] text-slate-500">{criticalPath.total_critical_nodes} critical nodes • {formatMoney(criticalPath.critical_spend_usd)} at risk</p>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-[10px] font-medium text-slate-500">Node</TableHead>
                  <TableHead className="text-[10px] font-medium text-slate-500">Type</TableHead>
                  <TableHead className="text-[10px] font-medium text-slate-500">Tier</TableHead>
                  <TableHead className="text-[10px] font-medium text-slate-500 text-right">Risk</TableHead>
                  <TableHead className="text-[10px] font-medium text-slate-500 text-right">Spend</TableHead>
                  <TableHead className="text-[10px] font-medium text-slate-500 text-right">Criticality</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {criticalPath.critical_nodes.map((n) => (
                  <TableRow key={n.id} className="group hover:bg-slate-50">
                    <TableCell className="pb-3 font-medium text-slate-900 text-xs">{n.node_name}</TableCell>
                    <TableCell className="pb-3 text-slate-500 text-xs">{NODE_LABELS[n.node_type] || n.node_type}</TableCell>
                    <TableCell className="pb-3 text-slate-500 text-xs">{TIER_LABELS[n.tier_level] ?? `Tier ${n.tier_level}`}</TableCell>
                    <TableCell className="pb-3 text-right">
                      <Badge variant="outline" className={RISK_LABELS[n.risk_level]?.color}>{RISK_LABELS[n.risk_level]?.label}</Badge>
                    </TableCell>
                    <TableCell className="pb-3 text-right font-mono text-slate-900 text-xs">{formatMoney(n.annual_spend_usd)}</TableCell>
                    <TableCell className="pb-3 text-right font-mono text-slate-900 text-xs">{n.criticality_score}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      )}

      {/* Add node dialog */}
      {openNodeDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setOpenNodeDialog(false)} />
          <Card className="relative w-full max-w-md mx-4 p-0">
            <CardHeader><CardTitle>Add Supply Chain Node</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-slate-700">Node Name</Label>
                  <Input value={nodeForm.node_name} onChange={(e) => setNodeForm({ ...nodeForm, node_name: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-slate-700">Node Type</Label>
                  <Select value={nodeForm.node_type} onValueChange={(v) => setNodeForm({ ...nodeForm, node_type: v })}>
                    <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(NODE_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-slate-700">Tier Level</Label>
                  <Select value={nodeForm.tier_level} onValueChange={(v) => setNodeForm({ ...nodeForm, tier_level: v })}>
                    <SelectTrigger><SelectValue placeholder="1" /></SelectTrigger>
                    <SelectContent>
                      {[0, 1, 2, 3, 4, 5].map((t) => <SelectItem key={t} value={String(t)}>{TIER_LABELS[t]}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-slate-700">Parent Node ID</Label>
                  <Input value={nodeForm.parent_node_id} onChange={(e) => setNodeForm({ ...nodeForm, parent_node_id: e.target.value })} placeholder="Optional UUID" />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-slate-700">Country</Label>
                  <Input value={nodeForm.country_code} onChange={(e) => setNodeForm({ ...nodeForm, country_code: e.target.value })} placeholder="US / IN" />
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-medium text-slate-700">Risk Level</Label>
                  <Select value={nodeForm.risk_level} onValueChange={(v) => setNodeForm({ ...nodeForm, risk_level: v })}>
                    <SelectTrigger><SelectValue placeholder="unknown" /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(RISK_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-medium text-slate-700">Annual Spend (USD)</Label>
                <Input value={nodeForm.annual_spend_usd} onChange={(e) => setNodeForm({ ...nodeForm, annual_spend_usd: e.target.value })} type="number" />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-medium text-slate-700">Risk Score (0-100)</Label>
                <Input value={nodeForm.risk_score} onChange={(e) => setNodeForm({ ...nodeForm, risk_score: e.target.value })} type="number" />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-medium text-slate-700">Status</Label>
                <Select value={nodeForm.status} onValueChange={(v) => setNodeForm({ ...nodeForm, status: v })}>
                  <SelectTrigger><SelectValue placeholder="draft" /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(STATUS_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
            <div className="border-t border-slate-200 p-4 flex justify-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setOpenNodeDialog(false)}>Cancel</Button>
              <Button size="sm" onClick={handleCreateNode} disabled={nodeLoading}>{nodeLoading ? 'Creating...' : 'Create Node'}</Button>
            </div>
          </Card>
        </div>
      )}

      <p className="text-[11px] text-slate-400">
        Nodes are organized by tier level (buyer = tier 0, direct suppliers = tier 1,
        sub-suppliers = tier 2+). A child node's tier must be one greater than its
        parent's tier to prevent cycles. Critical path scoring combines risk weight
        with annual spend exposure.
      </p>
    </div>
  );
}
