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
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import {
  Plug, Database, Cpu, Globe, FileText, RefreshCw, Plus, Search, Filter, DollarSign, BarChart, Calendar, X,
  ChevronDown, ChevronUp, MoreHorizontal, Settings, Play, Pause,
  RotateCcw, Trash2, Edit, Eye, Download, Upload, Cloud, Server,
  Zap, Shield, Link, Unlink, Wrench, Monitor, Activity,
  Loader2, CheckCircle, AlertCircle, XCircle, Clock
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

interface Integration {
  id: string;
  name: string;
  description?: string;
  category: 'erp' | 'crm' | 'wms' | 'tms' | 'finance' | 'procurement' | 'analytics' | 'communication' | 'custom';
  connector_id?: string;
  connector_name?: string;
  configuration: Record<string, any>;
  status: 'active' | 'inactive' | 'pending' | 'error' | 'paused';
  last_sync_at?: string;
  next_sync_at?: string;
  sync_frequency?: string;
  error_message?: string;
  created_at: string;
  updated_at: string;
}

interface Connector {
  id: string;
  name: string;
  slug: string;
  version: string;
  description?: string;
  type: 'erp' | 'crm' | 'wms' | 'tms' | 'finance' | 'procurement' | 'analytics' | 'communication' | 'custom';
  logo_url?: string;
  auth_type: 'oauth2' | 'api_key' | 'basic' | 'bearer' | 'custom';
  base_config: Record<string, any>;
  endpoints: Record<string, any>;
  schemas: Record<string, any>;
  rate_limits: Record<string, any>;
  is_official: boolean;
  is_custom: boolean;
  status: 'active' | 'deprecated' | 'beta';
  created_at: string;
}

interface Webhook {
  id: string;
  name: string;
  url: string;
  events: string[];
  status: 'active' | 'inactive' | 'failed';
  last_triggered_at?: string;
  success_count: number;
  failure_count: number;
  created_at: string;
}

interface SyncJob {
  id: string;
  integration_id: string;
  integration_name: string;
  direction: 'inbound' | 'outbound' | 'bidirectional';
  mode: 'full' | 'incremental' | 'manual';
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  started_at?: string;
  completed_at?: string;
  records_processed: number;
  records_created: number;
  records_updated: number;
  records_failed: number;
  error_message?: string;
  created_at: string;
}

interface Credential {
  id: string;
  name: string;
  type: 'api_key' | 'oauth2' | 'basic' | 'certificate' | 'database' | 'custom';
  status: 'active' | 'expired' | 'revoked' | 'pending';
  expires_at?: string;
  last_used_at?: string;
  created_at: string;
}

interface Transformation {
  id: string;
  name: string;
  type: 'mapping' | 'script' | 'template' | 'conditional' | 'aggregation' | 'lookup';
  direction: 'inbound' | 'outbound' | 'bidirectional';
  source_schema: Record<string, any>;
  target_schema: Record<string, any>;
  mapping_rules: Record<string, any>;
  status: 'active' | 'inactive' | 'draft';
  created_at: string;
}

const categoryColors = {
  erp: 'bg-blue-100 text-blue-700',
  crm: 'bg-purple-100 text-purple-700',
  wms: 'bg-emerald-100 text-emerald-700',
  tms: 'bg-orange-100 text-orange-700',
  finance: 'bg-amber-100 text-amber-700',
  procurement: 'bg-violet-100 text-violet-700',
  analytics: 'bg-cyan-100 text-cyan-700',
  communication: 'bg-pink-100 text-pink-700',
  custom: 'bg-slate-100 text-slate-700',
};

const statusColors = {
  active: 'bg-emerald-100 text-emerald-700',
  inactive: 'bg-slate-100 text-slate-700',
  pending: 'bg-amber-100 text-amber-700',
  error: 'bg-red-100 text-red-700',
  paused: 'bg-orange-100 text-orange-700',
};

const connectorTypeIcons = {
  erp: Database,
  crm: Users,
  wms: Package,
  tms: Truck,
  finance: DollarSign,
  procurement: ShoppingCart,
  analytics: BarChart,
  communication: MessageSquare,
  custom: Cpu,
};

const categoryLabels: Record<string, string> = {
  erp: 'ERP',
  crm: 'CRM',
  wms: 'WMS',
  tms: 'TMS',
  finance: 'Finance',
  procurement: 'Procurement',
  analytics: 'Analytics',
  communication: 'Communication',
  custom: 'Custom',
};

import { Users, Package, Truck, ShoppingCart, MessageSquare } from 'lucide-react';

export default function IntegrationsPage() {
  const [activeTab, setActiveTab] = useState<'integrations' | 'connectors' | 'webhooks' | 'sync-jobs' | 'credentials' | 'transformations'>('integrations');
  const [loading, setLoading] = useState(false);
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [connectors, setConnectors] = useState<Connector[]>([]);
  const [webhooks, setWebhooks] = useState<Webhook[]>([]);
  const [syncJobs, setSyncJobs] = useState<SyncJob[]>([]);
  const [credentials, setCredentials] = useState<Credential[]>([]);
  const [transformations, setTransformations] = useState<Transformation[]>([]);
  const [selectedIntegration, setSelectedIntegration] = useState<Integration | null>(null);
  const [selectedConnector, setSelectedConnector] = useState<Connector | null>(null);
  const [selectedWebhook, setSelectedWebhook] = useState<Webhook | null>(null);
  const [selectedSyncJob, setSelectedSyncJob] = useState<SyncJob | null>(null);
  const [selectedCredential, setSelectedCredential] = useState<Credential | null>(null);
  const [selectedTransformation, setSelectedTransformation] = useState<Transformation | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState({ category: '', status: '' });
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createType, setCreateType] = useState<'integration' | 'connector' | 'webhook' | 'credential' | 'transformation'>('integration');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [integrationsRes, connectorsRes, webhooksRes, syncJobsRes, credentialsRes, transformationsRes] = await Promise.allSettled([
        apiGet('/private/integration?organization_id=current&limit=100'),
        apiGet('/private/integration/connectors?organization_id=current&limit=100'),
        apiGet('/private/integration/webhooks?organization_id=current&limit=100'),
        apiGet('/private/integration/sync-jobs?organization_id=current&limit=100'),
        apiGet('/private/integration/credentials?organization_id=current&limit=100'),
        apiGet('/private/integration/transformations?organization_id=current&limit=100'),
      ]);

      if (integrationsRes.status === 'fulfilled') setIntegrations(integrationsRes.value.items || []);
      if (connectorsRes.status === 'fulfilled') setConnectors(connectorsRes.value.items || []);
      if (webhooksRes.status === 'fulfilled') setWebhooks(webhooksRes.value.items || []);
      if (syncJobsRes.status === 'fulfilled') setSyncJobs(syncJobsRes.value.items || []);
      if (credentialsRes.status === 'fulfilled') setCredentials(credentialsRes.value.items || []);
      if (transformationsRes.status === 'fulfilled') setTransformations(transformationsRes.value.items || []);
    } catch (error) {
      console.error('Failed to load integrations data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAction = async (action: string, item: any, type: string) => {
    try {
      let endpoint = '';
      switch (type) {
        case 'integration':
          endpoint = `/private/integration/${item.id}`;
          break;
        case 'webhook':
          endpoint = `/private/integration/webhooks/${item.id}`;
          break;
        case 'credential':
          endpoint = `/private/integration/credentials/${item.id}`;
          break;
        case 'transformation':
          endpoint = `/private/integration/transformations/${item.id}`;
          break;
      }

      if (action === 'activate') {
        await apiPost(`${endpoint}/activate`, {});
      } else if (action === 'pause') {
        await apiPost(`${endpoint}/pause`, {});
      } else if (action === 'delete') {
        await apiDelete(endpoint);
      } else if (action === 'sync' && type === 'integration') {
        await apiPost(`${endpoint}/sync`, { direction: 'bidirectional', mode: 'incremental' });
      } else if (action === 'trigger' && type === 'webhook') {
        await apiPost(`${endpoint}/trigger`, { event_type: 'test', payload: { test: true } });
      }
      loadData();
    } catch (error) {
      console.error(`Failed to ${action}:`, error);
      alert(`Failed to ${action}. Please try again.`);
    }
  };

  const filteredIntegrations = integrations.filter(i =>
    i.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    i.connector_name?.toLowerCase().includes(searchQuery.toLowerCase())
  ).filter(i => {
    if (filters.category && i.category !== filters.category) return false;
    if (filters.status && i.status !== filters.status) return false;
    return true;
  });

  const categories = [...new Set(integrations.map(i => i.category))];
  const connectorCategories = [...new Set(connectors.map(c => c.type))];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Integration Marketplace</h1>
          <p className="text-slate-500">Connect ERP, CRM, WMS, TMS & custom systems</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => loadData()} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> Refresh
          </Button>
          <Button onClick={() => {
            const typeMap: Record<string, any> = {
              integrations: 'integration',
              connectors: 'connector',
              webhooks: 'webhook',
              credentials: 'credential',
              transformations: 'transformation',
            };
            setCreateType(typeMap[activeTab] || 'integration');
            setShowCreateModal(true);
          }}>
            <Plus className="h-4 w-4 mr-2" /> New {activeTab.slice(0, -1).charAt(0).toUpperCase() + activeTab.slice(1, -1)}
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
          <TabsTrigger value="integrations"><Plug className="h-4 w-4 mr-2" />Integrations</TabsTrigger>
          <TabsTrigger value="connectors"><Cpu className="h-4 w-4 mr-2" />Connectors</TabsTrigger>
          <TabsTrigger value="webhooks"><Zap className="h-4 w-4 mr-2" />Webhooks</TabsTrigger>
          <TabsTrigger value="sync-jobs"><RotateCcw className="h-4 w-4 mr-2" />Sync Jobs</TabsTrigger>
          <TabsTrigger value="credentials"><Shield className="h-4 w-4 mr-2" />Credentials</TabsTrigger>
          <TabsTrigger value="transformations"><Wrench className="h-4 w-4 mr-2" />Transformations</TabsTrigger>
        </TabsList>

        {/* Integrations Tab */}
        <TabsContent value="integrations" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Active Integrations ({filteredIntegrations.length})</CardTitle>
              <div className="flex items-center gap-2">
                <Select value={filters.category} onValueChange={v => setFilters({...filters, category: v})}>
                  <SelectTrigger className="w-40"><SelectValue placeholder="All Categories" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Categories</SelectItem>
                    {categories.map(c => <SelectItem key={c} value={c}>{categoryLabels[c]}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={filters.status} onValueChange={v => setFilters({...filters, status: v})}>
                  <SelectTrigger className="w-40"><SelectValue placeholder="All Status" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">All Status</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="error">Error</SelectItem>
                    <SelectItem value="paused">Paused</SelectItem>
                  </SelectContent>
                </Select>
                <Input placeholder="Search integrations..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Integration</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Connector</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Last Sync</TableHead>
                      <TableHead>Next Sync</TableHead>
                      <TableHead>Frequency</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredIntegrations.map(integration => (
                      <TableRow key={integration.id} onClick={() => setSelectedIntegration(integration)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-3">
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100">
                              <Plug className="h-4 w-4 text-violet-600" />
                            </div>
                            <div>
                              <p>{integration.name}</p>
                              <p className="text-xs text-slate-500">{integration.description?.substring(0, 50) || 'No description'}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge className={cn(categoryColors[integration.category])}>{categoryLabels[integration.category]}</Badge>
                        </TableCell>
                        <TableCell>{integration.connector_name || 'Custom'}</TableCell>
                        <TableCell>
                          <Badge className={cn(statusColors[integration.status])}>
                            {integration.status === 'error' && <AlertCircle className="h-3 w-3 mr-1" />}
                            {integration.status === 'active' && <CheckCircle className="h-3 w-3 mr-1" />}
                            {integration.status === 'paused' && <Pause className="h-3 w-3 mr-1" />}
                            {integration.status}
                          </Badge>
                        </TableCell>
                        <TableCell>{integration.last_sync_at ? format(new Date(integration.last_sync_at), 'MMM dd, HH:mm') : 'Never'}</TableCell>
                        <TableCell>{integration.next_sync_at ? format(new Date(integration.next_sync_at), 'MMM dd, HH:mm') : 'Manual'}</TableCell>
                        <TableCell>{integration.sync_frequency || 'Manual'}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedIntegration(integration); }}><Eye className="h-4 w-4" /></Button>
                            {integration.status === 'active' && (
                              <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); handleAction('pause', integration, 'integration'); }}><Pause className="h-4 w-4" /></Button>
                            )}
                            {integration.status === 'paused' && (
                              <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); handleAction('activate', integration, 'integration'); }}><Play className="h-4 w-4" /></Button>
                            )}
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); handleAction('sync', integration, 'integration'); }}><RotateCcw className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); handleAction('delete', integration, 'integration'); }} className="text-red-600 hover:text-red-700"><Trash2 className="h-4 w-4" /></Button>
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

        {/* Connectors Tab */}
        <TabsContent value="connectors" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Available Connectors ({connectors.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {connectors.map(connector => (
                    <ConnectorCard
                      key={connector.id}
                      connector={connector}
                      onClick={() => setSelectedConnector(connector)}
                      onInstall={() => handleAction('install', connector, 'connector')}
                    />
                  ))}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Webhooks Tab */}
        <TabsContent value="webhooks" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Webhooks ({webhooks.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Webhook</TableHead>
                      <TableHead>URL</TableHead>
                      <TableHead>Events</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Last Triggered</TableHead>
                      <TableHead>Success Rate</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {webhooks.map(webhook => {
                      const total = webhook.success_count + webhook.failure_count;
                      const successRate = total > 0 ? ((webhook.success_count / total) * 100).toFixed(1) : 'N/A';
                      return (
                        <TableRow key={webhook.id} onClick={() => setSelectedWebhook(webhook)} className="cursor-pointer hover:bg-slate-50">
                          <TableCell className="font-medium">{webhook.name}</TableCell>
                          <TableCell className="font-mono text-sm max-w-xs truncate">{webhook.url}</TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {webhook.events.slice(0, 3).map(e => <Badge key={e} variant="outline" className="text-xs">{e}</Badge>)}
                              {webhook.events.length > 3 && <Badge variant="outline" className="text-xs">+{webhook.events.length - 3}</Badge>}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge className={cn(
                              webhook.status === 'active' ? 'bg-emerald-100 text-emerald-700' :
                              webhook.status === 'inactive' ? 'bg-slate-100 text-slate-700' : 'bg-red-100 text-red-700'
                            )}>{webhook.status}</Badge>
                          </TableCell>
                          <TableCell>{webhook.last_triggered_at ? format(new Date(webhook.last_triggered_at), 'MMM dd, HH:mm') : 'Never'}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className="w-24 h-2 bg-slate-200 rounded-full overflow-hidden">
                                <div className="h-full bg-emerald-500" style={{ width: `${successRate}%` }} />
                              </div>
                              <span className="text-sm font-mono">{successRate}%</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedWebhook(webhook); }}><Eye className="h-4 w-4" /></Button>
                              <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); handleAction('trigger', webhook, 'webhook'); }}><Zap className="h-4 w-4" /></Button>
                              <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); handleAction('delete', webhook, 'webhook'); }} className="text-red-600 hover:text-red-700"><Trash2 className="h-4 w-4" /></Button>
                            </div>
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

        {/* Sync Jobs Tab */}
        <TabsContent value="sync-jobs" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Sync Jobs ({syncJobs.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Job</TableHead>
                      <TableHead>Integration</TableHead>
                      <TableHead>Direction</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Progress</TableHead>
                      <TableHead>Records</TableHead>
                      <TableHead>Duration</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {syncJobs.map(job => {
                      const total = job.records_processed;
                      const created = job.records_created;
                      const updated = job.records_updated;
                      const failed = job.records_failed;
                      const progress = total > 0 ? Math.round(((created + updated) / total) * 100) : 0;
                      const duration = job.started_at && job.completed_at
                        ? Math.round((new Date(job.completed_at).getTime() - new Date(job.started_at).getTime()) / 1000)
                        : null;
                      return (
                        <TableRow key={job.id} onClick={() => setSelectedSyncJob(job)} className="cursor-pointer hover:bg-slate-50">
                          <TableCell className="font-medium">{job.id.slice(0, 8)}...</TableCell>
                          <TableCell>{job.integration_name}</TableCell>
                          <TableCell><Badge variant="outline">{job.direction}</Badge></TableCell>
                          <TableCell><Badge variant="outline">{job.mode}</Badge></TableCell>
                          <TableCell>
                            <Badge className={cn(
                              job.status === 'completed' ? 'bg-emerald-100 text-emerald-700' :
                              job.status === 'running' ? 'bg-blue-100 text-blue-700' :
                              job.status === 'failed' ? 'bg-red-100 text-red-700' :
                              job.status === 'cancelled' ? 'bg-slate-100 text-slate-700' : 'bg-amber-100 text-amber-700'
                            )}>
                              {job.status === 'running' && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}
                              {job.status === 'completed' && <CheckCircle className="h-3 w-3 mr-1" />}
                              {job.status === 'failed' && <XCircle className="h-3 w-3 mr-1" />}
                              {job.status}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="w-32 h-2 bg-slate-200 rounded-full overflow-hidden">
                              <div className="h-full bg-violet-600" style={{ width: `${progress}%` }} />
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-sm">C:{created} U:{updated} F:{failed}</TableCell>
                          <TableCell>{duration ? `${duration}s` : '-'}</TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedSyncJob(job); }}><Eye className="h-4 w-4" /></Button>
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

        {/* Credentials Tab */}
        <TabsContent value="credentials" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Credentials ({credentials.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Credential</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Expires</TableHead>
                      <TableHead>Last Used</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {credentials.map(cred => (
                      <TableRow key={cred.id} onClick={() => setSelectedCredential(cred)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{cred.name}</TableCell>
                        <TableCell><Badge variant="outline">{cred.type}</Badge></TableCell>
                        <TableCell>
                          <Badge className={cn(
                            cred.status === 'active' ? 'bg-emerald-100 text-emerald-700' :
                            cred.status === 'expired' ? 'bg-red-100 text-red-700' :
                            cred.status === 'revoked' ? 'bg-slate-100 text-slate-700' : 'bg-amber-100 text-amber-700'
                          )}>{cred.status}</Badge>
                        </TableCell>
                        <TableCell className={cred.expires_at && new Date(cred.expires_at) < new Date() ? 'text-red-600' : ''}>
                          {cred.expires_at ? format(new Date(cred.expires_at), 'MMM dd, yyyy') : 'Never'}
                        </TableCell>
                        <TableCell>{cred.last_used_at ? format(new Date(cred.last_used_at), 'MMM dd, HH:mm') : 'Never'}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedCredential(cred); }}><Eye className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); handleAction('rotate', cred, 'credential'); }}><RotateCcw className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); handleAction('delete', cred, 'credential'); }} className="text-red-600 hover:text-red-700"><Trash2 className="h-4 w-4" /></Button>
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

        {/* Transformations Tab */}
        <TabsContent value="transformations" className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Transformations ({transformations.length})</CardTitle></CardHeader>
            <CardContent>
              <ScrollArea className="h-[600px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Transformation</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Direction</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Source Schema</TableHead>
                      <TableHead>Target Schema</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {transformations.map(trans => (
                      <TableRow key={trans.id} onClick={() => setSelectedTransformation(trans)} className="cursor-pointer hover:bg-slate-50">
                        <TableCell className="font-medium">{trans.name}</TableCell>
                        <TableCell><Badge variant="outline">{trans.type}</Badge></TableCell>
                        <TableCell><Badge variant="outline">{trans.direction}</Badge></TableCell>
                        <TableCell>
                          <Badge className={cn(
                            trans.status === 'active' ? 'bg-emerald-100 text-emerald-700' :
                            trans.status === 'inactive' ? 'bg-slate-100 text-slate-700' : 'bg-amber-100 text-amber-700'
                          )}>{trans.status}</Badge>
                        </TableCell>
                        <TableCell className="text-sm font-mono max-w-xs truncate">{JSON.stringify(trans.source_schema).slice(0, 50)}...</TableCell>
                        <TableCell className="text-sm font-mono max-w-xs truncate">{JSON.stringify(trans.target_schema).slice(0, 50)}...</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={e => { e.stopPropagation(); setSelectedTransformation(trans); }}><Eye className="h-4 w-4" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Detail Modals */}
      {selectedIntegration && (
        <IntegrationDetailModal integration={selectedIntegration} onClose={() => setSelectedIntegration(null)} onAction={handleAction} />
      )}
      {selectedConnector && (
        <ConnectorDetailModal connector={selectedConnector} onClose={() => setSelectedConnector(null)} />
      )}
      {selectedWebhook && (
        <WebhookDetailModal webhook={selectedWebhook} onClose={() => setSelectedWebhook(null)} onAction={handleAction} />
      )}
      {selectedSyncJob && (
        <SyncJobDetailModal syncJob={selectedSyncJob} onClose={() => setSelectedSyncJob(null)} />
      )}
      {selectedCredential && (
        <CredentialDetailModal credential={selectedCredential} onClose={() => setSelectedCredential(null)} onAction={handleAction} />
      )}
      {selectedTransformation && (
        <TransformationDetailModal transformation={selectedTransformation} onClose={() => setSelectedTransformation(null)} />
      )}

      {/* Create Modal */}
      {showCreateModal && (
        <CreateModal type={createType} onClose={() => setShowCreateModal(false)} onSubmit={async (data) => {
          let endpoint = '';
          switch (createType) {
            case 'integration':
              endpoint = '/private/integration';
              break;
            case 'connector':
              endpoint = '/private/integration/connectors';
              break;
            case 'webhook':
              endpoint = '/private/integration/webhooks';
              break;
            case 'credential':
              endpoint = '/private/integration/credentials';
              break;
            case 'transformation':
              endpoint = '/private/integration/transformations';
              break;
          }
          await apiPost(endpoint, { ...data, organization_id: 'current' });
          loadData();
        }} />
      )}
    </div>
  );
}

// Connector Card Component
function ConnectorCard({ connector, onClick, onInstall }: { connector: Connector; onClick: () => void; onInstall: () => void }) {
  const Icon = connectorTypeIcons[connector.type] || Cpu;
  return (
    <Card className="hover:shadow-lg transition-shadow cursor-pointer h-full" onClick={onClick}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-100">
              {connector.logo_url ? (
                <img src={connector.logo_url} alt={connector.name} className="h-8 w-8 rounded" />
              ) : (
                <Icon className="h-6 w-6 text-violet-600" />
              )}
            </div>
            <div>
              <h4 className="font-medium text-slate-900">{connector.name}</h4>
              <p className="text-xs text-slate-500">v{connector.version}</p>
            </div>
          </div>
          <Badge variant={connector.is_official ? 'default' : connector.is_custom ? 'secondary' : 'outline'} className="text-xs">
            {connector.is_official ? 'Official' : connector.is_custom ? 'Custom' : 'Community'}
          </Badge>
        </div>

        <p className="text-sm text-slate-600 mb-3 line-clamp-2">{connector.description || 'No description'}</p>

        <div className="flex items-center gap-2 mb-3">
          <Badge className={cn(categoryColors[connector.type])}>{categoryLabels[connector.type]}</Badge>
          <Badge variant="outline" className="text-xs">{connector.auth_type}</Badge>
        </div>

        <div className="flex items-center justify-between pt-3 border-t">
          <span className="text-xs text-slate-500">{Object.keys(connector.endpoints).length} endpoints</span>
          <Button size="sm" onClick={(e) => { e.stopPropagation(); onInstall(); }} variant={connector.is_official ? 'default' : 'outline'}>
            Install
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// Detail Modals
function IntegrationDetailModal({ integration, onClose, onAction }: { integration: Integration; onClose: () => void; onAction: (action: string, item: any, type: string) => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-100">
              <Plug className="h-6 w-6 text-violet-600" />
            </div>
            <div>
              <h2 className="text-2xl font-bold">{integration.name}</h2>
              <p className="text-slate-500">{integration.connector_name || 'Custom Integration'}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="configuration">Configuration</TabsTrigger>
            <TabsTrigger value="sync-history">Sync History</TabsTrigger>
            <TabsTrigger value="logs">Logs</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Status" value={<Badge className={cn(statusColors[integration.status])}>{integration.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
              <StatCard label="Category" value={<Badge className={cn(categoryColors[integration.category])}>{categoryLabels[integration.category]}</Badge>} icon={<Database className="h-5 w-5" />} />
              <StatCard label="Last Sync" value={integration.last_sync_at ? format(new Date(integration.last_sync_at), 'MMM dd, HH:mm') : 'Never'} icon={<Clock className="h-5 w-5" />} />
              <StatCard label="Next Sync" value={integration.next_sync_at ? format(new Date(integration.next_sync_at), 'MMM dd, HH:mm') : 'Manual'} icon={<RotateCcw className="h-5 w-5" />} />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader><CardTitle>Configuration</CardTitle></CardHeader>
                <CardContent>
                  <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-64">{JSON.stringify(integration.configuration, null, 2)}</pre>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="flex items-center justify-between"><CardTitle>Actions</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  <Button className="w-full" onClick={() => onAction('sync', integration, 'integration')}>
                    <RotateCcw className="h-4 w-4 mr-2" /> Trigger Sync
                  </Button>
                  {integration.status === 'active' && (
                    <Button variant="outline" className="w-full" onClick={() => onAction('pause', integration, 'integration')}>
                      <Pause className="h-4 w-4 mr-2" /> Pause
                    </Button>
                  )}
                  {integration.status === 'paused' && (
                    <Button variant="default" className="w-full" onClick={() => onAction('activate', integration, 'integration')}>
                      <Play className="h-4 w-4 mr-2" /> Resume
                    </Button>
                  )}
                  <Button variant="outline" className="w-full" onClick={() => onAction('delete', integration, 'integration')}>
                    <Trash2 className="h-4 w-4 mr-2" /> Delete
                  </Button>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="configuration">
            <Card>
              <CardHeader><CardTitle>Full Configuration</CardTitle></CardHeader>
              <CardContent>
                <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-96">{JSON.stringify(integration.configuration, null, 2)}</pre>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="sync-history">
            <p className="text-slate-500 text-center py-8">Sync history would be loaded here</p>
          </TabsContent>

          <TabsContent value="logs">
            <p className="text-slate-500 text-center py-8">Integration logs would be loaded here</p>
          </TabsContent>
        </Tabs>
      </div>
    </Modal>
  );
}

function ConnectorDetailModal({ connector, onClose }: { connector: Connector; onClose: () => void }) {
  const Icon = connectorTypeIcons[connector.type] || Cpu;
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-100">
              {connector.logo_url ? (
                <img src={connector.logo_url} alt={connector.name} className="h-8 w-8 rounded" />
              ) : (
                <Icon className="h-6 w-6 text-violet-600" />
              )}
            </div>
            <div>
              <h2 className="text-2xl font-bold">{connector.name}</h2>
              <p className="text-slate-500">v{connector.version} • {categoryLabels[connector.type]}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="endpoints">Endpoints</TabsTrigger>
            <TabsTrigger value="schemas">Schemas</TabsTrigger>
            <TabsTrigger value="config">Configuration</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            <div className="grid gap-4 md:grid-cols-4">
              <StatCard label="Type" value={categoryLabels[connector.type]} icon={<Icon className="h-5 w-5" />} />
              <StatCard label="Auth Type" value={connector.auth_type.toUpperCase()} icon={<Shield className="h-5 w-5" />} />
              <StatCard label="Status" value={<Badge variant={connector.status === 'active' ? 'default' : 'secondary'}>{connector.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
              <StatCard label="Endpoints" value={Object.keys(connector.endpoints).length} icon={<Link className="h-5 w-5" />} />
            </div>

            <Card>
              <CardHeader><CardTitle>Description</CardTitle></CardHeader>
              <CardContent><p className="text-slate-600">{connector.description || 'No description provided'}</p></CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Base Configuration</CardTitle></CardHeader>
              <CardContent>
                <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-64">{JSON.stringify(connector.base_config, null, 2)}</pre>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="endpoints">
            <Card>
              <CardHeader><CardTitle>Available Endpoints</CardTitle></CardHeader>
              <CardContent>
                <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-96">{JSON.stringify(connector.endpoints, null, 2)}</pre>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="schemas">
            <Card>
              <CardHeader><CardTitle>Data Schemas</CardTitle></CardHeader>
              <CardContent>
                <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-96">{JSON.stringify(connector.schemas, null, 2)}</pre>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="config">
            <Card>
              <CardHeader><CardTitle>Rate Limits & Retry Policy</CardTitle></CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2">
                <div>
                  <h4 className="font-medium mb-2">Rate Limits</h4>
                  <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-64">{JSON.stringify(connector.rate_limits, null, 2)}</pre>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </Modal>
  );
}

function WebhookDetailModal({ webhook, onClose, onAction }: { webhook: Webhook; onClose: () => void; onAction: (action: string, item: any, type: string) => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{webhook.name}</h2>
            <p className="text-slate-500">{webhook.url}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Status" value={<Badge className={cn(
            webhook.status === 'active' ? 'bg-emerald-100 text-emerald-700' :
            webhook.status === 'inactive' ? 'bg-slate-100 text-slate-700' : 'bg-red-100 text-red-700'
          )}>{webhook.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
          <StatCard label="Events" value={webhook.events.length} icon={<Zap className="h-5 w-5" />} />
          <StatCard label="Success Rate" value={`${((webhook.success_count / (webhook.success_count + webhook.failure_count)) * 100).toFixed(1)}%`} icon={<CheckCircle className="h-5 w-5" />} />
          <StatCard label="Last Triggered" value={webhook.last_triggered_at ? format(new Date(webhook.last_triggered_at), 'MMM dd, HH:mm') : 'Never'} icon={<Clock className="h-5 w-5" />} />
        </div>

        <Card>
          <CardHeader className="flex items-center justify-between"><CardTitle>Events</CardTitle></CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {webhook.events.map(e => <Badge key={e} variant="outline">{e}</Badge>)}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between"><CardTitle>Actions</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <Button className="w-full" onClick={() => onAction('trigger', webhook, 'webhook')}>
              <Zap className="h-4 w-4 mr-2" /> Test Trigger
            </Button>
            <Button variant="outline" className="w-full" onClick={() => onAction('delete', webhook, 'webhook')}>
              <Trash2 className="h-4 w-4 mr-2" /> Delete
            </Button>
          </CardContent>
        </Card>
      </div>
    </Modal>
  );
}

function SyncJobDetailModal({ syncJob, onClose }: { syncJob: SyncJob; onClose: () => void }) {
  const total = syncJob.records_processed;
  const progress = total > 0 ? Math.round(((syncJob.records_created + syncJob.records_updated) / total) * 100) : 0;
  const duration = syncJob.started_at && syncJob.completed_at
    ? Math.round((new Date(syncJob.completed_at).getTime() - new Date(syncJob.started_at).getTime()) / 1000)
    : null;

  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">Sync Job #{syncJob.id.slice(0, 8)}</h2>
            <p className="text-slate-500">{syncJob.integration_name}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Status" value={<Badge className={cn(
            syncJob.status === 'completed' ? 'bg-emerald-100 text-emerald-700' :
            syncJob.status === 'running' ? 'bg-blue-100 text-blue-700' :
            syncJob.status === 'failed' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
          )}>{syncJob.status}</Badge>} icon={<Activity className="h-5 w-5" />} />
          <StatCard label="Direction" value={syncJob.direction} icon={<RotateCcw className="h-5 w-5" />} />
          <StatCard label="Mode" value={syncJob.mode} icon={<Settings className="h-5 w-5" />} />
          <StatCard label="Duration" value={duration ? `${duration}s` : 'Running...'} icon={<Clock className="h-5 w-5" />} />
        </div>

        <Card>
          <CardHeader><CardTitle>Progress</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-medium">Overall Progress</span>
                  <span className="font-bold text-violet-600">{progress}%</span>
                </div>
                <div className="h-4 bg-slate-200 rounded-full overflow-hidden">
                  <div className="h-full bg-violet-600" style={{ width: `${progress}%` }} />
                </div>
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                <div className="p-4 bg-emerald-50 rounded-lg text-center">
                  <p className="text-sm text-emerald-600">Created</p>
                  <p className="text-2xl font-bold text-emerald-800">{syncJob.records_created}</p>
                </div>
                <div className="p-4 bg-blue-50 rounded-lg text-center">
                  <p className="text-sm text-blue-600">Updated</p>
                  <p className="text-2xl font-bold text-blue-800">{syncJob.records_updated}</p>
                </div>
                <div className="p-4 bg-red-50 rounded-lg text-center">
                  <p className="text-sm text-red-600">Failed</p>
                  <p className="text-2xl font-bold text-red-800">{syncJob.records_failed}</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {syncJob.error_message && (
          <Card className="border-red-200">
            <CardHeader><CardTitle className="text-red-700">Error</CardTitle></CardHeader>
            <CardContent><p className="text-red-600">{syncJob.error_message}</p></CardContent>
          </Card>
        )}
      </div>
    </Modal>
  );
}

function CredentialDetailModal({ credential, onClose, onAction }: { credential: Credential; onClose: () => void; onAction: (action: string, item: any, type: string) => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="lg">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{credential.name}</h2>
            <p className="text-slate-500">{credential.type.toUpperCase()}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <StatCard label="Status" value={<Badge className={cn(
            credential.status === 'active' ? 'bg-emerald-100 text-emerald-700' :
            credential.status === 'expired' ? 'bg-red-100 text-red-700' :
            credential.status === 'revoked' ? 'bg-slate-100 text-slate-700' : 'bg-amber-100 text-amber-700'
          )}>{credential.status}</Badge>} icon={<Shield className="h-5 w-5" />} />
          <StatCard label="Type" value={credential.type} icon={<Key className="h-5 w-5" />} />
          <StatCard label="Expires" value={credential.expires_at ? format(new Date(credential.expires_at), 'MMM dd, yyyy') : 'Never'} icon={<Calendar className="h-5 w-5" />} />
          <StatCard label="Last Used" value={credential.last_used_at ? format(new Date(credential.last_used_at), 'MMM dd, HH:mm') : 'Never'} icon={<Clock className="h-5 w-5" />} />
        </div>

        <Card>
          <CardHeader className="flex items-center justify-between"><CardTitle>Actions</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            <Button className="w-full" onClick={() => onAction('rotate', credential, 'credential')}>
              <RotateCcw className="h-4 w-4 mr-2" /> Rotate Credential
            </Button>
            <Button variant="outline" className="w-full" onClick={() => onAction('decrypt', credential, 'credential')}>
              <Eye className="h-4 w-4 mr-2" /> View Decrypted
            </Button>
            <Button variant="outline" className="w-full" onClick={() => onAction('delete', credential, 'credential')}>
              <Trash2 className="h-4 w-4 mr-2" /> Delete
            </Button>
          </CardContent>
        </Card>
      </div>
    </Modal>
  );
}

function TransformationDetailModal({ transformation, onClose }: { transformation: Transformation; onClose: () => void }) {
  return (
    <Modal isOpen={true} onClose={onClose} size="xl">
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-bold">{transformation.name}</h2>
            <p className="text-slate-500">{transformation.type} • {transformation.direction}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>

        <Tabs defaultValue="mapping" className="space-y-4">
          <TabsList>
            <TabsTrigger value="mapping">Mapping Rules</TabsTrigger>
            <TabsTrigger value="source">Source Schema</TabsTrigger>
            <TabsTrigger value="target">Target Schema</TabsTrigger>
            <TabsTrigger value="conditions">Conditions</TabsTrigger>
          </TabsList>

          <TabsContent value="mapping">
            <Card>
              <CardHeader><CardTitle>Mapping Rules</CardTitle></CardHeader>
              <CardContent>
                <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-96">{JSON.stringify(transformation.mapping_rules, null, 2)}</pre>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="source">
            <Card>
              <CardHeader><CardTitle>Source Schema</CardTitle></CardHeader>
              <CardContent>
                <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-96">{JSON.stringify(transformation.source_schema, null, 2)}</pre>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="target">
            <Card>
              <CardHeader><CardTitle>Target Schema</CardTitle></CardHeader>
              <CardContent>
                <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-96">{JSON.stringify(transformation.target_schema, null, 2)}</pre>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="conditions">
            <Card>
              <CardHeader><CardTitle>Conditions</CardTitle></CardHeader>
              <CardContent>
                <pre className="text-xs bg-slate-100 p-4 rounded overflow-auto max-h-96">{JSON.stringify(transformation.mapping_rules, null, 2)}</pre>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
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
    integration: [
      { name: 'name', label: 'Integration Name', type: 'text', required: true },
      { name: 'description', label: 'Description', type: 'textarea' },
      { name: 'category', label: 'Category', type: 'select', options: ['erp', 'crm', 'wms', 'tms', 'finance', 'procurement', 'analytics', 'communication', 'custom'], required: true },
      { name: 'connector_id', label: 'Connector ID', type: 'text' },
      { name: 'sync_frequency', label: 'Sync Frequency', type: 'select', options: ['manual', 'every_5min', 'every_15min', 'every_30min', 'hourly', 'daily'] },
    ],
    connector: [
      { name: 'name', label: 'Connector Name', type: 'text', required: true },
      { name: 'slug', label: 'Slug', type: 'text', required: true },
      { name: 'version', label: 'Version', type: 'text', required: true, default: '1.0.0' },
      { name: 'description', label: 'Description', type: 'textarea' },
      { name: 'type', label: 'Type', type: 'select', options: ['erp', 'crm', 'wms', 'tms', 'finance', 'procurement', 'analytics', 'communication', 'custom'], required: true },
      { name: 'auth_type', label: 'Auth Type', type: 'select', options: ['oauth2', 'api_key', 'basic', 'bearer', 'custom'], required: true },
    ],
    webhook: [
      { name: 'name', label: 'Webhook Name', type: 'text', required: true },
      { name: 'url', label: 'URL', type: 'url', required: true },
      { name: 'events', label: 'Events (comma-separated)', type: 'text', required: true },
      { name: 'description', label: 'Description', type: 'textarea' },
    ],
    credential: [
      { name: 'name', label: 'Credential Name', type: 'text', required: true },
      { name: 'type', label: 'Type', type: 'select', options: ['api_key', 'oauth2', 'basic', 'certificate', 'database', 'custom'], required: true },
      { name: 'data', label: 'Credential Data (JSON)', type: 'textarea', required: true },
      { name: 'description', label: 'Description', type: 'textarea' },
      { name: 'expires_at', label: 'Expires At', type: 'datetime-local' },
    ],
    transformation: [
      { name: 'name', label: 'Transformation Name', type: 'text', required: true },
      { name: 'type', label: 'Type', type: 'select', options: ['mapping', 'script', 'template', 'conditional', 'aggregation', 'lookup'], required: true },
      { name: 'direction', label: 'Direction', type: 'select', options: ['inbound', 'outbound', 'bidirectional'], required: true },
      { name: 'source_schema', label: 'Source Schema (JSON)', type: 'textarea', required: true },
      { name: 'target_schema', label: 'Target Schema (JSON)', type: 'textarea', required: true },
      { name: 'mapping_rules', label: 'Mapping Rules (JSON)', type: 'textarea', required: true },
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
              <Textarea value={formData[field.name] || ''} onChange={e => setFormData({...formData, [field.name]: e.target.value})} rows={4} />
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

function StatCard({ label, value, icon }: { label: string; value: string | number | React.ReactNode; icon: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-slate-500">{label}</p>
            <p className="text-2xl font-bold text-slate-900">{typeof value === 'string' || typeof value === 'number' ? value : ''}</p>
            {typeof value === 'object' && value}
          </div>
          <div className="p-2 bg-violet-100 rounded-lg">{icon}</div>
        </div>
      </CardContent>
    </Card>
  );
}

import { Key } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
