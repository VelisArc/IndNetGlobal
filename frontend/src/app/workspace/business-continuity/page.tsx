'use client';

import React, { useState, useCallback } from 'react';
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
  RotateCcw,
  Play,
  Pause,
  Flag,
  LifeBuoy,
  Zap,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { businessContinuityManagementApi } from '@/lib/new-modules-api';

const STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-800',
  active: 'bg-green-100 text-green-800',
  under_review: 'bg-blue-100 text-blue-800',
  archived: 'bg-slate-100 text-slate-800',
  in_progress: 'bg-yellow-100 text-yellow-800',
  completed: 'bg-emerald-100 text-emerald-800',
  approved: 'bg-green-100 text-green-800',
  expired: 'bg-red-100 text-red-800',
  planned: 'bg-blue-100 text-blue-800',
  testing: 'bg-purple-100 text-purple-800',
  cancelled: 'bg-gray-100 text-gray-800',
  detected: 'bg-red-100 text-red-800',
  assessing: 'bg-orange-100 text-orange-800',
  escalated: 'bg-red-100 text-red-800',
  responding: 'bg-blue-100 text-blue-800',
  recovering: 'bg-yellow-100 text-yellow-800',
  resolved: 'bg-green-100 text-green-800',
  closed: 'bg-slate-100 text-slate-800',
};

const CRITICALITY_COLORS: Record<string, string> = {
  critical: 'bg-red-100 text-red-800 border-red-200',
  high: 'bg-orange-100 text-orange-800 border-orange-200',
  medium: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  low: 'bg-green-100 text-green-800 border-green-200',
};

const SEVERITY_COLORS: Record<string, string> = {
  low: 'bg-blue-100 text-blue-800',
  medium: 'bg-yellow-100 text-yellow-800',
  high: 'bg-orange-100 text-orange-800',
  critical: 'bg-red-100 text-red-800',
};

const EXERCISE_TYPE_ICONS: Record<string, typeof FileText> = {
  tabletop: FileText,
  simulation: Zap,
  full_scale: Users,
  technical: Shield,
};

interface BcmPlan {
  id: string;
  organizationId: string;
  planCode: string;
  name: string;
  scope: string | null;
  status: string;
  owner: string | null;
  department: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  lastExercisedAt: string | null;
  nextExerciseDue: string | null;
  healthScore: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

interface BcmPlanListResponse {
  plans: BcmPlan[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface BcmImpactAnalysis {
  id: string;
  organizationId: string;
  planId: string;
  processName: string;
  description: string | null;
  criticality: string;
  criticalityScore: number;
  biaScore: number;
  rtoHours: number;
  rpoHours: number;
  maxTolerableDowntimeHours: number;
  dependencies: string[] | null;
  recoveryStrategies: string[] | null;
  owner: string | null;
  createdAt: string;
  updatedAt: string;
}

interface BcmImpactAnalysisListResponse {
  analyses: BcmImpactAnalysis[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface BcmExercise {
  id: string;
  organizationId: string;
  planId: string;
  type: string;
  status: string;
  scheduledAt: string | null;
  completedAt: string | null;
  durationMinutes: number;
  participants: string[] | null;
  objectives: string[] | null;
  results: Record<string, unknown> | null;
  findings: any[] | null;
  successRate: number;
  score: number;
  lessonsLearned: string | null;
  createdAt: string;
  updatedAt: string;
}

interface BcmExerciseListResponse {
  exercises: BcmExercise[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface BcmIncident {
  id: string;
  organizationId: string;
  planId: string;
  incidentCode: string;
  title: string;
  severity: string;
  status: string;
  declaredAt: string;
  activationReason: string | null;
  impact: Record<string, unknown>;
  rtoAchievedHours: number;
  dataLossHours: number;
  recoveryActions: any[];
  postIncidentReview: Record<string, unknown>;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface BcmIncidentListResponse {
  incidents: BcmIncident[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface BcmSummary {
  totalPlans: number;
  activePlans: number;
  byStatus: Record<string, number>;
  totalProcesses: number;
  byCriticality: Record<string, number>;
  totalExercises: number;
  completedExercises: number;
  averageExerciseScore: number;
  openIncidents: number;
  averageHealthScore: string;
}

interface BcmCriticalProcess {
  id: string;
  planId: string;
  processName: string;
  criticality: string;
  rtoHours: number;
  rpoHours: number;
  criticalityScore: number;
}

interface BcmOverdueItem {
  id: string;
  type: 'exercise' | 'plan_review' | 'bia_review';
  planId: string;
  planName: string;
  planCode: string;
  dueDate: string;
  daysOverdue: number;
}

interface BcmFilters {
  status: string;
  criticality: string;
  search: string;
  page: number;
  limit: number;
  planId: string;
}

type SetBcmFilters = React.Dispatch<React.SetStateAction<BcmFilters>>;
type BadgeRenderer = (value: string) => React.ReactNode;
type DateFormatter = (value: string | null | undefined) => string;
type DateTimeFormatter = (value: string | null | undefined) => string;

const createPlanSchema = z.object({
  planCode: z.string().min(1, 'Plan code is required').max(50),
  name: z.string().min(1, 'Name is required').max(255),
  scope: z.string().optional().nullable(),
  owner: z.string().optional().nullable(),
  department: z.string().optional().nullable(),
});

type CreatePlanFormData = z.infer<typeof createPlanSchema>;

const updatePlanSchema = z.object({
  name: z.string().min(1, 'Name is required').max(255).optional(),
  scope: z.string().optional().nullable(),
  owner: z.string().optional().nullable(),
  department: z.string().optional().nullable(),
  status: z.string().optional(),
});

type UpdatePlanFormData = z.infer<typeof updatePlanSchema>;

const createBiaSchema = z.object({
  processName: z.string().min(1, 'Process name is required').max(255),
  description: z.string().optional().nullable(),
  criticality: z.enum(['critical', 'high', 'medium', 'low']).optional(),
  rtoHours: z.number().min(0).optional(),
  rpoHours: z.number().min(0).optional(),
  maxTolerableDowntimeHours: z.number().min(0).optional(),
  dependencies: z.array(z.string()).optional(),
  recoveryStrategies: z.array(z.string()).optional(),
  owner: z.string().optional().nullable(),
});

type CreateBiaFormData = z.infer<typeof createBiaSchema>;

const createExerciseSchema = z.object({
  type: z.enum(['tabletop', 'simulation', 'full_scale', 'technical']).optional(),
  scheduledAt: z.string().optional().nullable(),
  participants: z.array(z.string()).optional(),
  objectives: z.array(z.string()).optional(),
});

type CreateExerciseFormData = z.infer<typeof createExerciseSchema>;

const completeExerciseSchema = z.object({
  score: z.number().min(0).max(100),
  findings: z.array(z.any()).optional(),
  lessonsLearned: z.string().optional(),
});

type CompleteExerciseFormData = z.infer<typeof completeExerciseSchema>;

const createIncidentSchema = z.object({
  title: z.string().min(1, 'Title is required').max(255),
  severity: z.enum(['critical', 'high', 'medium', 'low']).optional(),
  activationReason: z.string().optional().nullable(),
  impact: z.record(z.unknown()).optional(),
});

type CreateIncidentFormData = z.infer<typeof createIncidentSchema>;

const updateIncidentSchema = z.object({
  status: z.string().optional(),
  severity: z.string().optional(),
  title: z.string().optional(),
  impact: z.record(z.unknown()).optional(),
});

type UpdateIncidentFormData = z.infer<typeof updateIncidentSchema>;

const resolveIncidentSchema = z.object({
  rtoAchievedHours: z.number().min(0).optional(),
  dataLossHours: z.number().min(0).optional(),
  recoveryActions: z.array(z.any()).optional(),
  postIncidentReview: z.record(z.unknown()).optional(),
});

type ResolveIncidentFormData = z.infer<typeof resolveIncidentSchema>;

const planTransitionSchema = z.object({
  action: z.enum(['submit_review', 'approve', 'activate', 'retire', 'supersede']),
  supersededById: z.string().uuid().optional(),
});

type PlanTransitionFormData = z.infer<typeof planTransitionSchema>;

export default function BusinessContinuityPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'dashboard' | 'plans' | 'bias' | 'exercises' | 'incidents'>('dashboard');
  const [filters, setFilters] = useState<BcmFilters>({
    status: '',
    criticality: '',
    search: '',
    page: 1,
    limit: 20,
    planId: '',
  });
  const [planDialogOpen, setPlanDialogOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<BcmPlan | null>(null);
  const [biaDialogOpen, setBIADialogOpen] = useState(false);
  const [editingBia, setEditingBia] = useState<BcmImpactAnalysis | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [exerciseDialogOpen, setExerciseDialogOpen] = useState(false);
  const [completeExerciseDialogOpen, setCompleteExerciseDialogOpen] = useState(false);
  const [selectedExercise, setSelectedExercise] = useState<BcmExercise | null>(null);
  const [incidentDialogOpen, setIncidentDialogOpen] = useState(false);
  const [resolveIncidentDialogOpen, setResolveIncidentDialogOpen] = useState(false);
  const [selectedIncident, setSelectedIncident] = useState<BcmIncident | null>(null);
  const [transitionDialogOpen, setTransitionDialogOpen] = useState(false);
  const [transitionPlanId, setTransitionPlanId] = useState<string | null>(null);

  // Queries
  const { data: plansData, isLoading: plansLoading, refetch: refetchPlans } = useQuery({
    queryKey: ['bcm-plans', filters],
    queryFn: () => businessContinuityManagementApi.listPlans({
      status: filters.status || undefined,
      page: filters.page,
      limit: filters.limit,
    }),
  });

  const { data: biasData, isLoading: biasLoading, refetch: refetchBIAs } = useQuery({
    queryKey: ['bcm-bias', filters],
    queryFn: async (): Promise<BcmImpactAnalysisListResponse> => {
      if (!filters.planId) return { analyses: [], total: 0, page: 1, limit: filters.limit, totalPages: 1 };
      return businessContinuityManagementApi.listImpactAnalyses(filters.planId, {
        criticality: filters.criticality || undefined,
        page: filters.page,
        limit: filters.limit,
      });
    },
    enabled: !!filters.planId,
  });

  const { data: exercisesData, isLoading: exercisesLoading, refetch: refetchExercises } = useQuery({
    queryKey: ['bcm-exercises', filters],
    queryFn: () => businessContinuityManagementApi.listExercises({
      status: filters.status || undefined,
      planId: filters.planId || undefined,
      page: filters.page,
      limit: filters.limit,
    }),
  });

  const { data: incidentsData, isLoading: incidentsLoading, refetch: refetchIncidents } = useQuery({
    queryKey: ['bcm-incidents', filters],
    queryFn: () => businessContinuityManagementApi.listIncidents({
      planId: filters.planId || undefined,
      status: filters.status || undefined,
      page: filters.page,
      limit: filters.limit,
    }),
  });

  const { data: summaryData, isLoading: summaryLoading, refetch: refetchSummary } = useQuery({
    queryKey: ['bcm-summary'],
    queryFn: () => businessContinuityManagementApi.getSummary(),
  });

  const { data: overdueData, isLoading: overdueLoading } = useQuery({
    queryKey: ['bcm-overdue'],
    queryFn: () => businessContinuityManagementApi.getOverdue(),
  });

  // Mutations
  const createPlanMutation = useMutation({
    mutationFn: (data: CreatePlanFormData) => businessContinuityManagementApi.createPlan({
      planCode: data.planCode,
      name: data.name,
      scope: data.scope ?? undefined,
      owner: data.owner ?? undefined,
      department: data.department ?? undefined,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bcm-plans'] });
      queryClient.invalidateQueries({ queryKey: ['bcm-summary'] });
      setPlanDialogOpen(false);
      setEditingPlan(null);
    },
  });

  const updatePlanMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdatePlanFormData }) => businessContinuityManagementApi.updatePlan(id, {
      name: data.name ?? undefined,
      scope: data.scope ?? undefined,
      owner: data.owner ?? undefined,
      department: data.department ?? undefined,
      status: data.status ?? undefined,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bcm-plans'] });
      queryClient.invalidateQueries({ queryKey: ['bcm-summary'] });
      setPlanDialogOpen(false);
      setEditingPlan(null);
    },
  });

  const archivePlanMutation = useMutation({
    mutationFn: (id: string) => businessContinuityManagementApi.archivePlan(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bcm-plans'] });
      queryClient.invalidateQueries({ queryKey: ['bcm-summary'] });
    },
  });

  const transitionPlanMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: PlanTransitionFormData }) => businessContinuityManagementApi.transitionPlan(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bcm-plans'] });
      queryClient.invalidateQueries({ queryKey: ['bcm-summary'] });
      setTransitionDialogOpen(false);
      setTransitionPlanId(null);
    },
  });

  const createBiaMutation = useMutation({
    mutationFn: ({ planId, data }: { planId: string; data: CreateBiaFormData }) => businessContinuityManagementApi.createImpactAnalysis(planId, {
      ...data,
      description: data.description ?? undefined,
      owner: data.owner ?? undefined,
      criticality: data.criticality ?? undefined,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bcm-bias'] });
      queryClient.invalidateQueries({ queryKey: ['bcm-summary'] });
      setBIADialogOpen(false);
      setEditingBia(null);
    },
  });

  const updateBiaMutation = useMutation({
    mutationFn: ({ planId, biaId, data }: { planId: string; biaId: string; data: Partial<CreateBiaFormData> }) => businessContinuityManagementApi.updateImpactAnalysis(planId, biaId, {
      ...data,
      description: data.description ?? undefined,
      owner: data.owner ?? undefined,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bcm-bias'] });
      queryClient.invalidateQueries({ queryKey: ['bcm-summary'] });
      setBIADialogOpen(false);
      setEditingBia(null);
    },
  });

  const createExerciseMutation = useMutation({
    mutationFn: ({ planId, data }: { planId: string; data: CreateExerciseFormData }) => businessContinuityManagementApi.createExercise(planId, {
      ...data,
      scheduledAt: data.scheduledAt ?? undefined,
      type: data.type ?? undefined,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bcm-exercises'] });
      queryClient.invalidateQueries({ queryKey: ['bcm-summary'] });
      setExerciseDialogOpen(false);
    },
  });

  const completeExerciseMutation = useMutation({
    mutationFn: ({ planId, exerciseId, data }: { planId: string; exerciseId: string; data: CompleteExerciseFormData }) => businessContinuityManagementApi.completeExercise(planId, exerciseId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bcm-exercises'] });
      queryClient.invalidateQueries({ queryKey: ['bcm-summary'] });
      setExerciseDialogOpen(false);
      setCompleteExerciseDialogOpen(false);
      setSelectedExercise(null);
    },
  });

  const declareIncidentMutation = useMutation({
    mutationFn: ({ planId, data }: { planId: string; data: CreateIncidentFormData }) => businessContinuityManagementApi.declareIncident(planId, {
      title: data.title,
      severity: data.severity ?? undefined,
      activationReason: data.activationReason ?? undefined,
      impact: data.impact ?? undefined,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bcm-incidents'] });
      queryClient.invalidateQueries({ queryKey: ['bcm-summary'] });
      setIncidentDialogOpen(false);
    },
  });

  const updateIncidentMutation = useMutation({
    mutationFn: ({ incidentId, data }: { incidentId: string; data: UpdateIncidentFormData }) => businessContinuityManagementApi.updateIncident(incidentId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bcm-incidents'] });
      queryClient.invalidateQueries({ queryKey: ['bcm-summary'] });
      setResolveIncidentDialogOpen(false);
      setSelectedIncident(null);
    },
  });

  const resolveIncidentMutation = useMutation({
    mutationFn: ({ incidentId, data }: { incidentId: string; data: ResolveIncidentFormData }) => businessContinuityManagementApi.resolveIncident(incidentId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bcm-incidents'] });
      queryClient.invalidateQueries({ queryKey: ['bcm-summary'] });
      setResolveIncidentDialogOpen(false);
      setSelectedIncident(null);
    },
  });

  // Forms
  const planForm = useForm<CreatePlanFormData>({
    resolver: zodResolver(createPlanSchema),
    defaultValues: { planCode: '', name: '', scope: '', owner: '', department: '' },
  });

  const updatePlanForm = useForm<UpdatePlanFormData>({
    resolver: zodResolver(updatePlanSchema),
    defaultValues: { name: '', scope: '', owner: '', department: '', status: '' },
  });

  const biaForm = useForm<CreateBiaFormData>({
    resolver: zodResolver(createBiaSchema),
    defaultValues: { processName: '', description: '', criticality: 'medium', rtoHours: 24, rpoHours: 4, maxTolerableDowntimeHours: 48, dependencies: [], recoveryStrategies: [], owner: '' },
  });

  const exerciseForm = useForm<CreateExerciseFormData>({
    resolver: zodResolver(createExerciseSchema),
    defaultValues: { type: 'tabletop', scheduledAt: format(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), 'yyyy-MM-dd'), participants: [], objectives: [] },
  });

  const completeExerciseForm = useForm<CompleteExerciseFormData>({
    resolver: zodResolver(completeExerciseSchema),
    defaultValues: { score: 0, findings: [], lessonsLearned: '' },
  });

  const incidentForm = useForm<CreateIncidentFormData>({
    resolver: zodResolver(createIncidentSchema),
    defaultValues: { title: '', severity: 'medium', activationReason: '', impact: {} },
  });

  const updateIncidentForm = useForm<UpdateIncidentFormData>({
    resolver: zodResolver(updateIncidentSchema),
    defaultValues: { status: '', severity: '', title: '', impact: {} },
  });

  const resolveIncidentForm = useForm<ResolveIncidentFormData>({
    resolver: zodResolver(resolveIncidentSchema),
    defaultValues: { rtoAchievedHours: 0, dataLossHours: 0, recoveryActions: [], postIncidentReview: {} },
  });

  const transitionForm = useForm<PlanTransitionFormData>({
    resolver: zodResolver(planTransitionSchema),
    defaultValues: { action: 'submit_review', supersededById: '' },
  });

  // Handlers
  const handleCreatePlan = (data: CreatePlanFormData) => createPlanMutation.mutate(data);
  const handleUpdatePlan = (data: UpdatePlanFormData) => {
    if (editingPlan) updatePlanMutation.mutate({ id: editingPlan.id, data });
  };
  const handleTransitionPlan = (data: PlanTransitionFormData) => {
    if (transitionPlanId) transitionPlanMutation.mutate({ id: transitionPlanId, data });
  };
  const handleCreateBia = (data: CreateBiaFormData) => {
    if (selectedPlanId) createBiaMutation.mutate({ planId: selectedPlanId, data });
  };
  const handleUpdateBia = (data: Partial<CreateBiaFormData>) => {
    if (selectedPlanId && editingBia) updateBiaMutation.mutate({ planId: selectedPlanId, biaId: editingBia.id, data });
  };
  const handleCreateExercise = (data: CreateExerciseFormData) => {
    if (selectedPlanId) createExerciseMutation.mutate({ planId: selectedPlanId, data });
  };
  const handleCompleteExercise = (data: CompleteExerciseFormData) => {
    if (!selectedExercise) return;
    completeExerciseMutation.mutate({
      planId: selectedExercise.planId,
      exerciseId: selectedExercise.id,
      data: {
        score: data.score,
        findings: data.findings ?? undefined,
        lessonsLearned: data.lessonsLearned ?? undefined,
      },
    });
  };
  const handleDeclareIncident = (data: CreateIncidentFormData) => {
    if (selectedPlanId) declareIncidentMutation.mutate({ planId: selectedPlanId, data });
  };
  const handleUpdateIncident = (data: UpdateIncidentFormData) => {
    if (selectedIncident) updateIncidentMutation.mutate({ incidentId: selectedIncident.id, data });
  };
  const handleResolveIncident = (data: ResolveIncidentFormData) => {
    if (selectedIncident) resolveIncidentMutation.mutate({ incidentId: selectedIncident.id, data });
  };

  const openCreatePlan = () => {
    setEditingPlan(null);
    planForm.reset({ planCode: '', name: '', scope: '', owner: '', department: '' });
    setPlanDialogOpen(true);
  };

  const openEditPlan = (plan: BcmPlan) => {
    setEditingPlan(plan);
    updatePlanForm.reset({ name: plan.name, scope: plan.scope || '', owner: plan.owner || '', department: plan.department || '', status: plan.status });
    setPlanDialogOpen(true);
  };

  const openTransitionPlan = (plan: BcmPlan) => {
    setTransitionPlanId(plan.id);
    transitionForm.reset({ action: 'submit_review', supersededById: '' });
    setTransitionDialogOpen(true);
  };

  const handleDeletePlan = (plan: BcmPlan) => {
    if (confirm(`Are you sure you want to archive "${plan.name}"?`)) {
      archivePlanMutation.mutate(plan.id);
    }
  };

  const openCreateBia = (planId: string) => {
    setSelectedPlanId(planId);
    setEditingBia(null);
    biaForm.reset({ processName: '', description: '', criticality: 'medium', rtoHours: 24, rpoHours: 4, maxTolerableDowntimeHours: 48, dependencies: [], recoveryStrategies: [], owner: '' });
    setBIADialogOpen(true);
  };

  const openEditBia = (planId: string, bia: BcmImpactAnalysis) => {
    setSelectedPlanId(planId);
    setEditingBia(bia);
    biaForm.reset({ processName: bia.processName, description: bia.description || '', criticality: bia.criticality, rtoHours: bia.rtoHours, rpoHours: bia.rpoHours, maxTolerableDowntimeHours: bia.maxTolerableDowntimeHours, dependencies: bia.dependencies || [], recoveryStrategies: bia.recoveryStrategies || [], owner: bia.owner || '' });
    setBIADialogOpen(true);
  };

  const openCreateExercise = (planId: string) => {
    setSelectedPlanId(planId);
    exerciseForm.reset({ type: 'tabletop', scheduledAt: format(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), 'yyyy-MM-dd'), participants: [], objectives: [] });
    setExerciseDialogOpen(true);
  };

  const openCompleteExercise = (exercise: BcmExercise) => {
    setSelectedExercise(exercise);
    completeExerciseForm.reset({ score: exercise.score || 0, findings: exercise.findings || [], lessonsLearned: exercise.lessonsLearned || '' });
    setCompleteExerciseDialogOpen(true);
  };

  const openDeclareIncident = (planId: string) => {
    setSelectedPlanId(planId);
    incidentForm.reset({ title: '', severity: 'medium', activationReason: '', impact: {} });
    setIncidentDialogOpen(true);
  };

  const openUpdateIncident = (incident: BcmIncident) => {
    setSelectedIncident(incident);
    updateIncidentForm.reset({ status: incident.status, severity: incident.severity, title: incident.title, impact: incident.impact });
    setResolveIncidentDialogOpen(true);
  };

  const openResolveIncident = (incident: BcmIncident) => {
    setSelectedIncident(incident);
    resolveIncidentForm.reset({ rtoAchievedHours: 0, dataLossHours: 0, recoveryActions: [], postIncidentReview: {} });
    setResolveIncidentDialogOpen(true);
  };

  // Helpers
  const getStatusBadge = (status: string) => (
    <Badge className={STATUS_COLORS[status] || 'bg-gray-100 text-gray-800'}>
      {status.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
    </Badge>
  );

  const getCriticalityBadge = (level: string) => (
    <Badge className={CRITICALITY_COLORS[level] || 'bg-gray-100 text-gray-800'}>
      {level.charAt(0).toUpperCase() + level.slice(1)}
    </Badge>
  );

  const getSeverityBadge = (severity: string) => (
    <Badge className={SEVERITY_COLORS[severity] || 'bg-gray-100 text-gray-800'}>
      {severity.charAt(0).toUpperCase() + severity.slice(1)}
    </Badge>
  );

  const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return '-';
    try { return format(parseISO(dateStr), 'MMM dd, yyyy'); } catch { return dateStr; }
  };

  const formatDateTime = (dateStr: string | null | undefined) => {
    if (!dateStr) return '-';
    try { return format(parseISO(dateStr), 'MMM dd, yyyy HH:mm'); } catch { return dateStr; }
  };

  const formatCurrency = (amount: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0 }).format(amount);

  // Dashboard View
  if (activeTab === 'dashboard') {
    return (
      <DashboardView
        summary={summaryData}
        overdue={overdueData}
        loading={summaryLoading || overdueLoading}
        onRefresh={refetchSummary}
        formatDate={formatDate}
      />
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Business Continuity Management</h1>
          <p className="text-muted-foreground mt-1">Manage continuity plans, BIAs, exercises, and incidents</p>
        </div>
        {activeTab === 'plans' && (
          <Button onClick={openCreatePlan} className="gap-2">
            <Plus className="h-4 w-4" /> Add Plan
          </Button>
        )}
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-6">
          <TabsTrigger value="dashboard"><BarChart3 className="h-4 w-4 mr-2" /> Dashboard</TabsTrigger>
          <TabsTrigger value="plans"><Building2 className="h-4 w-4 mr-2" /> Plans</TabsTrigger>
          <TabsTrigger value="bias"><FileText className="h-4 w-4 mr-2" /> Impact Analyses</TabsTrigger>
          <TabsTrigger value="exercises"><Activity className="h-4 w-4 mr-2" /> Exercises</TabsTrigger>
          <TabsTrigger value="incidents"><AlertTriangle className="h-4 w-4 mr-2" /> Incidents</TabsTrigger>
        </TabsList>

        <TabsContent value="plans" className="mt-4">
          <PlansView
            plans={plansData?.plans || []}
            loading={plansLoading}
            total={plansData?.total || 0}
            page={filters.page}
            limit={filters.limit}
            filters={filters}
            setFilters={setFilters}
            onRefresh={refetchPlans}
            onCreate={openCreatePlan}
            onEdit={openEditPlan}
            onTransition={openTransitionPlan}
            onDelete={handleDeletePlan}
            onViewBias={(planId) => { setFilters(f => ({ ...f, planId })); setActiveTab('bias'); }}
            onCreateExercise={openCreateExercise}
            onDeclareIncident={openDeclareIncident}
            getStatusBadge={getStatusBadge}
            formatDate={formatDate}
          />
        </TabsContent>

        <TabsContent value="bias" className="mt-4">
          <BIAsView
            bias={biasData?.analyses || []}
            loading={biasLoading}
            total={biasData?.total || 0}
            page={filters.page}
            limit={filters.limit}
            planId={filters.planId}
            filters={filters}
            setFilters={setFilters}
            onRefresh={refetchBIAs}
            onCreate={openCreateBia}
            onEdit={openEditBia}
            getStatusBadge={getStatusBadge}
            getCriticalityBadge={getCriticalityBadge}
            formatDate={formatDate}
            formatCurrency={formatCurrency}
          />
        </TabsContent>

        <TabsContent value="exercises" className="mt-4">
          <ExercisesView
            exercises={exercisesData?.exercises || []}
            loading={exercisesLoading}
            total={exercisesData?.total || 0}
            page={filters.page}
            limit={filters.limit}
            filters={filters}
            setFilters={setFilters}
            onRefresh={refetchExercises}
            onCreate={openCreateExercise}
            onComplete={openCompleteExercise}
            getStatusBadge={getStatusBadge}
            formatDate={formatDate}
            formatDateTime={formatDateTime}
          />
        </TabsContent>

        <TabsContent value="incidents" className="mt-4">
          <IncidentsView
            incidents={incidentsData?.incidents || []}
            loading={incidentsLoading}
            total={incidentsData?.total || 0}
            page={filters.page}
            limit={filters.limit}
            filters={filters}
            setFilters={setFilters}
            onRefresh={refetchIncidents}
            onDeclare={openDeclareIncident}
            onUpdate={openUpdateIncident}
            onResolve={openResolveIncident}
            getStatusBadge={getStatusBadge}
            getSeverityBadge={getSeverityBadge}
            formatDate={formatDate}
            formatDateTime={formatDateTime}
          />
        </TabsContent>

        <TabsContent value="dashboard" className="mt-4">
          <DashboardView
            summary={summaryData}
            overdue={overdueData}
            loading={summaryLoading || overdueLoading}
            onRefresh={refetchSummary}
            formatDate={formatDate}
          />
        </TabsContent>
      </Tabs>

      {/* Plan Dialog */}
      <Dialog open={planDialogOpen} onOpenChange={setPlanDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingPlan ? 'Edit Continuity Plan' : 'Create Continuity Plan'}</DialogTitle>
          </DialogHeader>
          <Form {...(editingPlan ? updatePlanForm : planForm)}>
            <form onSubmit={editingPlan ? updatePlanForm.handleSubmit(handleUpdatePlan) : planForm.handleSubmit(handleCreatePlan)} className="space-y-6 p-4">
              {!editingPlan && (
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={planForm.control}
                    name="planCode"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Plan Code *</FormLabel>
                        <FormControl><Input placeholder="BCP-001" {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={planForm.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Name *</FormLabel>
                        <FormControl><Input placeholder="Enterprise Business Continuity Plan" {...field} /></FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              )}
              <FormField
                control={editingPlan ? updatePlanForm.control : planForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name *</FormLabel>
                    <FormControl><Input placeholder="Plan name" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={editingPlan ? updatePlanForm.control : planForm.control}
                name="scope"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Scope</FormLabel>
                    <FormControl><Textarea placeholder="Scope of the plan..." {...field} rows={3} /></FormControl>
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={editingPlan ? updatePlanForm.control : planForm.control}
                  name="owner"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Owner</FormLabel>
                      <FormControl><Input placeholder="John Doe" {...field} /></FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={editingPlan ? updatePlanForm.control : planForm.control}
                  name="department"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Department</FormLabel>
                      <FormControl><Input placeholder="IT Operations" {...field} /></FormControl>
                    </FormItem>
                  )}
                />
              </div>
              {editingPlan && (
                <FormField
                  control={updatePlanForm.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl><SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger></FormControl>
                        <SelectContent>
                          <SelectItem value="draft">Draft</SelectItem>
                          <SelectItem value="assessment">Assessment</SelectItem>
                          <SelectItem value="approved">Approved</SelectItem>
                          <SelectItem value="active">Active</SelectItem>
                          <SelectItem value="exercise_due">Exercise Due</SelectItem>
                          <SelectItem value="under_review">Under Review</SelectItem>
                          <SelectItem value="retired">Retired</SelectItem>
                        </SelectContent>
                      </Select>
                    </FormItem>
                  )}
                />
              )}
              <div className="flex justify-end gap-2 pt-4 border-t">
                <Button type="button" variant="outline" onClick={() => setPlanDialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={createPlanMutation.isPending || updatePlanMutation.isPending}>
                  {editingPlan ? 'Update' : 'Create'} Plan
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Transition Dialog */}
      <Dialog open={transitionDialogOpen} onOpenChange={setTransitionDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Transition Plan Status</DialogTitle>
          </DialogHeader>
          <Form {...transitionForm}>
            <form onSubmit={transitionForm.handleSubmit(handleTransitionPlan)} className="space-y-4 p-4">
              <FormField
                control={transitionForm.control}
                name="action"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Action</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl><SelectTrigger><SelectValue placeholder="Select action" /></SelectTrigger></FormControl>
                      <SelectContent>
                        <SelectItem value="submit_review">Submit for Review</SelectItem>
                        <SelectItem value="approve">Approve</SelectItem>
                        <SelectItem value="activate">Activate</SelectItem>
                        <SelectItem value="retire">Retire</SelectItem>
                        <SelectItem value="supersede">Supersede</SelectItem>
                      </SelectContent>
                    </Select>
                  </FormItem>
                )}
              />
              <FormField
                control={transitionForm.control}
                name="supersededById"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Superseded By Plan ID (if supersede)</FormLabel>
                    <FormControl><Input placeholder="UUID of replacement plan" {...field} /></FormControl>
                  </FormItem>
                )}
              />
              <div className="flex justify-end gap-2 pt-4 border-t">
                <Button type="button" variant="outline" onClick={() => setTransitionDialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={transitionPlanMutation.isPending}>Transition</Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* BIA Dialog */}
      <Dialog open={biaDialogOpen} onOpenChange={setBIADialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editingBia ? 'Edit Impact Analysis' : 'Create Impact Analysis'}</DialogTitle></DialogHeader>
          <Form {...biaForm}>
            <form onSubmit={biaForm.handleSubmit(editingBia ? handleUpdateBia : handleCreateBia)} className="space-y-4 p-4">
              <FormField control={biaForm.control} name="processName" render={({ field }) => (<FormItem><FormLabel>Process Name *</FormLabel><FormControl><Input placeholder="Order Processing" {...field} /></FormControl><FormMessage /></FormItem>)} />
              <FormField control={biaForm.control} name="criticality" render={({ field }) => (<FormItem><FormLabel>Criticality</FormLabel><Select onValueChange={field.onChange} defaultValue={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select criticality" /></SelectTrigger></FormControl><SelectContent><SelectItem value="critical">Critical</SelectItem><SelectItem value="high">High</SelectItem><SelectItem value="medium">Medium</SelectItem><SelectItem value="low">Low</SelectItem></SelectContent></Select></FormItem>)} />
              <FormField control={biaForm.control} name="description" render={({ field }) => (<FormItem><FormLabel>Description</FormLabel><FormControl><Textarea placeholder="Description..." {...field} rows={3} /></FormControl></FormItem>)} />
              <div className="grid grid-cols-3 gap-4">
                <FormField control={biaForm.control} name="rtoHours" render={({ field }) => (<FormItem><FormLabel>RTO (hours)</FormLabel><FormControl><Input type="number" min="0" step="0.5" {...field} /></FormControl></FormItem>)} />
                <FormField control={biaForm.control} name="rpoHours" render={({ field }) => (<FormItem><FormLabel>RPO (hours)</FormLabel><FormControl><Input type="number" min="0" step="0.5" {...field} /></FormControl></FormItem>)} />
                <FormField control={biaForm.control} name="maxTolerableDowntimeHours" render={({ field }) => (<FormItem><FormLabel>MTD (hours)</FormLabel><FormControl><Input type="number" min="0" step="0.5" {...field} /></FormControl></FormItem>)} />
              </div>
              <FormField control={biaForm.control} name="owner" render={({ field }) => (<FormItem><FormLabel>Owner</FormLabel><FormControl><Input placeholder="John Doe" {...field} /></FormControl></FormItem>)} />
              <FormField control={biaForm.control} name="dependencies" render={({ field }) => (<FormItem><FormLabel>Dependencies (comma-separated)</FormLabel><FormControl><Input placeholder="Process A, Process B" {...field} onChange={e => field.onChange(e.target.value.split(',').map(s => s.trim()).filter(Boolean))} /></FormControl></FormItem>)} />
              <FormField control={biaForm.control} name="recoveryStrategies" render={({ field }) => (<FormItem><FormLabel>Recovery Strategies (comma-separated)</FormLabel><FormControl><Input placeholder="Backup site, Cloud failover" {...field} onChange={e => field.onChange(e.target.value.split(',').map(s => s.trim()).filter(Boolean))} /></FormControl></FormItem>)} />
              <div className="flex justify-end gap-2 pt-4 border-t">
                <Button type="button" variant="outline" onClick={() => setBIADialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={createBiaMutation.isPending || updateBiaMutation.isPending}>{editingBia ? 'Update' : 'Create'} BIA</Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Exercise Dialog */}
      <Dialog open={exerciseDialogOpen} onOpenChange={setExerciseDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Create Exercise</DialogTitle></DialogHeader>
          <Form {...exerciseForm}>
            <form onSubmit={exerciseForm.handleSubmit(handleCreateExercise)} className="space-y-4 p-4">
              <FormField control={exerciseForm.control} name="type" render={({ field }) => (<FormItem><FormLabel>Exercise Type *</FormLabel><Select onValueChange={field.onChange} defaultValue={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select type" /></SelectTrigger></FormControl><SelectContent><SelectItem value="tabletop">Tabletop</SelectItem><SelectItem value="simulation">Simulation</SelectItem><SelectItem value="full_scale">Full Scale</SelectItem><SelectItem value="technical">Technical</SelectItem></SelectContent></Select></FormItem>)} />
              <FormField control={exerciseForm.control} name="scheduledAt" render={({ field }) => (<FormItem><FormLabel>Scheduled Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl></FormItem>)} />
              <FormField control={exerciseForm.control} name="participants" render={({ field }) => (<FormItem><FormLabel>Participants (comma-separated)</FormLabel><FormControl><Input placeholder="John Doe, Jane Smith" {...field} onChange={e => field.onChange(e.target.value.split(',').map(s => s.trim()).filter(Boolean))} /></FormControl></FormItem>)} />
              <FormField control={exerciseForm.control} name="objectives" render={({ field }) => (<FormItem><FormLabel>Objectives (comma-separated)</FormLabel><FormControl><Input placeholder="Test RTO, Validate procedures" {...field} onChange={e => field.onChange(e.target.value.split(',').map(s => s.trim()).filter(Boolean))} /></FormControl></FormItem>)} />
              <div className="flex justify-end gap-2 pt-4 border-t">
                <Button type="button" variant="outline" onClick={() => setExerciseDialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={createExerciseMutation.isPending}>Create Exercise</Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Complete Exercise Dialog */}
      <Dialog open={completeExerciseDialogOpen} onOpenChange={setCompleteExerciseDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Complete Exercise</DialogTitle>
            <p className="text-sm text-muted-foreground">
              {selectedExercise
                ? `Record the outcome of the ${selectedExercise.type.replace('_', ' ')} exercise for plan ${selectedExercise.planId.slice(0, 8)}.`
                : 'Record the outcome of this exercise.'}
            </p>
          </DialogHeader>
          <Form {...completeExerciseForm}>
            <form onSubmit={completeExerciseForm.handleSubmit(handleCompleteExercise)} className="space-y-4 p-4">
              <FormField control={completeExerciseForm.control} name="score" render={({ field }) => (
                <FormItem>
                  <FormLabel>Score (0-100) *</FormLabel>
                  <FormControl><Input type="number" min="0" max="100" step="1" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={completeExerciseForm.control} name="lessonsLearned" render={({ field }) => (
                <FormItem>
                  <FormLabel>Lessons Learned</FormLabel>
                  <FormControl><Textarea placeholder="What worked, what needs improvement..." {...field} rows={3} /></FormControl>
                </FormItem>
              )} />
              <div className="flex justify-end gap-2 pt-4 border-t">
                <Button type="button" variant="outline" onClick={() => setCompleteExerciseDialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={completeExerciseMutation.isPending}>Complete Exercise</Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Incident Dialog */}
      <Dialog open={incidentDialogOpen} onOpenChange={setIncidentDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Declare Incident</DialogTitle></DialogHeader>
          <Form {...incidentForm}>
            <form onSubmit={incidentForm.handleSubmit(handleDeclareIncident)} className="space-y-4 p-4">
              <FormField control={incidentForm.control} name="title" render={({ field }) => (<FormItem><FormLabel>Title *</FormLabel><FormControl><Input placeholder="Data Center Power Outage" {...field} /></FormControl><FormMessage /></FormItem>)} />
              <FormField control={incidentForm.control} name="severity" render={({ field }) => (<FormItem><FormLabel>Severity</FormLabel><Select onValueChange={field.onChange} defaultValue={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select severity" /></SelectTrigger></FormControl><SelectContent><SelectItem value="critical">Critical</SelectItem><SelectItem value="high">High</SelectItem><SelectItem value="medium">Medium</SelectItem><SelectItem value="low">Low</SelectItem></SelectContent></Select></FormItem>)} />
              <FormField control={incidentForm.control} name="activationReason" render={({ field }) => (<FormItem><FormLabel>Activation Reason</FormLabel><FormControl><Textarea placeholder="Reason for incident declaration..." {...field} rows={3} /></FormControl></FormItem>)} />
              <div className="flex justify-end gap-2 pt-4 border-t">
                <Button type="button" variant="outline" onClick={() => setIncidentDialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={declareIncidentMutation.isPending}>Declare Incident</Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Update/Resolve Incident Dialog */}
      <Dialog open={resolveIncidentDialogOpen} onOpenChange={setResolveIncidentDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{selectedIncident ? `Incident: ${selectedIncident.title}` : 'Incident Details'}</DialogTitle></DialogHeader>
          <div className="space-y-4 p-4">
            <div className="grid grid-cols-2 gap-4">
              <FormField control={updateIncidentForm.control} name="status" render={({ field }) => (<FormItem><FormLabel>Status</FormLabel><Select onValueChange={field.onChange} defaultValue={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger></FormControl><SelectContent><SelectItem value="declared">Declared</SelectItem><SelectItem value="assessing">Assessing</SelectItem><SelectItem value="responding">Responding</SelectItem><SelectItem value="recovering">Recovering</SelectItem><SelectItem value="resolved">Resolved</SelectItem></SelectContent></Select></FormItem>)} />
              <FormField control={updateIncidentForm.control} name="severity" render={({ field }) => (<FormItem><FormLabel>Severity</FormLabel><Select onValueChange={field.onChange} defaultValue={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select severity" /></SelectTrigger></FormControl><SelectContent><SelectItem value="critical">Critical</SelectItem><SelectItem value="high">High</SelectItem><SelectItem value="medium">Medium</SelectItem><SelectItem value="low">Low</SelectItem></SelectContent></Select></FormItem>)} />
            </div>
            <FormField control={updateIncidentForm.control} name="title" render={({ field }) => (<FormItem><FormLabel>Title</FormLabel><FormControl><Input {...field} /></FormControl></FormItem>)} />
            <Separator />
            <div className="space-y-2">
              <p className="text-sm font-medium">Resolution details</p>
              <div className="grid grid-cols-2 gap-4">
                <FormField control={resolveIncidentForm.control} name="rtoAchievedHours" render={({ field }) => (
                  <FormItem><FormLabel>RTO Achieved (hours)</FormLabel><FormControl><Input type="number" min="0" step="0.5" {...field} /></FormControl></FormItem>
                )} />
                <FormField control={resolveIncidentForm.control} name="dataLossHours" render={({ field }) => (
                  <FormItem><FormLabel>Data Loss (hours)</FormLabel><FormControl><Input type="number" min="0" step="0.5" {...field} /></FormControl></FormItem>
                )} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-4 border-t">
              <Button type="button" variant="outline" onClick={() => { setResolveIncidentDialogOpen(false); setSelectedIncident(null); }}>Close</Button>
              <Button variant="secondary" disabled={resolveIncidentMutation.isPending} onClick={() => handleResolveIncident(resolveIncidentForm.getValues())}>Resolve Incident</Button>
              <Button disabled={updateIncidentMutation.isPending} onClick={() => { if (selectedIncident) handleUpdateIncident(updateIncidentForm.getValues()); }}>Update</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Toaster position="top-right" />
    </div>
  );
}

// ============ SUB-COMPONENTS ============

interface DashboardViewProps {
  summary: BcmSummary | undefined;
  overdue: BcmOverdueItem[] | undefined;
  loading: boolean;
  onRefresh: () => void;
  formatDate: DateFormatter;
}

interface PlansViewProps {
  plans: BcmPlan[];
  loading: boolean;
  total: number;
  page: number;
  limit: number;
  filters: BcmFilters;
  setFilters: SetBcmFilters;
  onRefresh: () => void;
  onCreate: () => void;
  onEdit: (plan: BcmPlan) => void;
  onTransition: (plan: BcmPlan) => void;
  onDelete: (plan: BcmPlan) => void;
  onViewBias: (planId: string) => void;
  onCreateExercise: (planId: string) => void;
  onDeclareIncident: (planId: string) => void;
  getStatusBadge: BadgeRenderer;
  formatDate: DateFormatter;
}

interface BiasViewProps {
  bias: BcmImpactAnalysis[];
  loading: boolean;
  total: number;
  page: number;
  limit: number;
  planId: string;
  filters: BcmFilters;
  setFilters: SetBcmFilters;
  onRefresh: () => void;
  onCreate: (planId: string) => void;
  onEdit: (planId: string, bia: BcmImpactAnalysis) => void;
  getStatusBadge: BadgeRenderer;
  getCriticalityBadge: BadgeRenderer;
  formatDate: DateFormatter;
  formatCurrency: (amount: number) => string;
}

interface ExercisesViewProps {
  exercises: BcmExercise[];
  loading: boolean;
  total: number;
  page: number;
  limit: number;
  filters: BcmFilters;
  setFilters: SetBcmFilters;
  onRefresh: () => void;
  onCreate: (planId: string) => void;
  onComplete: (exercise: BcmExercise) => void;
  getStatusBadge: BadgeRenderer;
  formatDate: DateFormatter;
  formatDateTime: DateTimeFormatter;
}

interface IncidentsViewProps {
  incidents: BcmIncident[];
  loading: boolean;
  total: number;
  page: number;
  limit: number;
  filters: BcmFilters;
  setFilters: SetBcmFilters;
  onRefresh: () => void;
  onDeclare: (planId: string) => void;
  onUpdate: (incident: BcmIncident) => void;
  onResolve: (incident: BcmIncident) => void;
  getStatusBadge: BadgeRenderer;
  getSeverityBadge: BadgeRenderer;
  formatDate: DateFormatter;
  formatDateTime: DateTimeFormatter;
}

function DashboardView({ summary, overdue, loading, onRefresh, formatDate }: DashboardViewProps) {
  if (loading) return <div className="space-y-4"><Skeleton className="h-8 w-1/4" /><div className="grid grid-cols-4 gap-4"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div></div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div><h2 className="text-2xl font-bold">Dashboard</h2><p className="text-muted-foreground">Business continuity overview</p></div>
        <Button variant="outline" onClick={onRefresh}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Total Plans</CardTitle><Building2 className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{summary?.totalPlans || 0}</div><p className="text-xs text-muted-foreground">Active: {summary?.activePlans || 0}</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Processes Analyzed</CardTitle><FileText className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{summary?.totalProcesses || 0}</div><p className="text-xs text-muted-foreground">By criticality: {Object.entries(summary?.byCriticality || {}).map(([k,v])=>`${k}:${v}`).join(', ')}</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Exercises</CardTitle><Activity className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{summary?.totalExercises || 0}</div><p className="text-xs text-muted-foreground">Completed: {summary?.completedExercises || 0} | Avg Score: {summary?.averageExerciseScore || 0}</p></CardContent></Card>
        <Card><CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2"><CardTitle className="text-sm font-medium">Open Incidents</CardTitle><AlertTriangle className="h-4 w-4 text-muted-foreground" /></CardHeader><CardContent><div className="text-2xl font-bold">{summary?.openIncidents || 0}</div><p className="text-xs text-muted-foreground">Avg Health: {summary?.averageHealthScore || 0}%</p></CardContent></Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card><CardHeader><CardTitle>Plan Status Distribution</CardTitle></CardHeader><CardContent>
          <div className="space-y-2">
            {Object.entries(summary?.byStatus || {}).map(([status, count]) => (
              <div key={status} className="flex items-center justify-between">
                <span className="capitalize">{status.replace('_', ' ')}</span>
                <Badge variant="secondary">{count}</Badge>
              </div>
            ))}
          </div>
        </CardContent></Card>

        <Card><CardHeader><CardTitle>Overdue Items</CardTitle></CardHeader><CardContent>
          {overdue && overdue.length > 0 ? (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {overdue.slice(0, 10).map(item => (
                <div key={item.id} className="flex items-center justify-between p-2 bg-muted rounded">
                  <div><span className="font-medium">{item.planCode} - {item.planName}</span><br/><span className="text-sm text-muted-foreground">{item.type} • Due: {formatDate(item.dueDate)} ({item.daysOverdue} days overdue)</span></div>
                  <Badge variant="destructive">{item.daysOverdue}d</Badge>
                </div>
              ))}
            </div>
          ) : <p className="text-muted-foreground">No overdue items</p>}
        </CardContent></Card>
      </div>
    </div>
  );
}

function PlansView({ plans, loading, total, page, limit, filters, setFilters, onRefresh, onCreate, onEdit, onTransition, onDelete, onViewBias, onCreateExercise, onDeclareIncident, getStatusBadge, formatDate }: PlansViewProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2">
          <Input placeholder="Search plans..." value={filters.search} onChange={e => setFilters(f => ({ ...f, search: e.target.value, page: 1 }))} className="w-64" />
          <Select value={filters.status} onValueChange={v => setFilters(f => ({ ...f, status: v, page: 1 }))}>
            <SelectTrigger className="w-40"><SelectValue placeholder="All statuses" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="">All</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="assessment">Assessment</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="exercise_due">Exercise Due</SelectItem>
              <SelectItem value="under_review">Under Review</SelectItem>
              <SelectItem value="retired">Retired</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button onClick={onCreate} className="gap-2"><Plus className="h-4 w-4" />Add Plan</Button>
      </div>

      {loading ? (
        <div className="space-y-4"><Skeleton className="h-12" /><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
      ) : plans.length === 0 ? (
        <Card><CardContent className="py-12 text-center"><FileText className="h-12 w-12 mx-auto text-muted-foreground" /><h3 className="mt-4 text-lg font-medium">No plans found</h3><p className="text-muted-foreground">Create your first continuity plan</p></CardContent></Card>
      ) : (
        <>
          <div className="rounded-border border overflow-hidden">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Plan Code</TableHead><TableHead>Name</TableHead><TableHead>Status</TableHead><TableHead>Owner</TableHead><TableHead>Department</TableHead><TableHead>Health Score</TableHead><TableHead>Next Exercise</TableHead><TableHead className="text-right">Actions</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {plans.map((plan) => (
                  <TableRow key={plan.id}>
                    <TableCell className="font-mono font-medium">{plan.planCode}</TableCell>
                    <TableCell>{plan.name}</TableCell>
                    <TableCell>{getStatusBadge(plan.status)}</TableCell>
                    <TableCell>{plan.owner || '-'}</TableCell>
                    <TableCell>{plan.department || '-'}</TableCell>
                    <TableCell><div className="flex items-center gap-2"><div className="w-24 h-2 bg-muted rounded-full overflow-hidden"><div className="h-full bg-green-500" style={{ width: `${plan.healthScore}%` }} /></div><span className="text-sm">{plan.healthScore}%</span></div></TableCell>
                    <TableCell>{formatDate(plan.nextExerciseDue)}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button variant="ghost" size="icon" onClick={() => onViewBias(plan.id)}><Tooltip><TooltipTrigger asChild><Eye className="h-4 w-4" /></TooltipTrigger><TooltipContent>View BIAs</TooltipContent></Tooltip></Button>
                        <Button variant="ghost" size="icon" onClick={() => onCreateExercise(plan.id)}><Tooltip><TooltipTrigger asChild><Activity className="h-4 w-4" /></TooltipTrigger><TooltipContent>Add Exercise</TooltipContent></Tooltip></Button>
                        <Button variant="ghost" size="icon" onClick={() => onDeclareIncident(plan.id)}><Tooltip><TooltipTrigger asChild><AlertTriangle className="h-4 w-4" /></TooltipTrigger><TooltipContent>Declare Incident</TooltipContent></Tooltip></Button>
                        <Button variant="ghost" size="icon" onClick={() => onEdit(plan)}><Edit className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => onTransition(plan)}><RotateCcw className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => onDelete(plan)} className="text-red-600 hover:text-red-700"><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination page={page} pageCount={Math.ceil(total / limit)} onPageChange={(p: number) => setFilters(f => ({ ...f, page: p }))} />
        </>
      )}
    </div>
  );
}

function BIAsView({ bias, loading, total, page, limit, planId, filters, setFilters, onRefresh, onCreate, onEdit, getStatusBadge, getCriticalityBadge, formatDate, formatCurrency }: BiasViewProps) {
  if (!planId) return <Card><CardContent className="py-12 text-center"><p className="text-muted-foreground">Select a plan from the Plans tab to view its impact analyses</p></CardContent></Card>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2">
          <Select value={filters.criticality} onValueChange={v => setFilters(f => ({ ...f, criticality: v, page: 1 }))}>
            <SelectTrigger className="w-48"><SelectValue placeholder="All criticalities" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="">All</SelectItem>
              <SelectItem value="critical">Critical</SelectItem>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="low">Low</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button onClick={() => onCreate(planId)} className="gap-2"><Plus className="h-4 w-4" />Add BIA</Button>
      </div>

      {loading ? <div className="space-y-4"><Skeleton className="h-12" /><Skeleton className="h-12" /></div> : bias.length === 0 ? (
        <Card><CardContent className="py-12 text-center"><FileText className="h-12 w-12 mx-auto text-muted-foreground" /><h3 className="mt-4 text-lg font-medium">No impact analyses</h3><p className="text-muted-foreground">Create a BIA for this plan</p></CardContent></Card>
      ) : (
        <>
          <div className="rounded-border border overflow-hidden">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Process</TableHead><TableHead>Criticality</TableHead><TableHead>Score</TableHead><TableHead>RTO</TableHead><TableHead>RPO</TableHead><TableHead>MTD</TableHead><TableHead>Owner</TableHead><TableHead className="text-right">Actions</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {bias.map((bia) => (
                  <TableRow key={bia.id}>
                    <TableCell>{bia.processName}</TableCell>
                    <TableCell>{getCriticalityBadge(bia.criticality)}</TableCell>
                    <TableCell>{bia.criticalityScore}</TableCell>
                    <TableCell>{bia.rtoHours}h</TableCell>
                    <TableCell>{bia.rpoHours}h</TableCell>
                    <TableCell>{bia.maxTolerableDowntimeHours}h</TableCell>
                    <TableCell>{bia.owner || '-'}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" onClick={() => onEdit(planId, bia)}><Edit className="h-4 w-4" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination page={page} pageCount={Math.ceil(total / limit)} onPageChange={(p: number) => setFilters(f => ({ ...f, page: p }))} />
        </>
      )}
    </div>
  );
}

function ExercisesView({ exercises, loading, total, page, limit, filters, setFilters, onRefresh, onCreate, onComplete, getStatusBadge, formatDate, formatDateTime }: ExercisesViewProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2">
          <Select value={filters.status} onValueChange={v => setFilters(f => ({ ...f, status: v, page: 1 }))}>
            <SelectTrigger className="w-40"><SelectValue placeholder="All statuses" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="">All</SelectItem>
              <SelectItem value="planned">Planned</SelectItem>
              <SelectItem value="in_progress">In Progress</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filters.planId} onValueChange={v => setFilters(f => ({ ...f, planId: v, page: 1 }))}>
            <SelectTrigger className="w-48"><SelectValue placeholder="All plans" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="">All Plans</SelectItem>
              {/* Would need plan list - omitted for brevity */}
            </SelectContent>
          </Select>
        </div>
        {!filters.planId ? (
          <Button variant="outline" onClick={() => setFilters(f => ({ ...f, planId: 'select' }))} disabled>Select plan to add exercise</Button>
        ) : (
          <Button onClick={() => onCreate(filters.planId)} className="gap-2"><Plus className="h-4 w-4" />Add Exercise</Button>
        )}
      </div>

      {loading ? <div className="space-y-4"><Skeleton className="h-12" /><Skeleton className="h-12" /></div> : exercises.length === 0 ? (
        <Card><CardContent className="py-12 text-center"><Activity className="h-12 w-12 mx-auto text-muted-foreground" /><h3 className="mt-4 text-lg font-medium">No exercises</h3><p className="text-muted-foreground">Create an exercise for the selected plan</p></CardContent></Card>
      ) : (
        <>
          <div className="rounded-border border overflow-hidden">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Plan ID</TableHead><TableHead>Type</TableHead><TableHead>Status</TableHead><TableHead>Scheduled</TableHead><TableHead>Completed</TableHead><TableHead>Score</TableHead><TableHead>Success Rate</TableHead><TableHead className="text-right">Actions</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {exercises.map((ex) => (
                  <TableRow key={ex.id}>
                    <TableCell className="font-mono text-xs">{ex.planId.slice(0, 8)}...</TableCell>
                    <TableCell>{ex.type}</TableCell>
                    <TableCell>{getStatusBadge(ex.status)}</TableCell>
                    <TableCell>{formatDate(ex.scheduledAt)}</TableCell>
                    <TableCell>{formatDate(ex.completedAt)}</TableCell>
                    <TableCell>{ex.score}%</TableCell>
                    <TableCell>{ex.successRate}%</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" onClick={() => onComplete(ex)}>Complete</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination page={page} pageCount={Math.ceil(total / limit)} onPageChange={(p: number) => setFilters(f => ({ ...f, page: p }))} />
        </>
      )}
    </div>
  );
}

function IncidentsView({ incidents, loading, total, page, limit, filters, setFilters, onRefresh, onDeclare, onUpdate, onResolve, getStatusBadge, getSeverityBadge, formatDate, formatDateTime }: IncidentsViewProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2">
          <Select value={filters.status} onValueChange={v => setFilters(f => ({ ...f, status: v, page: 1 }))}>
            <SelectTrigger className="w-40"><SelectValue placeholder="All statuses" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="">All</SelectItem>
              <SelectItem value="declared">Declared</SelectItem>
              <SelectItem value="assessing">Assessing</SelectItem>
              <SelectItem value="responding">Responding</SelectItem>
              <SelectItem value="recovering">Recovering</SelectItem>
              <SelectItem value="resolved">Resolved</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {!filters.planId ? (
          <Button variant="outline" disabled>Select plan to declare incident</Button>
        ) : (
          <Button onClick={() => onDeclare(filters.planId)} className="gap-2"><Plus className="h-4 w-4" />Declare Incident</Button>
        )}
      </div>

      {loading ? <div className="space-y-4"><Skeleton className="h-12" /><Skeleton className="h-12" /></div> : incidents.length === 0 ? (
        <Card><CardContent className="py-12 text-center"><AlertTriangle className="h-12 w-12 mx-auto text-muted-foreground" /><h3 className="mt-4 text-lg font-medium">No incidents</h3><p className="text-muted-foreground">No incidents declared for this plan</p></CardContent></Card>
      ) : (
        <>
          <div className="rounded-border border overflow-hidden">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Code</TableHead><TableHead>Title</TableHead><TableHead>Severity</TableHead><TableHead>Status</TableHead><TableHead>Declared</TableHead><TableHead>Resolved</TableHead><TableHead>RTO Achieved</TableHead><TableHead className="text-right">Actions</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {incidents.map((inc) => (
                  <TableRow key={inc.id}>
                    <TableCell className="font-mono text-sm">{inc.incidentCode}</TableCell>
                    <TableCell>{inc.title}</TableCell>
                    <TableCell>{getSeverityBadge(inc.severity)}</TableCell>
                    <TableCell>{getStatusBadge(inc.status)}</TableCell>
                    <TableCell>{formatDateTime(inc.declaredAt)}</TableCell>
                    <TableCell>{formatDateTime(inc.resolvedAt)}</TableCell>
                    <TableCell>{inc.rtoAchievedHours}h</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" onClick={() => onUpdate(inc)}><Edit className="h-4 w-4" /></Button>
                      <Button variant="ghost" size="icon" onClick={() => onResolve(inc)}><CheckCircle className="h-4 w-4" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination page={page} pageCount={Math.ceil(total / limit)} onPageChange={(p: number) => setFilters(f => ({ ...f, page: p }))} />
        </>
      )}
    </div>
  );
}

// Import Toaster and Skeleton, Pagination at top
import { Toaster } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';
import { Pagination } from '@/components/ui/pagination';