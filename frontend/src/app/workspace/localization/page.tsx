'use client';

import { useState, useEffect } from 'react';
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
  DialogTrigger,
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
  Download,
  Settings,
  Play,
  Pause,
  Trash2,
  Eye,
  Edit,
  Copy,
  Globe,
  Languages,
  FileText,
  CheckCircle,
  XCircle,
  Clock,
  RefreshCw,
  Loader2,
  AlertTriangle,
  Hash,
  Type,
} from 'lucide-react';
import { format } from 'date-fns';

interface Locale {
  id: string;
  code: string;
  name: string;
  native_name: string | null;
  type: string;
  status: string;
  is_default: boolean;
  is_rtl: boolean;
  region_code: string | null;
  currency_code: string | null;
  timezone: string | null;
  date_format: string | null;
  time_format: string | null;
  created_at: string;
  updated_at: string;
}

interface Project {
  id: string;
  key: string;
  name: string;
  description: string | null;
  type: string;
  status: string;
  base_locale_id: string;
  target_locale_id: string;
  completion_percentage: number;
  total_keys: number;
  translated_keys: number;
  approved_keys: number;
  pending_review_keys: number;
  needs_update_keys: number;
  base_locale: Locale;
  target_locale: Locale;
  created_at: string;
  updated_at: string;
}

interface TranslationKey {
  id: string;
  key: string;
  description: string | null;
  context: string | null;
  namespace: string | null;
  key_type: string;
  status: string;
  base_value: { value: string; locale_id: string; locale_code: string } | null;
  is_icu: boolean;
  priority: number;
  created_at: string;
  updated_at: string;
}

interface Translation {
  id: string;
  value: string;
  status: string;
  quality: string;
  is_machine_translated: boolean;
  machine_translation_provider: string | null;
  machine_translation_confidence: number | null;
  translated_by: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  translation_key: TranslationKey;
  locale: Locale;
}

interface DashboardData {
  total_projects: number;
  active_projects: number;
  total_locales: number;
  total_keys: number;
  total_translations: number;
  avg_completion: number;
  projects_needing_attention: Project[];
  recent_activity: Array<{
    type: string;
    project_id: string;
    project_name: string;
    details: string;
    timestamp: string;
  }>;
}

interface MachineTranslationJob {
  id: string;
  engine: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  total_keys: number;
  processed_keys: number;
  failed_keys: number;
  error_message: string | null;
}

function LocalizationPage() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [locales, setLocales] = useState<Locale[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [keys, setKeys] = useState<TranslationKey[]>([]);
  const [translations, setTranslations] = useState<Translation[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedProject, setSelectedProject] = useState<string>('');
  const [selectedLocale, setSelectedLocale] = useState<string>('');
  const [mtProjectId, setMtProjectId] = useState('');
  const [mtSourceLocaleId, setMtSourceLocaleId] = useState('');
  const [mtTargetLocaleId, setMtTargetLocaleId] = useState('');
  const [mtEngine, setMtEngine] = useState('google');
  const [mtJob, setMtJob] = useState<MachineTranslationJob | null>(null);
  const [mtStarting, setMtStarting] = useState(false);
  const [mtError, setMtError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [dialogType, setDialogType] = useState<'locale' | 'project'>('locale');
  const [newLocale, setNewLocale] = useState({
    code: '',
    name: '',
    native_name: '',
    type: 'language',
    region_code: '',
    currency_code: '',
    timezone: '',
    is_rtl: false,
    is_default: false,
  });
  const [newProject, setNewProject] = useState({
    name: '',
    description: '',
    sourceLocaleId: '',
    targetLocaleId: '',
  });

  const fetchLocales = async () => {
    try {
      const response = await api.get('/localization/locales', {
        params: { status: statusFilter !== 'all' ? statusFilter : undefined },
      });
      const items = Array.isArray(response.data) ? response.data : response.data.items || [];
      setLocales(items.map((locale: any) => ({
        ...locale,
        type: locale.metadata?.type || 'language',
        region_code: locale.metadata?.region_code || null,
        currency_code: locale.metadata?.currency_code || null,
        timezone: locale.metadata?.timezone || null,
      })));
    } catch (error) {
      console.error('Failed to fetch locales:', error);
    }
  };

  const fetchProjects = async () => {
    try {
      const response = await api.get('/localization/projects', {
        params: { status: statusFilter !== 'all' ? statusFilter : undefined },
      });
      setProjects(Array.isArray(response.data) ? response.data : response.data.items || []);
    } catch (error) {
      console.error('Failed to fetch projects:', error);
    }
  };

  const fetchDashboard = async () => {
    try {
      const response = await api.get('/localization/dashboard');
      setDashboard(response.data);
    } catch (error) {
      console.error('Failed to fetch dashboard:', error);
    }
  };

  const fetchKeys = async () => {
    if (!selectedProject) return;
    try {
      const response = await api.get('/localization/keys', {
        params: { projectId: selectedProject },
      });
      const project = projects.find(item => item.id === selectedProject);
      const sourceCode = project?.base_locale?.code;
      setKeys((response.data.items || []).map((key: any) => ({
        ...key,
        key_type: key.content_type || 'ui_string',
        is_icu: Boolean(key.is_plural || key.placeholders?.length),
        base_value: {
          value: (sourceCode ? key.source_text?.[sourceCode] : undefined) || Object.values(key.source_text || {})[0] || '',
          locale_id: project?.base_locale_id || '',
          locale_code: sourceCode || '',
        },
      })));
    } catch (error) {
      console.error('Failed to fetch keys:', error);
    }
  };

  const fetchTranslations = async () => {
    if (!selectedProject || !selectedLocale) return;
    try {
      const response = await api.get('/localization/translations', {
        params: { projectId: selectedProject, localeId: selectedLocale },
      });
      const project = projects.find(item => item.id === selectedProject);
      setTranslations((response.data.items || []).map((translation: any) => {
        const sourceText = translation.translationKey?.source_text?.[project?.base_locale?.code || '']
          || Object.values(translation.translationKey?.source_text || {})[0]
          || '';
        const score = Number(translation.quality_score || 0);
        return {
          ...translation,
          value: translation.text,
          quality: score >= 90 ? 'verified' : score >= 75 ? 'high' : 'medium',
          is_machine_translated: ['machine', 'machine_translation'].includes(translation.source),
          machine_translation_provider: translation.context_data?.machine_provider || null,
          machine_translation_confidence: null,
          translation_key: {
            ...translation.translationKey,
            key_type: translation.translationKey?.content_type || 'ui_string',
            is_icu: Boolean(translation.translationKey?.is_plural || translation.translationKey?.placeholders?.length),
            base_value: { value: sourceText, locale_code: project?.base_locale?.code || '' },
          },
        };
      }));
    } catch (error) {
      console.error('Failed to fetch translations:', error);
    }
  };

  const startMachineTranslation = async () => {
    if (!mtProjectId || !mtSourceLocaleId || !mtTargetLocaleId) {
      setMtError('Select a project, source locale, and target locale first.');
      return;
    }
    setMtStarting(true);
    setMtError('');
    try {
      const response = await api.post('/localization/machine-translation', {
        projectId: mtProjectId,
        sourceLocaleId: mtSourceLocaleId,
        targetLocaleId: mtTargetLocaleId,
        engine: mtEngine,
        scope: {},
      });
      setMtJob(response.data);
    } catch (error: any) {
      setMtError(error?.response?.data?.message || 'Could not start machine translation. Check provider configuration and try again.');
    } finally {
      setMtStarting(false);
    }
  };

  useEffect(() => {
    if (!mtJob || !['pending', 'running'].includes(mtJob.status)) return;
    const timer = window.setTimeout(async () => {
      try {
        const response = await api.get(`/localization/machine-translation/${mtJob.id}`);
        const updated: MachineTranslationJob = response.data;
        setMtJob(updated);
        if (updated.status === 'completed') {
          setSelectedProject(mtProjectId);
          setSelectedLocale(mtTargetLocaleId);
          fetchProjects();
          fetchDashboard();
        }
      } catch (error: any) {
        setMtError(error?.response?.data?.message || 'Could not refresh machine translation status.');
      }
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [mtJob]);

  useEffect(() => {
    fetchLocales();
    fetchProjects();
    fetchDashboard();
  }, []);

  useEffect(() => {
    fetchKeys();
  }, [selectedProject]);

  useEffect(() => {
    fetchTranslations();
  }, [selectedProject, selectedLocale]);

  useEffect(() => {
    const project = projects.find(item => item.id === mtProjectId);
    if (!project) return;
    setMtSourceLocaleId(project.base_locale_id || '');
    setMtTargetLocaleId(project.target_locale_id || '');
  }, [mtProjectId, projects]);

  const handleCreateLocale = async () => {
    try {
      await api.post('/localization/locales', {
        code: newLocale.code,
        name: newLocale.name,
        nativeName: newLocale.native_name,
        isRtl: newLocale.is_rtl,
        isDefault: newLocale.is_default,
        metadata: {
          type: newLocale.type,
          region_code: newLocale.region_code,
          currency_code: newLocale.currency_code,
          timezone: newLocale.timezone,
        },
      });
      setShowCreateDialog(false);
      setNewLocale({ code: '', name: '', native_name: '', type: 'language', region_code: '', currency_code: '', timezone: '', is_rtl: false, is_default: false });
      fetchLocales();
    } catch (error) {
      console.error('Failed to create locale:', error);
    }
  };

  const handleCreateProject = async () => {
    try {
      await api.post('/localization/projects', newProject);
      setShowCreateDialog(false);
      setNewProject({ name: '', description: '', sourceLocaleId: '', targetLocaleId: '' });
      fetchProjects();
    } catch (error) {
      console.error('Failed to create project:', error);
    }
  };

  const getStatusBadge = (status: string) => {
    const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline' | 'success'> = {
      active: 'success',
      inactive: 'secondary',
      draft: 'outline',
      deprecated: 'destructive',
      archived: 'secondary',
      completed: 'success',
    };
    return <Badge variant={variants[status] || 'default'}>{status}</Badge>;
  };

  const getTypeIcon = (type: string) => {
    const icons: Record<string, React.ReactNode> = {
      language: <Globe className="h-4 w-4" />,
      region: <MapPin className="h-4 w-4" />,
      currency: <DollarSign className="h-4 w-4" />,
      timezone: <Clock className="h-4 w-4" />,
      measurement: <Ruler className="h-4 w-4" />,
    };
    return icons[type] || <Globe className="h-4 w-4" />;
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Localization</h1>
          <p className="text-muted-foreground">Manage translations, locales, and internationalization</p>
        </div>
        <div className="flex items-center space-x-2">
          <Button variant="outline" onClick={() => { setDialogType('locale'); setShowCreateDialog(true); }}>
            <Plus className="mr-2 h-4 w-4" /> Locale
          </Button>
          <Button onClick={() => { setDialogType('project'); setShowCreateDialog(true); }}>
            <Plus className="mr-2 h-4 w-4" /> Project
          </Button>
        </div>
      </div>

      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogTrigger asChild><Button><Plus className="mr-2 h-4 w-4" /> {dialogType === 'locale' ? 'Locale' : 'Project'}</Button></DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create {dialogType === 'locale' ? 'Locale' : 'Project'}</DialogTitle>
            <DialogDescription>{dialogType === 'locale' ? 'Add a new locale for translations' : 'Create a new localization project'}</DialogDescription>
          </DialogHeader>
          {dialogType === 'locale' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Code</Label>
                  <Input value={newLocale.code} onChange={e => setNewLocale({...newLocale, code: e.target.value})} placeholder="en-US" maxLength={10} />
                </div>
                <div>
                  <Label>Name</Label>
                  <Input value={newLocale.name} onChange={e => setNewLocale({...newLocale, name: e.target.value})} placeholder="English (United States)" />
                </div>
              </div>
              <div>
                <Label>Native Name</Label>
                <Input value={newLocale.native_name} onChange={e => setNewLocale({...newLocale, native_name: e.target.value})} placeholder="English" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Type</Label>
                  <Select value={newLocale.type} onValueChange={v => setNewLocale({...newLocale, type: v})}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="language">Language</SelectItem>
                      <SelectItem value="region">Region</SelectItem>
                      <SelectItem value="currency">Currency</SelectItem>
                      <SelectItem value="timezone">Timezone</SelectItem>
                      <SelectItem value="measurement">Measurement</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Region Code</Label>
                  <Input value={newLocale.region_code} onChange={e => setNewLocale({...newLocale, region_code: e.target.value})} placeholder="US" maxLength={10} />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <Label>Currency Code</Label>
                  <Input value={newLocale.currency_code} onChange={e => setNewLocale({...newLocale, currency_code: e.target.value})} placeholder="USD" maxLength={10} />
                </div>
                <div>
                  <Label>Timezone</Label>
                  <Input value={newLocale.timezone} onChange={e => setNewLocale({...newLocale, timezone: e.target.value})} placeholder="America/New_York" />
                </div>
                <div className="flex items-end">
                  <Label>RTL</Label>
                  <input type="checkbox" checked={newLocale.is_rtl} onChange={e => setNewLocale({...newLocale, is_rtl: e.target.checked})} className="h-4 w-4 ml-2" />
                </div>
              </div>
              <div className="flex justify-end space-x-2">
                <Button variant="outline" onClick={() => setShowCreateDialog(false)}>Cancel</Button>
                <Button onClick={handleCreateLocale}>Create</Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <Label>Name</Label>
                <Input required value={newProject.name} onChange={e => setNewProject({...newProject, name: e.target.value})} placeholder="Web Application" />
              </div>
              <div>
                <Label>Description</Label>
                <Textarea value={newProject.description} onChange={e => setNewProject({...newProject, description: e.target.value})} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Base Locale</Label>
                  <Select value={newProject.sourceLocaleId} onValueChange={v => setNewProject({...newProject, sourceLocaleId: v})}>
                    <SelectTrigger><SelectValue placeholder="Select base locale" /></SelectTrigger>
                    <SelectContent>
                      {locales.map(l => <SelectItem key={l.id} value={l.id}>{l.code} - {l.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Target Locale</Label>
                  <Select value={newProject.targetLocaleId} onValueChange={v => setNewProject({...newProject, targetLocaleId: v})}>
                    <SelectTrigger><SelectValue placeholder="Select target locale" /></SelectTrigger>
                    <SelectContent>
                      {locales.map(l => <SelectItem key={l.id} value={l.id}>{l.code} - {l.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex justify-end space-x-2">
                <Button variant="outline" onClick={() => setShowCreateDialog(false)}>Cancel</Button>
                <Button onClick={handleCreateProject}>Create</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <div className="space-y-4">
        <div className="flex items-center space-x-4">
          <Input placeholder="Search..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-64" />
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="archived">Archived</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="language">Language</SelectItem>
              <SelectItem value="region">Region</SelectItem>
              <SelectItem value="currency">Currency</SelectItem>
              <SelectItem value="timezone">Timezone</SelectItem>
              <SelectItem value="measurement">Measurement</SelectItem>
              <SelectItem value="application">Application</SelectItem>
              <SelectItem value="website">Website</SelectItem>
              <SelectItem value="mobile">Mobile</SelectItem>
              <SelectItem value="documentation">Documentation</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={() => { fetchLocales(); fetchProjects(); fetchDashboard(); }}><RefreshCw className="h-4 w-4" /></Button>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList>
            <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
            <TabsTrigger value="locales">Locales</TabsTrigger>
            <TabsTrigger value="projects">Projects</TabsTrigger>
            <TabsTrigger value="keys">Keys</TabsTrigger>
            <TabsTrigger value="translations">Translations</TabsTrigger>
            <TabsTrigger value="machine">Machine Translation</TabsTrigger>
            <TabsTrigger value="export">Export</TabsTrigger>
          </TabsList>

          <TabsContent value="dashboard">
            {dashboard ? (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Total Projects</CardTitle>
                      <FileText className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{dashboard.total_projects}</div>
                      <p className="text-xs text-muted-foreground">Active: {dashboard.active_projects}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Locales</CardTitle>
                      <Globe className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{dashboard.total_locales}</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Translation Keys</CardTitle>
                      <Hash className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{dashboard.total_keys.toLocaleString()}</div>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">Translations</CardTitle>
                      <Languages className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold">{dashboard.total_translations.toLocaleString()}</div>
                      <p className="text-xs text-muted-foreground">Avg Completion: {dashboard.avg_completion.toFixed(1)}%</p>
                    </CardContent>
                  </Card>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <Card>
                    <CardHeader>
                      <CardTitle>Projects Needing Attention</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        {dashboard.projects_needing_attention.slice(0, 10).map(p => (
                          <div key={p.id} className="flex items-center justify-between p-3 bg-muted/50 rounded">
                            <div>
                              <p className="font-medium">{p.name}</p>
                              <p className="text-sm text-muted-foreground">{p.key} | {p.base_locale.code} → {p.target_locale.code}</p>
                            </div>
                            <div className="flex items-center space-x-2">
                              <Progress value={p.completion_percentage} className="w-32" />
                              <span className="text-sm font-medium">{p.completion_percentage.toFixed(1)}%</span>
                              <Badge variant={p.status === 'active' ? 'success' : 'secondary'}>{p.status}</Badge>
                            </div>
                          </div>
                        ))}
                        {dashboard.projects_needing_attention.length === 0 && <p className="text-muted-foreground text-center py-4">All projects on track!</p>}
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Recent Activity</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        {dashboard.recent_activity.slice(0, 10).map((a, i) => (
                          <div key={i} className="flex items-center justify-between p-3 bg-muted/50 rounded">
                            <div>
                              <p className="font-medium">{a.project_name}</p>
                              <p className="text-sm text-muted-foreground">{a.details}</p>
                            </div>
                            <span className="text-xs text-muted-foreground">{format(new Date(a.timestamp), 'MMM d, HH:mm')}</span>
                          </div>
                        ))}
                        {dashboard.recent_activity.length === 0 && <p className="text-muted-foreground text-center py-4">No recent activity</p>}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            ) : (
              <Card>
                <CardContent className="py-12 text-center">
                  <Languages className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-medium">Loading dashboard...</h3>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="locales">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Locales</CardTitle>
                  <Button onClick={() => { setDialogType('locale'); setShowCreateDialog(true); }}>
                    <Plus className="mr-2 h-4 w-4" /> Add Locale
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Native Name</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Default</TableHead>
                      <TableHead>RTL</TableHead>
                      <TableHead>Region</TableHead>
                      <TableHead>Currency</TableHead>
                      <TableHead>Timezone</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {locales.map(locale => (
                      <TableRow key={locale.id}>
                        <TableCell className="font-mono">{locale.code}</TableCell>
                        <TableCell className="font-medium">{locale.name}</TableCell>
                        <TableCell>{locale.native_name || '-'}</TableCell>
                        <TableCell><Badge variant="outline">{locale.type}</Badge></TableCell>
                        <TableCell>{getStatusBadge(locale.status)}</TableCell>
                        <TableCell>{locale.is_default ? <CheckCircle className="h-4 w-4 text-green-500" /> : '-'}</TableCell>
                        <TableCell>{locale.is_rtl ? <CheckCircle className="h-4 w-4 text-blue-500" /> : '-'}</TableCell>
                        <TableCell>{locale.region_code || '-'}</TableCell>
                        <TableCell>{locale.currency_code || '-'}</TableCell>
                        <TableCell>{locale.timezone || '-'}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="projects">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Projects</CardTitle>
                  <Button onClick={() => { setDialogType('project'); setShowCreateDialog(true); }}>
                    <Plus className="mr-2 h-4 w-4" /> New Project
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Key</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Base → Target</TableHead>
                      <TableHead>Completion</TableHead>
                      <TableHead>Keys</TableHead>
                      <TableHead>Translated</TableHead>
                      <TableHead>Approved</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {projects.map(p => (
                      <TableRow key={p.id}>
                        <TableCell className="font-mono">{p.key}</TableCell>
                        <TableCell className="font-medium">{p.name}</TableCell>
                        <TableCell><Badge variant="outline">{p.type}</Badge></TableCell>
                        <TableCell>{getStatusBadge(p.status)}</TableCell>
                        <TableCell>{p.base_locale.code} → {p.target_locale.code}</TableCell>
                        <TableCell>
                          <div className="flex items-center space-x-2">
                            <Progress value={p.completion_percentage} className="w-24" />
                            <span className="text-sm font-medium">{p.completion_percentage.toFixed(1)}%</span>
                          </div>
                        </TableCell>
                        <TableCell>{p.total_keys.toLocaleString()}</TableCell>
                        <TableCell>{p.translated_keys.toLocaleString()}</TableCell>
                        <TableCell>{p.approved_keys.toLocaleString()}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={() => setSelectedProject(p.id)}><Eye className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon"><Download className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="keys">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Translation Keys</CardTitle>
                  <Select value={selectedProject} onValueChange={setSelectedProject}>
                    <SelectTrigger className="w-64"><SelectValue placeholder="Select project" /></SelectTrigger>
                    <SelectContent>{projects.map(project => <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>)}</SelectContent>
                  </Select>
                  <Button variant="outline"><Plus className="mr-2 h-4 w-4" /> Add Key</Button>
                </div>
              </CardHeader>
              <CardContent>
                {selectedProject ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Key</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead>Context</TableHead>
                        <TableHead>Namespace</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>ICU</TableHead>
                        <TableHead>Priority</TableHead>
                        <TableHead>Base Value</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {keys.map(k => (
                        <TableRow key={k.id}>
                          <TableCell className="font-mono text-sm">{k.key}</TableCell>
                          <TableCell className="max-w-xs truncate">{k.description || '-'}</TableCell>
                          <TableCell>{k.context || '-'}</TableCell>
                          <TableCell>{k.namespace || '-'}</TableCell>
                          <TableCell><Badge variant="outline">{k.key_type}</Badge></TableCell>
                          <TableCell>{getStatusBadge(k.status)}</TableCell>
                          <TableCell>{k.is_icu ? <CheckCircle className="h-4 w-4 text-green-500" /> : '-'}</TableCell>
                          <TableCell>{k.priority}</TableCell>
                          <TableCell className="max-w-xs truncate font-mono text-sm">{k.base_value?.value || '-'}</TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon"><Trash2 className="h-4 w-4 text-destructive" /></Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <Hash className="h-12 w-12 mx-auto mb-4" />
                    <p>Select a project to view its translation keys</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="translations">
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <CardTitle>Translations</CardTitle>
                  <div className="flex gap-2">
                    <Select value={selectedProject} onValueChange={setSelectedProject}>
                      <SelectTrigger className="w-56"><SelectValue placeholder="Select project" /></SelectTrigger>
                      <SelectContent>{projects.map(project => <SelectItem key={project.id} value={project.id}>{project.name}</SelectItem>)}</SelectContent>
                    </Select>
                    <Select value={selectedLocale} onValueChange={setSelectedLocale}>
                      <SelectTrigger className="w-56"><SelectValue placeholder="Select locale" /></SelectTrigger>
                      <SelectContent>{locales.map(locale => <SelectItem key={locale.id} value={locale.id}>{locale.code} — {locale.name}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {selectedProject && selectedLocale ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Key</TableHead>
                        <TableHead>Base Value</TableHead>
                        <TableHead>Translation</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Quality</TableHead>
                        <TableHead>Machine</TableHead>
                        <TableHead>Confidence</TableHead>
                        <TableHead>Version</TableHead>
                        <TableHead>Updated</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {translations.map(t => (
                        <TableRow key={t.id}>
                          <TableCell className="font-mono text-sm">{t.translation_key.key}</TableCell>
                          <TableCell className="max-w-xs truncate font-mono text-sm">{t.translation_key.base_value?.value || '-'}</TableCell>
                          <TableCell className="max-w-xs truncate">{t.value}</TableCell>
                          <TableCell>{getStatusBadge(t.status)}</TableCell>
                          <TableCell><Badge variant={t.quality === 'verified' ? 'success' : t.quality === 'high' ? 'default' : 'secondary'}>{t.quality}</Badge></TableCell>
                          <TableCell>{t.is_machine_translated ? <CheckCircle className="h-4 w-4 text-blue-500" /> : '-'}</TableCell>
                          <TableCell>{t.machine_translation_confidence ? `${t.machine_translation_confidence}%` : '-'}</TableCell>
                          <TableCell>v{t.version}</TableCell>
                          <TableCell>{format(new Date(t.updated_at), 'MMM d, HH:mm')}</TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon"><Eye className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon"><Edit className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon"><CheckCircle className="h-4 w-4 text-green-500" /></Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <Languages className="h-12 w-12 mx-auto mb-4" />
                    <p>Select a project and locale to view translations</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="machine">
            <Card>
              <CardHeader>
                <CardTitle>Machine Translation</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <Label>Project</Label>
                      <Select value={mtProjectId} onValueChange={setMtProjectId}>
                        <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                        <SelectContent>
                          {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Source Locale</Label>
                      <Select value={mtSourceLocaleId} onValueChange={setMtSourceLocaleId}>
                        <SelectTrigger><SelectValue placeholder="Select source" /></SelectTrigger>
                        <SelectContent>
                          {locales.map(l => <SelectItem key={l.id} value={l.id}>{l.code} - {l.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Target Locale</Label>
                      <Select value={mtTargetLocaleId} onValueChange={setMtTargetLocaleId}>
                        <SelectTrigger><SelectValue placeholder="Select target" /></SelectTrigger>
                        <SelectContent>
                          {locales.map(l => <SelectItem key={l.id} value={l.id}>{l.code} - {l.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div>
                    <Label>Provider</Label>
                    <Select value={mtEngine} onValueChange={setMtEngine}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="google">Google Translate</SelectItem>
                        <SelectItem value="deepl">DeepL</SelectItem>
                        <SelectItem value="azure">Azure Translator</SelectItem>
                        <SelectItem value="aws">AWS Translate</SelectItem>
                        <SelectItem value="libretranslate">LibreTranslate</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <p className="text-sm text-muted-foreground">Provider credentials are configured by your workspace administrator. New translations are saved as pending review.</p>
                  {mtError && <Alert variant="destructive"><AlertTriangle className="h-4 w-4" /><AlertTitle>Translation issue</AlertTitle><AlertDescription>{mtError}</AlertDescription></Alert>}
                  {mtJob && <div className="space-y-2 rounded-md border p-4" aria-live="polite">
                    <div className="flex items-center justify-between text-sm"><span>Job {mtJob.id.slice(0, 8)} · {mtJob.engine}</span><Badge variant={mtJob.status === 'failed' ? 'destructive' : 'secondary'}>{mtJob.status}</Badge></div>
                    <Progress value={mtJob.total_keys ? (mtJob.processed_keys / mtJob.total_keys) * 100 : mtJob.status === 'completed' ? 100 : 0} />
                    <p className="text-xs text-muted-foreground">{mtJob.processed_keys} / {mtJob.total_keys} keys processed · {mtJob.failed_keys} failed</p>
                    {mtJob.error_message && <p className="text-sm text-destructive">{mtJob.error_message}</p>}
                  </div>}
                  <div className="flex justify-end">
                    <Button onClick={startMachineTranslation} disabled={mtStarting || !mtProjectId || !mtSourceLocaleId || !mtTargetLocaleId || (!!mtJob && ['pending', 'running'].includes(mtJob.status))}>
                      {mtStarting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
                      {mtStarting ? 'Starting…' : mtJob && ['pending', 'running'].includes(mtJob.status) ? 'Translation in progress' : 'Start Translation'}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="export">
            <Card>
              <CardHeader>
                <CardTitle>Export Translations</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <Label>Project</Label>
                      <Select defaultValue={selectedProject}>
                        <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                        <SelectContent>
                          {projects.map(p => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Target Locale</Label>
                      <Select>
                        <SelectTrigger><SelectValue placeholder="Select locale" /></SelectTrigger>
                        <SelectContent>
                          {locales.map(l => <SelectItem key={l.id} value={l.id}>{l.code} - {l.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Format</Label>
                      <Select defaultValue="json">
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="json">JSON</SelectItem>
                          <SelectItem value="po">PO (Gettext)</SelectItem>
                          <SelectItem value="xliff">XLIFF</SelectItem>
                          <SelectItem value="csv">CSV</SelectItem>
                          <SelectItem value="yaml">YAML</SelectItem>
                          <SelectItem value="android">Android XML</SelectItem>
                          <SelectItem value="ios">iOS Strings</SelectItem>
                          <SelectItem value="arb">ARB (Flutter)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="flex items-center space-x-4">
                    <label className="flex items-center space-x-2">
                      <input type="checkbox" className="h-4 w-4" />
                      <span>Only approved translations</span>
                    </label>
                    <label className="flex items-center space-x-2">
                      <input type="checkbox" className="h-4 w-4" />
                      <span>Include metadata</span>
                    </label>
                    <label className="flex items-center space-x-2">
                      <input type="checkbox" className="h-4 w-4" />
                      <span>Pretty print</span>
                    </label>
                  </div>
                  <div className="flex justify-end">
                    <Button><Download className="mr-2 h-4 w-4" /> Export</Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

import { MapPin, DollarSign, Ruler } from 'lucide-react';

export default LocalizationPage;
