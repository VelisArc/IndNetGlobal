'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ScrollArea } from '@/components/ui/scroll-area';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import {
  Users, Building2, Award, FileText, Shield, AlertTriangle,
  Plus, Search, Filter, ChevronDown, ChevronUp, MoreHorizontal,
  Calendar, DollarSign, TrendingUp, TrendingDown, Clock,
  CheckCircle, XCircle, AlertCircle, Info, Eye, Edit, Trash2,
  Download, Upload, Settings, BarChart, PieChart, Target,
  Loader2, RefreshCw, Flag, Star, Heart, Zap, X
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

interface Supplier {
  id: string;
  name: string;
  legal_name?: string;
  category: string;
  tier: 'strategic' | 'preferred' | 'approved' | 'conditional' | 'blocked';
  status: 'active' | 'inactive' | 'pending' | 'suspended' | 'archived';
  country: string;
  city?: string;
  website?: string;
  contact_email?: string;
  contact_phone?: string;
  primary_contact?: string;
  annual_spend?: number;
  currency: string;
  payment_terms?: string;
  certifications: string[];
  tags: string[];
  risk_score?: number;
  performance_score?: number;
  created_at: string;
  updated_at: string;
}

interface Scorecard {
  id: string;
  supplier_id: string;
  supplier_name: string;
  period_start: string;
  period_end: string;
  type: 'quarterly' | 'annual' | 'project' | 'custom';
  status: 'draft' | 'published' | 'archived';
  overall_score: number;
  metrics: ScorecardMetric[];
  created_at: string;
  published_at?: string;
}

interface ScorecardMetric {
  category: 'quality' | 'delivery' | 'cost' | 'service' | 'innovation' | 'sustainability' | 'compliance';
  name: string;
  weight: number;
  target: number;
  actual: number;
  score: number;
  trend: 'improving' | 'stable' | 'declining';
}

interface Contract {
  id: string;
  supplier_id: string;
  supplier_name: string;
  contract_number: string;
  title: string;
  type: 'msa' | 'sla' | 'purchase' | 'service' | 'nda' | 'framework' | 'custom';
  status: 'draft' | 'active' | 'expired' | 'terminated' | 'renewal_pending';
  effective_date: string;
  expiration_date: string;
  value: number;
  currency: string;
  auto_renewal: boolean;
  renewal_notice_days: number;
  created_at: string;
}

interface Risk {
  id: string;
  supplier_id: string;
  supplier_name: string;
  title: string;
  category: 'financial' | 'operational' | 'compliance' | 'reputational' | 'geopolitical' | 'cyber' | 'esg' | 'other';
  severity: 'low' | 'medium' | 'high' | 'critical';
  likelihood: 'rare' | 'unlikely' | 'possible' | 'likely' | 'almost_certain';
  impact: 'negligible' | 'minor' | 'moderate' | 'major' | 'catastrophic';
  status: 'identified' | 'assessing' | 'mitigating' | 'monitoring' | 'closed';
  description: string;
  mitigation_plan: MitigationAction[];
  risk_score: number;
  identified_date: string;
  last_review_date?: string;
}

interface MitigationAction {
  id: string;
  action: string;
  owner: string;
  due_date: string;
  status: 'planned' | 'in_progress' | 'completed' | 'overdue';
  progress: number;
}

interface Qualification {
  id: string;
  supplier_id: string;
  supplier_name: string;
  name: string;
  type: 'initial' | 'renewal' | 'audit' | 'capability' | 'compliance' | 'financial' | 'quality' | 'custom';
  status: 'draft' | 'in_progress' | 'submitted' | 'under_review' | 'approved' | 'rejected' | 'expired';
  criteria: QualificationCriterion[];
  overall_result?: 'pass' | 'conditional' | 'fail';
  assessed_by?: string;
  assessed_at?: string;
  expiry_date?: string;
  created_at: string;
}

interface QualificationCriterion {
  name: string;
  description: string;
  weight: number;
  required: boolean;
  assessment?: {
    score: number;
    result: 'pass' | 'fail' | 'na';
    notes: string;
    evidence: string[];
  };
}

interface Onboarding {
  id: string;
  supplier_id: string;
  supplier_name: string;
  stage: 'initiated' | 'document_collection' | 'verification' | 'qualification' | 'contract_negotiation' | 'system_setup' | 'training' | 'go_live' | 'completed' | 'on_hold' | 'cancelled';
  tasks: OnboardingTask[];
  progress: number;
  started_at: string;
  target_completion?: string;
  completed_at?: string;
}

interface OnboardingTask {
  id: string;
  name: string;
  type: 'document' | 'approval' | 'system_setup' | 'training' | 'test_transaction' | 'meeting' | 'custom';
  status: 'pending' | 'in_progress' | 'completed' | 'blocked' | 'skipped';
  assignee?: string;
  due_date?: string;
  completed_at?: string;
  description?: string;
}

const tierColors = {
  strategic: 'bg-purple-100 text-purple-700',
  preferred: 'bg-blue-100 text-blue-700',
  approved: 'bg-emerald-100 text-emerald-700',
  conditional: 'bg-amber-100 text-amber-700',
  blocked: 'bg-red-100 text-red-700',
};

const statusColors = {
  active: 'bg-emerald-100 text-emerald-700',
  inactive: 'bg-slate-100 text-slate-700',
  pending: 'bg-amber-100 text-amber-700',
  suspended: 'bg-orange-100 text-orange-700',
  archived: 'bg-slate-100 text-slate-500',
};

const riskSeverityColors = {
  low: 'bg-emerald-100 text-emerald-700',
  medium: 'bg-amber-100 text-amber-700',
  high: 'bg-orange-100 text-orange-700',
  critical: 'bg-red-100 text-red-700',
};

const inr = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n || 0);

export default function SRMPage() {
  const [activeTab, setActiveTab] = useState<'suppliers' | 'scorecards' | 'contracts' | 'risks' | 'qualifications' | 'onboarding'>('suppliers');
  const [loading, setLoading] = useState(false);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [scorecards, setScorecards] = useState<Scorecard[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [risks, setRisks] = useState<Risk[]>([]);
  const [qualifications, setQualifications] = useState<Qualification[]>([]);
  const [onboardings, setOnboardings] = useState<Onboarding[]>([]);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [selectedScorecard, setSelectedScorecard] = useState<Scorecard | null>(null);
  const [selectedContract, setSelectedContract] = useState<Contract | null>(null);
  const [selectedRisk, setSelectedRisk] = useState<Risk | null>(null);
  const [selectedQualification, setSelectedQualification] = useState<Qualification | null>(null);
  const [selectedOnboarding, setSelectedOnboarding] = useState<Onboarding | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState({ tier: '', status: '', category: '' });
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createType, setCreateType] = useState<'supplier' | 'scorecard' | 'contract' | 'risk' | 'qualification' | 'onboarding'>('supplier');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [suppliersRes, scorecardsRes, contractsRes, risksRes, qualificationsRes, onboardingsRes] = await Promise.allSettled([
        apiGet('/private/srm/suppliers?organization_id=current&limit=100'),
        apiGet('/private/srm/scorecards?organization_id=current&limit=100'),
        apiGet('/private/srm/contracts?organization_id=current&limit=100'),
        apiGet('/private/srm/risks?organization_id=current&limit=100'),
        apiGet('/private/srm/qualifications?organization_id=current&limit=100'),
        apiGet('/private/srm/onboarding?organization_id=current&limit=100'),
      ]);

      if (suppliersRes.status === 'fulfilled') setSuppliers(suppliersRes.value.items || []);
      if (scorecardsRes.status === 'fulfilled') setScorecards(scorecardsRes.value.items || []);
      if (contractsRes.status === 'fulfilled') setContracts(contractsRes.value.items || []);
      if (risksRes.status === 'fulfilled') setRisks(risksRes.value.items || []);
      if (qualificationsRes.status === 'fulfilled') setQualifications(qualificationsRes.value.items || []);
      if (onboardingsRes.status === 'fulfilled') setOnboardings(onboardingsRes.value.items || []);
    } catch (error) {
      console.error('Failed to load SRM data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (data: any) => {
    try {
      let endpoint = '';
      switch (createType) {
        case 'supplier':
          endpoint = '/private/srm/suppliers';
          break;
        case 'scorecard':
          endpoint = '/private/srm/scorecards';
          break;
        case 'contract':
          endpoint = '/private/srm/contracts';
          break;
        case 'risk':
          endpoint = '/private/srm/risks';
          break;
        case 'qualification':
          endpoint = '/private/srm/qualifications';
          break;
        case 'onboarding':
          endpoint = '/private/srm/onboarding';
          break;
      }
      const payload = { ...data, organization_id: 'current' };
      if (createType === 'onboarding') {
        payload.target_go_live_date = data.target_completion
          ? new Date(data.target_completion).toISOString()
          : undefined;
        delete payload.target_completion;
        delete payload.supplier_name;
      }
      await apiPost(endpoint, payload);
      setShowCreateModal(false);
      loadData();
    } catch (error) {
      console.error('Failed to create:', error);
      alert('Failed to create. Please try again.');
    }
  };

  const filteredSuppliers = suppliers.filter(s =>
    s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.country.toLowerCase().includes(searchQuery.toLowerCase())
  ).filter(s => {
    if (filters.tier && s.tier !== filters.tier) return false;
    if (filters.status && s.status !== filters.status) return false;
    if (filters.category && s.category !== filters.category) return false;
    return true;
  });

  const categories = [...new Set(suppliers.map(s => s.category))];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Supplier Relationship Management</h1>
          <p className="text-slate-500">Manage suppliers, scorecards, contracts, risks & onboarding</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => loadData()} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> Refresh
          </Button>
          <Button onClick={() => { setCreateType(activeTab.slice(0, -1) as any); setShowCreateModal(true); }}>
            <Plus className="h-4 w-4 mr-2" /> New {activeTab.slice(0, -1).charAt(0).toUpperCase() + activeTab.slice(1, -1)}
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
          <TabsTrigger value="suppliers"><Users className="h-4 w-4 mr-2" />Suppliers</TabsTrigger>
          <TabsTrigger value="scorecards"><BarChart className="h-4 w-4 mr-2" />Scorecards</TabsTrigger>
          <TabsTrigger value="contracts"><FileText className="h-4 w-4 mr-2" />Contracts</TabsTrigger>
          <TabsTrigger value="risks"><Shield className="h-4 w-4 mr-2" />Risks</TabsTrigger>
          <TabsTrigger value="qualifications"><Award className="h-4 w-4 mr-2" />Qualifications</TabsTrigger>
          <TabsTrigger value="onboarding"><Target className="h-4 w-4 mr-2" />Onboarding</TabsTrigger>
        </TabsList>

        {/* Suppliers Tab */}
        <TabsContent value="suppliers" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Suppliers ({filteredSuppliers.length})</CardTitle>
              <div className="flex items-center gap-2">
                <Select value={filters.tier} onValueChange={v => setFilters({...filters, tier: v})}>
                  <SelectTrigger className="w-40"><SelectValue placeholder="All Tiers" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Tiers</SelectItem>
                    <SelectItem value="strategic">Strategic</SelectItem>
                    <SelectItem value="preferred">Preferred</SelectItem>
                    <SelectItem value="approved">Approved</SelectItem>
                    <SelectItem value="conditional">Conditional</SelectItem>
                    <SelectItem value="blocked">Blocked</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={filters.status} onValueChange={v => setFilters({...filters, status: v})}>
                  <SelectTrigger className="w-40"><SelectValue placeholder="All Status" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Status</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="suspended">Suspended</SelectItem>
                    <SelectItem value="archived">Archived</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={filters.category} onValueChange={v => setFilters({...filters, category: v})}>
                  <SelectTrigger className="w-48"><SelectValue placeholder="All Categories" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Categories</SelectItem>
                    {categories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Input placeholder="Search suppliers..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Supplier</TableHead>
                      <TableHead>Tier</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Location</TableHead>
                      <TableHead className="text-right">Annual Spend</TableHead>
                      <TableHead>Risk Score</TableHead>
                      <TableHead>Perf. Score</TableHead>
                      <TableHead>Certifications</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredSuppliers.map(supplier => (
                      <TableRow key={supplier.id} onClick={() => setSelectedSupplier(supplier)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-3">
                            <Avatar className="h-8 w-8">
                              <AvatarFallback className="bg-violet-100 text-violet-600">
                                {supplier.name.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <p>{supplier.name}</p>
                              <p className="text-xs text-slate-500">{supplier.legal_name || supplier.contact_email || 'No contact'}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge className={cn('text-xs', tierColors[supplier.tier])}>{supplier.tier}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge className={cn('text-xs', statusColors[supplier.status])}>{supplier.status}</Badge>
                        </TableCell>
                        <TableCell>{supplier.category}</TableCell>
                        <TableCell>{supplier.city ? `${supplier.city}, ${supplier.country}` : supplier.country}</TableCell>
                        <TableCell className="text-right font-mono">{inr(supplier.annual_spend || 0)}</TableCell>
                        <TableCell>
                          {supplier.risk_score !== undefined && (
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                                <div className="h-full bg-gradient-to-r from-emerald-500 via-amber-500 to-red-500" style={{ width: `${supplier.risk_score}%` }} />
                              </div>
                              <span className="text-sm font-mono w-12 text-right">{supplier.risk_score}</span>
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          {supplier.performance_score !== undefined && (
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                                <div className="h-full bg-emerald-500" style={{ width: `${supplier.performance_score}%` }} />
                              </div>
                              <span className="text-sm font-mono w-12 text-right">{supplier.performance_score}</span>
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {supplier.certifications.slice(0, 3).map(c => (
                              <Badge key={c} variant="outline" className="text-xs">{c}</Badge>
                            ))}
                            {supplier.certifications.length > 3 && (
                              <Badge variant="outline" className="text-xs">+{supplier.certifications.length - 3}</Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedSupplier(supplier); }}>
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); }}>
                              <Edit className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Scorecards Tab */}
        <TabsContent value="scorecards" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Supplier Scorecards ({scorecards.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Scorecard</TableHead>
                      <TableHead>Supplier</TableHead>
                      <TableHead>Period</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-center">Overall Score</TableHead>
                      <TableHead>Metrics</TableHead>
                      <TableHead>Published</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {scorecards.map(scorecard => (
                      <TableRow key={scorecard.id} onClick={() => setSelectedScorecard(scorecard)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{scorecard.id.slice(0, 8)}...</TableCell>
                        <TableCell>{scorecard.supplier_name}</TableCell>
                        <TableCell>{format(new Date(scorecard.period_start), 'MMM dd, yyyy')} - {format(new Date(scorecard.period_end), 'MMM dd, yyyy')}</TableCell>
                        <TableCell><Badge variant="outline">{scorecard.type}</Badge></TableCell>
                        <TableCell>
                          <Badge variant={scorecard.status === 'published' ? 'default' : scorecard.status === 'draft' ? 'secondary' : 'outline'}>{scorecard.status}</Badge>
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="flex items-center justify-center gap-2">
                            <div className="w-16 h-16 rounded-full border-4 border-violet-200 flex items-center justify-center">
                              <span className="text-xl font-bold text-violet-600">{scorecard.overall_score}</span>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>{scorecard.metrics.length} metrics</TableCell>
                        <TableCell>{scorecard.published_at ? format(new Date(scorecard.published_at), 'MMM dd, yyyy') : '-'}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedScorecard(scorecard); }}><Eye className="h-4 w-4" /></Button>
                            {scorecard.status === 'draft' && <Button variant="ghost" size="icon" onClick={e => e.stopPropagation()}><CheckCircle className="h-4 w-4 text-emerald-600" /></Button>}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Contracts Tab */}
        <TabsContent value="contracts" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Supplier Contracts ({contracts.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Contract</TableHead>
                      <TableHead>Supplier</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Period</TableHead>
                      <TableHead className="text-right">Value</TableHead>
                      <TableHead>Auto Renewal</TableHead>
                      <TableHead>Days to Expiry</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {contracts.map(contract => {
                      const daysToExpiry = Math.ceil((new Date(contract.expiration_date).getTime() - Date.now()) / 86400000);
                      return (
                        <TableRow key={contract.id} onClick={() => setSelectedContract(contract)} className="cursor-pointer hover:bg-slate-50">
                          <TableCell className="font-medium">{contract.contract_number}</TableCell>
                          <TableCell>{contract.supplier_name}</TableCell>
                          <TableCell><Badge variant="outline">{contract.type}</Badge></TableCell>
                          <TableCell>
                            <Badge variant={
                              contract.status === 'active' ? 'default' :
                              contract.status === 'expired' ? 'destructive' :
                              contract.status === 'renewal_pending' ? 'secondary' : 'outline'
                            }>{contract.status}</Badge>
                          </TableCell>
                          <TableCell>{format(new Date(contract.effective_date), 'MMM dd, yyyy')} - {format(new Date(contract.expiration_date), 'MMM dd, yyyy')}</TableCell>
                          <TableCell className="text-right font-mono">{inr(contract.value)}</TableCell>
                          <TableCell>{contract.auto_renewal ? 'Yes' : 'No'}</TableCell>
                          <TableCell className={daysToExpiry < 30 ? 'text-red-600 font-medium' : daysToExpiry < 90 ? 'text-amber-600' : ''}>
                            {daysToExpiry > 0 ? `${daysToExpiry} days` : 'Expired'}
                          </TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedContract(contract); }}><Eye className="h-4 w-4" /></Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Risks Tab */}
        <TabsContent value="risks" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Supplier Risks ({risks.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Risk</TableHead>
                      <TableHead>Supplier</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Severity</TableHead>
                      <TableHead>Likelihood</TableHead>
                      <TableHead>Impact</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Risk Score</TableHead>
                      <TableHead>Identified</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {risks.map(risk => (
                      <TableRow key={risk.id} onClick={() => setSelectedRisk(risk)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium max-w-xs truncate">{risk.title}</TableCell>
                        <TableCell>{risk.supplier_name}</TableCell>
                        <TableCell><Badge variant="outline">{risk.category}</Badge></TableCell>
                        <TableCell><Badge className={cn(riskSeverityColors[risk.severity])}>{risk.severity}</Badge></TableCell>
                        <TableCell><Badge variant="outline">{risk.likelihood}</Badge></TableCell>
                        <TableCell><Badge variant="outline">{risk.impact}</Badge></TableCell>
                        <TableCell><Badge variant={
                          risk.status === 'mitigating' ? 'default' :
                          risk.status === 'monitoring' ? 'secondary' :
                          risk.status === 'closed' ? 'outline' : 'secondary'
                        }>{risk.status}</Badge></TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className="w-24 h-2 bg-slate-200 rounded-full overflow-hidden">
                              <div className="h-full bg-gradient-to-r from-emerald-500 via-amber-500 to-red-500" style={{ width: `${risk.risk_score}%` }} />
                            </div>
                            <span className="text-sm font-mono">{risk.risk_score}</span>
                          </div>
                        </TableCell>
                        <TableCell>{format(new Date(risk.identified_date), 'MMM dd, yyyy')}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedRisk(risk); }}><Eye className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Qualifications Tab */}
        <TabsContent value="qualifications" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Supplier Qualifications ({qualifications.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Qualification</TableHead>
                      <TableHead>Supplier</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Criteria</TableHead>
                      <TableHead>Result</TableHead>
                      <TableHead>Assessed</TableHead>
                      <TableHead>Expiry</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {qualifications.map(q => (
                      <TableRow key={q.id} onClick={() => setSelectedQualification(q)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{q.name}</TableCell>
                        <TableCell>{q.supplier_name}</TableCell>
                        <TableCell><Badge variant="outline">{q.type}</Badge></TableCell>
                        <TableCell>
                          <Badge variant={
                            q.status === 'approved' ? 'default' :
                            q.status === 'rejected' ? 'destructive' :
                            q.status === 'in_progress' || q.status === 'under_review' ? 'secondary' : 'outline'
                          }>{q.status}</Badge>
                        </TableCell>
                        <TableCell>{q.criteria.length} criteria</TableCell>
                        <TableCell>
                          {q.overall_result && (
                            <Badge variant={q.overall_result === 'pass' ? 'default' : q.overall_result === 'conditional' ? 'secondary' : 'destructive'}>
                              {q.overall_result}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>{q.assessed_at ? format(new Date(q.assessed_at), 'MMM dd, yyyy') : '-'}</TableCell>
                        <TableCell>{q.expiry_date ? format(new Date(q.expiry_date), 'MMM dd, yyyy') : '-'}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedQualification(q); }}><Eye className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Onboarding Tab */}
        <TabsContent value="onboarding" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Supplier Onboarding ({onboardings.length})</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-4">
                {onboardings.map(onboarding => (
                  <Card key={onboarding.id} className="hover:shadow-md transition-shadow" onClick={() => setSelectedOnboarding(onboarding)}>
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-4">
                          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-100">
                            <Target className="h-6 w-6 text-violet-600" />
                          </div>
                          <div>
                            <h4 className="font-medium text-slate-900">{onboarding.supplier_name}</h4>
                            <p className="text-sm text-slate-500">Stage: {onboarding.stage.replace('_', ' ').toUpperCase()}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <div className="text-right">
                            <div className="flex items-center justify-end gap-2">
                              <span className="text-sm font-medium text-slate-900">{onboarding.progress}%</span>
                              <div className="w-32 h-2 bg-slate-200 rounded-full overflow-hidden">
                                <div className="h-full bg-violet-600" style={{ width: `${onboarding.progress}%` }} />
                              </div>
                            </div>
                          </div>
                          <Badge variant={onboarding.stage === 'completed' ? 'default' : 'secondary'}>{onboarding.stage}</Badge>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between">
                        <div className="flex items-center gap-4 text-sm text-slate-500">
                          <span><Calendar className="h-4 w-4 mr-1" /> Started: {format(new Date(onboarding.started_at), 'MMM dd, yyyy')}</span>
                          {onboarding.target_completion && <span><Flag className="h-4 w-4 mr-1" /> Target: {format(new Date(onboarding.target_completion), 'MMM dd, yyyy')}</span>}
                          {onboarding.completed_at && <span><CheckCircle className="h-4 w-4 mr-1 text-emerald-600" /> Completed: {format(new Date(onboarding.completed_at), 'MMM dd, yyyy')}</span>}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-slate-500">{onboarding.tasks.filter(t => t.status === 'completed').length}/{onboarding.tasks.length} tasks</span>
                          <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedOnboarding(onboarding); }}><Eye className="h-4 w-4" /></Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Detail Modals */}
      {selectedSupplier && (
        <SupplierDetailModal supplier={selectedSupplier} onClose={() => setSelectedSupplier(null)} />
      )}
      {selectedScorecard && (
        <ScorecardDetailModal scorecard={selectedScorecard} onClose={() => setSelectedScorecard(null)} />
      )}
      {selectedContract && (
        <ContractDetailModal contract={selectedContract} onClose={() => setSelectedContract(null)} />
      )}
      {selectedRisk && (
        <RiskDetailModal risk={selectedRisk} onClose={() => setSelectedRisk(null)} />
      )}
      {selectedQualification && (
        <QualificationDetailModal qualification={selectedQualification} onClose={() => setSelectedQualification(null)} />
      )}
      {selectedOnboarding && (
        <OnboardingDetailModal onboarding={selectedOnboarding} onClose={() => setSelectedOnboarding(null)} />
      )}

      {/* Create Modal */}
      {showCreateModal && (
        <CreateModal type={createType} onClose={() => setShowCreateModal(false)} onSubmit={handleCreate} />
      )}
    </div>
  );
}

// Detail Modal Components
function SupplierDetailModal({ supplier, onClose }: { supplier: Supplier; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16">
              <AvatarFallback className="bg-violet-100 text-violet-600 text-2xl">{supplier.name.charAt(0).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div>
              <h2 className="text-2xl font-bold">{supplier.name}</h2>
              <p className="text-slate-500">{supplier.legal_name || 'No legal name'}</p>
              <div className="flex items-center gap-4 mt-2">
                <Badge className={cn(tierColors[supplier.tier])}>{supplier.tier}</Badge>
                <Badge className={cn(statusColors[supplier.status])}>{supplier.status}</Badge>
              </div>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="scorecards">Scorecards</TabsTrigger>
            <TabsTrigger value="contracts">Contracts</TabsTrigger>
            <TabsTrigger value="risks">Risks</TabsTrigger>
            <TabsTrigger value="qualifications">Qualifications</TabsTrigger>
            <TabsTrigger value="onboarding">Onboarding</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Annual Spend" value={inr(supplier.annual_spend || 0)} icon={<DollarSign className="h-5 w-5" />} />
              <StatCard label="Risk Score" value={supplier.risk_score !== undefined ? `${supplier.risk_score}` : 'N/A'} icon={<AlertTriangle className="h-5 w-5" />} />
              <StatCard label="Performance" value={supplier.performance_score !== undefined ? `${supplier.performance_score}%` : 'N/A'} icon={<TrendingUp className="h-5 w-5" />} />
              <StatCard label="Payment Terms" value={supplier.payment_terms || 'Not set'} icon={<Clock className="h-5 w-5" />} />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader><CardTitle>Contact Information</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  <p><strong>Email:</strong> {supplier.contact_email || 'Not provided'}</p>
                  <p><strong>Phone:</strong> {supplier.contact_phone || 'Not provided'}</p>
                  <p><strong>Primary Contact:</strong> {supplier.primary_contact || 'Not provided'}</p>
                  <p><strong>Website:</strong> {supplier.website || 'Not provided'}</p>
                  <p><strong>Location:</strong> {supplier.city ? `${supplier.city}, ` : ''}{supplier.country}</p>
                </CardContent>
              </Card>
              <Card>
                <CardHeader><CardTitle>Certifications & Tags</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    {supplier.certifications.map(c => <Badge key={c} variant="outline">{c}</Badge>)}
                  </div>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {supplier.tags.map(t => <Badge key={t} variant="secondary">{t}</Badge>)}
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="scorecards">
            <p className="text-slate-500 text-center py-8">Scorecard history for this supplier</p>
          </TabsContent>
          <TabsContent value="contracts">
            <p className="text-slate-500 text-center py-8">Contracts for this supplier</p>
          </TabsContent>
          <TabsContent value="risks">
            <p className="text-slate-500 text-center py-8">Risks for this supplier</p>
          </TabsContent>
          <TabsContent value="qualifications">
            <p className="text-slate-500 text-center py-8">Qualifications for this supplier</p>
          </TabsContent>
          <TabsContent value="onboarding">
            <p className="text-slate-500 text-center py-8">Onboarding for this supplier</p>
          </TabsContent>
        </Tabs>
      </div>
    </Modal>
  );
}

function ScorecardDetailModal({ scorecard, onClose }: { scorecard: Scorecard; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">Scorecard: {scorecard.supplier_name}</h2>
            <p className="text-slate-500">{format(new Date(scorecard.period_start), 'MMM dd, yyyy')} - {format(new Date(scorecard.period_end), 'MMM dd, yyyy')}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Overall Score" value={scorecard.overall_score} icon={<Award className="h-5 w-5" />} />
          <StatCard label="Type" value={scorecard.type} icon={<FileText className="h-5 w-5" />} />
          <StatCard label="Status" value={scorecard.status} icon={<Badge className="h-5 w-5" />} />
          <StatCard label="Metrics" value={scorecard.metrics.length} icon={<BarChart className="h-5 w-5" />} />
        </div>

        <Card>
          <CardHeader><CardTitle>Metrics Breakdown</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Category</TableHead>
                  <TableHead>Metric</TableHead>
                  <TableHead className="text-right">Weight</TableHead>
                  <TableHead className="text-right">Target</TableHead>
                  <TableHead className="text-right">Actual</TableHead>
                  <TableHead className="text-right">Score</TableHead>
                  <TableHead>Trend</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {scorecard.metrics.map((metric, i) => (
                  <TableRow key={i}>
                    <TableCell><Badge variant="outline" className="capitalize">{metric.category}</Badge></TableCell>
                    <TableCell className="font-medium">{metric.name}</TableCell>
                    <TableCell className="text-right font-mono">{(metric.weight * 100).toFixed(0)}%</TableCell>
                    <TableCell className="text-right font-mono">{metric.target}</TableCell>
                    <TableCell className="text-right font-mono">{metric.actual}</TableCell>
                    <TableCell className="text-right font-bold text-lg">{metric.score}</TableCell>
                    <TableCell>
                      <Badge variant={metric.trend === 'improving' ? 'default' : metric.trend === 'declining' ? 'destructive' : 'secondary'}>
                        {metric.trend === 'improving' && <TrendingUp className="h-3 w-3 mr-1" />}
                        {metric.trend === 'declining' && <TrendingDown className="h-3 w-3 mr-1" />}
                        {metric.trend}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </Modal>
  );
}

function ContractDetailModal({ contract, onClose }: { contract: Contract; onClose: () => void }) {
  const daysToExpiry = Math.ceil((new Date(contract.expiration_date).getTime() - Date.now()) / 86400000);
  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{contract.title}</h2>
            <p className="text-slate-500">{contract.contract_number} • {contract.supplier_name}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Value" value={inr(contract.value)} icon={<DollarSign className="h-5 w-5" />} />
          <StatCard label="Type" value={contract.type} icon={<FileText className="h-5 w-5" />} />
          <StatCard label="Status" value={contract.status} icon={<Badge className="h-5 w-5" />} />
          <StatCard label="Days to Expiry" value={daysToExpiry > 0 ? `${daysToExpiry} days` : 'Expired'} icon={<Calendar className="h-5 w-5" />} />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Contract Details</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <p><strong>Effective:</strong> {format(new Date(contract.effective_date), 'MMM dd, yyyy')}</p>
              <p><strong>Expires:</strong> {format(new Date(contract.expiration_date), 'MMM dd, yyyy')}</p>
              <p><strong>Currency:</strong> {contract.currency}</p>
              <p><strong>Auto Renewal:</strong> {contract.auto_renewal ? 'Yes' : 'No'}</p>
              <p><strong>Renewal Notice:</strong> {contract.renewal_notice_days} days</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Actions</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <Button variant="outline" className="w-full">View Document</Button>
              <Button variant="outline" className="w-full" disabled={contract.status !== 'active' || !contract.auto_renewal}>Renew Contract</Button>
              <Button variant="outline" className="w-full">Amend</Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </Modal>
  );
}

function RiskDetailModal({ risk, onClose }: { risk: Risk; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <h2 className="text-2xl font-bold">{risk.title}</h2>
              <Badge className={cn(riskSeverityColors[risk.severity])}>{risk.severity.toUpperCase()}</Badge>
            </div>
            <p className="text-slate-500">{risk.supplier_name} • {risk.category}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Risk Score" value={risk.risk_score} icon={<AlertTriangle className="h-5 w-5" />} />
          <StatCard label="Likelihood" value={risk.likelihood} icon={<TrendingUp className="h-5 w-5" />} />
          <StatCard label="Impact" value={risk.impact} icon={<TrendingDown className="h-5 w-5" />} />
          <StatCard label="Status" value={risk.status} icon={<Shield className="h-5 w-5" />} />
        </div>

        <Card>
          <CardHeader><CardTitle>Description</CardTitle></CardHeader>
          <CardContent><p className="text-slate-600">{risk.description}</p></CardContent>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Mitigation Plan</CardTitle>
            <Badge>{risk.mitigation_plan.length} actions</Badge>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Action</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Progress</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {risk.mitigation_plan.map((action, i) => (
                  <TableRow key={i}>
                    <TableCell>{action.action}</TableCell>
                    <TableCell>{action.owner}</TableCell>
                    <TableCell>{format(new Date(action.due_date), 'MMM dd, yyyy')}</TableCell>
                    <TableCell>
                      <Badge variant={
                        action.status === 'completed' ? 'default' :
                        action.status === 'in_progress' ? 'secondary' :
                        action.status === 'overdue' ? 'destructive' : 'outline'
                      }>{action.status}</Badge>
                    </TableCell>
                    <TableCell>
                      <div className="w-32 h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div className="h-full bg-violet-600" style={{ width: `${action.progress}%` }} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </Modal>
  );
}

function QualificationDetailModal({ qualification, onClose }: { qualification: Qualification; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{qualification.name}</h2>
            <p className="text-slate-500">{qualification.supplier_name} • {qualification.type}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Status" value={qualification.status} icon={<Badge className="h-5 w-5" />} />
          <StatCard label="Result" value={qualification.overall_result || 'Pending'} icon={<Award className="h-5 w-5" />} />
          <StatCard label="Criteria" value={qualification.criteria.length} icon={<FileText className="h-5 w-5" />} />
          <StatCard label="Type" value={qualification.type} icon={<Target className="h-5 w-5" />} />
        </div>

        <Card>
          <CardHeader><CardTitle>Assessment Criteria</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Criterion</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Weight</TableHead>
                  <TableHead>Required</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead>Notes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {qualification.criteria.map((c, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell className="text-sm text-slate-600">{c.description}</TableCell>
                    <TableCell className="text-right font-mono">{(c.weight * 100).toFixed(0)}%</TableCell>
                    <TableCell>{c.required ? 'Yes' : 'No'}</TableCell>
                    <TableCell className="text-right">
                      {c.assessment ? `${c.assessment.score}` : '-'}
                    </TableCell>
                    <TableCell>
                      {c.assessment && (
                        <Badge variant={c.assessment.result === 'pass' ? 'default' : c.assessment.result === 'fail' ? 'destructive' : 'secondary'}>
                          {c.assessment.result}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-slate-600">{c.assessment?.notes || '-'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </Modal>
  );
}

function OnboardingDetailModal({ onboarding, onClose }: { onboarding: Onboarding; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{onboarding.supplier_name}</h2>
            <p className="text-slate-500">Stage: {onboarding.stage.replace('_', ' ').toUpperCase()}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex-1">
            <div className="flex items-center justify-between mb-1">
              <span className="font-medium">Progress</span>
              <span className="font-bold text-violet-600">{onboarding.progress}%</span>
            </div>
            <div className="h-4 bg-slate-200 rounded-full overflow-hidden">
              <div className="h-full bg-violet-600" style={{ width: `${onboarding.progress}%` }} />
            </div>
          </div>
          <Badge variant={onboarding.stage === 'completed' ? 'default' : 'secondary'} className="text-lg px-4 py-2">
            {onboarding.stage}
          </Badge>
        </div>

        <Card>
          <CardHeader><CardTitle>Onboarding Tasks</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Task</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Assignee</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Completed</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {onboarding.tasks.map((task, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-medium">{task.name}</TableCell>
                    <TableCell><Badge variant="outline">{task.type}</Badge></TableCell>
                    <TableCell>{task.assignee || '-'}</TableCell>
                    <TableCell>{task.due_date ? format(new Date(task.due_date), 'MMM dd, yyyy') : '-'}</TableCell>
                    <TableCell>
                      <Badge variant={
                        task.status === 'completed' ? 'default' :
                        task.status === 'in_progress' ? 'secondary' :
                        task.status === 'blocked' ? 'destructive' : 'outline'
                      }>{task.status}</Badge>
                    </TableCell>
                    <TableCell>{task.completed_at ? format(new Date(task.completed_at), 'MMM dd, yyyy') : '-'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </Modal>
  );
}

// Create Modal
function CreateModal({ type, onClose, onSubmit }: { type: string; onClose: () => void; onSubmit: (data: any) => void }) {
  const [formData, setFormData] = useState<any>({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    await onSubmit(formData);
    setSubmitting(false);
  };

  const fields: Record<string, any[]> = {
    supplier: [
      { name: 'name', label: 'Supplier Name', type: 'text', required: true },
      { name: 'legal_name', label: 'Legal Name', type: 'text' },
      { name: 'category', label: 'Category', type: 'select', options: ['Raw Materials', 'Components', 'Services', 'MRO', 'IT', 'Logistics', 'Other'], required: true },
      { name: 'tier', label: 'Tier', type: 'select', options: ['strategic', 'preferred', 'approved', 'conditional', 'blocked'], required: true },
      { name: 'status', label: 'Status', type: 'select', options: ['active', 'inactive', 'pending', 'suspended', 'archived'], required: true },
      { name: 'country', label: 'Country', type: 'text', required: true },
      { name: 'city', label: 'City', type: 'text' },
      { name: 'website', label: 'Website', type: 'url' },
      { name: 'contact_email', label: 'Contact Email', type: 'email' },
      { name: 'contact_phone', label: 'Contact Phone', type: 'tel' },
      { name: 'primary_contact', label: 'Primary Contact', type: 'text' },
      { name: 'annual_spend', label: 'Annual Spend', type: 'number' },
      { name: 'currency', label: 'Currency', type: 'select', options: ['INR', 'USD', 'EUR', 'GBP'], default: 'INR' },
      { name: 'payment_terms', label: 'Payment Terms', type: 'text' },
    ],
    scorecard: [
      { name: 'supplier_id', label: 'Supplier ID', type: 'text', required: true },
      { name: 'supplier_name', label: 'Supplier Name', type: 'text', required: true },
      { name: 'period_start', label: 'Period Start', type: 'date', required: true },
      { name: 'period_end', label: 'Period End', type: 'date', required: true },
      { name: 'type', label: 'Type', type: 'select', options: ['quarterly', 'annual', 'project', 'custom'], required: true },
    ],
    contract: [
      { name: 'supplier_id', label: 'Supplier ID', type: 'text', required: true },
      { name: 'supplier_name', label: 'Supplier Name', type: 'text', required: true },
      { name: 'contract_number', label: 'Contract Number', type: 'text', required: true },
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'type', label: 'Type', type: 'select', options: ['msa', 'sla', 'purchase', 'service', 'nda', 'framework', 'custom'], required: true },
      { name: 'effective_date', label: 'Effective Date', type: 'date', required: true },
      { name: 'expiration_date', label: 'Expiration Date', type: 'date', required: true },
      { name: 'value', label: 'Value', type: 'number', required: true },
      { name: 'currency', label: 'Currency', type: 'select', options: ['INR', 'USD', 'EUR', 'GBP'], default: 'INR' },
      { name: 'auto_renewal', label: 'Auto Renewal', type: 'checkbox' },
      { name: 'renewal_notice_days', label: 'Renewal Notice (days)', type: 'number', default: 30 },
    ],
    risk: [
      { name: 'supplier_id', label: 'Supplier ID', type: 'text', required: true },
      { name: 'supplier_name', label: 'Supplier Name', type: 'text', required: true },
      { name: 'title', label: 'Risk Title', type: 'text', required: true },
      { name: 'category', label: 'Category', type: 'select', options: ['financial', 'operational', 'compliance', 'reputational', 'geopolitical', 'cyber', 'esg', 'other'], required: true },
      { name: 'severity', label: 'Severity', type: 'select', options: ['low', 'medium', 'high', 'critical'], required: true },
      { name: 'likelihood', label: 'Likelihood', type: 'select', options: ['rare', 'unlikely', 'possible', 'likely', 'almost_certain'], required: true },
      { name: 'impact', label: 'Impact', type: 'select', options: ['negligible', 'minor', 'moderate', 'major', 'catastrophic'], required: true },
      { name: 'description', label: 'Description', type: 'textarea', required: true },
    ],
    qualification: [
      { name: 'supplier_id', label: 'Supplier ID', type: 'text', required: true },
      { name: 'supplier_name', label: 'Supplier Name', type: 'text', required: true },
      { name: 'name', label: 'Qualification Name', type: 'text', required: true },
      { name: 'type', label: 'Type', type: 'select', options: ['initial', 'renewal', 'audit', 'capability', 'compliance', 'financial', 'quality', 'custom'], required: true },
      { name: 'criteria', label: 'Criteria (JSON)', type: 'textarea', required: true },
    ],
    onboarding: [
      { name: 'supplier_id', label: 'Supplier ID', type: 'text', required: true },
      { name: 'supplier_name', label: 'Supplier Name', type: 'text', required: true },
      { name: 'target_completion', label: 'Target Completion', type: 'date' },
    ],
  };

  const typeFields = fields[type] || [];

  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        <h2 className="text-xl font-bold">Create {type.charAt(0).toUpperCase() + type.slice(1)}</h2>
        {typeFields.map(field => (
          <div key={field.name} className="space-y-1">
            <label className="block text-sm font-medium">{field.label}{field.required && <span className="text-red-500 ml-1">*</span>}</label>
            {field.type === 'select' ? (
              <Select value={formData[field.name] || field.default || ''} onValueChange={v => setFormData({...formData, [field.name]: v})}>
                <SelectTrigger><SelectValue placeholder={field.placeholder || `Select ${field.label}`} /></SelectTrigger>
                <SelectContent>
                  {field.options?.map((opt: string) => <SelectItem key={opt} value={opt}>{opt}</SelectItem>)}
                </SelectContent>
              </Select>
            ) : field.type === 'textarea' ? (
              <Textarea value={formData[field.name] || ''} onChange={e => setFormData({...formData, [field.name]: e.target.value})} rows={4} />
            ) : field.type === 'checkbox' ? (
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={formData[field.name] || false} onChange={e => setFormData({...formData, [field.name]: e.target.checked})} />
                <span>{field.label}</span>
              </label>
            ) : (
              <Input type={field.type} value={formData[field.name] || field.default || ''} onChange={e => setFormData({...formData, [field.name]: e.target.value})} placeholder={field.placeholder} />
            )}
          </div>
        ))}
        <div className="flex justify-end gap-2 pt-4 border-t">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button type="submit" disabled={submitting}>{submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function StatCard({ label, value, icon }: { label: string; value: string | number; icon: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-500">{label}</p>
            <p className="text-2xl font-bold text-slate-900">{value}</p>
          </div>
          <div className="p-2 bg-violet-100 rounded-lg">{icon}</div>
        </div>
      </CardContent>
    </Card>
  );
}
