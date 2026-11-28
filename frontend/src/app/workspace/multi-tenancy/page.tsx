'use client';

import { Fragment, useState, useEffect } from 'react';
import { api } from '@/lib/api';
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
  Badge,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Label,
  Textarea,
  ScrollArea,
  Separator,
  Progress,
  Alert,
  AlertTitle,
  AlertDescription,
} from '@/components/ui';
import {
  Plus,
  Search,
  Filter,
  Settings,
  Users,
  Building2,
  Shield,
  Globe,
  Key,
  BarChart2,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Clock,
  RefreshCw,
  Loader2,
  Activity,
  DollarSign,
  HardDrive,
  Zap,
  Link2,
  Mail,
  Bell,
  Lock,
  Unlock,
  Eye,
  Trash2,
} from 'lucide-react';
import { format } from 'date-fns';

interface Tenant {
  id: string;
  name: string;
  subdomain: string;
  custom_domain: string | null;
  status: string;
  tier: string;
  isolation_level: string;
  current_users: number;
  current_storage_bytes: number;
  current_api_calls_this_month: number;
  limits: {
    max_users: number;
    max_storage_gb: number;
    max_api_calls_per_month: number;
    max_custom_domains: number;
    max_teams: number;
    max_projects: number;
    max_file_size_mb: number;
    max_concurrent_jobs: number;
  };
  trial_ends_at: string | null;
  created_at: string;
  updated_at: string;
}

interface Feature {
  id: string;
  feature_key: string;
  name: string;
  type: string;
  status: string;
  enabled_at: string | null;
  expires_at: string | null;
  usage_count: number;
}

interface Domain {
  id: string;
  domain: string;
  type: string;
  status: string;
  is_primary: boolean;
  verified_at: string | null;
  expires_at: string | null;
  error_message?: string | null;
  dns_config?: {
    records?: Array<{ type: string; name: string; value: string; ttl: number }>;
  } | null;
}

interface Usage {
  id: string;
  metric_type: string;
  value: number;
  limit_value: number;
  utilization_percentage: number;
  limit_exceeded: boolean;
  period_start: string;
  period_end: string;
}

interface Invitation {
  id: string;
  email: string;
  name: string | null;
  role: string;
  status: string;
  expires_at: string | null;
  created_at: string;
}

interface DashboardData {
  total_tenants: number;
  active_tenants: number;
  suspended_tenants: number;
  trial_tenants: number;
  by_tier: Record<string, number>;
  total_users: number;
  total_storage_gb: number;
  total_api_calls_month: number;
  avg_utilization: number;
  expiring_trials: Tenant[];
  limit_exceeded_tenants: Tenant[];
}

export default function MultiTenancyPage() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [features, setFeatures] = useState<Feature[]>([]);
  const [domains, setDomains] = useState<Domain[]>([]);
  const [usage, setUsage] = useState<Usage[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedTenantId, setSelectedTenantId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [tierFilter, setTierFilter] = useState('all');
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showInviteDialog, setShowInviteDialog] = useState(false);
  const [showDomainDialog, setShowDomainDialog] = useState(false);
  const [domainForm, setDomainForm] = useState({ domain: '', type: 'alias' });
  const [domainError, setDomainError] = useState('');
  const [workingDomainId, setWorkingDomainId] = useState('');
  const [newTenant, setNewTenant] = useState({
    name: '',
    subdomain: '',
    custom_domain: '',
    description: '',
    tier: 'starter',
    isolation_level: 'shared',
    owner_user_id: '',
    trial_days: 14,
  });
  const [inviteData, setInviteData] = useState({
    email: '',
    name: '',
    role: 'member',
    expires_in_days: 7,
  });
  const selectedTenant = tenants.find((tenant) => tenant.id === selectedTenantId) ?? null;

  const fetchTenants = async () => {
    try {
      const response = await api.get('/private/multi-tenancy/tenants', {
        params: { search: searchQuery, status: statusFilter !== 'all' ? statusFilter : undefined, tier: tierFilter !== 'all' ? tierFilter : undefined },
      });
      const items: Tenant[] = response.data.items ?? [];
      setTenants(items);
      if (!selectedTenantId || !items.some((tenant) => tenant.id === selectedTenantId)) {
        setSelectedTenantId(items[0]?.id ?? '');
      }
    } catch (error) {
      console.error('Failed to fetch tenants:', error);
    }
  };

  const fetchDashboard = async () => {
    try {
      const response = await api.get('/private/multi-tenancy/dashboard');
      setDashboard(response.data);
    } catch (error) {
      console.error('Failed to fetch dashboard:', error);
    }
  };

  const fetchFeatures = async () => {
    if (!selectedTenantId) return;
    try {
      const response = await api.get(`/private/multi-tenancy/tenants/${selectedTenantId}/features`);
      setFeatures(response.data.items);
    } catch (error) {
      console.error('Failed to fetch features:', error);
    }
  };

  const fetchDomains = async () => {
    if (!selectedTenantId) return;
    try {
      const response = await api.get(`/private/multi-tenancy/tenants/${selectedTenantId}/domains`);
      setDomains(response.data.items);
    } catch (error) {
      console.error('Failed to fetch domains:', error);
    }
  };

  const fetchUsage = async () => {
    if (!selectedTenantId) return;
    try {
      const response = await api.get(`/private/multi-tenancy/tenants/${selectedTenantId}/usage`);
      setUsage(response.data.items);
    } catch (error) {
      console.error('Failed to fetch usage:', error);
    }
  };

  const fetchInvitations = async () => {
    if (!selectedTenantId) return;
    try {
      const response = await api.get(`/private/multi-tenancy/tenants/${selectedTenantId}/invitations`);
      setInvitations(response.data);
    } catch (error) {
      console.error('Failed to fetch invitations:', error);
    }
  };

  const handleFeatureToggle = async (featureKey: string, action: 'enable' | 'disable') => {
    if (!selectedTenantId) return;
    try {
      await api.post(`/private/multi-tenancy/tenants/${selectedTenantId}/features/${encodeURIComponent(featureKey)}/${action}`);
      await fetchFeatures();
    } catch (error) {
      console.error(`Failed to ${action} tenant feature:`, error);
    }
  };

  const handleTierChange = async (tenantId: string, tier: string) => {
    try {
      await api.put(`/private/multi-tenancy/tenants/${tenantId}`, { tier });
      await Promise.all([fetchTenants(), fetchDashboard()]);
    } catch (error) {
      console.error('Failed to change tenant tier:', error);
    }
  };

  const handleCreateTenant = async () => {
    try {
      await api.post('/private/multi-tenancy/tenants', newTenant);
      setShowCreateDialog(false);
      setNewTenant({ name: '', subdomain: '', custom_domain: '', description: '', tier: 'starter', isolation_level: 'shared', owner_user_id: '', trial_days: 14 });
      fetchTenants();
    } catch (error) {
      console.error('Failed to create tenant:', error);
    }
  };

  const handleInviteUser = async () => {
    try {
      await api.post(`/private/multi-tenancy/tenants/${selectedTenantId}/invitations`, inviteData);
      setShowInviteDialog(false);
      setInviteData({ email: '', name: '', role: 'member', expires_in_days: 7 });
      fetchInvitations();
    } catch (error) {
      console.error('Failed to send invitation:', error);
    }
  };

  const handleAddDomain = async () => {
    if (!selectedTenantId) return;
    setDomainError('');
    try {
      await api.post(`/private/multi-tenancy/tenants/${selectedTenantId}/domains`, domainForm);
      setShowDomainDialog(false);
      setDomainForm({ domain: '', type: 'alias' });
      await fetchDomains();
    } catch (error: any) {
      setDomainError(error?.response?.data?.message || 'Could not add this domain. Check the domain name and try again.');
    }
  };

  const handleVerifyDomain = async (domainId: string) => {
    if (!selectedTenantId) return;
    setDomainError('');
    setWorkingDomainId(domainId);
    try {
      await api.post(`/private/multi-tenancy/tenants/${selectedTenantId}/domains/${domainId}/verify`);
      await fetchDomains();
    } catch (error: any) {
      setDomainError(error?.response?.data?.message || 'Could not check the DNS verification record.');
    } finally {
      setWorkingDomainId('');
    }
  };

  const handleRemoveDomain = async (domainId: string) => {
    if (!selectedTenantId || !confirm('Remove this domain?')) return;
    setDomainError('');
    setWorkingDomainId(domainId);
    try {
      await api.delete(`/private/multi-tenancy/tenants/${selectedTenantId}/domains/${domainId}`);
      await fetchDomains();
    } catch (error: any) {
      setDomainError(error?.response?.data?.message || 'Could not remove this domain.');
    } finally {
      setWorkingDomainId('');
    }
  };

  const handleSuspendTenant = async (tenantId: string) => {
    const reason = prompt('Enter suspension reason:');
    if (!reason) return;
    try {
      await api.post(`/private/multi-tenancy/tenants/${tenantId}/suspend`, { reason });
      fetchTenants();
    } catch (error) {
      console.error('Failed to suspend tenant:', error);
    }
  };

  const handleReactivateTenant = async (tenantId: string) => {
    try {
      await api.post(`/private/multi-tenancy/tenants/${tenantId}/reactivate`);
      fetchTenants();
    } catch (error) {
      console.error('Failed to reactivate tenant:', error);
    }
  };

  const handleDeleteTenant = async (tenantId: string) => {
    if (!confirm('Are you sure you want to delete this tenant? This action cannot be undone.')) return;
    try {
      await api.delete(`/private/multi-tenancy/tenants/${tenantId}`);
      fetchTenants();
    } catch (error) {
      console.error('Failed to delete tenant:', error);
    }
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline' | 'success'> = {
      active: 'success',
      suspended: 'destructive',
      trial: 'default',
      expired: 'destructive',
      provisioning: 'outline',
      deprovisioning: 'outline',
      deleted: 'secondary',
    };
    return <Badge variant={variants[status] || 'default'}>{status}</Badge>;
  };

  const getTierBadge = (tier: string) => {
    const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline' | 'success'> = {
      free: 'outline',
      starter: 'secondary',
      professional: 'default',
      enterprise: 'success',
      custom: 'outline',
    };
    return <Badge variant={variants[tier] || 'default'}>{tier}</Badge>;
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  useEffect(() => {
    void fetchTenants();
    void fetchDashboard();
  }, []);

  useEffect(() => {
    if (!selectedTenantId) {
      setFeatures([]);
      setDomains([]);
      setUsage([]);
      setInvitations([]);
      return;
    }
    void fetchFeatures();
    void fetchDomains();
    void fetchUsage();
    void fetchInvitations();
  }, [selectedTenantId]);

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Multi-Tenancy</h1>
          <p className="text-muted-foreground">Manage tenants, features, domains, and billing</p>
        </div>
        <Button onClick={() => setShowCreateDialog(true)}>
          <Plus className="mr-2 h-4 w-4" /> New Tenant
        </Button>
      </div>

      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Tenant</DialogTitle>
            <DialogDescription>Provision a new tenant with tier-based limits</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Name</Label>
              <Input value={newTenant.name} onChange={e => setNewTenant({...newTenant, name: e.target.value})} placeholder="Acme Corporation" />
            </div>
            <div>
              <Label>Subdomain</Label>
              <Input value={newTenant.subdomain} onChange={e => setNewTenant({...newTenant, subdomain: e.target.value})} placeholder="acme-corp" />
            </div>
            <div>
              <Label>Custom Domain (optional)</Label>
              <Input value={newTenant.custom_domain} onChange={e => setNewTenant({...newTenant, custom_domain: e.target.value})} placeholder="app.acme.com" />
            </div>
            <div>
              <Label>Description</Label>
              <Textarea value={newTenant.description} onChange={e => setNewTenant({...newTenant, description: e.target.value})} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Tier</Label>
                <Select value={newTenant.tier} onValueChange={v => setNewTenant({...newTenant, tier: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="free">Free</SelectItem>
                    <SelectItem value="starter">Starter</SelectItem>
                    <SelectItem value="professional">Professional</SelectItem>
                    <SelectItem value="enterprise">Enterprise</SelectItem>
                    <SelectItem value="custom">Custom</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Isolation Level</Label>
                <Select value={newTenant.isolation_level} onValueChange={v => setNewTenant({...newTenant, isolation_level: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="shared">Shared Database</SelectItem>
                    <SelectItem value="schema">Separate Schema</SelectItem>
                    <SelectItem value="database">Separate Database</SelectItem>
                    <SelectItem value="cluster">Separate Cluster</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Owner User ID (optional)</Label>
                <Input value={newTenant.owner_user_id} onChange={e => setNewTenant({...newTenant, owner_user_id: e.target.value})} placeholder="user-uuid" />
              </div>
              <div>
                <Label>Trial Days</Label>
                <Input type="number" value={newTenant.trial_days} onChange={e => setNewTenant({...newTenant, trial_days: parseInt(e.target.value)})} min="0" max="90" />
              </div>
              <div className="flex justify-end space-x-2">
                <Button variant="outline" onClick={() => setShowCreateDialog(false)}>Cancel</Button>
                <Button onClick={handleCreateTenant}>Create Tenant</Button>
              </div>
            </div>
          </div>
        </DialogContent>
          </Dialog>

        <Dialog open={showInviteDialog} onOpenChange={setShowInviteDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Invite User to Tenant</DialogTitle>
              <DialogDescription>Send an invitation to join the tenant</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Email</Label>
                <Input type="email" value={inviteData.email} onChange={e => setInviteData({...inviteData, email: e.target.value})} placeholder="user@example.com" />
              </div>
              <div>
                <Label>Name (optional)</Label>
                <Input value={inviteData.name} onChange={e => setInviteData({...inviteData, name: e.target.value})} placeholder="John Doe" />
              </div>
              <div>
                <Label>Role</Label>
                <Select value={inviteData.role} onValueChange={v => setInviteData({...inviteData, role: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin">Admin</SelectItem>
                    <SelectItem value="member">Member</SelectItem>
                    <SelectItem value="viewer">Viewer</SelectItem>
                    <SelectItem value="developer">Developer</SelectItem>
                    <SelectItem value="billing">Billing</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Expires In (days)</Label>
                <Input type="number" value={inviteData.expires_in_days} onChange={e => setInviteData({...inviteData, expires_in_days: parseInt(e.target.value)})} min="1" max="90" />
              </div>
              <div className="flex justify-end space-x-2">
                <Button variant="outline" onClick={() => setShowInviteDialog(false)}>Cancel</Button>
                <Button onClick={handleInviteUser}>Send Invitation</Button>
              </div>
          </div>
        </DialogContent>
          </Dialog>

        <Dialog open={showDomainDialog} onOpenChange={setShowDomainDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add Custom Domain</DialogTitle>
              <DialogDescription>Add the domain, publish its DNS records, then verify ownership.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="tenant-domain-name">Domain</Label>
                <Input
                  id="tenant-domain-name"
                  value={domainForm.domain}
                  onChange={(event) => setDomainForm({ ...domainForm, domain: event.target.value })}
                  placeholder="app.example.com"
                  autoComplete="off"
                />
              </div>
              <div>
                <Label htmlFor="tenant-domain-type">Domain type</Label>
                <Select value={domainForm.type} onValueChange={(type) => setDomainForm({ ...domainForm, type })}>
                  <SelectTrigger id="tenant-domain-type"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="alias">Alias</SelectItem>
                    <SelectItem value="primary">Primary</SelectItem>
                    <SelectItem value="subdomain">Wildcard subdomain</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {domainError && <Alert variant="destructive"><AlertTitle>Domain action failed</AlertTitle><AlertDescription>{domainError}</AlertDescription></Alert>}
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => { setShowDomainDialog(false); setDomainError(''); }}>Cancel</Button>
                <Button onClick={handleAddDomain} disabled={!domainForm.domain.trim()}>Add Domain</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

          <div className="space-y-4">
            <div className="flex items-center space-x-4">
              <Input placeholder="Search tenants..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="suspended">Suspended</SelectItem>
                  <SelectItem value="trial">Trial</SelectItem>
                  <SelectItem value="expired">Expired</SelectItem>
                  <SelectItem value="provisioning">Provisioning</SelectItem>
                </SelectContent>
              </Select>
              <Select value={tierFilter} onValueChange={setTierFilter}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Tiers</SelectItem>
                  <SelectItem value="free">Free</SelectItem>
                  <SelectItem value="starter">Starter</SelectItem>
                  <SelectItem value="professional">Professional</SelectItem>
                  <SelectItem value="enterprise">Enterprise</SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline" onClick={() => { fetchTenants(); fetchDashboard(); }}><RefreshCw className="h-4 w-4" /></Button>
            </div>

            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
              <TabsList>
                <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
                <TabsTrigger value="tenants">Tenants</TabsTrigger>
                <TabsTrigger value="features">Features</TabsTrigger>
                <TabsTrigger value="domains">Domains</TabsTrigger>
                <TabsTrigger value="usage">Usage</TabsTrigger>
                <TabsTrigger value="invitations">Invitations</TabsTrigger>
                <TabsTrigger value="billing">Billing</TabsTrigger>
              </TabsList>

              <TabsContent value="dashboard">
                {dashboard ? (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                      <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                          <CardTitle className="text-sm font-medium">Total Tenants</CardTitle>
                          <Building2 className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                          <div className="text-2xl font-bold">{dashboard.total_tenants}</div>
                          <p className="text-xs text-muted-foreground">Active: {dashboard.active_tenants} | Suspended: {dashboard.suspended_tenants}</p>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                          <CardTitle className="text-sm font-medium">Trial Tenants</CardTitle>
                          <Clock className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                          <div className="text-2xl font-bold">{dashboard.trial_tenants}</div>
                          <p className="text-xs text-muted-foreground">Expiring soon: {dashboard.expiring_trials.length}</p>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                          <CardTitle className="text-sm font-medium">Total Users</CardTitle>
                          <Users className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                          <div className="text-2xl font-bold">{dashboard.total_users.toLocaleString()}</div>
                        </CardContent>
                      </Card>
                      <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                          <CardTitle className="text-sm font-medium">Avg Utilization</CardTitle>
                          <Activity className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                          <div className="text-2xl font-bold">{dashboard.avg_utilization.toFixed(1)}%</div>
                          <p className="text-xs text-muted-foreground">Limit exceeded: {dashboard.limit_exceeded_tenants.length}</p>
                        </CardContent>
                      </Card>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      <Card>
                        <CardHeader>
                          <CardTitle>Tenants by Tier</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="space-y-3">
                            {Object.entries(dashboard.by_tier).map(([tier, count]) => (
                              <div key={tier} className="flex items-center justify-between p-3 bg-muted/50 rounded">
                                <div className="flex items-center space-x-2">
                                  <Badge variant={tier === 'enterprise' ? 'success' : tier === 'professional' ? 'default' : tier === 'starter' ? 'secondary' : 'outline'}>{tier}</Badge>
                                </div>
                                <span className="text-lg font-bold">{count}</span>
                              </div>
                            ))}
                          </div>
                        </CardContent>
                      </Card>

                      <Card>
                        <CardHeader>
                          <CardTitle>Resource Usage</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="space-y-3">
                            <div>
                              <div className="flex justify-between text-sm">
                                <span>Storage</span>
                                <span>{dashboard.total_storage_gb.toFixed(1)} GB</span>
                              </div>
                              <Progress value={Math.min(100, dashboard.total_storage_gb / 1000 * 100)} className="h-2" />
                            </div>
                            <div>
                              <div className="flex justify-between text-sm">
                                <span>API Calls/Month</span>
                                <span>{dashboard.total_api_calls_month.toLocaleString()}</span>
                              </div>
                              <Progress value={Math.min(100, dashboard.total_api_calls_month / 10000000 * 100)} className="h-2" />
                            </div>
                            <div>
                              <div className="flex justify-between text-sm">
                                <span>Users</span>
                                <span>{dashboard.total_users.toLocaleString()}</span>
                              </div>
                              <Progress value={Math.min(100, dashboard.total_users / 10000 * 100)} className="h-2" />
                            </div>
                          </div>
                        </CardContent>
                      </Card>

                      <Card>
                        <CardHeader>
                          <CardTitle>Expiring Trials</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="space-y-3">
                            {dashboard.expiring_trials.slice(0, 10).map(t => (
                              <div key={t.id} className="flex items-center justify-between p-3 bg-muted/50 rounded">
                                <div>
                                  <p className="font-medium">{t.name}</p>
                                  <p className="text-sm text-muted-foreground">{t.subdomain} • {t.tier}</p>
                                </div>
                                <Badge variant="default">{t.trial_ends_at ? format(new Date(t.trial_ends_at), 'MMM d') : 'N/A'}</Badge>
                              </div>
                            ))}
                            {dashboard.expiring_trials.length === 0 && <p className="text-muted-foreground text-center py-4">No trials expiring soon</p>}
                          </div>
                        </CardContent>
                      </Card>

                      <Card>
                        <CardHeader>
                          <CardTitle>Limit Exceeded</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="space-y-3">
                            {dashboard.limit_exceeded_tenants.slice(0, 10).map(t => (
                              <div key={t.id} className="flex items-center justify-between p-3 bg-muted/50 rounded border border-destructive/20">
                                <div>
                                  <p className="font-medium">{t.name}</p>
                                  <p className="text-sm text-muted-foreground">{t.subdomain} • {t.tier}</p>
                                </div>
                                <AlertTriangle className="h-4 w-4 text-destructive" />
                              </div>
                            ))}
                            {dashboard.limit_exceeded_tenants.length === 0 && <p className="text-muted-foreground text-center py-4">No tenants exceeding limits</p>}
                          </div>
                        </CardContent>
                      </Card>
                    </div>
                  </div>
                ) : (
                  <Card>
                    <CardContent className="py-12 text-center">
                      <Building2 className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                      <h3 className="text-lg font-medium">Loading dashboard...</h3>
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              <TabsContent value="tenants">
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle>Tenants</CardTitle>
                      <Button onClick={() => setShowCreateDialog(true)}>
                        <Plus className="mr-2 h-4 w-4" /> New Tenant
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center space-x-4 mb-4">
                      <Input placeholder="Search tenants..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
                      <Select value={statusFilter} onValueChange={setStatusFilter}>
                        <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Status</SelectItem>
                          <SelectItem value="active">Active</SelectItem>
                          <SelectItem value="suspended">Suspended</SelectItem>
                          <SelectItem value="trial">Trial</SelectItem>
                          <SelectItem value="expired">Expired</SelectItem>
                          <SelectItem value="provisioning">Provisioning</SelectItem>
                        </SelectContent>
                      </Select>
                      <Select value={tierFilter} onValueChange={setTierFilter}>
                        <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All Tiers</SelectItem>
                          <SelectItem value="free">Free</SelectItem>
                          <SelectItem value="starter">Starter</SelectItem>
                          <SelectItem value="professional">Professional</SelectItem>
                          <SelectItem value="enterprise">Enterprise</SelectItem>
                          <SelectItem value="custom">Custom</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Name</TableHead>
                          <TableHead>Subdomain</TableHead>
                          <TableHead>Custom Domain</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Tier</TableHead>
                          <TableHead>Isolation</TableHead>
                          <TableHead>Users</TableHead>
                          <TableHead>Storage</TableHead>
                          <TableHead>API Calls</TableHead>
                          <TableHead>Trial Ends</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {tenants.map(t => (
                          <TableRow key={t.id}>
                            <TableCell className="font-medium">{t.name}</TableCell>
                            <TableCell className="font-mono">{t.subdomain}</TableCell>
                            <TableCell>{t.custom_domain || '-'}</TableCell>
                            <TableCell>{getStatusBadge(t.status)}</TableCell>
                            <TableCell>{getTierBadge(t.tier)}</TableCell>
                            <TableCell><Badge variant="outline">{t.isolation_level}</Badge></TableCell>
                            <TableCell>{t.current_users}/{t.limits?.max_users || '∞'}</TableCell>
                            <TableCell>{formatBytes(t.current_storage_bytes)}/{t.limits?.max_storage_gb || '∞'} GB</TableCell>
                            <TableCell>{t.current_api_calls_this_month.toLocaleString()}/{t.limits?.max_api_calls_per_month || '∞'}</TableCell>
                            <TableCell>{t.trial_ends_at ? format(new Date(t.trial_ends_at), 'MMM d') : '-'}</TableCell>
                            <TableCell>
                              <div className="flex items-center space-x-2">
                                <Button variant="ghost" size="icon" aria-label={`View ${t.name}`} onClick={() => { setSelectedTenantId(t.id); setActiveTab('features'); }}><Eye className="h-4 w-4" /></Button>
                                <Button variant="ghost" size="icon"><Settings className="h-4 w-4" /></Button>
                                {t.status === 'suspended' ? (
                                  <Button variant="ghost" size="icon" onClick={() => handleReactivateTenant(t.id)}><Unlock className="h-4 w-4 text-green-500" /></Button>
                                ) : (
                                  <Button variant="ghost" size="icon" onClick={() => handleSuspendTenant(t.id)}><Lock className="h-4 w-4 text-orange-500" /></Button>
                                )}
                                <Button variant="ghost" size="icon" onClick={() => handleDeleteTenant(t.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="features">
                <Card>
                  <CardHeader>
                    <CardTitle>Tenant Features</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {selectedTenant ? (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Feature</TableHead>
                            <TableHead>Name</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Enabled</TableHead>
                            <TableHead>Expires</TableHead>
                            <TableHead>Usage</TableHead>
                            <TableHead>Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {features.map(f => (
                            <TableRow key={f.id}>
                              <TableCell className="font-mono">{f.feature_key}</TableCell>
                              <TableCell className="font-medium">{f.name}</TableCell>
                              <TableCell><Badge variant="outline">{f.type}</Badge></TableCell>
                              <TableCell>
                                <Badge variant={f.status === 'enabled' ? 'success' : f.status === 'trial' ? 'default' : 'secondary'}>{f.status}</Badge>
                              </TableCell>
                              <TableCell>{f.enabled_at ? format(new Date(f.enabled_at), 'MMM d, yyyy') : '-'}</TableCell>
                              <TableCell>{f.expires_at ? format(new Date(f.expires_at), 'MMM d, yyyy') : 'Never'}</TableCell>
                              <TableCell>{f.usage_count}</TableCell>
                              <TableCell>
                                <Button variant="ghost" size="icon" onClick={() => handleFeatureToggle(f.id, f.status === 'enabled' ? 'disable' : 'enable')}>
                                  {f.status === 'enabled' ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    ) : (
                      <div className="text-center py-8 text-muted-foreground">
                        <Shield className="h-12 w-12 mx-auto mb-4" />
                        <p>Select a tenant to manage its features</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="domains">
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle>Custom Domains</CardTitle>
                      <Button variant="outline" onClick={() => { setDomainError(''); setShowDomainDialog(true); }} disabled={!selectedTenant}>
                        <Plus className="mr-2 h-4 w-4" /> Add Domain
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    {selectedTenant ? (
                      <div className="space-y-4">
                      {domainError && !showDomainDialog && <Alert variant="destructive"><AlertTitle>Domain action failed</AlertTitle><AlertDescription>{domainError}</AlertDescription></Alert>}
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Domain</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Primary</TableHead>
                            <TableHead>Verified</TableHead>
                            <TableHead>Expires</TableHead>
                            <TableHead>Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {domains.map(d => (
                            <Fragment key={d.id}>
                            <TableRow key={d.id}>
                              <TableCell className="font-mono">{d.domain}</TableCell>
                              <TableCell><Badge variant="outline">{d.type}</Badge></TableCell>
                              <TableCell>
                                <Badge variant={d.status === 'verified' ? 'success' : ['pending', 'verifying'].includes(d.status) ? 'default' : 'destructive'}>
                                  {d.status}
                                </Badge>
                              </TableCell>
                              <TableCell>{d.is_primary ? <CheckCircle className="h-4 w-4 text-green-500" /> : '-'}</TableCell>
                              <TableCell>{d.verified_at ? format(new Date(d.verified_at), 'MMM d, yyyy') : '-'}</TableCell>
                              <TableCell>{d.expires_at ? format(new Date(d.expires_at), 'MMM d, yyyy') : 'Never'}</TableCell>
                              <TableCell>
                                {d.status !== 'verified' && <Button variant="ghost" size="icon" aria-label={`Verify ${d.domain}`} disabled={workingDomainId === d.id} onClick={() => handleVerifyDomain(d.id)}>
                                  {workingDomainId === d.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                                </Button>}
                                <Button variant="ghost" size="icon" aria-label={`Remove ${d.domain}`} disabled={workingDomainId === d.id || d.is_primary} onClick={() => handleRemoveDomain(d.id)}>
                                  <Trash2 className="h-4 w-4 text-destructive" />
                                </Button>
                              </TableCell>
                            </TableRow>
                            {d.status !== 'verified' && (
                              <TableRow key={`${d.id}-dns`}>
                                <TableCell colSpan={7} className="text-sm text-muted-foreground">
                                  {(() => {
                                    const record = d.dns_config?.records?.find((item) => item.type === 'TXT');
                                    const hostname = d.domain.replace(/^\*\./, '');
                                    return record ? <>Publish DNS TXT <code className="rounded bg-muted px-1 py-0.5">{record.name}.{hostname}</code> with value <code className="rounded bg-muted px-1 py-0.5">{record.value}</code>.{d.error_message ? ` ${d.error_message}` : ''}</> : (d.error_message || 'Verification DNS record is unavailable. Remove and re-add this domain.');
                                  })()}
                                </TableCell>
                              </TableRow>
                            )}
                            </Fragment>
                          ))}
                        </TableBody>
                      </Table>
                      </div>
                    ) : (
                      <div className="text-center py-8 text-muted-foreground">
                        <Globe className="h-12 w-12 mx-auto mb-4" />
                        <p>Select a tenant to manage its domains</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="usage">
                <Card>
                  <CardHeader>
                    <CardTitle>Usage Metrics</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {selectedTenant ? (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Metric</TableHead>
                            <TableHead>Current</TableHead>
                            <TableHead>Limit</TableHead>
                            <TableHead>Utilization</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Period</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {usage.map(u => (
                            <TableRow key={u.id}>
                              <TableCell className="font-medium">{u.metric_type.replace(/_/g, ' ')}</TableCell>
                              <TableCell>{u.value.toLocaleString()}</TableCell>
                              <TableCell>{u.limit_value.toLocaleString()}</TableCell>
                              <TableCell>
                                <Progress value={Math.min(100, u.utilization_percentage)} className="w-32" />
                                <span className="ml-2 text-sm">{u.utilization_percentage.toFixed(1)}%</span>
                              </TableCell>
                              <TableCell>
                                <Badge variant={u.limit_exceeded ? 'destructive' : 'success'}>
                                  {u.limit_exceeded ? 'Exceeded' : 'OK'}
                                </Badge>
                              </TableCell>
                              <TableCell>{format(new Date(u.period_start), 'MMM d')}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    ) : (
                      <div className="text-center py-8 text-muted-foreground">
                        <BarChart2 className="h-12 w-12 mx-auto mb-4" />
                        <p>Select a tenant to view its usage metrics</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="invitations">
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle>Invitations</CardTitle>
                      {selectedTenant && <Button onClick={() => setShowInviteDialog(true)}><Plus className="mr-2 h-4 w-4" /> Invite User</Button>}
                    </div>
                  </CardHeader>
                  <CardContent>
                    {selectedTenant ? (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Email</TableHead>
                            <TableHead>Name</TableHead>
                            <TableHead>Role</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Expires</TableHead>
                            <TableHead>Created</TableHead>
                            <TableHead>Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {invitations.map(inv => (
                            <TableRow key={inv.id}>
                              <TableCell>{inv.email}</TableCell>
                              <TableCell>{inv.name || '-'}</TableCell>
                              <TableCell><Badge variant="outline">{inv.role}</Badge></TableCell>
                              <TableCell>
                                <Badge variant={inv.status === 'pending' ? 'default' : inv.status === 'accepted' ? 'success' : 'destructive'}>
                                  {inv.status}
                                </Badge>
                              </TableCell>
                              <TableCell>{inv.expires_at ? format(new Date(inv.expires_at), 'MMM d, yyyy') : 'Never'}</TableCell>
                              <TableCell>{format(new Date(inv.created_at), 'MMM d, yyyy')}</TableCell>
                              <TableCell>
                                <Button variant="ghost" size="icon"><Mail className="h-4 w-4" /></Button>
                                <Button variant="ghost" size="icon"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    ) : (
                      <div className="text-center py-8 text-muted-foreground">
                        <Mail className="h-12 w-12 mx-auto mb-4" />
                        <p>Select a tenant to manage its invitations</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="billing">
                <Card>
                  <CardHeader>
                    <CardTitle>Billing & Subscriptions</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {selectedTenant ? (
                      <div className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <Card>
                            <CardHeader>
                              <CardTitle>Current Tier</CardTitle>
                            </CardHeader>
                            <CardContent>
                              <Badge variant={selectedTenant ? (selectedTenant.tier === 'enterprise' ? 'success' : selectedTenant.tier === 'professional' ? 'default' : selectedTenant.tier === 'starter' ? 'secondary' : 'outline') : 'outline'} className="text-lg px-4 py-2">
                                {selectedTenant?.tier || '-'}
                              </Badge>
                            </CardContent>
                          </Card>
                          <Card>
                            <CardHeader>
                              <CardTitle>Monthly Cost</CardTitle>
                            </CardHeader>
                            <CardContent>
                              <div className="text-3xl font-bold">${getTierPrice(selectedTenant?.tier || '')}/mo</div>
                            </CardContent>
                          </Card>
                          <Card>
                            <CardHeader>
                              <CardTitle>Billing Cycle</CardTitle>
                            </CardHeader>
                            <CardContent>
                              <p>Monthly</p>
                            </CardContent>
                          </Card>
                        </div>
                        <Card>
                          <CardHeader>
                            <CardTitle>Upgrade/Downgrade</CardTitle>
                          </CardHeader>
                          <CardContent>
                            <div className="space-y-4">
                              {['free', 'starter', 'professional', 'enterprise'].map(tier => (
                                <div key={tier} className="flex items-center justify-between p-3 bg-muted/50 rounded">
                                  <div>
                                    <span className="font-medium capitalize">{tier}</span>
                                    <span className="ml-2 text-sm text-muted-foreground">${getTierPrice(tier)}/mo</span>
                                  </div>
                                  <Button variant={selectedTenant?.tier === tier ? 'outline' : 'default'} disabled={selectedTenant?.tier === tier} onClick={() => handleTierChange(selectedTenant!.id, tier)}>
                                    {selectedTenant?.tier === tier ? 'Current' : selectedTenant && tierOrder(tier) > tierOrder(selectedTenant.tier) ? 'Upgrade' : 'Downgrade'}
                                  </Button>
                                </div>
                              ))}
                            </div>
                          </CardContent>
                        </Card>
                      </div>
                    ) : (
                      <div className="text-center py-8 text-muted-foreground">
                        <DollarSign className="h-12 w-12 mx-auto mb-4" />
                        <p>Select a tenant to manage its billing</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>
        </div>
    );
}

function getTierPrice(tier: string): number {
  const prices: Record<string, number> = { free: 0, starter: 49, professional: 199, enterprise: 999, custom: 0 };
  return prices[tier] || 0;
}

function tierOrder(tier: string): number {
  const order: Record<string, number> = { free: 0, starter: 1, professional: 2, enterprise: 3, custom: 4 };
  return order[tier] || 0;
}
