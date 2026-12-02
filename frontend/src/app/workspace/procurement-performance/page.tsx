'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  BarChart3,
  Target,
  TrendingUp,
  TrendingDown,
  Activity,
  CheckCircle,
  AlertTriangle,
  Plus,
  RefreshCw,
  Award,
  Clock,
  DollarSign,
  ShieldCheck,
  Users,
  Zap,
  FileText,
  Gauge,
  ArrowUp,
  ArrowDown,
  Minus,
} from '@/components/icons/lucide-fallback';
import { apiGet, apiPost, apiPatch, apiErrorMessage } from '@/lib/api';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Table, TableHeader, TableBody, TableRow, TableCell, TableHead } from '@/components/ui/table';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Toaster, toast } from 'sonner';
import { Modal, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';

const CATEGORY_COLORS: Record<string, string> = {
  efficiency: 'bg-blue-100 text-blue-800',
  effectiveness: 'bg-green-100 text-green-800',
  financial: 'bg-purple-100 text-purple-800',
  compliance: 'bg-orange-100 text-orange-800',
  stakeholder: 'bg-indigo-100 text-indigo-800',
  sustainability: 'bg-emerald-100 text-emerald-800',
  innovation: 'bg-pink-100 text-pink-800',
};

const GRADE_COLORS: Record<string, string> = {
  'A+': 'bg-green-100 text-green-800',
  'A': 'bg-green-100 text-green-800',
  'B': 'bg-blue-100 text-blue-800',
  'C': 'bg-yellow-100 text-yellow-800',
  'D': 'bg-orange-100 text-orange-800',
  'F': 'bg-red-100 text-red-800',
};

const formatCurrency = (v: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v);

export default function ProcurementPerformancePage() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [stats, setStats] = useState<any>(null);
  const [kpis, setKpis] = useState<any[]>([]);
  const [scorecards, setScorecards] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [createKpiOpen, setCreateKpiOpen] = useState(false);
  const [kpiForm, setKpiForm] = useState({ name: '', description: '', category: 'efficiency', unit: '%', currentValue: 0, targetValue: 100 });

  const fetchDashboard = useCallback(async () => {
    try { setStats(await apiGet<any>('/private/procurement-performance/dashboard')); }
    catch (e) { console.error('Failed to load dashboard:', e); }
  }, []);
  const fetchKpis = useCallback(async () => {
    try { setKpis(await apiGet<any[]>('/private/procurement-performance/kpis')); }
    catch (e) { console.error('Failed to load KPIs:', e); }
  }, []);
  const fetchScorecards = useCallback(async () => {
    try { setScorecards(await apiGet<any[]>('/private/procurement-performance/scorecards')); }
    catch (e) { console.error('Failed to load scorecards:', e); }
  }, []);

  useEffect(() => { loadAllData(); }, []);
  const loadAllData = async () => {
    setLoading(true);
    try { await Promise.all([fetchDashboard(), fetchKpis(), fetchScorecards()]); }
    finally { setLoading(false); }
  };

  const handleCreateKpi = async () => {
    try {
      await apiPost('/private/procurement-performance/kpis', kpiForm);
      toast.success('KPI created'); setCreateKpiOpen(false);
      setKpiForm({ name: '', description: '', category: 'efficiency', unit: '%', currentValue: 0, targetValue: 100 });
      fetchKpis(); fetchDashboard();
    } catch (e: any) { toast.error(apiErrorMessage(e, 'Failed to create KPI')); }
  };

  const handleGenerateScorecard = async () => {
    try {
      await apiPost('/private/procurement-performance/scorecards/generate', {
        period: 'monthly', periodValue: new Date().toISOString().slice(0, 7),
      });
      toast.success('Scorecard generated'); fetchScorecards(); fetchDashboard();
    } catch (e: any) { toast.error(apiErrorMessage(e, 'Failed to generate scorecard')); }
  };

  const handlePublishScorecard = async (id: string) => {
    try { await apiPatch(`/private/procurement-performance/scorecards/${id}/publish`, {}); toast.success('Scorecard published'); fetchScorecards(); }
    catch (e: any) { toast.error(apiErrorMessage(e, 'Failed to publish')); }
  };

  const getTrendIcon = (trend?: string) => {
    if (trend === 'improving') return <ArrowUp className="h-4 w-4 text-green-600" />;
    if (trend === 'deteriorating') return <ArrowDown className="h-4 w-4 text-red-600" />;
    return <Minus className="h-4 w-4 text-gray-400" />;
  };

  const renderDashboard = () => (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Total KPIs</CardTitle><Target className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{stats?.totalKpis || 0}</div><p className="text-xs text-muted-foreground">Active measurements</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Avg Achievement</CardTitle><Gauge className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{(stats?.avgAchievement || 0).toFixed(1)}%</div><p className="text-xs text-muted-foreground">Across all KPIs</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Improving</CardTitle><TrendingUp className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold text-green-600">{stats?.improving || 0}</div><p className="text-xs text-muted-foreground">Trending up</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Deteriorating</CardTitle><TrendingDown className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold text-red-600">{stats?.deteriorating || 0}</div><p className="text-xs text-muted-foreground">Need attention</p></CardContent></Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Category Performance</CardTitle><CardDescription>Average achievement by KPI category</CardDescription></CardHeader>
          <CardContent>
            <div className="space-y-3">
              {stats?.categories?.map((c: any) => (
                <div key={c.category} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Badge className={CATEGORY_COLORS[c.category] || 'bg-gray-100'}>{c.category}</Badge>
                    <span className="font-semibold">{c.avgAchievement.toFixed(1)}%</span>
                  </div>
                  <Progress value={Math.min(c.avgAchievement, 100)} className="h-2" />
                </div>
              ))}
              {(!stats?.categories || stats.categories.length === 0) && <p className="text-sm text-muted-foreground text-center py-4">No KPIs configured</p>}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Latest Scorecard</CardTitle><CardDescription>Overall procurement performance</CardDescription></CardHeader>
          <CardContent>
            {stats?.latestScorecard ? (
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-blue-100 text-blue-600"><Award className="h-8 w-8" /></div>
                  <div>
                    <p className="text-3xl font-bold">{stats.latestScorecard.scores?.overall?.toFixed(1) || 0}%</p>
                    <Badge className={GRADE_COLORS[stats.latestScorecard.scores?.grade] || 'bg-gray-100'}>Grade {stats.latestScorecard.scores?.grade || 'N/A'}</Badge>
                  </div>
                </div>
                <div className="space-y-2">
                  {Object.entries(stats.latestScorecard.scores || {}).filter(([k]) => k !== 'overall' && k !== 'grade').map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between"><span className="capitalize text-sm">{k}</span><span className="font-medium">{(v as number).toFixed(1)}%</span></div>
                  ))}
                </div>
              </div>
            ) : <p className="text-sm text-muted-foreground text-center py-4">No scorecards generated yet</p>}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Top Performers</CardTitle><CardDescription>KPIs exceeding targets</CardDescription></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {stats?.topPerformers?.map((k: any) => (
                <div key={k.id} className="flex items-center justify-between p-2 border-b last:border-0">
                  <span className="font-medium">{k.name}</span>
                  <div className="flex items-center gap-2"><Badge className="bg-green-100 text-green-800">{k.achievementPercentage.toFixed(0)}%</Badge>{getTrendIcon(k.trend)}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Needs Attention</CardTitle><CardDescription>KPIs below target</CardDescription></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {stats?.bottomPerformers?.map((k: any) => (
                <div key={k.id} className="flex items-center justify-between p-2 border-b last:border-0">
                  <span className="font-medium">{k.name}</span>
                  <div className="flex items-center gap-2"><Badge className={Number(k.achievementPercentage) < 60 ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'}>{k.achievementPercentage.toFixed(0)}%</Badge>{getTrendIcon(k.trend)}</div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Quick Actions</CardTitle></CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateKpiOpen(true)}>Create KPI</Button>
            <Button variant="outline" leftIcon={<FileText className="h-4 w-4" />} onClick={handleGenerateScorecard}>Generate Scorecard</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );

  const tabs = [
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
    { id: 'kpis', label: 'KPIs', icon: Target },
    { id: 'scorecards', label: 'Scorecards', icon: Award },
  ];

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Procurement Performance</h1>
          <p className="text-muted-foreground">Track KPIs, scorecards, and procurement effectiveness</p>
        </div>
        <Button variant="outline" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={loadAllData} disabled={loading}>{loading ? 'Refreshing...' : 'Refresh'}</Button>
      </div>
      <Toaster position="top-right" />
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          {tabs.map((tab) => <TabsTrigger key={tab.id} value={tab.id} className="gap-2"><tab.icon className="h-4 w-4" />{tab.label}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="dashboard" className="mt-4">{renderDashboard()}</TabsContent>
        <TabsContent value="kpis" className="mt-4">
          {kpis.length === 0 ? <EmptyState icon={<Target className="h-8 w-8 text-muted-foreground" />} title="No KPIs yet" description="Create KPIs to track performance" /> : (
            <Table>
              <TableHeader><TableRow><TableHead>KPI</TableHead><TableHead>Category</TableHead><TableHead>Current</TableHead><TableHead>Target</TableHead><TableHead>Achievement</TableHead><TableHead>Trend</TableHead><TableHead>Unit</TableHead></TableRow></TableHeader>
              <TableBody>
                {kpis.map((k) => (
                  <TableRow key={k.id}>
                    <TableCell className="font-medium">{k.name}</TableCell>
                    <TableCell><Badge className={CATEGORY_COLORS[k.category] || 'bg-gray-100'}>{k.category}</Badge></TableCell>
                    <TableCell>{Number(k.currentValue).toFixed(2)}</TableCell>
                    <TableCell>{Number(k.targetValue).toFixed(2)}</TableCell>
                    <TableCell><div className="flex items-center gap-2"><Progress value={Math.min(k.achievementPercentage, 100)} className="w-24 h-2" /><span>{k.achievementPercentage.toFixed(0)}%</span></div></TableCell>
                    <TableCell>{getTrendIcon(k.trend)}</TableCell>
                    <TableCell>{k.unit}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </TabsContent>
        <TabsContent value="scorecards" className="mt-4">
          <div className="flex justify-end mb-4"><Button leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={handleGenerateScorecard}>Generate Scorecard</Button></div>
          {scorecards.length === 0 ? <EmptyState icon={<Award className="h-8 w-8 text-muted-foreground" />} title="No scorecards yet" description="Generate a scorecard from your KPIs" /> : (
            <Table>
              <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Period</TableHead><TableHead>Status</TableHead><TableHead>Overall</TableHead><TableHead>Grade</TableHead><TableHead>Created</TableHead><TableHead>Action</TableHead></TableRow></TableHeader>
              <TableBody>
                {scorecards.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell>{s.periodValue}</TableCell>
                    <TableCell><Badge className={s.status === 'published' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}>{s.status}</Badge></TableCell>
                    <TableCell className="font-bold">{s.scores?.overall?.toFixed(1) || 0}%</TableCell>
                    <TableCell><Badge className={GRADE_COLORS[s.scores?.grade] || 'bg-gray-100'}>{s.scores?.grade || 'N/A'}</Badge></TableCell>
                    <TableCell>{new Date(s.createdAt).toLocaleDateString()}</TableCell>
                    <TableCell>{s.status === 'draft' && <Button variant="outline" size="sm" onClick={() => handlePublishScorecard(s.id)}>Publish</Button>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </TabsContent>
      </Tabs>

      {createKpiOpen && (
        <Modal open={createKpiOpen} onOpenChange={setCreateKpiOpen}>
          <ModalContent className="max-w-xl">
            <ModalHeader><ModalTitle>Create KPI</ModalTitle><ModalDescription>Define a procurement performance indicator</ModalDescription></ModalHeader>
            <div className="grid gap-4 py-4">
              <div><label className="text-sm font-medium">Name *</label><Input value={kpiForm.name} onChange={(e) => setKpiForm({...kpiForm, name: e.target.value})} placeholder="KPI name" /></div>
              <div><label className="text-sm font-medium">Category</label><Select value={kpiForm.category} onValueChange={(v) => setKpiForm({...kpiForm, category: v})}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
                <SelectItem value="efficiency">Efficiency</SelectItem><SelectItem value="effectiveness">Effectiveness</SelectItem><SelectItem value="financial">Financial</SelectItem><SelectItem value="compliance">Compliance</SelectItem><SelectItem value="stakeholder">Stakeholder</SelectItem><SelectItem value="sustainability">Sustainability</SelectItem><SelectItem value="innovation">Innovation</SelectItem>
              </SelectContent></Select></div>
              <div className="grid gap-2 sm:grid-cols-3">
                <div><label className="text-sm font-medium">Current Value</label><Input type="number" value={kpiForm.currentValue} onChange={(e) => setKpiForm({...kpiForm, currentValue: parseFloat(e.target.value) || 0})} /></div>
                <div><label className="text-sm font-medium">Target Value</label><Input type="number" value={kpiForm.targetValue} onChange={(e) => setKpiForm({...kpiForm, targetValue: parseFloat(e.target.value) || 0})} /></div>
                <div><label className="text-sm font-medium">Unit</label><Input value={kpiForm.unit} onChange={(e) => setKpiForm({...kpiForm, unit: e.target.value})} /></div>
              </div>
            </div>
            <ModalFooter><Button variant="outline" onClick={() => setCreateKpiOpen(false)}>Cancel</Button><Button onClick={handleCreateKpi}>Create KPI</Button></ModalFooter>
          </ModalContent>
        </Modal>
      )}
    </div>
  );
}