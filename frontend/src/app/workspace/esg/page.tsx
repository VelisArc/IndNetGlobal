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
import { ScrollArea } from '@/components/ui/scroll-area';
import { Textarea } from '@/components/ui/textarea';
import { apiGet, apiPost } from '@/lib/api';
import {
  Leaf, RefreshCw, Plus, Search, Filter, ChevronDown, ChevronUp,
  MoreHorizontal, Settings, Play, Pause, RotateCcw, Trash2, Edit, Eye,
  Download, Upload, Cloud, Server, Zap, Shield, Link, Unlink, Wrench,
  Monitor, Activity, Loader2, CheckCircle, AlertCircle, XCircle, Clock,
  FileCheck, FileX, FileQuestion, Search as SearchIcon, Zap as ZapIcon,
  Brain, Cpu, Layers, Box, Check, X, AlertTriangle, Info, BarChart,
  ChevronRight, ChevronLeft, Expand, Minimize, Copy, Clipboard,
  TrendingUp, TrendingDown, PieChart, Globe, Factory, Wind, Sun,
  Recycle, TreePine, Droplets, Leaf as Co2, Award, Target, Flag, Calendar, FileText
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

interface ESGAssessment {
  id: string;
  supplier_id?: string;
  supplier_name?: string;
  assessment_date: string;
  frameworks: string[];
  status: 'not_started' | 'in_progress' | 'submitted' | 'under_review' | 'approved' | 'rejected' | 'expired';
  metrics: ESGMetric[];
  overall_score?: number;
  submitted_by?: string;
  submitted_at?: string;
  reviewed_by?: string;
  reviewed_at?: string;
  review_comments?: string;
  created_at: string;
  updated_at: string;
}

interface ESGMetric {
  category: 'environmental' | 'social' | 'governance';
  type: string;
  name: string;
  value: number;
  unit: string;
  target?: number;
  benchmark?: number;
  weight: number;
  score?: number;
}

interface CarbonEmission {
  id: string;
  scope: 'scope1' | 'scope2' | 'scope3';
  source: string;
  period_start: string;
  period_end: string;
  activity_amount: number;
  activity_unit: string;
  emission_factor: number;
  emission_factor_source: string;
  co2e_tonnes: number;
  verified: boolean;
  created_at: string;
}

interface CarbonCredit {
  id: string
  project_id: string;
  project_name: string;
  credit_type: 'verra_vcs' | 'gold_standard' | 'cdm' | 'car' | 'acr' | 'custom';
  quantity_tonnes: number;
  available_quantity: number;
  price_per_tonne?: number;
  currency: string;
  status: 'available' | 'retired' | 'expired' | 'pending' | 'cancelled';
  vintage?: string;
  certification_documents?: string[];
  retirement_reason?: string;
  retirement_date?: string;
  created_at: string;
}

interface ESGReport {
  id: string;
  framework: string;
  period_start: string;
  period_end: string;
  format: 'pdf' | 'excel' | 'json' | 'xbrl';
  status: 'generating' | 'completed' | 'failed';
  download_url?: string;
  created_at: string;
}

const frameworkLabels: Record<string, string> = {
  GRI: 'GRI Standards',
  SASB: 'SASB',
  TCFD: 'TCFD',
  CDP: 'CDP',
  UNGC: 'UN Global Compact',
  ISSB: 'ISSB',
  ESRS: 'ESRS',
  custom: 'Custom Framework',
};

const frameworkLabel = (framework: string) => frameworkLabels[framework] || frameworkLabels[framework.toUpperCase()] || framework.toUpperCase();

const categoryColors = {
  environmental: 'bg-emerald-100 text-emerald-700',
  social: 'bg-blue-100 text-blue-700',
  governance: 'bg-purple-100 text-purple-700',
};

const scopeColors = {
  scope1: 'bg-red-100 text-red-700',
  scope2: 'bg-amber-100 text-amber-700',
  scope3: 'bg-blue-100 text-blue-700',
};

const creditStatusColors = {
  available: 'bg-emerald-100 text-emerald-700',
  retired: 'bg-slate-100 text-slate-700',
  expired: 'bg-red-100 text-red-700',
  pending: 'bg-amber-100 text-amber-700',
  cancelled: 'bg-slate-100 text-slate-700',
};

export default function ESGPage() {
  const [activeTab, setActiveTab] = useState<'assessments' | 'carbon' | 'credits' | 'reports' | 'benchmark'>('assessments');
  const [loading, setLoading] = useState(false);
  const [assessments, setAssessments] = useState<ESGAssessment[]>([]);
  const [emissions, setEmissions] = useState<CarbonEmission[]>([]);
  const [credits, setCredits] = useState<CarbonCredit[]>([]);
  const [reports, setReports] = useState<ESGReport[]>([]);
  const [benchmarkData, setBenchmarkData] = useState<any>(null);
  const [selectedAssessment, setSelectedAssessment] = useState<ESGAssessment | null>(null);
  const [selectedEmission, setSelectedEmission] = useState<CarbonEmission | null>(null);
  const [selectedCredit, setSelectedCredit] = useState<CarbonCredit | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState({ status: '', framework: '' });
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createType, setCreateType] = useState<'assessment' | 'emission' | 'credit' | 'report'>('assessment');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [assessmentsRes, emissionsRes, creditsRes, reportsRes] = await Promise.allSettled([
        apiGet('/private/esg/assessments?organization_id=current&limit=100'),
        apiGet('/private/esg/carbon/emissions?organization_id=current&limit=100'),
        apiGet('/private/esg/carbon/credits?organization_id=current&limit=100'),
        apiGet('/private/esg/reports?organization_id=current&limit=100'),
      ]);

      if (assessmentsRes.status === 'fulfilled') {
        setAssessments((assessmentsRes.value.items || []).map((assessment: any) => ({
          ...assessment,
          supplier_name: assessment.supplier_name || assessment.supplier?.name,
          overall_score: assessment.overall_score ?? assessment.scores?.overall,
          submitted_by: assessment.submitted_by ?? assessment.prepared_by,
          reviewed_by: assessment.reviewed_by ?? assessment.reviewer?.first_name,
          review_comments: assessment.review_comments ?? assessment.notes,
          frameworks: (assessment.frameworks || []).map((framework: string) => framework.toLowerCase()),
          metrics: (assessment.metrics || []).map((metric: any) => ({
            ...metric,
            name: metric.name || metric.type?.replace(/_/g, ' '),
            weight: Number(metric.weight ?? 0),
          })),
        })));
      }
      if (emissionsRes.status === 'fulfilled') setEmissions((emissionsRes.value.items || []).map((emission: any) => ({
        ...emission,
        activity_amount: Number(emission.activity_amount || 0),
        emission_factor: Number(emission.emission_factor || 0),
        co2e_tonnes: Number(emission.co2e_tonnes || 0),
      })));
      if (creditsRes.status === 'fulfilled') setCredits((creditsRes.value.items || []).map((credit: any) => ({
        ...credit,
        quantity_tonnes: Number(credit.quantity_tonnes || 0),
        available_quantity: Number(credit.available_quantity ?? credit.quantity_tonnes ?? 0),
        price_per_tonne: credit.price_per_tonne == null ? undefined : Number(credit.price_per_tonne),
      })));
      if (reportsRes.status === 'fulfilled') setReports(reportsRes.value.items || []);
    } catch (error) {
      console.error('Failed to load ESG data:', error);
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
        case 'assessment':
          endpoint = '/private/esg/assessments';
          break;
        case 'emission':
          endpoint = '/private/esg/carbon/emissions';
          break;
        case 'credit':
          endpoint = '/private/esg/carbon/credits';
          break;
        case 'report':
          endpoint = '/private/esg/reports/generate';
          break;
      }
      const payload = { ...data, organization_id: 'current' };
      if (createType === 'assessment') {
        payload.assessment_date = data.assessment_date;
        payload.frameworks = String(data.frameworks || '').split(',').map((value: string) => value.trim().toLowerCase()).filter(Boolean);
        try {
          payload.metrics = typeof data.metrics === 'string' ? JSON.parse(data.metrics) : data.metrics;
        } catch {
          throw new Error('Metrics must be valid JSON');
        }
        if (!Array.isArray(payload.metrics)) throw new Error('Metrics must be a JSON array');
      } else if (createType === 'emission') {
        payload.activity_amount = Number(data.activity_amount);
        payload.emission_factor = Number(data.emission_factor);
      } else if (createType === 'credit') {
        payload.quantity_tonnes = Number(data.quantity_tonnes);
        payload.price_per_tonne = data.price_per_tonne ? Number(data.price_per_tonne) : undefined;
        payload.vintage = data.vintage_year ? String(data.vintage_year) : undefined;
        payload.certification_documents = data.certification_standard ? [data.certification_standard] : [];
        delete payload.vintage_year;
        delete payload.certification_standard;
      } else if (createType === 'report') {
        payload.framework = String(data.framework || '').toLowerCase();
      }
      await apiPost(endpoint, payload);
      setShowCreateModal(false);
      loadData();
    } catch (error) {
      console.error('Failed to create:', error);
      alert('Failed to create. Please try again.');
    }
  };

  const submitAssessment = async (id: string) => {
    try {
      await apiPost(`/private/esg/assessments/${id}/submit`);
      setSelectedAssessment(null);
      await loadData();
    } catch (error: any) {
      alert(error?.response?.data?.message || 'Failed to submit assessment');
    }
  };

  const reviewAssessment = async (id: string, approved: boolean, comments?: string) => {
    try {
      await apiPost(`/private/esg/assessments/${id}/review`, { approved, comments });
      setSelectedAssessment(null);
      await loadData();
    } catch (error: any) {
      alert(error?.response?.data?.message || 'Failed to review assessment');
    }
  };

  const retireCredit = async (id: string, enteredQuantity?: number, enteredReason?: string) => {
    const quantity = enteredQuantity ?? Number(window.prompt('Enter quantity to retire (tonnes):'));
    const reason = enteredReason ?? window.prompt('Enter retirement reason:')?.trim();
    if (!Number.isFinite(quantity) || quantity <= 0 || !reason) return;
    try {
      await apiPost(`/private/esg/carbon/credits/${id}/retire`, {
        organization_id: 'current',
        quantity_tonnes: quantity,
        retirement_reason: reason,
      });
      setSelectedCredit(null);
      await loadData();
    } catch (error: any) {
      alert(error?.response?.data?.message || 'Failed to retire carbon credits');
    }
  };

  const handleGenerateReport = async (framework: string) => {
    try {
      await apiPost('/private/esg/reports/generate', {
        organization_id: 'current',
        framework: framework.toLowerCase(),
        period_start: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        period_end: new Date().toISOString().split('T')[0],
        format: 'pdf',
      });
      loadData();
    } catch (error) {
      console.error('Failed to generate report:', error);
    }
  };

  const handleBenchmark = async () => {
    try {
      const data = await apiPost('/private/esg/benchmark', {
        organization_id: 'current',
        industry: 'manufacturing',
        region: 'global',
        metrics: ['carbon_emissions_scope1', 'carbon_emissions_scope2', 'carbon_emissions_scope3', 'water_usage', 'waste_generated', 'energy_consumption', 'lost_time_injury_rate', 'board_female_pct'],
      });
      setBenchmarkData(data);
    } catch (error) {
      console.error('Failed to benchmark:', error);
    }
  };

  const filteredAssessments = assessments.filter(a =>
    a.supplier_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    a.frameworks.some(f => f.toLowerCase().includes(searchQuery.toLowerCase()))
  ).filter(a => {
    if (filters.status && a.status !== filters.status) return false;
    if (filters.framework && !a.frameworks.includes(filters.framework.toLowerCase())) return false;
    return true;
  });

  const allFrameworks = [...new Set(assessments.flatMap(a => a.frameworks))];

  // Calculate carbon footprint summary
  const totalEmissions = emissions.reduce((sum, e) => sum + e.co2e_tonnes, 0);
  const scope1Emissions = emissions.filter(e => e.scope === 'scope1').reduce((sum, e) => sum + e.co2e_tonnes, 0);
  const scope2Emissions = emissions.filter(e => e.scope === 'scope2').reduce((sum, e) => sum + e.co2e_tonnes, 0);
  const scope3Emissions = emissions.filter(e => e.scope === 'scope3').reduce((sum, e) => sum + e.co2e_tonnes, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ESG & Sustainability</h1>
          <p className="text-slate-500">Environmental, Social & Governance tracking & reporting</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => loadData()} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> Refresh
          </Button>
          <Button onClick={() => {
            const typeMap: Record<string, any> = {
              assessments: 'assessment',
              carbon: 'emission',
              credits: 'credit',
              reports: 'report',
            };
            setCreateType(typeMap[activeTab] || 'assessment');
            setShowCreateModal(true);
          }}>
            <Plus className="h-4 w-4 mr-2" /> New {activeTab === 'carbon' ? 'Emission' : activeTab.slice(0, -1).charAt(0).toUpperCase() + activeTab.slice(1, -1)}
          </Button>
        </div>
      </div>

      {/* Carbon Footprint Summary (always visible) */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Carbon Footprint Summary</CardTitle>
          <Button variant="outline" onClick={handleBenchmark} size="sm">
            <BarChart className="h-4 w-4 mr-2" /> Benchmark
          </Button>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-5">
            <StatCard label="Total Emissions" value={`${totalEmissions.toFixed(2)} tCO₂e`} icon={<Co2 className="h-5 w-5" />} color="text-red-600" />
            <StatCard label="Scope 1 (Direct)" value={`${scope1Emissions.toFixed(2)} tCO₂e`} icon={<Factory className="h-5 w-5" />} color="text-red-600" />
            <StatCard label="Scope 2 (Energy)" value={`${scope2Emissions.toFixed(2)} tCO₂e`} icon={<Zap className="h-5 w-5" />} color="text-amber-600" />
            <StatCard label="Scope 3 (Value Chain)" value={`${scope3Emissions.toFixed(2)} tCO₂e`} icon={<Globe className="h-5 w-5" />} color="text-blue-600" />
            <StatCard label="Available Credits" value={credits.filter(c => c.status === 'available').reduce((sum, c) => sum + Number(c.available_quantity || 0), 0).toFixed(2) + ' tCO₂e'} icon={<Leaf className="h-5 w-5" />} color="text-emerald-600" />
          </div>

          {benchmarkData && (
            <div className="mt-6 p-4 bg-slate-50 rounded-lg">
              <h4 className="font-medium mb-2">Benchmark Results</h4>
              {benchmarkData.message && <p className="mb-3 text-sm text-slate-500">{benchmarkData.message}</p>}
              <div className="grid gap-4 md:grid-cols-3">
                {Object.entries(benchmarkData.metrics || {}).map(([key, value]: [string, any]) => (
                  <div key={key} className="p-3 bg-white rounded border">
                    <p className="text-sm text-slate-500">{key.replace('_', ' ').toUpperCase()}</p>
                    <p className="font-bold text-violet-600">{value.percentile == null ? 'Peer data unavailable' : `${value.percentile}th percentile`}</p>
                    <p className="text-xs text-slate-500">Your value: {value.organization_value ?? 'N/A'} · Industry avg: {value.industry_avg ?? 'N/A'}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid grid-cols-2 md:grid-cols-5">
          <TabsTrigger value="assessments"><Award className="h-4 w-4 mr-2" />Assessments</TabsTrigger>
          <TabsTrigger value="carbon"><Co2 className="h-4 w-4 mr-2" />Carbon Emissions</TabsTrigger>
          <TabsTrigger value="credits"><Leaf className="h-4 w-4 mr-2" />Carbon Credits</TabsTrigger>
          <TabsTrigger value="reports"><FileText className="h-4 w-4 mr-2" />Reports</TabsTrigger>
          <TabsTrigger value="benchmark"><Target className="h-4 w-4 mr-2" />Benchmark</TabsTrigger>
        </TabsList>

        {/* Assessments Tab */}
        <TabsContent value="assessments" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>ESG Assessments ({filteredAssessments.length})</CardTitle>
              <div className="flex items-center gap-2">
                <Select value={filters.status} onValueChange={v => setFilters({...filters, status: v})}>
                  <SelectTrigger className="w-40"><SelectValue placeholder="All Status" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Status</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="submitted">Submitted</SelectItem>
                    <SelectItem value="under_review">Under Review</SelectItem>
                    <SelectItem value="approved">Approved</SelectItem>
                    <SelectItem value="rejected">Rejected</SelectItem>
                    <SelectItem value="expired">Expired</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={filters.framework} onValueChange={v => setFilters({...filters, framework: v})}>
                  <SelectTrigger className="w-44"><SelectValue placeholder="All Frameworks" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Frameworks</SelectItem>
                    {allFrameworks.map(f => <SelectItem key={f} value={f}>{frameworkLabel(f)}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Input placeholder="Search assessments..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Assessment</TableHead>
                      <TableHead>Supplier</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Frameworks</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Overall Score</TableHead>
                      <TableHead>Metrics</TableHead>
                      <TableHead>Reviewed</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredAssessments.map(assessment => (
                      <TableRow key={assessment.id} onClick={() => setSelectedAssessment(assessment)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{assessment.id.slice(0, 8)}...</TableCell>
                        <TableCell>{assessment.supplier_name || 'Internal'}</TableCell>
                        <TableCell>{format(new Date(assessment.assessment_date), 'MMM dd, yyyy')}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {assessment.frameworks.map(f => <Badge key={f} variant="outline" className="text-xs">{frameworkLabel(f)}</Badge>)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={
                            assessment.status === 'approved' ? 'default' :
                            assessment.status === 'rejected' ? 'destructive' :
                            assessment.status === 'under_review' || assessment.status === 'submitted' ? 'secondary' : 'outline'
                          }>{assessment.status}</Badge>
                        </TableCell>
                        <TableCell>
                          {assessment.overall_score !== undefined && (
                            <div className="flex items-center gap-2">
                              <div className="w-24 h-2 bg-slate-200 rounded-full overflow-hidden">
                                <div className="h-full bg-gradient-to-r from-red-500 via-amber-500 to-emerald-500" style={{ width: `${assessment.overall_score}%` }} />
                              </div>
                              <span className="text-sm font-mono">{assessment.overall_score.toFixed(1)}</span>
                            </div>
                          )}
                        </TableCell>
                        <TableCell>{assessment.metrics.length} metrics</TableCell>
                        <TableCell>{assessment.reviewed_at ? format(new Date(assessment.reviewed_at), 'MMM dd, yyyy') : '-'}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedAssessment(assessment); }}><Eye className="h-4 w-4" /></Button>
                            {assessment.status === 'in_progress' && (
                              <Button variant="ghost" size="icon" title="Submit for review" onClick={e => { e.stopPropagation(); submitAssessment(assessment.id); }}>
                                <Check className="h-4 w-4 text-blue-600" />
                              </Button>
                            )}
                            {assessment.status === 'submitted' && (
                              <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); reviewAssessment(assessment.id, true); }}>
                                <CheckCircle className="h-4 w-4 text-emerald-600" />
                              </Button>
                            )}
                            {assessment.status === 'submitted' && (
                              <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); reviewAssessment(assessment.id, false); }}>
                                <XCircle className="h-4 w-4 text-red-600" />
                              </Button>
                            )}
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

        {/* Carbon Emissions Tab */}
        <TabsContent value="carbon" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Carbon Emissions ({emissions.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Emission</TableHead>
                      <TableHead>Scope</TableHead>
                      <TableHead>Source</TableHead>
                      <TableHead>Period</TableHead>
                      <TableHead>Activity</TableHead>
                      <TableHead>CO₂e (tonnes)</TableHead>
                      <TableHead>Factor Source</TableHead>
                      <TableHead>Verified</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {emissions.map(emission => (
                      <TableRow key={emission.id} onClick={() => setSelectedEmission(emission)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{emission.id.slice(0, 8)}...</TableCell>
                        <TableCell>
                          <Badge className={cn(scopeColors[emission.scope])}>{emission.scope.replace(/^scope/, 'scope ').toUpperCase()}</Badge>
                        </TableCell>
                        <TableCell>{emission.source}</TableCell>
                        <TableCell>{format(new Date(emission.period_start), 'MMM dd, yyyy')} - {format(new Date(emission.period_end), 'MMM dd, yyyy')}</TableCell>
                        <TableCell className="font-mono">{emission.activity_amount} {emission.activity_unit}</TableCell>
                        <TableCell className="font-mono font-bold text-red-600">{emission.co2e_tonnes.toFixed(3)}</TableCell>
                        <TableCell className="text-sm max-w-xs truncate">{emission.emission_factor_source}</TableCell>
                        <TableCell>
                          <Badge variant={emission.verified ? 'default' : 'outline'}>{emission.verified ? 'Verified' : 'Pending'}</Badge>
                        </TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedEmission(emission); }}><Eye className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Carbon Credits Tab */}
        <TabsContent value="credits" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Carbon Credits ({credits.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Credit</TableHead>
                      <TableHead>Project</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Quantity (tCO₂e)</TableHead>
                      <TableHead>Vintage</TableHead>
                      <TableHead>Standard</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Price</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {credits.map(credit => (
                      <TableRow key={credit.id} onClick={() => setSelectedCredit(credit)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{credit.id.slice(0, 8)}...</TableCell>
                        <TableCell>{credit.project_name}</TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {credit.credit_type.replace(/_/g, ' ').toUpperCase()}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono">{Number(credit.available_quantity || 0).toFixed(2)}</TableCell>
                        <TableCell>{credit.vintage || '—'}</TableCell>
                        <TableCell>{credit.certification_documents?.join(', ') || credit.credit_type.replace(/_/g, ' ').toUpperCase()}</TableCell>
                        <TableCell>
                          <Badge className={cn(creditStatusColors[credit.status])}>{credit.status}</Badge>
                        </TableCell>
                        <TableCell>{credit.price_per_tonne ? `$${credit.price_per_tonne}/${credit.currency}` : 'N/A'}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedCredit(credit); }}><Eye className="h-4 w-4" /></Button>
                            {credit.status === 'available' && credit.available_quantity > 0 && (
                              <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); retireCredit(credit.id); }}>
                                <Recycle className="h-4 w-4 text-emerald-600" />
                              </Button>
                            )}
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

        {/* Reports Tab */}
        <TabsContent value="reports" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>ESG Reports ({reports.length})</CardTitle>
              <div className="flex items-center gap-2">
                <Button variant="outline" onClick={() => handleGenerateReport('GRI')} size="sm">
                  <FileText className="h-4 w-4 mr-1" /> GRI
                </Button>
                <Button variant="outline" onClick={() => handleGenerateReport('SASB')} size="sm">
                  <FileText className="h-4 w-4 mr-1" /> SASB
                </Button>
                <Button variant="outline" onClick={() => handleGenerateReport('TCFD')} size="sm">
                  <FileText className="h-4 w-4 mr-1" /> TCFD
                </Button>
                <Button variant="outline" onClick={() => handleGenerateReport('CDP')} size="sm">
                  <FileText className="h-4 w-4 mr-1" /> CDP
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Report</TableHead>
                      <TableHead>Framework</TableHead>
                      <TableHead>Period</TableHead>
                      <TableHead>Format</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Created</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {reports.map(report => (
                      <TableRow key={report.id} className="hover:bg-slate-50">
                        <TableCell className="font-medium">{report.id.slice(0, 8)}...</TableCell>
                        <TableCell>{frameworkLabel(report.framework)}</TableCell>
                        <TableCell>{format(new Date(report.period_start), 'MMM dd, yyyy')} - {format(new Date(report.period_end), 'MMM dd, yyyy')}</TableCell>
                        <TableCell><Badge variant="outline">{report.format.toUpperCase()}</Badge></TableCell>
                        <TableCell>
                          <Badge variant={
                            report.status === 'completed' ? 'default' :
                            report.status === 'generating' ? 'secondary' : 'destructive'
                          }>
                            {report.status === 'generating' && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}
                            {report.status}
                          </Badge>
                        </TableCell>
                        <TableCell>{format(new Date(report.created_at), 'MMM dd, HH:mm')}</TableCell>
                        <TableCell>
                          {report.status === 'completed' && report.download_url && (
                            <Button variant="outline" size="sm" onClick={() => window.open(report.download_url, '_blank')}>
                              <Download className="h-4 w-4 mr-1" /> Download
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Benchmark Tab */}
        <TabsContent value="benchmark" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>ESG Benchmarking</CardTitle></CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center gap-4">
                <Button onClick={handleBenchmark} disabled={loading}>
                  <BarChart className="h-4 w-4 mr-2" /> Run Benchmark
                </Button>
                <span className="text-sm text-slate-500">Compare your ESG metrics against industry peers</span>
              </div>

              {benchmarkData && (
                <div className="space-y-6">
                  <h4 className="font-medium">Benchmark Results</h4>
                  {benchmarkData.message && <p className="text-sm text-slate-500">{benchmarkData.message}</p>}
                  <div className="grid gap-4 md:grid-cols-3">
                    {Object.entries(benchmarkData.metrics || {}).map(([key, value]: [string, any]) => (
                      <Card key={key}>
                        <CardContent className="p-4">
                          <h5 className="font-medium text-slate-900">{key.replace('_', ' ').toUpperCase()}</h5>
                          <p className="mt-1 text-sm text-slate-500">Your value: {value.organization_value ?? 'N/A'}</p>
                          <div className="mt-2">
                            <div className="flex items-center justify-between text-sm mb-1">
                              <span>Your Percentile</span>
                              <span className="font-bold text-violet-600">{value.percentile == null ? 'N/A' : `${value.percentile}th`}</span>
                            </div>
                            <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                              <div className="h-full bg-violet-600" style={{ width: `${Math.max(0, Math.min(100, Number(value.percentile) || 0))}%` }} />
                            </div>
                          </div>
                          <div className="mt-2 text-sm text-slate-500">
                            <p>Industry Average: {value.industry_avg ?? 'N/A'}</p>
                            <p>Top Quartile: {value.top_quartile ?? 'N/A'}</p>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Detail Modals */}
      {selectedAssessment && (
        <AssessmentDetailModal assessment={selectedAssessment} onClose={() => setSelectedAssessment(null)} onSubmit={submitAssessment} onReview={reviewAssessment} />
      )}
      {selectedEmission && (
        <EmissionDetailModal emission={selectedEmission} onClose={() => setSelectedEmission(null)} />
      )}
      {selectedCredit && (
        <CreditDetailModal credit={selectedCredit} onClose={() => setSelectedCredit(null)} onRetire={retireCredit} />
      )}

      {/* Create Modal */}
      {showCreateModal && (
        <CreateModal type={createType} onClose={() => setShowCreateModal(false)} onSubmit={handleCreate} />
      )}
    </div>
  );
}

// Detail Modals
function AssessmentDetailModal({ assessment, onClose, onSubmit, onReview }: { assessment: ESGAssessment; onClose: () => void; onSubmit: (id: string) => void; onReview: (id: string, approved: boolean, comments?: string) => void }) {
  const [reviewComments, setReviewComments] = useState('');
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">ESG Assessment</h2>
            <p className="text-slate-500">{assessment.supplier_name || 'Internal Assessment'} • {format(new Date(assessment.assessment_date), 'MMM dd, yyyy')}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="metrics">Metrics</TabsTrigger>
            <TabsTrigger value="review">Review</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <div className="grid gap-4 md:grid-cols-4">
              <StatCard label="Status" value={<Badge variant={
                assessment.status === 'approved' ? 'default' :
                assessment.status === 'rejected' ? 'destructive' :
                assessment.status === 'under_review' || assessment.status === 'submitted' ? 'secondary' : 'outline'
              }>{assessment.status}</Badge>} icon={<Award className="h-5 w-5" />} />
              <StatCard label="Frameworks" value={assessment.frameworks.length} icon={<FileText className="h-5 w-5" />} />
              <StatCard label="Overall Score" value={assessment.overall_score !== undefined ? assessment.overall_score.toFixed(1) : 'N/A'} icon={<Target className="h-5 w-5" />} />
              <StatCard label="Metrics" value={assessment.metrics.length} icon={<BarChart className="h-5 w-5" />} />
            </div>

            <Card>
              <CardHeader><CardTitle>Frameworks</CardTitle></CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {assessment.frameworks.map(f => <Badge key={f} variant="outline">{frameworkLabel(f)}</Badge>)}
                </div>
              </CardContent>
            </Card>

            {assessment.review_comments && (
              <Card className="border-amber-200">
                <CardHeader><CardTitle className="text-amber-700">Review Comments</CardTitle></CardHeader>
                <CardContent><p className="text-amber-800">{assessment.review_comments}</p></CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="metrics" className="space-y-6">
            <Card>
              <CardHeader><CardTitle>ESG Metrics Breakdown</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Category</TableHead>
                      <TableHead>Metric</TableHead>
                      <TableHead>Value</TableHead>
                      <TableHead>Unit</TableHead>
                      <TableHead>Target</TableHead>
                      <TableHead>Benchmark</TableHead>
                      <TableHead>Weight</TableHead>
                      <TableHead>Score</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {assessment.metrics.map((metric, i) => (
                      <TableRow key={i}>
                        <TableCell>
                          <Badge className={cn(categoryColors[metric.category])}>{metric.category}</Badge>
                        </TableCell>
                        <TableCell className="font-medium">{metric.name}</TableCell>
                        <TableCell className="font-mono">{metric.value}</TableCell>
                        <TableCell>{metric.unit}</TableCell>
                        <TableCell>{metric.target || '-'}</TableCell>
                        <TableCell>{metric.benchmark || '-'}</TableCell>
                        <TableCell className="text-right font-mono">{(metric.weight * 100).toFixed(0)}%</TableCell>
                        <TableCell>
                          {metric.score !== undefined && (
                            <div className="flex items-center gap-2">
                              <div className="w-24 h-2 bg-slate-200 rounded-full overflow-hidden">
                                <div className="h-full bg-gradient-to-r from-red-500 via-amber-500 to-emerald-500" style={{ width: `${metric.score}%` }} />
                              </div>
                              <span className="text-sm font-mono">{metric.score.toFixed(1)}</span>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="review" className="space-y-6">
            {assessment.status === 'in_progress' && (
              <Card>
                <CardHeader><CardTitle>Submit Assessment</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <p>Submit this assessment to the organization reviewer.</p>
                  <Button onClick={() => onSubmit(assessment.id)}>Submit for review</Button>
                </CardContent>
              </Card>
            )}
            {assessment.status === 'submitted' && (
              <Card>
                <CardHeader><CardTitle>Review Assessment</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <p>Review this assessment and approve or reject.</p>
                  <Textarea placeholder="Review comments..." rows={4} className="w-full" value={reviewComments} onChange={event => setReviewComments(event.target.value)} />
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => onReview(assessment.id, false, reviewComments)}>Reject</Button>
                    <Button onClick={() => onReview(assessment.id, true, reviewComments)}>Approve</Button>
                  </div>
                </CardContent>
              </Card>
            )}
            {assessment.status !== 'submitted' && (
              <div className="text-center py-8 text-slate-500">
                Assessment is not in submitted status. Current status: {assessment.status}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </Modal>
  );
}

function EmissionDetailModal({ emission, onClose }: { emission: CarbonEmission; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">Carbon Emission</h2>
            <p className="text-slate-500">{emission.source} • {emission.scope.replace('_', ' ').toUpperCase()}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="CO₂e" value={`${emission.co2e_tonnes.toFixed(3)} tCO₂e`} icon={<Co2 className="h-5 w-5" />} color="text-red-600" />
          <StatCard label="Scope" value={<Badge className={cn(scopeColors[emission.scope])}>{emission.scope.replace('_', ' ').toUpperCase()}</Badge>} icon={<Factory className="h-5 w-5" />} />
          <StatCard label="Activity" value={`${emission.activity_amount} ${emission.activity_unit}`} icon={<Activity className="h-5 w-5" />} />
          <StatCard label="Verified" value={emission.verified ? 'Yes' : 'No'} icon={<CheckCircle className="h-5 w-5" />} />
        </div>

        <Card>
          <CardHeader><CardTitle>Calculation Details</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <p><strong>Period:</strong> {format(new Date(emission.period_start), 'MMM dd, yyyy')} - {format(new Date(emission.period_end), 'MMM dd, yyyy')}</p>
            <p><strong>Emission Factor:</strong> {emission.emission_factor} kg CO₂e/{emission.activity_unit}</p>
            <p><strong>Factor Source:</strong> {emission.emission_factor_source}</p>
            <p><strong>Calculation:</strong> {emission.activity_amount} × {emission.emission_factor} = {emission.co2e_tonnes.toFixed(3)} tCO₂e</p>
            <p><strong>Verified:</strong> {emission.verified ? 'Yes' : 'No'}</p>
          </CardContent>
        </Card>
      </div>
    </Modal>
  );
}

function CreditDetailModal({ credit, onClose, onRetire }: { credit: CarbonCredit; onClose: () => void; onRetire: (id: string, quantity?: number, reason?: string) => void }) {
  const [retireQuantity, setRetireQuantity] = useState('');
  const [retirementReason, setRetirementReason] = useState('');
  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{credit.project_name}</h2>
            <p className="text-slate-500">{credit.project_id}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Available" value={`${Number(credit.available_quantity || 0).toFixed(2)} tCO₂e`} icon={<Leaf className="h-5 w-5" />} color="text-emerald-600" />
          <StatCard label="Type" value={<Badge variant="outline">{credit.credit_type}</Badge>} icon={<Recycle className="h-5 w-5" />} />
          <StatCard label="Status" value={<Badge className={cn(creditStatusColors[credit.status])}>{credit.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
          <StatCard label="Vintage" value={credit.vintage || 'N/A'} icon={<Calendar className="h-5 w-5" />} />
        </div>

        <Card>
          <CardHeader><CardTitle>Credit Details</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <p><strong>Certification:</strong> {credit.certification_documents?.join(', ') || 'Not provided'}</p>
            <p><strong>Price:</strong> {credit.price_per_tonne ? `$${credit.price_per_tonne}/${credit.currency}` : 'N/A'}</p>
            <p><strong>Total Value:</strong> {credit.price_per_tonne ? `$${(credit.price_per_tonne * credit.quantity_tonnes).toFixed(2)}` : 'N/A'}</p>
            {credit.retirement_date && <p><strong>Retired:</strong> {format(new Date(credit.retirement_date), 'MMM dd, yyyy')} - {credit.retirement_reason || 'No reason'}</p>}
          </CardContent>
        </Card>

        {credit.status === 'available' && credit.available_quantity > 0 && (
          <Card>
            <CardHeader><CardTitle>Retire Credits</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <Input type="number" placeholder="Quantity to retire (tonnes)" min="0" max={credit.available_quantity} step="0.01" value={retireQuantity} onChange={event => setRetireQuantity(event.target.value)} />
              <Textarea placeholder="Retirement reason..." rows={3} className="w-full" value={retirementReason} onChange={event => setRetirementReason(event.target.value)} />
              <Button disabled={!retireQuantity || Number(retireQuantity) <= 0 || Number(retireQuantity) > credit.available_quantity || !retirementReason.trim()} onClick={() => onRetire(credit.id, Number(retireQuantity), retirementReason.trim())}>
                <Recycle className="h-4 w-4 mr-2" /> Retire Credits
              </Button>
            </CardContent>
          </Card>
        )}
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
    assessment: [
      { name: 'supplier_id', label: 'Supplier ID (optional)', type: 'text' },
      { name: 'supplier_name', label: 'Supplier Name (optional)', type: 'text' },
      { name: 'assessment_date', label: 'Assessment Date', type: 'date', required: true, default: new Date().toISOString().split('T')[0] },
      { name: 'frameworks', label: 'Frameworks (comma-separated)', type: 'text', required: true, placeholder: 'GRI,SASB,TCFD' },
      { name: 'metrics', label: 'Metrics (JSON)', type: 'textarea', required: true, placeholder: '[{"category":"environmental","type":"carbon_emissions_scope1","value":1000,"unit":"tCO2e","target":900}]' },
    ],
    emission: [
      { name: 'scope', label: 'Scope', type: 'select', options: ['scope1', 'scope2', 'scope3'], required: true },
      { name: 'source', label: 'Source', type: 'select', options: ['stationary_combustion', 'mobile_combustion', 'fugitive_emissions', 'process_emissions', 'purchased_electricity', 'purchased_heat', 'purchased_steam', 'purchased_cooling', 'purchased_goods_services', 'capital_goods', 'fuel_energy_related', 'upstream_transportation', 'waste_operations', 'business_travel', 'employee_commuting', 'upstream_leased_assets', 'downstream_transportation', 'processing_sold_products', 'use_sold_products', 'end_of_life_treatment', 'downstream_leased_assets', 'franchises', 'investments'], required: true },
      { name: 'period_start', label: 'Period Start', type: 'date', required: true },
      { name: 'period_end', label: 'Period End', type: 'date', required: true },
      { name: 'activity_amount', label: 'Activity Amount', type: 'number', required: true, step: '0.01' },
      { name: 'activity_unit', label: 'Activity Unit', type: 'text', required: true, placeholder: 'kWh, liters, km, etc.' },
      { name: 'emission_factor', label: 'Emission Factor', type: 'number', required: true, step: '0.001' },
      { name: 'emission_factor_source', label: 'Factor Source', type: 'select', options: ['ghg_protocol', 'epa', 'defra', 'iea', 'ipcc', 'custom', 'supplier_specific'], required: true },
    ],
    credit: [
      { name: 'project_id', label: 'Project ID', type: 'text', required: true },
      { name: 'project_name', label: 'Project Name', type: 'text', required: true },
      { name: 'credit_type', label: 'Credit Registry', type: 'select', options: ['verra_vcs', 'gold_standard', 'cdm', 'car', 'acr', 'custom'], required: true },
      { name: 'quantity_tonnes', label: 'Quantity (tonnes CO₂e)', type: 'number', required: true, step: '0.01' },
      { name: 'vintage_year', label: 'Vintage Year', type: 'number', required: true },
      { name: 'certification_standard', label: 'Certification Standard', type: 'text', required: true },
      { name: 'price_per_tonne', label: 'Price per Tonne', type: 'number', step: '0.01' },
      { name: 'currency', label: 'Currency', type: 'select', options: ['USD', 'EUR', 'INR', 'GBP'], default: 'USD' },
    ],
    report: [
      { name: 'framework', label: 'Framework', type: 'select', options: ['GRI', 'SASB', 'TCFD', 'CDP', 'UNGC', 'ISSB', 'CSRD'], required: true },
      { name: 'period_start', label: 'Period Start', type: 'date', required: true },
      { name: 'period_end', label: 'Period End', type: 'date', required: true },
      { name: 'format', label: 'Format', type: 'select', options: ['pdf', 'excel', 'json', 'xbrl'], default: 'pdf' },
    ],
  };

  const typeFields = fields[type] || [];

  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <form onSubmit={handleSubmit} className="space-y-4 max-h-[80vh] overflow-y-auto">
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
              <Textarea value={formData[field.name] || ''} onChange={e => setFormData({...formData, [field.name]: e.target.value})} rows={4} placeholder={field.placeholder} />
            ) : (
              <Input type={field.type || 'text'} value={formData[field.name] || field.default || ''} onChange={e => setFormData({...formData, [field.name]: e.target.value})} placeholder={field.placeholder} />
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

function StatCard({ label, value, icon, color }: { label: string; value: string | number | React.ReactNode; icon: React.ReactNode; color?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-500">{label}</p>
            <p className={`text-2xl font-bold ${color || 'text-slate-900'}`}>{typeof value === 'string' || typeof value === 'number' ? value : ''}</p>
            {typeof value === 'object' && value}
          </div>
          <div className="p-2 bg-emerald-100 rounded-lg">{icon}</div>
        </div>
      </CardContent>
    </Card>
  );
}
