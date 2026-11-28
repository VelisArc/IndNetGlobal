'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable, ColumnDef } from '@/components/ui/data-table';
import { format } from 'date-fns';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import {
  Plus, Search, Filter, ChevronDown, ChevronUp,
  Factory, Building2, RefreshCw, Eye, Edit, Trash2,
  Download, Copy, CheckCircle, XCircle, Clock,
  FileText, Shield, BarChart, BookOpen, Zap,
  Globe, Heart, Truck, Pill, Cpu, Hammer,
  Wheat, FlaskConical as Flask, Microscope, Ship, Plane,
  TrendingUp, Users, Award
} from 'lucide-react';

const API_BASE = '/private/industry-verticals';

interface Template {
  id: string;
  name: string;
  description: string;
  industry: string;
  version: string;
  parentTemplateId?: string;
  status: 'draft' | 'published' | 'deprecated' | 'archived';
  modules: Array<{ moduleId: string; enabled: boolean; priority: number; configOverrides: Record<string, unknown> }>;
  workflowTemplates: Array<{ name: string; definition: Record<string, unknown> }>;
  documentTemplates: Array<{ name: string; content: string; variables: string[] }>;
  complianceMappings: Array<{ frameworkId: string; frameworkName: string; requirements: string[] }>;
  bestPractices: Array<{ category: string; title: string; description: string; implementationSteps: string[]; benefits: string[]; risks: string[]; kpis: string[]; relatedModules: string[]; priority: number }>;
  kpiDefinitions: Array<{ name: string; formula: string; description: string; unit: string; target: number; threshold: number; frequency: string; dataSource: string; benchmark: number }>;
  deploymentCount: number;
  organizationId: string;
  organizationName: string;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

interface Deployment {
  id: string;
  templateId: string;
  templateName: string;
  industry: string;
  organizationId: string;
  organizationName: string;
  status: 'pending' | 'deploying' | 'completed' | 'failed' | 'rolled_back';
  enabledModules: string[];
  configOverrides: Record<string, unknown>;
  deployedBy: string;
  deployedAt: string;
  completedAt?: string;
  rolledBackAt?: string;
  rollbackReason?: string;
  logs: Array<{ timestamp: string; level: string; message: string }>;
}

interface ComplianceFramework {
  id: string;
  name: string;
  description: string;
  version: string;
  industry: string;
  organizationId: string;
  organizationName: string;
  requirements: Array<{
    id: string;
    code: string;
    description: string;
    category: string;
    mandatory: boolean;
    evidenceRequired: string[];
    auditFrequency: string;
    implementationGuidance: string;
  }>;
  controls: Array<{
    id: string;
    requirementId: string;
    name: string;
    type: string;
    description: string;
    automated: boolean;
    testProcedure: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

const INDUSTRIES = [
  { id: 'healthcare', name: 'Healthcare', icon: <Heart className="w-4 h-4" />, frameworks: ['FDA', 'HIPAA', 'ISO 13485'] },
  { id: 'automotive', name: 'Automotive', icon: <Truck className="w-4 h-4" />, frameworks: ['IATF 16949', 'ISO 9001'] },
  { id: 'aerospace', name: 'Aerospace', icon: <Plane className="w-4 h-4" />, frameworks: ['AS9100', 'ISO 9001'] },
  { id: 'manufacturing', name: 'Manufacturing', icon: <Factory className="w-4 h-4" />, frameworks: ['ISO 9001', 'ISO 14001'] },
  { id: 'retail', name: 'Retail', icon: <Building2 className="w-4 h-4" />, frameworks: ['PCI-DSS', 'GDPR'] },
  { id: 'wholesale', name: 'Wholesale', icon: <Building2 className="w-4 h-4" />, frameworks: ['ISO 9001'] },
  { id: 'construction', name: 'Construction', icon: <Hammer className="w-4 h-4" />, frameworks: ['ISO 9001', 'ISO 45001'] },
  { id: 'energy', name: 'Energy', icon: <Zap className="w-4 h-4" />, frameworks: ['ISO 14001', 'NERC CIP'] },
  { id: 'chemicals', name: 'Chemicals', icon: <Flask className="w-4 h-4" />, frameworks: ['ISO 9001', 'ISO 14001', 'REACH'] },
  { id: 'food_beverage', name: 'Food & Beverage', icon: <Wheat className="w-4 h-4" />, frameworks: ['FSMA', 'HACCP', 'ISO 22000'] },
  { id: 'pharmaceuticals', name: 'Pharmaceuticals', icon: <Pill className="w-4 h-4" />, frameworks: ['FDA', 'GMP', 'ISO 13485'] },
  { id: 'electronics', name: 'Electronics', icon: <Cpu className="w-4 h-4" />, frameworks: ['ISO 9001', 'IEC 61508'] },
  { id: 'textiles', name: 'Textiles', icon: <Shield className="w-4 h-4" />, frameworks: ['ISO 9001', 'OEKO-TEX'] },
  { id: 'logistics', name: 'Logistics', icon: <Truck className="w-4 h-4" />, frameworks: ['ISO 9001', 'ISO 28000'] },
  { id: 'telecommunications', name: 'Telecommunications', icon: <Globe className="w-4 h-4" />, frameworks: ['ISO 9001', 'TL 9000'] },
  { id: 'financial_services', name: 'Financial Services', icon: <Building2 className="w-4 h-4" />, frameworks: ['SOX', 'PCI-DSS', 'GDPR', 'Basel III'] },
  { id: 'public_sector', name: 'Public Sector', icon: <Building2 className="w-4 h-4" />, frameworks: ['NIST', 'FISMA', 'FedRAMP'] },
  { id: 'education', name: 'Education', icon: <BookOpen className="w-4 h-4" />, frameworks: ['FERPA', 'ISO 21001'] },
  { id: 'agriculture', name: 'Agriculture', icon: <Wheat className="w-4 h-4" />, frameworks: ['GlobalG.A.P.', 'ISO 22000'] },
  { id: 'mining', name: 'Mining', icon: <Hammer className="w-4 h-4" />, frameworks: ['ISO 9001', 'ISO 14001', 'ISO 45001'] },
];

const TEMPLATE_STATUSES = ['draft', 'published', 'deprecated', 'archived'];
const DEPLOYMENT_STATUSES = ['pending', 'deploying', 'completed', 'failed', 'rolled_back'];

function formatDate(dateStr: string) {
  return format(new Date(dateStr), 'MMM dd, yyyy HH:mm');
}

function StatusBadge({ status, type }: { status: string; type: 'template' | 'deployment' }) {
  const configs: Record<string, { bg: string; text: string; icon: React.ReactNode }> = {
    draft: { bg: 'bg-gray-100 text-gray-700', text: 'Draft', icon: <FileText className="w-3 h-3" /> },
    published: { bg: 'bg-green-100 text-green-700', text: 'Published', icon: <CheckCircle className="w-3 h-3" /> },
    deprecated: { bg: 'bg-orange-100 text-orange-700', text: 'Deprecated', icon: <Clock className="w-3 h-3" /> },
    archived: { bg: 'bg-gray-100 text-gray-500', text: 'Archived', icon: <XCircle className="w-3 h-3" /> },
    pending: { bg: 'bg-gray-100 text-gray-700', text: 'Pending', icon: <Clock className="w-3 h-3" /> },
    deploying: { bg: 'bg-blue-100 text-blue-700', text: 'Deploying', icon: <Zap className="w-3 h-3" /> },
    completed: { bg: 'bg-green-100 text-green-700', text: 'Completed', icon: <CheckCircle className="w-3 h-3" /> },
    failed: { bg: 'bg-red-100 text-red-700', text: 'Failed', icon: <XCircle className="w-3 h-3" /> },
    rolled_back: { bg: 'bg-yellow-100 text-yellow-700', text: 'Rolled Back', icon: <Clock className="w-3 h-3" /> },
  };
  const config = configs[status] || { bg: 'bg-gray-100 text-gray-700', text: status, icon: <FileText className="w-3 h-3" /> };
  return (
    <Badge className={`${config.bg} gap-1`} variant="outline">
      {config.icon} {config.text}
    </Badge>
  );
}

export default function AdminIndustryVerticalsPage() {
  const [activeTab, setActiveTab] = useState('templates');
  const [templates, setTemplates] = useState<Template[]>([]);
  const [deployments, setDeployments] = useState<Deployment[]>([]);
  const [frameworks, setFrameworks] = useState<ComplianceFramework[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [industryFilter, setIndustryFilter] = useState('');
  const [orgFilter, setOrgFilter] = useState('');

  const fetchTemplates = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      if (industryFilter) params.append('industry', industryFilter);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/templates?${params}`);
      setTemplates(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch templates');
    }
  }, [searchQuery, statusFilter, industryFilter, orgFilter]);

  const fetchDeployments = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (statusFilter) params.append('status', statusFilter);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/deployments?${params}`);
      setDeployments(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch deployments');
    }
  }, [searchQuery, statusFilter, orgFilter]);

  const fetchFrameworks = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (searchQuery) params.append('search', searchQuery);
      if (industryFilter) params.append('industry', industryFilter);
      if (orgFilter) params.append('organizationId', orgFilter);
      params.append('limit', '100');
      const response = await api.get(`${API_BASE}/compliance/frameworks?${params}`);
      setFrameworks(response.data.data || response.data);
    } catch (error) {
      toast.error('Failed to fetch compliance frameworks');
    }
  }, [searchQuery, industryFilter, orgFilter]);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await Promise.all([
        fetchTemplates(),
        fetchDeployments(),
        fetchFrameworks(),
      ]);
      setLoading(false);
    };
    loadData();
  }, [fetchTemplates, fetchDeployments, fetchFrameworks]);

  const templateColumns: ColumnDef<Template>[] = [
    { header: 'Name', accessorKey: 'name', cell: ({ row }) => (
      <div>
        <p className="font-medium">{row.getValue('name')}</p>
        <p className="text-sm text-gray-500">{row.getValue('description')?.substring(0, 60)}...</p>
      </div>
    )},
    { header: 'Industry', accessorKey: 'industry', cell: ({ row }) => {
      const ind = INDUSTRIES.find(i => i.id === row.getValue('industry'));
      return ind ? <span className="flex items-center gap-1">{ind.icon} {ind.name}</span> : row.getValue('industry');
    }},
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Version', accessorKey: 'version' },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="template" /> },
    { header: 'Modules', accessorKey: 'modules', cell: ({ row }) => row.getValue('modules')?.filter((m: any) => m.enabled).length || 0 },
    { header: 'Compliance', accessorKey: 'complianceMappings', cell: ({ row }) => row.getValue('complianceMappings')?.length || 0 },
    { header: 'Best Practices', accessorKey: 'bestPractices', cell: ({ row }) => row.getValue('bestPractices')?.length || 0 },
    { header: 'KPIs', accessorKey: 'kpiDefinitions', cell: ({ row }) => row.getValue('kpiDefinitions')?.length || 0 },
    { header: 'Deployments', accessorKey: 'deploymentCount' },
    { header: 'Created', accessorKey: 'createdAt', cell: ({ row }) => formatDate(row.getValue('createdAt')) },
  ];

  const deploymentColumns: ColumnDef<Deployment>[] = [
    { header: 'Template', accessorKey: 'templateName' },
    { header: 'Industry', accessorKey: 'industry' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Status', accessorKey: 'status', cell: ({ row }) => <StatusBadge status={row.getValue('status')} type="deployment" /> },
    { header: 'Modules', accessorKey: 'enabledModules', cell: ({ row }) => row.getValue('enabledModules')?.join(', ') || '-' },
    { header: 'Deployed By', accessorKey: 'deployedBy' },
    { header: 'Deployed', accessorKey: 'deployedAt', cell: ({ row }) => formatDate(row.getValue('deployedAt')) },
    { header: 'Completed', accessorKey: 'completedAt', cell: ({ row }) => row.getValue('completedAt') ? formatDate(row.getValue('completedAt')) : '-' },
  ];

  const frameworkColumns: ColumnDef<ComplianceFramework>[] = [
    { header: 'Name', accessorKey: 'name' },
    { header: 'Industry', accessorKey: 'industry' },
    { header: 'Organization', accessorKey: 'organizationName' },
    { header: 'Version', accessorKey: 'version' },
    { header: 'Requirements', accessorKey: 'requirements', cell: ({ row }) => row.getValue('requirements')?.length || 0 },
    { header: 'Controls', accessorKey: 'controls', cell: ({ row }) => row.getValue('controls')?.length || 0 },
    { header: 'Created', accessorKey: 'createdAt', cell: ({ row }) => formatDate(row.getValue('createdAt')) },
  ];

  const getOverviewStats = () => {
    const totalTemplates = templates.length;
    const publishedTemplates = templates.filter(t => t.status === 'published').length;
    const totalDeployments = deployments.length;
    const completedDeployments = deployments.filter(d => d.status === 'completed').length;
    const failedDeployments = deployments.filter(d => d.status === 'failed').length;
    const totalFrameworks = frameworks.length;
    const industriesCovered = new Set(templates.map(t => t.industry)).size;

    return {
      totalTemplates,
      publishedTemplates,
      totalDeployments,
      completedDeployments,
      failedDeployments,
      totalFrameworks,
      industriesCovered,
    };
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Industry Verticals (Admin)</h1>
          <p className="text-gray-600">Platform-wide industry templates, deployments, and compliance oversight</p>
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          {(() => {
            const stats = getOverviewStats();
            return (
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Total Templates</CardTitle>
                    <Factory className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.totalTemplates}</div>
                    <p className="text-xs text-muted-foreground">{stats.publishedTemplates} published</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Total Deployments</CardTitle>
                    <Zap className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.totalDeployments}</div>
                    <p className="text-xs text-muted-foreground">{stats.completedDeployments} completed, {stats.failedDeployments} failed</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Industries Covered</CardTitle>
                    <Globe className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.industriesCovered}</div>
                    <p className="text-xs text-muted-foreground">Out of 20 supported</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Compliance Frameworks</CardTitle>
                    <Shield className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{stats.totalFrameworks}</div>
                    <p className="text-xs text-muted-foreground">Across all industries</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Deployment Success Rate</CardTitle>
                    <Award className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">
                      {stats.totalDeployments > 0
                        ? Math.round((stats.completedDeployments / stats.totalDeployments) * 100)
                        : 0}%
                    </div>
                    <p className="text-xs text-muted-foreground">Completed / Total</p>
                  </CardContent>
                </Card>
              </div>
            );
          })()}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader><CardTitle>Templates by Industry</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {INDUSTRIES.map(ind => {
                    const count = templates.filter(t => t.industry === ind.id).length;
                    if (count === 0) return null;
                    return (
                      <div key={ind.id} className="flex items-center justify-between">
                        <span className="flex items-center gap-2">{ind.icon} {ind.name}</span>
                        <span className="font-medium">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Templates by Status</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {TEMPLATE_STATUSES.map(status => {
                    const count = templates.filter(t => t.status === status).length;
                    const configs: Record<string, { bg: string; text: string }> = {
                      draft: { bg: 'bg-gray-100 text-gray-700', text: 'Draft' },
                      published: { bg: 'bg-green-100 text-green-700', text: 'Published' },
                      deprecated: { bg: 'bg-orange-100 text-orange-700', text: 'Deprecated' },
                      archived: { bg: 'bg-gray-100 text-gray-500', text: 'Archived' },
                    };
                    const config = configs[status];
                    return (
                      <div key={status} className="flex items-center justify-between">
                        <Badge className={`${config.bg} gap-1`} variant="outline">{config.text}</Badge>
                        <span className="font-medium">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader><CardTitle>Deployment Status</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {DEPLOYMENT_STATUSES.map(status => {
                    const count = deployments.filter(d => d.status === status).length;
                    const configs: Record<string, { bg: string; text: string }> = {
                      pending: { bg: 'bg-gray-100 text-gray-700', text: 'Pending' },
                      deploying: { bg: 'bg-blue-100 text-blue-700', text: 'Deploying' },
                      completed: { bg: 'bg-green-100 text-green-700', text: 'Completed' },
                      failed: { bg: 'bg-red-100 text-red-700', text: 'Failed' },
                      rolled_back: { bg: 'bg-yellow-100 text-yellow-700', text: 'Rolled Back' },
                    };
                    const config = configs[status];
                    return (
                      <div key={status} className="flex items-center justify-between">
                        <Badge className={`${config.bg} gap-1`} variant="outline">{config.text}</Badge>
                        <span className="font-medium">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Top Industries by Deployments</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {INDUSTRIES.map(ind => {
                    const count = deployments.filter(d => d.industry === ind.id).length;
                    if (count === 0) return null;
                    return (
                      <div key={ind.id} className="flex items-center justify-between">
                        <span className="flex items-center gap-2">{ind.icon} {ind.name}</span>
                        <span className="font-medium">{count}</span>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v); setSearchQuery(''); setStatusFilter(''); setIndustryFilter(''); setOrgFilter(''); }} className="space-y-4">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="overview"><TrendingUp className="w-4 h-4 mr-2" /> Overview</TabsTrigger>
          <TabsTrigger value="templates"><Factory className="w-4 h-4 mr-2" /> Templates</TabsTrigger>
          <TabsTrigger value="deployments"><Zap className="w-4 h-4 mr-2" /> Deployments</TabsTrigger>
          <TabsTrigger value="frameworks"><Shield className="w-4 h-4 mr-2" /> Compliance</TabsTrigger>
        </TabsList>

        <TabsContent value="templates">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search templates..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All</SelectItem>
                  {TEMPLATE_STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={industryFilter} onValueChange={setIndustryFilter}>
                <SelectTrigger className="w-48"><SelectValue placeholder="Industry" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Industries</SelectItem>
                  {INDUSTRIES.map(i => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchTemplates}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={templateColumns} data={templates} />}
          </div>
        </TabsContent>

        <TabsContent value="deployments">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search deployments..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All</SelectItem>
                  {DEPLOYMENT_STATUSES.map(s => <SelectItem key={s} value={s}>{s.replace('_', ' ')}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchDeployments}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={deploymentColumns} data={deployments} />}
          </div>
        </TabsContent>

        <TabsContent value="frameworks">
          <div className="space-y-4">
            <div className="flex gap-4 flex-wrap">
              <Input placeholder="Search frameworks..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="max-w-md" />
              <Select value={industryFilter} onValueChange={setIndustryFilter}>
                <SelectTrigger className="w-48"><SelectValue placeholder="Industry" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All Industries</SelectItem>
                  {INDUSTRIES.map(i => <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input placeholder="Organization ID..." value={orgFilter} onChange={(e) => setOrgFilter(e.target.value)} className="w-48" />
              <Button variant="outline" onClick={fetchFrameworks}><RefreshCw className="w-4 h-4" /></Button>
            </div>
            {loading ? <div className="flex justify-center py-12">Loading...</div> : <DataTable columns={frameworkColumns} data={frameworks} />}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
