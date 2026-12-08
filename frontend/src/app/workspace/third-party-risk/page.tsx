'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Badge,
  Button,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
  Tooltip,
  TooltipProvider,
  TooltipTrigger,
  TooltipContent,
  Separator,
  ScrollArea,
  Label,
  Textarea,
  Switch,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui';
import {
  Plus,
  Search,
  Filter,
  Eye,
  Edit,
  Trash2,
  FileText,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Clock,
  ArrowUpDown,
  Download,
  RefreshCw,
  Shield,
  AlertCircle,
  Info,
  ChevronDown,
  ChevronUp,
  BarChart3,
  Calendar,
  Target,
  Users,
  Building2,
  DollarSign,
  Globe,
  ShieldCheck,
  Activity,
  TrendingUp,
  TrendingDown,
  Minus,
  MoreHorizontal,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import {
  thirdPartyRiskAPI,
  type ThirdParty as ApiThirdParty,
  type Assessment as ApiAssessment,
  type MonitoringEvent as ApiMonitoringEvent,
  type Remediation as ApiRemediation,
  type TPRMDashboard as ApiTPRMDashboard,
} from '@/lib/api-client';

const TIER_COLORS = {
  critical: 'bg-red-100 text-red-800 border-red-200',
  high: 'bg-orange-100 text-orange-800 border-orange-200',
  medium: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  low: 'bg-green-100 text-green-800 border-green-200',
};

const STATUS_COLORS = {
  draft: 'bg-gray-100 text-gray-800',
  screening: 'bg-blue-100 text-blue-800',
  due_diligence: 'bg-purple-100 text-purple-800',
  approved: 'bg-green-100 text-green-800',
  active: 'bg-emerald-100 text-emerald-800',
  suspended: 'bg-amber-100 text-amber-800',
  rejected: 'bg-red-100 text-red-800',
  archived: 'bg-slate-100 text-slate-800',
};

const EVENT_SEVERITY_COLORS = {
  critical: 'bg-red-100 text-red-800 border-red-200',
  high: 'bg-orange-100 text-orange-800 border-orange-200',
  medium: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  low: 'bg-blue-100 text-blue-800 border-blue-200',
};

const REMEDIATION_STATUS_COLORS = {
  open: 'bg-red-100 text-red-800',
  in_progress: 'bg-blue-100 text-blue-800',
  resolved: 'bg-green-100 text-green-800',
  accepted_risk: 'bg-gray-100 text-gray-800',
};

const REMEDIATION_PRIORITY_COLORS = {
  critical: 'bg-red-100 text-red-800',
  high: 'bg-orange-100 text-orange-800',
  medium: 'bg-yellow-100 text-yellow-800',
  low: 'bg-blue-100 text-blue-800',
};

/** Domain shapes come from the canonical API client so list/query results and
 * view props cannot drift apart. UI-only fields stay optional extensions. */
type ThirdParty = ApiThirdParty & {
  assessmentCount?: number;
  openRemediations?: number;
};

type Assessment = ApiAssessment & {
  assessmentId?: string;
};

type MonitoringEvent = ApiMonitoringEvent & {
  party?: { partyCode?: string; legalName?: string };
};

type Remediation = ApiRemediation & {
  remediationId?: string;
  resolvedDate?: string | null;
  party?: { partyCode?: string; legalName?: string };
};

type TPRMDashboard = ApiTPRMDashboard & {
  remediationSummary?: {
    open: number;
    inProgress: number;
    overdue: number;
    resolvedThisMonth: number;
  };
};

const partySchema = z.object({
  partyCode: z.string().min(1, 'Party code is required').max(50),
  legalName: z.string().min(1, 'Legal name is required').max(255),
  category: z.enum(['supplier', 'vendor', 'partner', 'contractor', 'cloud_provider', 'outsourced_service', 'distributor', 'agent']),
  tier: z.enum(['critical', 'high', 'medium', 'low']).optional(),
  country: z.string().max(100).optional().nullable(),
  annualSpend: z.number().min(0).optional().nullable(),
  owner: z.string().max(255).optional().nullable(),
  contact: z.string().max(255).optional().nullable(),
  servicesDescription: z.string().optional().nullable(),
  dataAccessLevel: z.enum(['none', 'limited', 'confidential', 'restricted']).optional(),
  metadata: z.record(z.any()).optional(),
});

type PartyFormData = z.infer<typeof partySchema>;

const assessmentSchema = z.object({
  partyId: z.string().uuid(),
  assessmentType: z.enum(['onboarding', 'periodic', 'event_driven', 'offboarding']),
  assessor: z.string().optional().nullable(),
  dueDate: z.string().optional().nullable(),
  dimensions: z.array(z.object({
    dimension: z.string().min(1),
    score: z.number().min(0).max(100),
    weight: z.number().min(0).max(100),
    findings: z.array(z.string()).optional(),
  })).optional(),
});

type AssessmentFormData = z.infer<typeof assessmentSchema>;

const eventSchema = z.object({
  partyId: z.string().uuid(),
  eventType: z.enum(['adverse_media', 'breach', 'regulatory_action', 'financial_distress', 'ownership_change', 'sanction_match', 'esg_violation']),
  severity: z.enum(['critical', 'high', 'medium', 'low']),
  source: z.string().max(255).optional().nullable(),
  title: z.string().min(1, 'Title is required').max(255),
  description: z.string().optional().nullable(),
  eventDate: z.string().optional().nullable(),
  riskDelta: z.number().min(-100).max(100).optional().nullable(),
  evidence: z.record(z.any()).optional(),
});

type EventFormData = z.infer<typeof eventSchema>;

const remediationSchema = z.object({
  partyId: z.string().uuid(),
  assessmentId: z.string().uuid().optional().nullable(),
  eventId: z.string().uuid().optional().nullable(),
  action: z.string().min(1, 'Action is required').max(500),
  owner: z.string().max(255).optional().nullable(),
  dueDate: z.string().optional().nullable(),
  priority: z.enum(['critical', 'high', 'medium', 'low']).optional(),
  verificationNotes: z.string().optional().nullable(),
});

type RemediationFormData = z.infer<typeof remediationSchema>;

const fetchParties = async (params: Record<string, any>) => {
  return thirdPartyRiskAPI.getParties(params);
};

const fetchAssessments = async (params: Record<string, any>) => {
  return thirdPartyRiskAPI.getAssessments(params);
};

const fetchEvents = async (params: Record<string, any>) => {
  return thirdPartyRiskAPI.getEvents(params);
};

const fetchRemediations = async (params: Record<string, any>) => {
  return thirdPartyRiskAPI.getRemediations(params);
};

const fetchDashboard = async () => {
  return thirdPartyRiskAPI.getDashboard();
};

const createParty = async (data: PartyFormData) => {
  return thirdPartyRiskAPI.createParty(data);
};

const updateParty = async ({ id, data }: { id: string; data: Partial<PartyFormData> }) => {
  return thirdPartyRiskAPI.updateParty(id, data);
};

const updatePartyStatus = async ({ id, status, note }: { id: string; status: string; note?: string }) => {
  return thirdPartyRiskAPI.updatePartyStatus(id, status, note);
};

const deleteParty = async (id: string) => {
  return thirdPartyRiskAPI.deleteParty(id);
};

const createAssessment = async (data: AssessmentFormData) => {
  return thirdPartyRiskAPI.createAssessment(data);
};

const createEvent = async (data: EventFormData) => {
  return thirdPartyRiskAPI.createEvent(data);
};

const createRemediation = async (data: RemediationFormData) => {
  return thirdPartyRiskAPI.createRemediation(data);
};

const updateRemediation = async ({ id, data }: { id: string; data: Partial<RemediationFormData> }) => {
  return thirdPartyRiskAPI.updateRemediation(id, data);
};

export default function ThirdPartyRiskPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('parties');
  const [filters, setFilters] = useState({
    status: '',
    tier: '',
    category: '',
    search: '',
    page: 1,
    limit: 20,
  });
  const [partyDialogOpen, setPartyDialogOpen] = useState(false);
  const [editingParty, setEditingParty] = useState<ThirdParty | null>(null);
  const [viewingParty, setViewingParty] = useState<ThirdParty | null>(null);
  const [assessmentDialogOpen, setAssessmentDialogOpen] = useState(false);
  const [eventDialogOpen, setEventDialogOpen] = useState(false);
  const [remediationDialogOpen, setRemediationDialogOpen] = useState(false);
  const [selectedPartyId, setSelectedPartyId] = useState<string | null>(null);

  const { data: partiesData, isLoading: partiesLoading, refetch: refetchParties } = useQuery({
    queryKey: ['third-parties', filters],
    queryFn: () => fetchParties(filters),
  });

  const { data: assessmentsData, isLoading: assessmentsLoading, refetch: refetchAssessments } = useQuery({
    queryKey: ['assessments', filters],
    queryFn: () => fetchAssessments(filters),
  });

  const { data: eventsData, isLoading: eventsLoading, refetch: refetchEvents } = useQuery({
    queryKey: ['monitoring-events', filters],
    queryFn: () => fetchEvents(filters),
  });

  const { data: remediationsData, isLoading: remediationsLoading, refetch: refetchRemediations } = useQuery({
    queryKey: ['remediations', filters],
    queryFn: () => fetchRemediations(filters),
  });

  const { data: dashboardData, isLoading: dashboardLoading, refetch: refetchDashboard } = useQuery({
    queryKey: ['tprm-dashboard'],
    queryFn: fetchDashboard,
  });

  const createPartyMutation = useMutation({
    mutationFn: createParty,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['third-parties'] });
      queryClient.invalidateQueries({ queryKey: ['tprm-dashboard'] });
      setPartyDialogOpen(false);
      setEditingParty(null);
    },
  });

  const updatePartyMutation = useMutation({
    mutationFn: updateParty,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['third-parties'] });
      queryClient.invalidateQueries({ queryKey: ['tprm-dashboard'] });
      setPartyDialogOpen(false);
      setEditingParty(null);
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: updatePartyStatus,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['third-parties'] });
      queryClient.invalidateQueries({ queryKey: ['tprm-dashboard'] });
    },
  });

  const deletePartyMutation = useMutation({
    mutationFn: deleteParty,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['third-parties'] });
      queryClient.invalidateQueries({ queryKey: ['tprm-dashboard'] });
    },
  });

  const createAssessmentMutation = useMutation({
    mutationFn: createAssessment,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['assessments'] });
      queryClient.invalidateQueries({ queryKey: ['tprm-dashboard'] });
      setAssessmentDialogOpen(false);
      setSelectedPartyId(null);
    },
  });

  const createEventMutation = useMutation({
    mutationFn: createEvent,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['monitoring-events'] });
      queryClient.invalidateQueries({ queryKey: ['tprm-dashboard'] });
      setEventDialogOpen(false);
      setSelectedPartyId(null);
    },
  });

  const createRemediationMutation = useMutation({
    mutationFn: createRemediation,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['remediations'] });
      queryClient.invalidateQueries({ queryKey: ['tprm-dashboard'] });
      setRemediationDialogOpen(false);
      setSelectedPartyId(null);
    },
  });

  const updateRemediationMutation = useMutation({
    mutationFn: updateRemediation,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['remediations'] });
      queryClient.invalidateQueries({ queryKey: ['tprm-dashboard'] });
    },
  });

  const partyForm = useForm<PartyFormData>({
    resolver: zodResolver(partySchema),
    defaultValues: {
      partyCode: '',
      legalName: '',
      category: 'supplier',
      tier: 'medium',
      country: '',
      annualSpend: 0,
      owner: '',
      contact: '',
      servicesDescription: '',
      dataAccessLevel: 'limited',
      metadata: {},
    },
  });

  const assessmentForm = useForm<AssessmentFormData>({
    resolver: zodResolver(assessmentSchema),
    defaultValues: {
      partyId: '',
      assessmentType: 'onboarding',
      assessor: '',
      dueDate: '',
      dimensions: [],
    },
  });

  const eventForm = useForm<EventFormData>({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      partyId: '',
      eventType: 'adverse_media',
      severity: 'medium',
      source: '',
      title: '',
      description: '',
      eventDate: format(new Date(), 'yyyy-MM-dd'),
      riskDelta: 0,
      evidence: {},
    },
  });

  const remediationForm = useForm<RemediationFormData>({
    resolver: zodResolver(remediationSchema),
    defaultValues: {
      partyId: '',
      assessmentId: null,
      eventId: null,
      action: '',
      owner: '',
      dueDate: format(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), 'yyyy-MM-dd'),
      priority: 'medium',
      verificationNotes: '',
    },
  });

  const handlePartySubmit = (data: PartyFormData) => {
    if (editingParty) {
      updatePartyMutation.mutate({ id: editingParty.id, data });
    } else {
      createPartyMutation.mutate(data);
    }
  };

  const handleAssessmentSubmit = (data: AssessmentFormData) => {
    createAssessmentMutation.mutate(data);
  };

  const handleEventSubmit = (data: EventFormData) => {
    createEventMutation.mutate(data);
  };

  const handleRemediationSubmit = (data: RemediationFormData) => {
    createRemediationMutation.mutate(data);
  };

  const openCreateParty = () => {
    setEditingParty(null);
    partyForm.reset({
      partyCode: '',
      legalName: '',
      category: 'supplier',
      tier: 'medium',
      country: '',
      annualSpend: 0,
      owner: '',
      contact: '',
      servicesDescription: '',
      dataAccessLevel: 'limited',
      metadata: {},
    });
    setPartyDialogOpen(true);
  };

  const openEditParty = (party: ThirdParty) => {
    setEditingParty(party);
    partyForm.reset({
      partyCode: party.partyCode,
      legalName: party.legalName,
      category: party.category,
      tier: party.tier,
      country: party.country || '',
      annualSpend: party.annualSpend,
      owner: party.owner || '',
      contact: party.contact || '',
      servicesDescription: '',
      dataAccessLevel: party.dataAccessLevel,
      metadata: party.metadata || {},
    });
    setPartyDialogOpen(true);
  };

  const openViewParty = (party: ThirdParty) => {
    setViewingParty(party);
  };

  const openCreateAssessment = (partyId: string) => {
    setSelectedPartyId(partyId);
    assessmentForm.reset({
      partyId,
      assessmentType: 'onboarding',
      assessor: '',
      dueDate: format(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), 'yyyy-MM-dd'),
      dimensions: [],
    });
    setAssessmentDialogOpen(true);
  };

  const openCreateEvent = (partyId: string) => {
    setSelectedPartyId(partyId);
    eventForm.reset({
      partyId,
      eventType: 'adverse_media',
      severity: 'medium',
      source: '',
      title: '',
      description: '',
      eventDate: format(new Date(), 'yyyy-MM-dd'),
      riskDelta: 0,
      evidence: {},
    });
    setEventDialogOpen(true);
  };

  const openCreateRemediation = (partyId: string, assessmentId?: string, eventId?: string) => {
    setSelectedPartyId(partyId);
    remediationForm.reset({
      partyId,
      assessmentId: assessmentId || null,
      eventId: eventId || null,
      action: '',
      owner: '',
      dueDate: format(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), 'yyyy-MM-dd'),
      priority: 'medium',
      verificationNotes: '',
    });
    setRemediationDialogOpen(true);
  };

  const handleStatusChange = (party: ThirdParty, newStatus: string) => {
    updateStatusMutation.mutate({ id: party.id, status: newStatus });
  };

  const handleDeleteParty = (party: ThirdParty) => {
    if (confirm(`Are you sure you want to archive "${party.legalName}"?`)) {
      deletePartyMutation.mutate(party.id);
    }
  };

  const getTierBadge = (tier: string) => (
    <Badge className={TIER_COLORS[tier as keyof typeof TIER_COLORS] || 'bg-gray-100 text-gray-800'}>
      {tier.charAt(0).toUpperCase() + tier.slice(1)}
    </Badge>
  );

  const getStatusBadge = (status: string) => (
    <Badge className={STATUS_COLORS[status as keyof typeof STATUS_COLORS] || 'bg-gray-100 text-gray-800'}>
      {status.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
    </Badge>
  );

  const getSeverityBadge = (severity: string) => (
    <Badge className={EVENT_SEVERITY_COLORS[severity as keyof typeof EVENT_SEVERITY_COLORS] || 'bg-gray-100 text-gray-800'}>
      {severity.charAt(0).toUpperCase() + severity.slice(1)}
    </Badge>
  );

  const getRemediationStatusBadge = (status: string) => (
    <Badge className={REMEDIATION_STATUS_COLORS[status as keyof typeof REMEDIATION_STATUS_COLORS] || 'bg-gray-100 text-gray-800'}>
      {status.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
    </Badge>
  );

  const getRemediationPriorityBadge = (priority: string) => (
    <Badge className={REMEDIATION_PRIORITY_COLORS[priority as keyof typeof REMEDIATION_PRIORITY_COLORS] || 'bg-gray-100 text-gray-800'}>
      {priority.charAt(0).toUpperCase() + priority.slice(1)}
    </Badge>
  );

  const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return '-';
    try {
      return format(parseISO(dateStr), 'MMM dd, yyyy');
    } catch {
      return dateStr;
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(amount);
  };

  if (activeTab === 'dashboard') {
    return <DashboardView dashboard={dashboardData} loading={dashboardLoading} onRefresh={refetchDashboard} />;
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Third Party Risk Management</h1>
          <p className="text-muted-foreground mt-1">Manage third-party relationships, assessments, monitoring, and remediation</p>
        </div>
        {activeTab === 'parties' && (
          <Button onClick={openCreateParty} className="gap-2">
            <Plus className="h-4 w-4" />
            Add Third Party
          </Button>
        )}
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="dashboard">
            <BarChart3 className="h-4 w-4 mr-2" />
            Dashboard
          </TabsTrigger>
          <TabsTrigger value="parties">
            <Building2 className="h-4 w-4 mr-2" />
            Third Parties
          </TabsTrigger>
          <TabsTrigger value="assessments">
            <FileText className="h-4 w-4 mr-2" />
            Assessments
          </TabsTrigger>
          <TabsTrigger value="events">
            <Activity className="h-4 w-4 mr-2" />
            Monitoring
          </TabsTrigger>
          <TabsTrigger value="remediations">
            <Target className="h-4 w-4 mr-2" />
            Remediations
          </TabsTrigger>
        </TabsList>

        <TabsContent value="parties" className="mt-4">
          <PartiesView
            parties={partiesData?.data || []}
            loading={partiesLoading}
            total={partiesData?.total || 0}
            page={filters.page}
            limit={filters.limit}
            filters={filters}
            setFilters={setFilters}
            onRefresh={refetchParties}
            onCreate={openCreateParty}
            onEdit={openEditParty}
            onView={openViewParty}
            onStatusChange={handleStatusChange}
            onDelete={handleDeleteParty}
            onCreateAssessment={openCreateAssessment}
            onCreateEvent={openCreateEvent}
            onCreateRemediation={openCreateRemediation}
            getTierBadge={getTierBadge}
            getStatusBadge={getStatusBadge}
            formatDate={formatDate}
            formatCurrency={formatCurrency}
          />
        </TabsContent>

        <TabsContent value="assessments" className="mt-4">
          <AssessmentsView
            assessments={assessmentsData?.data || []}
            loading={assessmentsLoading}
            total={assessmentsData?.total || 0}
            page={filters.page}
            limit={filters.limit}
            filters={filters}
            setFilters={setFilters}
            onRefresh={refetchAssessments}
            getStatusBadge={getStatusBadge}
            formatDate={formatDate}
          />
        </TabsContent>

        <TabsContent value="events" className="mt-4">
          <EventsView
            events={eventsData?.data || []}
            loading={eventsLoading}
            total={eventsData?.total || 0}
            page={filters.page}
            limit={filters.limit}
            filters={filters}
            setFilters={setFilters}
            onRefresh={refetchEvents}
            onCreateRemediation={openCreateRemediation}
            getSeverityBadge={getSeverityBadge}
            getStatusBadge={getStatusBadge}
            formatDate={formatDate}
          />
        </TabsContent>

        <TabsContent value="remediations" className="mt-4">
          <RemediationsView
            remediations={remediationsData?.data || []}
            loading={remediationsLoading}
            total={remediationsData?.total || 0}
            page={filters.page}
            limit={filters.limit}
            filters={filters}
            setFilters={setFilters}
            onRefresh={refetchRemediations}
            onUpdate={updateRemediationMutation.mutate}
            getStatusBadge={getRemediationStatusBadge}
            getPriorityBadge={getRemediationPriorityBadge}
            formatDate={formatDate}
          />
        </TabsContent>

        <TabsContent value="dashboard" className="mt-4">
          <DashboardView dashboard={dashboardData} loading={dashboardLoading} onRefresh={refetchDashboard} />
        </TabsContent>
      </Tabs>

      {/* Party Dialog */}
      <Dialog open={partyDialogOpen} onOpenChange={setPartyDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingParty ? 'Edit Third Party' : 'Create Third Party'}</DialogTitle>
          </DialogHeader>
          <Form {...partyForm}>
            <form onSubmit={partyForm.handleSubmit(handlePartySubmit)} className="space-y-6 p-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={partyForm.control}
                  name="partyCode"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Party Code *</FormLabel>
                      <FormControl>
                        <Input placeholder="TP-001" {...field} disabled={!!editingParty} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={partyForm.control}
                  name="legalName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Legal Name *</FormLabel>
                      <FormControl>
                        <Input placeholder="Acme Corporation Inc." {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={partyForm.control}
                  name="category"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Category *</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select category" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="supplier">Supplier</SelectItem>
                          <SelectItem value="vendor">Vendor</SelectItem>
                          <SelectItem value="partner">Partner</SelectItem>
                          <SelectItem value="contractor">Contractor</SelectItem>
                          <SelectItem value="cloud_provider">Cloud Provider</SelectItem>
                          <SelectItem value="outsourced_service">Outsourced Service</SelectItem>
                          <SelectItem value="distributor">Distributor</SelectItem>
                          <SelectItem value="agent">Agent</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={partyForm.control}
                  name="tier"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tier</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select tier" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="critical">Critical</SelectItem>
                          <SelectItem value="high">High</SelectItem>
                          <SelectItem value="medium">Medium</SelectItem>
                          <SelectItem value="low">Low</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={partyForm.control}
                  name="country"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Country</FormLabel>
                      <FormControl>
                        <Input placeholder="US" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={partyForm.control}
                  name="annualSpend"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Annual Spend (USD)</FormLabel>
                      <FormControl>
                        <Input type="number" min="0" step="1000" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={partyForm.control}
                  name="owner"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Owner</FormLabel>
                      <FormControl>
                        <Input placeholder="John Doe" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={partyForm.control}
                  name="contact"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Contact</FormLabel>
                      <FormControl>
                        <Input placeholder="john@acme.com" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={partyForm.control}
                name="servicesDescription"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Services Description</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Description of services provided..." {...field} rows={3} />
                    </FormControl>
                  </FormItem>
                )}
              />

              <FormField
                control={partyForm.control}
                name="dataAccessLevel"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Data Access Level</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select access level" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">None</SelectItem>
                        <SelectItem value="limited">Limited</SelectItem>
                        <SelectItem value="confidential">Confidential</SelectItem>
                        <SelectItem value="restricted">Restricted</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormItem>
                )}
              />

              <div className="flex justify-end gap-2 pt-4 border-t">
                <Button type="button" variant="outline" onClick={() => setPartyDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={createPartyMutation.isPending || updatePartyMutation.isPending}>
                  {editingParty ? 'Update' : 'Create'} Party
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Assessment Dialog */}
      <Dialog open={assessmentDialogOpen} onOpenChange={setAssessmentDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create Assessment</DialogTitle>
          </DialogHeader>
          <Form {...assessmentForm}>
            <form onSubmit={assessmentForm.handleSubmit(handleAssessmentSubmit)} className="space-y-4 p-4">
              <FormField
                control={assessmentForm.control}
                name="assessmentType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Assessment Type *</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="onboarding">Onboarding</SelectItem>
                        <SelectItem value="periodic">Periodic</SelectItem>
                        <SelectItem value="event_driven">Event Driven</SelectItem>
                        <SelectItem value="offboarding">Offboarding</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormItem>
                )}
              />

              <FormField
                control={assessmentForm.control}
                name="dueDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Due Date</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />

              <FormField
                control={assessmentForm.control}
                name="assessor"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Assessor</FormLabel>
                    <FormControl>
                      <Input placeholder="Assessor name" {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />

              <div className="flex justify-end gap-2 pt-4 border-t">
                <Button type="button" variant="outline" onClick={() => setAssessmentDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={createAssessmentMutation.isPending}>
                  Create Assessment
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Event Dialog */}
      <Dialog open={eventDialogOpen} onOpenChange={setEventDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create Monitoring Event</DialogTitle>
          </DialogHeader>
          <Form {...eventForm}>
            <form onSubmit={eventForm.handleSubmit(handleEventSubmit)} className="space-y-4 p-4">
              <FormField
                control={eventForm.control}
                name="eventType"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Event Type *</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select event type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="adverse_media">Adverse Media</SelectItem>
                        <SelectItem value="breach">Data Breach</SelectItem>
                        <SelectItem value="regulatory_action">Regulatory Action</SelectItem>
                        <SelectItem value="financial_distress">Financial Distress</SelectItem>
                        <SelectItem value="ownership_change">Ownership Change</SelectItem>
                        <SelectItem value="sanction_match">Sanction Match</SelectItem>
                        <SelectItem value="esg_violation">ESG Violation</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormItem>
                )}
              />

              <FormField
                control={eventForm.control}
                name="severity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Severity *</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select severity" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="critical">Critical</SelectItem>
                        <SelectItem value="high">High</SelectItem>
                        <SelectItem value="medium">Medium</SelectItem>
                        <SelectItem value="low">Low</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormItem>
                )}
              />

              <FormField
                control={eventForm.control}
                name="title"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Title *</FormLabel>
                    <FormControl>
                      <Input placeholder="Event title" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={eventForm.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Event description..." {...field} rows={3} />
                    </FormControl>
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={eventForm.control}
                  name="source"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Source</FormLabel>
                      <FormControl>
                        <Input placeholder="News, regulator, internal..." {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={eventForm.control}
                  name="riskDelta"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Risk Delta (-100 to 100)</FormLabel>
                      <FormControl>
                        <Input type="number" min="-100" max="100" step="1" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t">
                <Button type="button" variant="outline" onClick={() => setEventDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={createEventMutation.isPending}>
                  Create Event
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Remediation Dialog */}
      <Dialog open={remediationDialogOpen} onOpenChange={setRemediationDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Create Remediation</DialogTitle>
          </DialogHeader>
          <Form {...remediationForm}>
            <form onSubmit={remediationForm.handleSubmit(handleRemediationSubmit)} className="space-y-4 p-4">
              <FormField
                control={remediationForm.control}
                name="action"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Action *</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Remediation action description..." {...field} rows={3} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={remediationForm.control}
                name="owner"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Owner</FormLabel>
                    <FormControl>
                      <Input placeholder="Responsible person" {...field} />
                    </FormControl>
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={remediationForm.control}
                  name="dueDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Due Date</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={remediationForm.control}
                  name="priority"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Priority</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select priority" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="critical">Critical</SelectItem>
                          <SelectItem value="high">High</SelectItem>
                          <SelectItem value="medium">Medium</SelectItem>
                          <SelectItem value="low">Low</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={remediationForm.control}
                name="verificationNotes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Verification Notes</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Notes for verification..." {...field} rows={2} />
                    </FormControl>
                  </FormItem>
                )}
              />

              <div className="flex justify-end gap-2 pt-4 border-t">
                <Button type="button" variant="outline" onClick={() => setRemediationDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={createRemediationMutation.isPending}>
                  Create Remediation
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* View Party Dialog */}
      <Dialog open={!!viewingParty} onOpenChange={open => !open && setViewingParty(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{viewingParty?.legalName}</DialogTitle>
          </DialogHeader>
          {viewingParty && (
            <div className="space-y-6 p-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Party Code</p>
                  <p className="font-mono">{viewingParty.partyCode}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Category</p>
                  <p>{viewingParty.category}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Tier</p>
                  <p>{getTierBadge(viewingParty.tier)}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Status</p>
                  <p>{getStatusBadge(viewingParty.status)}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Risk Score</p>
                  <p className="text-2xl font-bold">{viewingParty.riskScore}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Country</p>
                  <p>{viewingParty.country || '-'}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Annual Spend</p>
                  <p>{formatCurrency(viewingParty.annualSpend ?? 0)}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Data Access</p>
                  <p>{viewingParty.dataAccessLevel}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Owner</p>
                  <p>{viewingParty.owner || '-'}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Contact</p>
                  <p>{viewingParty.contact || '-'}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Onboarded</p>
                  <p>{formatDate(viewingParty.onboardedAt)}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Last Reviewed</p>
                  <p>{formatDate(viewingParty.lastReviewedAt)}</p>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ==================== SUB-COMPONENTS ====================

function DashboardView({ dashboard, loading, onRefresh }: { dashboard: TPRMDashboard | undefined; loading: boolean; onRefresh: () => void }) {
  if (loading || !dashboard) return <div className="flex items-center justify-center h-64">Loading...</div>;

  const statCards = [
    { label: 'Total Parties', value: dashboard.overview.totalParties, icon: Building2, color: 'text-blue-600' },
    { label: 'Active Parties', value: dashboard.overview.activeParties, icon: CheckCircle, color: 'text-green-600' },
    { label: 'Critical Tier', value: dashboard.overview.criticalTier, icon: AlertTriangle, color: 'text-red-600' },
    { label: 'High Tier', value: dashboard.overview.highTier, icon: AlertCircle, color: 'text-orange-600' },
    { label: 'Overdue Assessments', value: dashboard.overview.overdueAssessments, icon: Calendar, color: 'text-amber-600' },
    { label: 'Open Remediations', value: dashboard.overview.openRemediations, icon: Target, color: 'text-blue-600' },
    { label: 'Critical Events', value: dashboard.overview.criticalEvents, icon: Activity, color: 'text-red-600' },
    { label: 'Avg Risk Score', value: dashboard.overview.averageRiskScore, icon: TrendingUp, color: 'text-purple-600' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold">TPRM Dashboard</h2>
        <Button variant="outline" onClick={onRefresh}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8 gap-4">
        {statCards.map((stat, i) => (
          <Card key={i}>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">{stat.label}</p>
                  <p className="text-3xl font-bold {stat.color}">{stat.value}</p>
                </div>
                <stat.icon className="h-8 w-8 {stat.color}" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Top Risks</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {dashboard.topRisks.slice(0, 5).map((risk, i) => (
                <div key={i} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                  <div>
                    <p className="font-medium">{risk.legalName}</p>
                    <p className="text-sm text-muted-foreground">{risk.partyCode} • {risk.tier}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-lg">{risk.riskScore}</p>
                    <p className="text-xs text-muted-foreground">Inherent: {risk.inherentRisk} | Residual: {risk.residualRisk}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Upcoming Reviews</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {dashboard.upcomingReviews.slice(0, 5).map((review, i) => (
                <div key={i} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                  <div>
                    <p className="font-medium">{review.legalName}</p>
                    <p className="text-sm text-muted-foreground">{review.partyCode} • {review.tier}</p>
                  </div>
                  <p className="text-sm font-medium">{review.nextReviewDate ? format(new Date(review.nextReviewDate), 'MMM dd, yyyy') : 'Not scheduled'}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Events</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {dashboard.recentEvents.slice(0, 5).map((event, i) => (
                <div key={i} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                  <div>
                    <p className="font-medium">{event.title}</p>
                    <p className="text-sm text-muted-foreground">{event.partyId} • {event.eventType}</p>
                  </div>
                  <Badge className={EVENT_SEVERITY_COLORS[event.severity as keyof typeof EVENT_SEVERITY_COLORS]}>
                    {event.severity}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Risk Distribution by Tier</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {Object.entries(dashboard.riskDistribution).map(([tier, count]) => (
                <div key={tier} className="flex items-center justify-between">
                  <Badge className={TIER_COLORS[tier as keyof typeof TIER_COLORS]}>{tier}</Badge>
                  <span className="font-medium">{count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Status Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {Object.entries(dashboard.statusDistribution).map(([status, count]) => (
                <div key={status} className="flex items-center justify-between">
                  <Badge className={STATUS_COLORS[status as keyof typeof STATUS_COLORS]}>{status.replace('_', ' ')}</Badge>
                  <span className="font-medium">{count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Category Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {Object.entries(dashboard.categoryDistribution).map(([category, count]) => (
                <div key={category} className="flex items-center justify-between">
                  <span className="capitalize">{category.replace('_', ' ')}</span>
                  <span className="font-medium">{count}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function PartiesView(props: {
  parties: ThirdParty[];
  loading: boolean;
  total: number;
  page: number;
  limit: number;
  filters: any;
  setFilters: any;
  onRefresh: () => void;
  onCreate: () => void;
  onEdit: (party: ThirdParty) => void;
  onView: (party: ThirdParty) => void;
  onStatusChange: (party: ThirdParty, status: string) => void;
  onDelete: (party: ThirdParty) => void;
  onCreateAssessment: (partyId: string) => void;
  onCreateEvent: (partyId: string) => void;
  onCreateRemediation: (partyId: string) => void;
  getTierBadge: any;
  getStatusBadge: any;
  formatDate: any;
  formatCurrency: any;
}) {
  const { parties, loading, total, page, limit, filters, setFilters, onRefresh, onCreate, onEdit, onView, onStatusChange, onDelete, onCreateAssessment, onCreateEvent, onCreateRemediation, getTierBadge, getStatusBadge, formatDate, formatCurrency } = props;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          <Input placeholder="Search parties..." value={filters.search} onChange={e => setFilters({ ...filters, search: e.target.value, page: 1 })} className="w-64" />
          <Select value={filters.status} onValueChange={v => setFilters({ ...filters, status: v, page: 1 })}>
            <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="">All</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="screening">Screening</SelectItem>
              <SelectItem value="due_diligence">Due Diligence</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="suspended">Suspended</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
              <SelectItem value="archived">Archived</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filters.tier} onValueChange={v => setFilters({ ...filters, tier: v, page: 1 })}>
            <SelectTrigger className="w-40"><SelectValue placeholder="Tier" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="">All</SelectItem>
              <SelectItem value="critical">Critical</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="low">Low</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filters.category} onValueChange={v => setFilters({ ...filters, category: v, page: 1 })}>
            <SelectTrigger className="w-40"><SelectValue placeholder="Category" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="">All</SelectItem>
              <SelectItem value="supplier">Supplier</SelectItem>
              <SelectItem value="vendor">Vendor</SelectItem>
              <SelectItem value="partner">Partner</SelectItem>
              <SelectItem value="contractor">Contractor</SelectItem>
              <SelectItem value="cloud_provider">Cloud Provider</SelectItem>
              <SelectItem value="outsourced_service">Outsourced Service</SelectItem>
              <SelectItem value="distributor">Distributor</SelectItem>
              <SelectItem value="agent">Agent</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onRefresh}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button>
          <Button onClick={onCreate}><Plus className="h-4 w-4 mr-2" />Add Party</Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center h-64">Loading...</div>
          ) : parties.length === 0 ? (
            <div className="flex items-center justify-center h-64 text-muted-foreground">No parties found</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Party Code</TableHead>
                    <TableHead>Legal Name</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Tier</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Risk Score</TableHead>
                    <TableHead>Annual Spend</TableHead>
                    <TableHead>Country</TableHead>
                    <TableHead>Last Reviewed</TableHead>
                    <TableHead className="w-48">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {parties.map(party => (
                    <TableRow key={party.id}>
                      <TableCell className="font-mono font-medium">{party.partyCode}</TableCell>
                      <TableCell>{party.legalName}</TableCell>
                      <TableCell><Badge variant="secondary">{party.category.replace('_', ' ')}</Badge></TableCell>
                      <TableCell>{getTierBadge(party.tier)}</TableCell>
                      <TableCell>{getStatusBadge(party.status)}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className={`${party.riskScore >= 75 ? 'text-red-600' : party.riskScore >= 50 ? 'text-orange-600' : party.riskScore >= 25 ? 'text-yellow-600' : 'text-green-600'} font-bold`}>
                            {party.riskScore}
                          </span>
                          <div className="h-2 w-20 bg-muted rounded-full overflow-hidden">
                            <div className="h-full bg-current" style={{ width: `${party.riskScore}%` }} />
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>{formatCurrency(party.annualSpend)}</TableCell>
                      <TableCell>{party.country || '-'}</TableCell>
                      <TableCell>{formatDate(party.lastReviewedAt)}</TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0"><MoreHorizontal className="h-4 w-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-56">
                            <DropdownMenuItem onClick={() => onView(party)}><Eye className="h-4 w-4 mr-2" />View</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => onEdit(party)}><Edit className="h-4 w-4 mr-2" />Edit</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => onCreateAssessment(party.id)}><FileText className="h-4 w-4 mr-2" />Create Assessment</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => onCreateEvent(party.id)}><Activity className="h-4 w-4 mr-2" />Log Event</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => onCreateRemediation(party.id)}><Target className="h-4 w-4 mr-2" />Create Remediation</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => onStatusChange(party, 'active')} disabled={party.status === 'active'}><CheckCircle className="h-4 w-4 mr-2" />Activate</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => onStatusChange(party, 'suspended')} disabled={party.status === 'suspended'}><Clock className="h-4 w-4 mr-2" />Suspend</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => onDelete(party)} className="text-red-600"><Trash2 className="h-4 w-4 mr-2" />Archive</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">Showing {((page - 1) * limit) + 1} to {Math.min(page * limit, total)} of {total} results</p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setFilters({ ...filters, page: page - 1 })} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button>
          <Button variant="outline" size="sm" onClick={() => setFilters({ ...filters, page: page + 1 })} disabled={page * limit >= total}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      </div>
    </div>
  );
}

function AssessmentsView(props: {
  assessments: Assessment[];
  loading: boolean;
  total: number;
  page: number;
  limit: number;
  filters: any;
  setFilters: any;
  onRefresh: () => void;
  getStatusBadge: any;
  formatDate: any;
}) {
  const { assessments, loading, total, page, limit, filters, setFilters, onRefresh, getStatusBadge, formatDate } = props;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Assessments</h2>
        <Button variant="outline" onClick={onRefresh}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center h-64">Loading...</div>
          ) : assessments.length === 0 ? (
            <div className="flex items-center justify-center h-64 text-muted-foreground">No assessments found</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Assessment ID</TableHead>
                    <TableHead>Party</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Overall Score</TableHead>
                    <TableHead>Risk Level</TableHead>
                    <TableHead>Assessor</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead>Completed</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assessments.map(a => (
                    <TableRow key={a.id}>
                      <TableCell className="font-mono">{a.assessmentId}</TableCell>
                      <TableCell>{a.party?.legalName || a.partyId}</TableCell>
                      <TableCell><Badge variant="secondary">{(a.assessmentType || 'periodic').replace('_', ' ')}</Badge></TableCell>
                      <TableCell>{getStatusBadge(a.status)}</TableCell>
                      <TableCell>{a.overallScore}</TableCell>
                      <TableCell><Badge variant={a.riskLevel === 'critical' ? 'destructive' : a.riskLevel === 'high' ? 'default' : 'secondary'}>{a.riskLevel}</Badge></TableCell>
                      <TableCell>{a.assessor || '-'}</TableCell>
                      <TableCell>{formatDate(a.dueDate)}</TableCell>
                      <TableCell>{formatDate(a.completedDate)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">Showing {((page - 1) * limit) + 1} to {Math.min(page * limit, total)} of {total} results</p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setFilters({ ...filters, page: page - 1 })} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button>
          <Button variant="outline" size="sm" onClick={() => setFilters({ ...filters, page: page + 1 })} disabled={page * limit >= total}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      </div>
    </div>
  );
}

function EventsView(props: {
  events: MonitoringEvent[];
  loading: boolean;
  total: number;
  page: number;
  limit: number;
  filters: any;
  setFilters: any;
  onRefresh: () => void;
  onCreateRemediation: (partyId: string, eventId?: string) => void;
  getSeverityBadge: any;
  getStatusBadge: any;
  formatDate: any;
}) {
  const { events, loading, total, page, limit, filters, setFilters, onRefresh, onCreateRemediation, getSeverityBadge, getStatusBadge, formatDate } = props;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Monitoring Events</h2>
        <Button variant="outline" onClick={onRefresh}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center h-64">Loading...</div>
          ) : events.length === 0 ? (
            <div className="flex items-center justify-center h-64 text-muted-foreground">No monitoring events found</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Event ID</TableHead>
                    <TableHead>Party</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Severity</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Title</TableHead>
                    <TableHead>Event Date</TableHead>
                    <TableHead>Risk Delta</TableHead>
                    <TableHead className="w-32">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {events.map(e => (
                    <TableRow key={e.id}>
                      <TableCell className="font-mono">{e.eventId}</TableCell>
                      <TableCell>{e.party?.legalName || e.partyId}</TableCell>
                      <TableCell><Badge variant="secondary">{e.eventType.replace('_', ' ')}</Badge></TableCell>
                      <TableCell>{getSeverityBadge(e.severity)}</TableCell>
                      <TableCell>{getStatusBadge(e.status)}</TableCell>
                      <TableCell>{e.title}</TableCell>
                      <TableCell>{formatDate(e.eventDate)}</TableCell>
                      <TableCell className={(e.riskDelta ?? 0) > 0 ? 'text-red-600' : (e.riskDelta ?? 0) < 0 ? 'text-green-600' : ''}>{(e.riskDelta ?? 0) > 0 ? '+' : ''}{e.riskDelta ?? 0}</TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0"><MoreHorizontal className="h-4 w-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => onCreateRemediation(e.partyId, e.id)}><Target className="h-4 w-4 mr-2" />Create Remediation</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">Showing {((page - 1) * limit) + 1} to {Math.min(page * limit, total)} of {total} results</p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setFilters({ ...filters, page: page - 1 })} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button>
          <Button variant="outline" size="sm" onClick={() => setFilters({ ...filters, page: page + 1 })} disabled={page * limit >= total}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      </div>
    </div>
  );
}

function RemediationsView(props: {
  remediations: Remediation[];
  loading: boolean;
  total: number;
  page: number;
  limit: number;
  filters: any;
  setFilters: any;
  onRefresh: () => void;
  onUpdate: any;
  getStatusBadge: any;
  getPriorityBadge: any;
  formatDate: any;
}) {
  const { remediations, loading, total, page, limit, filters, setFilters, onRefresh, onUpdate, getStatusBadge, getPriorityBadge, formatDate } = props;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold">Remediations</h2>
        <Button variant="outline" onClick={onRefresh}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="flex items-center justify-center h-64">Loading...</div>
          ) : remediations.length === 0 ? (
            <div className="flex items-center justify-center h-64 text-muted-foreground">No remediations found</div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Remediation ID</TableHead>
                    <TableHead>Party</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Owner</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-32">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {remediations.map(r => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono">{r.remediationId}</TableCell>
                      <TableCell>{r.party?.legalName || r.partyId}</TableCell>
                      <TableCell className="max-w-xs truncate">{r.action}</TableCell>
                      <TableCell>{r.owner || '-'}</TableCell>
                      <TableCell className={r.dueDate && new Date(r.dueDate) < new Date() && r.status !== 'resolved' ? 'text-red-600 font-medium' : ''}>{formatDate(r.dueDate)}</TableCell>
                      <TableCell>{getPriorityBadge(r.priority)}</TableCell>
                      <TableCell>{getStatusBadge(r.status)}</TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0"><MoreHorizontal className="h-4 w-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => onUpdate({ id: r.id, data: { status: 'in_progress' } })} disabled={r.status !== 'open'}><Activity className="h-4 w-4 mr-2" />Start</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => onUpdate({ id: r.id, data: { status: 'resolved' } })} disabled={r.status === 'resolved'}><CheckCircle className="h-4 w-4 mr-2" />Resolve</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => onUpdate({ id: r.id, data: { status: 'accepted_risk' } })} disabled={r.status === 'accepted_risk'}><ShieldCheck className="h-4 w-4 mr-2" />Accept Risk</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">Showing {((page - 1) * limit) + 1} to {Math.min(page * limit, total)} of {total} results</p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setFilters({ ...filters, page: page - 1 })} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button>
          <Button variant="outline" size="sm" onClick={() => setFilters({ ...filters, page: page + 1 })} disabled={page * limit >= total}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      </div>
    </div>
  );
}