'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { apiGet, apiPost } from '@/lib/api';
import {
  Activity, Zap, Brain, ChevronDown, ChevronUp, BarChart2, LineChart, PieChart, Settings, RefreshCw,
  AlertTriangle, CheckCircle, XCircle, HelpCircle, TrendingUp, TrendingDown, Minus as MinusIcon,
  Play, Pause, CircleStop as Stop, Square, Terminal, FileText, Layers, Network, Server, Monitor, Bug, FlaskConical, Cpu,
  Beaker, GitCompare, ArrowRight, ArrowLeft, Package, Box, Tag, Flag, Bell, BellOff, Calendar,
  Clock, Play as PlayIcon, Pause as PauseIcon, CircleStop as StopIcon, Square as SquareIcon,
  Target, Shield, Search, Filter, X, Plus, Minus, ArrowUpRight, ArrowDownRight,
  GitBranch, Users, Truck, Warehouse, AlertCircle, Calculator, SlidersHorizontal, RotateCcw,
  Download, Upload, Eye, Globe, MapPin, DollarSign, Lightbulb
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

interface Simulation {
  id: string;
  name: string;
  description: string;
  type: 'monte_carlo' | 'discrete_event' | 'agent_based' | 'system_dynamics' | 'stochastic_optimization' | 'digital_twin' | 'what_if' | 'stress_test' | 'scenario_planning';
  status: 'pending' | 'initializing' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  current_step: string;
  replications_completed: number;
  replications_total: number;
  outputs: SimulationOutput[];
  statistics: SimulationStatistics;
  convergence: ConvergenceDiagnostics;
  execution_time_seconds: number;
  created_at: string;
  completed_at?: string;
  error_message?: string;
}

interface SimulationOutput {
  name: string;
  type: 'scalar' | 'time_series' | 'distribution' | 'trajectory' | 'event_log' | 'state_history';
  values: number[][];
  aggregated: AggregatedResult;
  trajectories?: number[][];
  event_log?: SimulationEvent[];
  state_history?: StateSnapshot[];
}

interface AggregatedResult {
  mean: number;
  median: number;
  std: number;
  min: number;
  max: number;
  percentiles: Record<string, number>;
  confidence_interval: [number, number];
  standard_error: number;
  effective_sample_size: number;
}

interface SimulationStatistics {
  total_events: number;
  avg_throughput: number;
  avg_wait_time: number;
  avg_queue_length: number;
  resource_utilization: Record<string, number>;
  bottleneck_analysis: BottleneckResult[];
  cost_analysis: CostResult[];
  risk_metrics: RiskMetrics;
}

interface BottleneckResult {
  resource: string;
  utilization: number;
  queue_length: number;
  wait_time: number;
  impact: number;
}

interface CostResult {
  category: string;
  total: number;
  breakdown: Record<string, number>;
  per_unit: number;
}

interface RiskMetrics {
  var_95: number;
  var_99: number;
  expected_shortfall: number;
  probability_of_ruin: number;
  max_drawdown: number;
}

interface ConvergenceDiagnostics {
  converged: boolean;
  gelman_rubin_rhat: number;
  geweke_z: number;
  effective_sample_size: number;
  autocorrelation: number[];
  trace_plots: { replication: number; values: number[] }[];
}

interface SimulationEvent {
  time: number;
  type: string;
  entity: string;
  details: Record<string, any>;
}

interface StateSnapshot {
  time: number;
  state: Record<string, any>;
}

interface WhatIfScenario {
  id: string;
  name: string;
  description: string;
  base_simulation_id: string;
  parameter_changes: ParameterChange[];
  results?: WhatIfResult;
  created_at: string;
}

interface ParameterChange {
  parameter: string;
  old_value: any;
  new_value: any;
  change_type: 'absolute' | 'relative' | 'distribution';
}

interface WhatIfResult {
  comparison: ComparisonResult[];
  sensitivity: SensitivityResult[];
  recommendations: string[];
}

interface ComparisonResult {
  metric: string;
  base_value: number;
  scenario_value: number;
  absolute_change: number;
  relative_change: number;
  confidence_interval: [number, number];
  significant: boolean;
}

interface SensitivityResult {
  parameter: string;
  sensitivity_index: number;
  partial_rank: number;
  total_rank: number;
}

interface StressTestScenario {
  id: string;
  name: string;
  description: string;
  stress_type: 'demand_shock' | 'supply_disruption' | 'price_spike' | 'capacity_loss' | 'logistics_failure' | 'financial_crisis' | 'custom';
  severity: 'mild' | 'moderate' | 'severe' | 'extreme';
  duration: number;
  affected_components: string[];
  parameters: Record<string, any>;
  recovery_time?: number;
  mitigation_strategies: MitigationStrategy[];
}

interface MitigationStrategy {
  name: string;
  description: string;
  cost: number;
  effectiveness: number;
  implementation_time: number;
  prerequisites: string[];
}

interface StressTestResult {
  stress_test_id: string;
  stress_name: string;
  base_results: SimulationOutput[];
  stressed_results: SimulationOutput[];
  resilience: ResilienceMetrics;
  recovery_analysis: RecoveryAnalysis;
  passed: boolean;
}

interface ResilienceMetrics {
  overall_score: number;
  performance_degradation: number;
  recovery_time: number;
  robustness: number;
  adaptability: number;
  key_metric_impacts: Record<string, number>;
}

interface RecoveryAnalysis {
  recovery_time_estimate: number;
  recovery_trajectory: 'V-shaped' | 'U-shaped' | 'L-shaped' | 'W-shaped';
  permanent_impact: number;
  recovery_factors: string[];
}

interface ScenarioPlanningResult {
  id: string;
  request: any;
  scenario_results: ScenarioResult[];
  robust_decisions: RobustDecision[];
  regret_analysis: RegretAnalysis;
  recommendations: StrategicRecommendation[];
  created_at: string;
}

interface ScenarioResult {
  scenario_id: string;
  outcomes: Record<string, number>;
  scores: Record<string, number>;
  weighted_score: number;
  rank: number;
  risks: IdentifiedRisk[];
  opportunities: IdentifiedOpportunity[];
}

interface ScenarioDraft {
  id: string;
  name: string;
  probability: number;
  overrides: Record<string, number>;
  narrative: string;
}

interface IdentifiedRisk {
  description: string;
  likelihood: number;
  impact: number;
  mitigation: string;
}

interface IdentifiedOpportunity {
  description: string;
  potential_value: number;
  probability: number;
  investment_required: number;
}

interface RobustDecision {
  decision: string;
  performs_well_in: string[];
  performs_poorly_in: string[];
  robustness_score: number;
}

interface RegretAnalysis {
  min_max_regret: { decision: string; regret: number }[];
  expected_regret: { decision: string; regret: number }[];
  worst_case_scenario: string;
}

interface StrategicRecommendation {
  priority: number;
  action: string;
  rationale: string;
  expected_outcome: string;
  implementation_complexity: 'low' | 'medium' | 'high';
  timeframe: string;
}

interface DigitalTwin {
  id: string;
  name: string;
  description: string;
  physical_system: any;
  synchronization: any;
  models: any[];
  alerts: any[];
  dashboards: any[];
}

type SimulationModelType = 'supply_chain' | 'inventory' | 'procurement' | 'logistics' | 'financial' | 'risk';

const simulationMetrics: Record<SimulationModelType, string[]> = {
  supply_chain: ['total_cost', 'service_level', 'inventory', 'total_backlog'],
  inventory: ['total_cost', 'service_level', 'inventory', 'total_backlog'],
  procurement: ['total_spend', 'total_savings', 'savings_rate', 'avg_cycle_time', 'num_pos'],
  logistics: ['on_time_rate', 'avg_delay', 'total_cost', 'avg_cost_per_shipment'],
  financial: ['cash_flow', 'min_cash', 'max_cash', 'avg_cash', 'probability_of_ruin'],
  risk: ['total_loss', 'num_events', 'max_single_loss'],
};

function normalizeSimulation(value: any): Simulation {
  const config = value?.config || {};
  const replicationsTotal = Number(config.replications || value?.replications_total || 0);
  const replicationsCompleted = Number(value?.replications_completed || value?.replications_completed || 0);
  return {
    id: String(value?.id || ''),
    name: value?.name || config.name || 'Simulation',
    description: value?.description || config.description || '',
    type: value?.type || config.type || 'monte_carlo',
    status: value?.status || 'pending',
    progress: Number(value?.progress ?? (replicationsTotal ? Math.round((replicationsCompleted / replicationsTotal) * 100) : 0)),
    current_step: value?.current_step || (value?.status === 'completed' ? 'Completed' : value?.status === 'failed' ? 'Failed' : 'Ready'),
    replications_completed: replicationsCompleted,
    replications_total: replicationsTotal,
    outputs: Array.isArray(value?.outputs) ? value.outputs : [],
    statistics: {
      total_events: Number(value?.statistics?.total_events || 0),
      avg_throughput: Number(value?.statistics?.avg_throughput || 0),
      avg_wait_time: Number(value?.statistics?.avg_wait_time || 0),
      avg_queue_length: Number(value?.statistics?.avg_queue_length || 0),
      resource_utilization: value?.statistics?.resource_utilization || {},
      bottleneck_analysis: value?.statistics?.bottleneck_analysis || [],
      cost_analysis: value?.statistics?.cost_analysis || [],
      risk_metrics: value?.statistics?.risk_metrics || { var_95: 0, var_99: 0, expected_shortfall: 0, probability_of_ruin: 0, max_drawdown: 0 },
    },
    convergence: value?.convergence || { converged: false, gelman_rubin_rhat: 0, geweke_z: 0, effective_sample_size: 0, autocorrelation: [], trace_plots: [] },
    execution_time_seconds: Number(value?.execution_time_seconds || 0),
    created_at: value?.created_at || value?.started_at || new Date().toISOString(),
    completed_at: value?.completed_at,
    error_message: value?.error_message,
  };
}

const typeIcons: Record<string, React.ReactNode> = {
  monte_carlo: <Activity className="h-4 w-4" />,
  discrete_event: <GitBranch className="h-4 w-4" />,
  agent_based: <Users className="h-4 w-4" />,
  system_dynamics: <Layers className="h-4 w-4" />,
  stochastic_optimization: <Target className="h-4 w-4" />,
  digital_twin: <Cpu className="h-4 w-4" />,
  what_if: <Brain className="h-4 w-4" />,
  stress_test: <AlertTriangle className="h-4 w-4" />,
  scenario_planning: <GitCompare className="h-4 w-4" />,
};

const typeLabels: Record<string, string> = {
  monte_carlo: 'Monte Carlo',
  discrete_event: 'Discrete Event',
  agent_based: 'Agent Based',
  system_dynamics: 'System Dynamics',
  stochastic_optimization: 'Stochastic Optimization',
  digital_twin: 'Digital Twin',
  what_if: 'What-If Analysis',
  stress_test: 'Stress Test',
  scenario_planning: 'Scenario Planning',
};

const statusColors: Record<string, string> = {
  pending: 'bg-slate-100 text-slate-600',
  initializing: 'bg-blue-100 text-blue-600',
  running: 'bg-blue-100 text-blue-600 animate-pulse',
  paused: 'bg-amber-100 text-amber-600',
  completed: 'bg-emerald-100 text-emerald-600',
  failed: 'bg-red-100 text-red-600',
  cancelled: 'bg-slate-100 text-slate-600',
};

const severityColors: Record<string, string> = {
  mild: 'bg-emerald-100 text-emerald-600',
  moderate: 'bg-amber-100 text-amber-600',
  severe: 'bg-orange-100 text-orange-600',
  extreme: 'bg-red-100 text-red-600',
};

export function SimulationDashboard() {
  const [activeTab, setActiveTab] = useState<'simulations' | 'whatif' | 'stresstest' | 'scenario' | 'digitaltwin' | 'create'>('simulations');
  const [loading, setLoading] = useState(false);
  const [simulations, setSimulations] = useState<Simulation[]>([]);
  const [whatIfScenarios, setWhatIfScenarios] = useState<WhatIfScenario[]>([]);
  const [stressTests, setStressTests] = useState<StressTestResult[]>([]);
  const [scenarioResult, setScenarioResult] = useState<ScenarioPlanningResult | null>(null);
  const [digitalTwins, setDigitalTwins] = useState<DigitalTwin[]>([]);
  const [selectedSimulation, setSelectedSimulation] = useState<Simulation | null>(null);
  const [selectedWhatIf, setSelectedWhatIf] = useState<WhatIfScenario | null>(null);
  const [selectedStressTest, setSelectedStressTest] = useState<StressTestResult | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [simulationName, setSimulationName] = useState('');
  const [simulationDescription, setSimulationDescription] = useState('');
  const [simulationType, setSimulationType] = useState<Simulation['type']>('monte_carlo');
  const [modelType, setModelType] = useState<SimulationModelType>('supply_chain');
  const [replications, setReplications] = useState(1000);
  const [horizonDays, setHorizonDays] = useState(90);
  const [timeUnit, setTimeUnit] = useState<'hour' | 'day' | 'week' | 'month'>('day');
  const [selectedMetrics, setSelectedMetrics] = useState<string[]>(simulationMetrics.supply_chain);
  const [actionError, setActionError] = useState('');

  const loadSimulations = useCallback(async () => {
    try {
      const res = await apiGet('/private/ai-ml/simulation/list?organization_id=current&limit=50');
      const rows = Array.isArray(res?.items) ? res.items : Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      setSimulations(rows.map(normalizeSimulation));
    } catch (error) {
      console.error('Failed to load simulations:', error);
      setSimulations([]);
    }
  }, []);

  const loadWhatIf = useCallback(async () => {
    try {
      const res = await apiGet('/private/ai-ml/simulation/whatif?organization_id=current&limit=50');
      setWhatIfScenarios(res.items || []);
    } catch (error) {
      console.error('Failed to load what-if scenarios:', error);
      setWhatIfScenarios([]);
    }
  }, []);

  const loadStressTests = useCallback(async () => {
    try {
      const res = await apiGet('/private/ai-ml/simulation/stresstest?organization_id=current&limit=50');
      setStressTests(res.items || []);
    } catch (error) {
      console.error('Failed to load stress tests:', error);
      setStressTests([]);
    }
  }, []);

  const loadDigitalTwins = useCallback(async () => {
    try {
      const res = await apiGet('/private/ai-ml/simulation/digitaltwin?organization_id=current&limit=50');
      setDigitalTwins(res.items || []);
    } catch (error) {
      console.error('Failed to load digital twins:', error);
      setDigitalTwins([]);
    }
  }, []);

  useEffect(() => {
    loadSimulations();
  }, [loadSimulations]);

  useEffect(() => {
    if (activeTab === 'whatif') loadWhatIf();
  }, [activeTab, loadWhatIf]);

  useEffect(() => {
    if (activeTab === 'stresstest') loadStressTests();
  }, [activeTab, loadStressTests]);

  useEffect(() => {
    if (activeTab === 'digitaltwin') loadDigitalTwins();
  }, [activeTab, loadDigitalTwins]);

  const runSimulation = async (simulationId: string) => {
    setLoading(true);
    try {
      await apiPost('/private/ai-ml/simulation/run', { simulation_id: simulationId });
      await loadSimulations();
    } catch (error) {
      console.error('Failed to run simulation:', error);
    } finally {
      setLoading(false);
    }
  };

  const viewSimulation = async (simulation: Simulation) => {
    setSelectedSimulation(simulation);
    try {
      const res = await apiGet(`/private/ai-ml/simulation/${simulation.id}?organization_id=current`);
      setSelectedSimulation(normalizeSimulation(res));
    } catch (error) {
      console.error('Failed to load simulation details:', error);
    }
  };

  const runWhatIf = async (baseSimulationId: string, scenarios: WhatIfScenario[]) => {
    setLoading(true);
    try {
      const res = await apiPost('/private/ai-ml/simulation/whatif', { base_simulation_id: baseSimulationId, scenarios });
      setWhatIfScenarios(res);
    } catch (error) {
      console.error('Failed to run what-if:', error);
    } finally {
      setLoading(false);
    }
  };

  const runStressTest = async (baseSimulationId: string, scenarios: StressTestScenario[]) => {
    setLoading(true);
    try {
      const res = await apiPost('/private/ai-ml/simulation/stresstest', { base_simulation_id: baseSimulationId, scenarios });
      setStressTests(res);
    } catch (error) {
      console.error('Failed to run stress test:', error);
    } finally {
      setLoading(false);
    }
  };

  const runScenarioPlanning = async (request: any) => {
    setLoading(true);
    try {
      const res = await apiPost('/private/ai-ml/simulation/scenario', request);
      setScenarioResult(res);
    } catch (error) {
      console.error('Failed to run scenario planning:', error);
    } finally {
      setLoading(false);
    }
  };

  const createSimulation = async () => {
    setActionError('');
    const cleanName = simulationName.trim();
    if (!cleanName) {
      setActionError('Enter a name for this simulation.');
      return;
    }
    if (!Number.isInteger(replications) || replications < 1 || replications > 10000) {
      setActionError('Replications must be between 1 and 10,000.');
      return;
    }
    if (!Number.isInteger(horizonDays) || horizonDays < 1 || horizonDays > 3650) {
      setActionError('Time horizon must be between 1 and 3,650 days.');
      return;
    }
    if (selectedMetrics.length === 0) {
      setActionError('Select at least one output metric.');
      return;
    }

    const start = new Date();
    const end = new Date(start.getTime() + horizonDays * 24 * 60 * 60 * 1000);
    const config = {
      type: simulationType,
      name: cleanName,
      description: simulationDescription.trim(),
      model_config: {
        type: modelType,
        structure: { nodes: [], edges: [] },
        state_variables: [],
        parameters: [],
      },
      parameters: { global: {}, per_replication: {}, scenario_overrides: {} },
      inputs: [],
      outputs: selectedMetrics.map((name) => ({ name, type: 'scalar', aggregation: 'mean' })),
      replications,
      time_horizon: { start: start.toISOString(), end: end.toISOString(), time_step: 1, time_unit: timeUnit },
    };

    setLoading(true);
    try {
      const result = await apiPost('/private/ai-ml/simulation/run', config);
      const simulation = normalizeSimulation(result);
      setSimulations((current) => [simulation, ...current.filter((item) => item.id !== simulation.id)]);
      setSelectedSimulation(simulation);
      setActiveTab('simulations');
    } catch (error: any) {
      console.error('Failed to create simulation:', error);
      setActionError(error?.response?.data?.message || error?.message || 'Failed to create simulation.');
    } finally {
      setLoading(false);
    }
  };

  const filteredSimulations = simulations.filter(s =>
    s.name.toLowerCase().includes(searchQuery.toLowerCase()) &&
    (!filterStatus || s.status === filterStatus)
  );

  return (
    <div className="space-y-6">
      {actionError && <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{actionError}</div>}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Simulation & Digital Twin</h1>
          <p className="text-slate-500">Monte Carlo, stress testing, scenario planning & digital twins</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => { loadSimulations(); if (activeTab === 'whatif') loadWhatIf(); if (activeTab === 'stresstest') loadStressTests(); if (activeTab === 'digitaltwin') loadDigitalTwins(); }} disabled={loading}>
            <RefreshCw className={cn('h-4 w-4 mr-2', loading && 'animate-spin')} /> Refresh
          </Button>
          <Button onClick={() => setActiveTab('create')}>
            <Plus className="h-4 w-4 mr-2" /> New Simulation
          </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid grid-cols-6">
          <TabsTrigger value="simulations"><Activity className="h-4 w-4 mr-2" /> Simulations</TabsTrigger>
          <TabsTrigger value="whatif"><Brain className="h-4 w-4 mr-2" /> What-If</TabsTrigger>
          <TabsTrigger value="stresstest"><AlertTriangle className="h-4 w-4 mr-2" /> Stress Test</TabsTrigger>
          <TabsTrigger value="scenario"><GitCompare className="h-4 w-4 mr-2" /> Scenarios</TabsTrigger>
          <TabsTrigger value="digitaltwin"><Cpu className="h-4 w-4 mr-2" /> Digital Twin</TabsTrigger>
          <TabsTrigger value="create"><Plus className="h-4 w-4 mr-2" /> Create</TabsTrigger>
        </TabsList>

        {/* Simulations Tab */}
        <TabsContent value="simulations" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input placeholder="Search simulations..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="max-w-xs" />
            </div>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-48"><SelectValue placeholder="All Statuses" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="">All</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="running">Running</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredSimulations.map(sim => (
              <SimulationCard key={sim.id} simulation={sim} onView={viewSimulation} onRun={runSimulation} />
            ))}
            {filteredSimulations.length === 0 && (
              <div className="col-span-full text-center py-12 text-slate-500">
                <Activity className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No simulations found. Click "New Simulation" to create one.</p>
              </div>
            )}
          </div>

          {selectedSimulation && (
            <SimulationDetail simulation={selectedSimulation} onClose={() => setSelectedSimulation(null)} />
          )}
        </TabsContent>

        {/* What-If Tab */}
        <TabsContent value="whatif" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input placeholder="Search what-if scenarios..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="max-w-xs" />
            </div>
            <Button onClick={() => {}}><Plus className="h-4 w-4 mr-2" /> New Scenario</Button>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {whatIfScenarios.map(s => (
              <WhatIfCard key={s.id} scenario={s} onView={() => setSelectedWhatIf(s)} onRun={() => runWhatIf(s.base_simulation_id, [s])} />
            ))}
            {whatIfScenarios.length === 0 && (
              <div className="col-span-full text-center py-12 text-slate-500">
                <Brain className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No what-if scenarios. Create one to explore parameter changes.</p>
              </div>
            )}
          </div>

          {selectedWhatIf && selectedWhatIf.results && (
            <WhatIfResults results={selectedWhatIf.results} onClose={() => setSelectedWhatIf(null)} />
          )}
        </TabsContent>

        {/* Stress Test Tab */}
        <TabsContent value="stresstest" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input placeholder="Search stress tests..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="max-w-xs" />
            </div>
            <Button onClick={() => {}}><Plus className="h-4 w-4 mr-2" /> New Stress Test</Button>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {stressTests.map(st => (
              <StressTestCard key={st.stress_test_id} test={st} onView={() => setSelectedStressTest(st)} />
            ))}
            {stressTests.length === 0 && (
              <div className="col-span-full text-center py-12 text-slate-500">
                <AlertTriangle className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No stress tests run. Create one to evaluate system resilience.</p>
              </div>
            )}
          </div>

          {selectedStressTest && (
            <StressTestResults test={selectedStressTest} onClose={() => setSelectedStressTest(null)} />
          )}
        </TabsContent>

        {/* Scenario Planning Tab */}
        <TabsContent value="scenario" className="space-y-4">
          {scenarioResult && (
            <ScenarioResults result={scenarioResult} onClose={() => setScenarioResult(null)} />
          )}

          {!scenarioResult && (
            <ScenarioBuilder onRun={runScenarioPlanning} />
          )}
        </TabsContent>

        {/* Digital Twin Tab */}
        <TabsContent value="digitaltwin" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Input placeholder="Search digital twins..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="max-w-xs" />
            </div>
            <Button onClick={() => {}}><Plus className="h-4 w-4 mr-2" /> New Twin</Button>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {digitalTwins.map(twin => (
              <DigitalTwinCard key={twin.id} twin={twin} />
            ))}
            {digitalTwins.length === 0 && (
              <div className="col-span-full text-center py-12 text-slate-500">
                <Cpu className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No digital twins configured.</p>
              </div>
            )}
          </div>
        </TabsContent>

        {/* Create Tab */}
        <TabsContent value="create" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Create New Simulation</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium mb-1">Simulation Name</label>
                  <Input value={simulationName} onChange={e => setSimulationName(e.target.value)} placeholder="e.g., Supply Chain Monte Carlo" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Type</label>
                  <Select value={simulationType} onValueChange={value => setSimulationType(value as Simulation['type'])}>
                    <SelectTrigger><SelectValue placeholder="Monte Carlo" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="monte_carlo">Monte Carlo</SelectItem>
                      <SelectItem value="discrete_event">Discrete Event</SelectItem>
                      <SelectItem value="agent_based">Agent Based</SelectItem>
                      <SelectItem value="system_dynamics">System Dynamics</SelectItem>
                      <SelectItem value="stochastic_optimization">Stochastic Optimization</SelectItem>
                      <SelectItem value="digital_twin">Digital Twin</SelectItem>
                      <SelectItem value="what_if">What-If Analysis</SelectItem>
                      <SelectItem value="stress_test">Stress Test</SelectItem>
                      <SelectItem value="scenario_planning">Scenario Planning</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1">Description</label>
                <Textarea value={simulationDescription} onChange={e => setSimulationDescription(e.target.value)} placeholder="Describe the simulation..." rows={3} />
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Replications</label>
                  <Input type="number" min={1} max={10000} value={replications} onChange={e => setReplications(Number(e.target.value))} />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Time Horizon (days)</label>
                  <Input type="number" min={1} max={3650} value={horizonDays} onChange={e => setHorizonDays(Number(e.target.value))} />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Time Step</label>
                  <Select value={timeUnit} onValueChange={value => setTimeUnit(value as typeof timeUnit)}>
                    <SelectTrigger><SelectValue placeholder="Daily" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="hour">Hourly</SelectItem>
                      <SelectItem value="day">Daily</SelectItem>
                      <SelectItem value="week">Weekly</SelectItem>
                      <SelectItem value="month">Monthly</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium mb-1">Model Type</label>
                  <Select value={modelType} onValueChange={value => {
                    const nextModel = value as SimulationModelType;
                    setModelType(nextModel);
                    setSelectedMetrics(simulationMetrics[nextModel]);
                  }}>
                    <SelectTrigger><SelectValue placeholder="Supply Chain" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="supply_chain">Supply Chain</SelectItem>
                      <SelectItem value="inventory">Inventory</SelectItem>
                      <SelectItem value="procurement">Procurement</SelectItem>
                      <SelectItem value="logistics">Logistics</SelectItem>
                      <SelectItem value="financial">Financial</SelectItem>
                      <SelectItem value="risk">Risk</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <label className="block text-sm font-medium mb-1">Output Metrics</label>
                  <div className="space-y-2">
                    {simulationMetrics[modelType].map(m => (
                      <label key={m} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          className="rounded border-slate-300"
                          checked={selectedMetrics.includes(m)}
                          onChange={e => setSelectedMetrics(current => e.target.checked ? [...current, m] : current.filter(metric => metric !== m))}
                        />
                        <span>{m.replace(/_/g, ' ')}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <Button onClick={createSimulation} disabled={loading}>
                <PlayIcon className="h-4 w-4 mr-2" /> {loading ? 'Running Simulation…' : 'Create & Run Simulation'}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function SimulationCard({ simulation, onView, onRun }: { simulation: Simulation; onView: (s: Simulation) => void; onRun: (id: string) => void }) {
  const statusColor = statusColors[simulation.status] || 'bg-slate-100 text-slate-600';
  const typeIcon = typeIcons[simulation.type] || <Activity className="h-4 w-4" />;

  return (
    <Card className="h-full hover:shadow-md transition-shadow">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">{typeIcon} {simulation.name}</CardTitle>
            <p className="text-sm text-slate-500">{typeLabels[simulation.type] || simulation.type}</p>
          </div>
          <Badge className={cn('text-xs', statusColor)}>{simulation.status}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-slate-600 line-clamp-2">{simulation.description}</p>
        <Progress value={simulation.progress} className="h-2" />
        <p className="text-xs text-slate-500">{simulation.current_step} • {simulation.replications_completed}/{simulation.replications_total} replications</p>
        {simulation.outputs.length > 0 && (
          <div className="grid grid-cols-2 gap-4 text-sm">
            {simulation.outputs.slice(0, 4).map((out, i) => (
              <div key={i} className="p-2 bg-slate-50 rounded">
                <p className="text-slate-500 text-xs">{out.name}</p>
                <p className="font-bold">{out.aggregated.mean.toFixed(2)}</p>
                <p className="text-xs text-slate-500">CI: [{out.aggregated.confidence_interval[0].toFixed(2)}, {out.aggregated.confidence_interval[1].toFixed(2)}]</p>
              </div>
            ))}
          </div>
        )}
        <div className="flex gap-2 pt-2">
          <Button variant="outline" size="sm" className="flex-1" onClick={() => onView(simulation)}>View Details</Button>
          {simulation.status === 'pending' && <Button size="sm" onClick={() => onRun(simulation.id)}><PlayIcon className="h-3.5 w-3.5 mr-1" />Run</Button>}
          {simulation.status === 'running' && <Button size="sm" variant="outline" onClick={() => {}}><PauseIcon className="h-3.5 w-3.5 mr-1" />Pause</Button>}
        </div>
      </CardContent>
    </Card>
  );
}

function SimulationDetail({ simulation, onClose }: { simulation: Simulation; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-5xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle className="flex items-center gap-2">{typeIcons[simulation.type] || <Activity className="h-5 w-5" />} {simulation.name}</CardTitle>
            <p className="text-sm text-slate-500">{typeLabels[simulation.type]} • {simulation.status}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div className="grid gap-4 md:grid-cols-4">
            <StatCard label="Replications" value={`${simulation.replications_completed}/${simulation.replications_total}`} icon={<Activity className="h-5 w-5" />} color="blue" />
            <StatCard label="Progress" value={`${simulation.progress}%`} icon={<TrendingUp className="h-5 w-5" />} color="emerald" />
            <StatCard label="Time" value={`${Math.round(simulation.execution_time_seconds / 60)} min`} icon={<Clock className="h-5 w-5" />} color="amber" />
            <StatCard label="Status" value={simulation.status} icon={<Activity className="h-5 w-5" />} color="violet" />
          </div>

          <div>
            <h4 className="font-medium mb-3">Outputs</h4>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Output</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Mean</TableHead>
                    <TableHead className="text-right">Std</TableHead>
                    <TableHead className="text-right">Min</TableHead>
                    <TableHead className="text-right">Max</TableHead>
                    <TableHead className="text-right">95% CI</TableHead>
                    <TableHead className="text-right">SE</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {simulation.outputs.map((out, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-medium">{out.name}</TableCell>
                      <TableCell><Badge variant="outline">{out.type}</Badge></TableCell>
                      <TableCell className="text-right font-mono">{out.aggregated.mean.toFixed(4)}</TableCell>
                      <TableCell className="text-right font-mono">{out.aggregated.std.toFixed(4)}</TableCell>
                      <TableCell className="text-right font-mono">{out.aggregated.min.toFixed(4)}</TableCell>
                      <TableCell className="text-right font-mono">{out.aggregated.max.toFixed(4)}</TableCell>
                      <TableCell className="text-right font-mono">[{out.aggregated.confidence_interval[0].toFixed(4)}, {out.aggregated.confidence_interval[1].toFixed(4)}]</TableCell>
                      <TableCell className="text-right font-mono">{out.aggregated.standard_error.toFixed(6)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          {simulation.outputs.some(o => o.type === 'trajectory') && (
            <div>
              <h4 className="font-medium mb-3">Trajectories</h4>
              <div className="space-y-2">
                {simulation.outputs.filter(o => o.type === 'trajectory').slice(0, 3).map((out, i) => (
                  <TrajectoryChart key={i} name={out.name} trajectories={out.trajectories || []} />
                ))}
              </div>
            </div>
          )}

          <div>
            <h4 className="font-medium mb-3">Statistics</h4>
            <div className="grid gap-4 md:grid-cols-3">
              <StatCard label="Total Events" value={simulation.statistics.total_events.toLocaleString()} icon={<Activity className="h-5 w-5" />} color="blue" />
              <StatCard label="Avg Throughput" value={simulation.statistics.avg_throughput.toFixed(2)} icon={<TrendingUp className="h-5 w-5" />} color="emerald" />
              <StatCard label="Avg Wait Time" value={simulation.statistics.avg_wait_time.toFixed(2)} icon={<Clock className="h-5 w-5" />} color="amber" />
            </div>

            {simulation.statistics.bottleneck_analysis.length > 0 && (
              <div>
                <h5 className="font-medium mb-2">Bottlenecks</h5>
                <Table className="text-sm">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Resource</TableHead>
                      <TableHead className="text-right">Utilization</TableHead>
                      <TableHead className="text-right">Queue Length</TableHead>
                      <TableHead className="text-right">Wait Time</TableHead>
                      <TableHead className="text-right">Impact</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {simulation.statistics.bottleneck_analysis.map((b, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-medium">{b.resource}</TableCell>
                        <TableCell className="text-right"><Progress value={b.utilization * 100} className="h-2 w-24" /> <span className="ml-2 text-xs">{(b.utilization * 100).toFixed(1)}%</span></TableCell>
                        <TableCell className="text-right">{b.queue_length.toFixed(1)}</TableCell>
                        <TableCell className="text-right">{b.wait_time.toFixed(2)}</TableCell>
                        <TableCell className="text-right font-bold">{b.impact.toFixed(2)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {simulation.statistics.cost_analysis.length > 0 && (
              <div>
                <h5 className="font-medium mb-2">Cost Analysis</h5>
                <Table className="text-sm">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Category</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-right">Per Unit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {simulation.statistics.cost_analysis.map((c, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-medium">{c.category}</TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(c.total)}</TableCell>
                        <TableCell className="text-right font-mono">{formatCurrency(c.per_unit)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>

          <div>
            <h4 className="font-medium mb-3">Convergence Diagnostics</h4>
            <div className="grid gap-4 md:grid-cols-4">
              <StatCard label="Converged" value={simulation.convergence.converged ? 'Yes' : 'No'} icon={simulation.convergence.converged ? <CheckCircle className="h-5 w-5 text-emerald-500" /> : <XCircle className="h-5 w-5 text-red-500" />} color={simulation.convergence.converged ? 'emerald' : 'red'} />
              <StatCard label="R-hat" value={simulation.convergence.gelman_rubin_rhat.toFixed(3)} icon={<Calculator className="h-5 w-5" />} color="blue" />
              <StatCard label="Geweke Z" value={simulation.convergence.geweke_z.toFixed(3)} icon={<Calculator className="h-5 w-5" />} color="purple" />
              <StatCard label="ESS" value={simulation.convergence.effective_sample_size.toLocaleString()} icon={<Users className="h-5 w-5" />} color="violet" />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function WhatIfCard({ scenario, onView, onRun }: { scenario: WhatIfScenario; onView: () => void; onRun: () => void }) {
  return (
    <Card className="h-full hover:shadow-md transition-shadow">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-lg">{scenario.name}</CardTitle>
            <p className="text-sm text-slate-500">{scenario.description}</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="text-sm text-slate-500">
          Base: {scenario.base_simulation_id} • {scenario.parameter_changes.length} changes
        </div>
        {scenario.results && (
          <div className="p-3 bg-emerald-50 rounded border border-emerald-200">
            <p className="text-sm text-emerald-700">Completed</p>
            <p className="text-xs">Top change: {scenario.results.comparison[0]?.metric} {scenario.results.comparison[0]?.relative_change > 0 ? 'increased' : 'decreased'} by {Math.abs(scenario.results.comparison[0]?.relative_change * 100 || 0).toFixed(1)}%</p>
          </div>
        )}
        <div className="flex gap-2 pt-2">
          <Button variant="outline" size="sm" className="flex-1" onClick={onView}>View Details</Button>
          <Button size="sm" onClick={onRun}><Brain className="h-3.5 w-3.5 mr-1" />Run</Button>
        </div>
      </CardContent>
    </Card>
  );
}

function WhatIfResults({ results, onClose }: { results: WhatIfResult; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <CardTitle>What-If Analysis Results</CardTitle>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div>
            <h4 className="font-medium mb-3">Comparison</h4>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Metric</TableHead>
                  <TableHead className="text-right">Base</TableHead>
                  <TableHead className="text-right">Scenario</TableHead>
                  <TableHead className="text-right">Absolute Δ</TableHead>
                  <TableHead className="text-right">Relative Δ</TableHead>
                  <TableHead className="text-right">95% CI</TableHead>
                  <TableHead>Significant</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {results.comparison.map((c, i) => (
                  <TableRow key={i} className={c.significant ? 'bg-emerald-50' : ''}>
                    <TableCell className="font-medium">{c.metric}</TableCell>
                    <TableCell className="text-right font-mono">{c.base_value.toFixed(4)}</TableCell>
                    <TableCell className="text-right font-mono">{c.scenario_value.toFixed(4)}</TableCell>
                    <TableCell className="text-right font-mono text-emerald-600">{c.absolute_change.toFixed(4)}</TableCell>
                    <TableCell className="text-right font-mono text-emerald-600">{(c.relative_change * 100).toFixed(1)}%</TableCell>
                    <TableCell className="text-right font-mono">[{c.confidence_interval[0].toFixed(4)}, {c.confidence_interval[1].toFixed(4)}]</TableCell>
                    <TableCell><Badge variant={c.significant ? 'default' : 'outline'}>{c.significant ? 'Yes' : 'No'}</Badge></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div>
            <h4 className="font-medium mb-3">Recommendations</h4>
            <ul className="space-y-2">
              {results.recommendations.map((r, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-slate-600">
                  <TrendingUp className="h-4 w-4 flex-shrink-0 mt-0.5 text-violet-600" />
                  {r}
                </li>
              ))}
            </ul>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function StressTestCard({ test, onView }: { test: StressTestResult; onView: () => void }) {
  return (
    <Card className={cn('h-full hover:shadow-md transition-shadow', test.passed ? 'border-emerald-200' : 'border-red-200')}>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-lg flex items-center gap-2"><AlertTriangle className="h-4 w-4" /> {test.stress_name}</CardTitle>
            <p className="text-sm text-slate-500">Resilience: {(test.resilience.overall_score * 100).toFixed(1)}%</p>
          </div>
          <Badge variant={test.passed ? 'default' : 'destructive'}>
            {test.passed ? 'PASSED' : 'FAILED'}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div><p className="text-slate-500">Degradation</p><p className="font-bold">{(test.resilience.performance_degradation * 100).toFixed(1)}%</p></div>
          <div><p className="text-slate-500">Robustness</p><p className="font-bold">{(test.resilience.robustness * 100).toFixed(1)}%</p></div>
          <div><p className="text-slate-500">Recovery</p><p className="font-bold">{test.recovery_analysis.recovery_time_estimate} days</p></div>
          <div><p className="text-slate-500">Trajectory</p><p className="font-bold">{test.recovery_analysis.recovery_trajectory}</p></div>
        </div>
        <div className="flex gap-2 pt-2">
          <Button variant="outline" size="sm" className="flex-1" onClick={onView}>View Details</Button>
        </div>
      </CardContent>
    </Card>
  );
}

function StressTestResults({ test, onClose }: { test: StressTestResult; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <div>
            <CardTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5" /> {test.stress_name}</CardTitle>
            <p className="text-sm text-slate-500">Resilience Score: {(test.resilience.overall_score * 100).toFixed(1)}%</p>
          </div>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div className="grid gap-4 md:grid-cols-4">
            <StatCard label="Overall Score" value={`${(test.resilience.overall_score * 100).toFixed(1)}%`} icon={<Target className="h-5 w-5" />} color={test.passed ? 'emerald' : 'red'} />
            <StatCard label="Degradation" value={`${(test.resilience.performance_degradation * 100).toFixed(1)}%`} icon={<TrendingDown className="h-5 w-5" />} color="amber" />
            <StatCard label="Robustness" value={`${(test.resilience.robustness * 100).toFixed(1)}%`} icon={<Shield className="h-5 w-5" />} color="blue" />
            <StatCard label="Recovery" value={`${test.recovery_analysis.recovery_time_estimate} days`} icon={<RotateCcw className="h-5 w-5" />} color="violet" />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="p-4 bg-emerald-50 rounded-lg text-center border border-emerald-200">
              <p className="text-sm text-emerald-600">PASSED</p>
              <p className="text-3xl font-bold text-emerald-600">{test.passed ? 'YES' : 'NO'}</p>
            </div>
            <div className="p-4 bg-blue-50 rounded-lg text-center border border-blue-200">
              <p className="text-sm text-blue-600">Recovery Trajectory</p>
              <p className="text-3xl font-bold text-blue-600">{test.recovery_analysis.recovery_trajectory}</p>
            </div>
          </div>

          <div>
            <h4 className="font-medium mb-3">Key Metric Impacts</h4>
            <Table className="text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead>Metric</TableHead>
                  <TableHead className="text-right">Impact</TableHead>
                  <TableHead>Direction</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {Object.entries(test.resilience.key_metric_impacts).map(([metric, impact], i) => (
                  <TableRow key={i}>
                    <TableCell className="font-medium">{metric}</TableCell>
                    <TableCell className="text-right font-mono text-emerald-600">{(impact * 100).toFixed(1)}%</TableCell>
                    <TableCell><Badge variant={impact > 0 ? 'destructive' : 'default'}>{impact > 0 ? 'Negative' : 'Positive'}</Badge></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div>
            <h4 className="font-medium mb-3">Recovery Analysis</h4>
            <div className="grid gap-4 md:grid-cols-3">
              <StatCard label="Recovery Time" value={`${test.recovery_analysis.recovery_time_estimate} days`} icon={<RotateCcw className="h-5 w-5" />} color="violet" />
              <StatCard label="Trajectory" value={test.recovery_analysis.recovery_trajectory} icon={<TrendingUp className="h-5 w-5" />} color="blue" />
              <StatCard label="Permanent Impact" value={`${(test.recovery_analysis.permanent_impact * 100).toFixed(1)}%`} icon={<AlertTriangle className="h-5 w-5" />} color="amber" />
            </div>
            <p className="text-sm text-slate-600 mt-2">Factors: {test.recovery_analysis.recovery_factors.join(', ')}</p>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ScenarioBuilder({ onRun }: { onRun: (request: any) => void }) {
  const [scenarios, setScenarios] = useState<ScenarioDraft[]>([
    { id: 's1', name: 'Optimistic', probability: 0.25, overrides: { demand_multiplier: 1.2 }, narrative: 'Strong economic growth' },
    { id: 's2', name: 'Base Case', probability: 0.5, overrides: { demand_multiplier: 1.0 }, narrative: 'Steady growth' },
    { id: 's3', name: 'Pessimistic', probability: 0.25, overrides: { demand_multiplier: 0.8 }, narrative: 'Economic downturn' },
  ]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Scenario Planning</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div>
          <h4 className="font-medium mb-3">Time Horizon</h4>
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className="block text-sm font-medium mb-1">Start Date</label>
              <Input type="date" defaultValue={format(new Date(), 'yyyy-MM-dd')} />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">End Date</label>
              <Input type="date" defaultValue={format(new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), 'yyyy-MM-dd')} />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Time Step</label>
              <Select>
                <SelectTrigger><SelectValue placeholder="Daily" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <div>
          <h4 className="font-medium mb-3">Base Assumptions</h4>
          <div className="space-y-2">
            <AssumptionRow name="demand_growth" value="0.05" category="demand" confidence={0.8} />
            <AssumptionRow name="supply_growth" value="0.03" category="supply" confidence={0.7} />
            <AssumptionRow name="cost_inflation" value="0.04" category="cost" confidence={0.75} />
            <AssumptionRow name="lead_time_improvement" value="0.02" category="supply" confidence={0.6} />
          </div>
        </div>

        <div>
          <h4 className="font-medium mb-3">Scenarios</h4>
          <div className="space-y-3">
            {scenarios.map((s, i) => (
              <ScenarioRow key={s.id} scenario={s} index={i} onChange={(updates) => {
                const newScenarios = [...scenarios];
                newScenarios[i] = { ...newScenarios[i], ...updates };
                setScenarios(newScenarios);
              }} onRemove={() => setScenarios(scenarios.filter((_, idx) => idx !== i))} />
            ))}
            <Button variant="outline" size="sm" onClick={() => setScenarios([...scenarios, { id: `s${scenarios.length + 1}`, name: `Scenario ${scenarios.length + 1}`, probability: 1 / (scenarios.length + 1), overrides: {}, narrative: '' }])}>
              <Plus className="h-4 w-4 mr-2" /> Add Scenario
            </Button>
          </div>
        </div>

        <div>
          <h4 className="font-medium mb-3">Evaluation Criteria</h4>
          <div className="space-y-2">
            <CriterionRow name="total_cost" weight={0.4} direction="minimize" />
            <CriterionRow name="service_level" weight={0.3} direction="maximize" />
            <CriterionRow name="inventory_turnover" weight={0.2} direction="maximize" />
            <CriterionRow name="carbon_footprint" weight={0.1} direction="minimize" />
          </div>
        </div>

        <Button onClick={() => onRun({ time_horizon: { start: new Date(), end: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000) }, base_assumptions: [], scenarios, evaluation_criteria: [] })}>
          <PlayIcon className="h-4 w-4 mr-2" /> Run Scenario Planning
        </Button>
      </CardContent>
    </Card>
  );
}

function AssumptionRow({ name, value, category, confidence }: { name: string; value: string; category: string; confidence: number }) {
  return (
    <div className="flex items-center gap-4 p-3 bg-slate-50 rounded-lg">
      <span className="font-medium w-40">{name}</span>
      <Input type="number" step="0.01" defaultValue={value} className="w-24" />
      <Select defaultValue={category}>
        <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="demand">Demand</SelectItem>
          <SelectItem value="supply">Supply</SelectItem>
          <SelectItem value="cost">Cost</SelectItem>
          <SelectItem value="policy">Policy</SelectItem>
          <SelectItem value="technology">Technology</SelectItem>
          <SelectItem value="market">Market</SelectItem>
          <SelectItem value="regulatory">Regulatory</SelectItem>
        </SelectContent>
      </Select>
      <Input type="number" step="0.1" min="0" max="1" defaultValue={confidence} className="w-20" placeholder="Confidence" />
      <span className="text-sm text-slate-500">({(confidence * 100).toFixed(0)}%)</span>
    </div>
  );
}

function ScenarioRow({ scenario, index, onChange, onRemove }: { scenario: any; index: number; onChange: (updates: any) => void; onRemove: () => void }) {
  return (
    <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-center gap-4">
      <Input placeholder="Name" defaultValue={scenario.name} className="w-40" onChange={e => onChange({ name: e.target.value })} />
      <Input type="number" step="0.01" min="0" max="1" defaultValue={scenario.probability} className="w-20" onChange={e => onChange({ probability: parseFloat(e.target.value) })} placeholder="Prob" />
      <Input placeholder="Overrides (JSON)" defaultValue={JSON.stringify(scenario.overrides)} className="flex-1 font-mono text-sm" onChange={e => { try { onChange({ overrides: JSON.parse(e.target.value) }); } catch {} }} />
      <Textarea placeholder="Narrative" defaultValue={scenario.narrative} rows={1} className="flex-1" onChange={e => onChange({ narrative: e.target.value })} />
      <Button variant="ghost" size="sm" onClick={onRemove}><X className="h-4 w-4 text-red-500" /></Button>
    </div>
  );
}

function CriterionRow({ name, weight, direction }: { name: string; weight: number; direction: 'maximize' | 'minimize' }) {
  return (
    <div className="flex items-center gap-4 p-3 bg-slate-50 rounded-lg">
      <span className="font-medium w-48">{name}</span>
      <Input type="number" step="0.05" min="0" max="1" defaultValue={weight} className="w-20" placeholder="Weight" />
      <Select defaultValue={direction}>
        <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="maximize">Maximize</SelectItem>
          <SelectItem value="minimize">Minimize</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

function ScenarioResults({ result, onClose }: { result: ScenarioPlanningResult; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
      <Card className="w-full max-w-5xl max-h-[90vh] overflow-y-auto">
        <CardHeader className="flex items-center justify-between border-b p-4 sticky top-0 bg-white z-10">
          <CardTitle>Scenario Planning Results</CardTitle>
          <button onClick={onClose} className="p-2 rounded hover:bg-slate-100"><ChevronDown className="h-5 w-5" /></button>
        </CardHeader>
        <CardContent className="space-y-6 p-4">
          <div className="grid gap-4 md:grid-cols-4">
            <StatCard label="Scenarios" value={result.scenario_results.length} icon={<GitCompare className="h-5 w-5" />} color="blue" />
            <StatCard label="Best Scenario" value={result.scenario_results[0]?.scenario_id || 'N/A'} icon={<Target className="h-5 w-5" />} color="emerald" />
            <StatCard label="Robust Decisions" value={result.robust_decisions.length} icon={<Shield className="h-5 w-5" />} color="violet" />
            <StatCard label="Recommendations" value={result.recommendations.length} icon={<Lightbulb className="h-5 w-5" />} color="amber" />
          </div>

          <div>
            <h4 className="font-medium mb-3">Scenario Rankings</h4>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Rank</TableHead>
                  <TableHead>Scenario</TableHead>
                  <TableHead className="text-right">Weighted Score</TableHead>
                  <TableHead>Top Outcomes</TableHead>
                  <TableHead>Risks</TableHead>
                  <TableHead>Opportunities</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.scenario_results.map((s, i) => (
                  <TableRow key={i} className={i === 0 ? 'bg-emerald-50' : ''}>
                    <TableCell className="font-bold">#{s.rank}</TableCell>
                    <TableCell className="font-medium">{s.scenario_id}</TableCell>
                    <TableCell className="text-right font-bold text-emerald-600">{s.weighted_score.toFixed(3)}</TableCell>
                    <TableCell className="text-sm max-w-xs truncate">{Object.entries(s.outcomes).slice(0, 2).map(([k, v]) => `${k}: ${v.toFixed(2)}`).join(', ')}</TableCell>
                    <TableCell>{s.risks.length}</TableCell>
                    <TableCell>{s.opportunities.length}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h4 className="font-medium mb-3">Robust Decisions</h4>
              <div className="space-y-2">
                {result.robust_decisions.map((d, i) => (
                  <div key={i} className="p-3 bg-emerald-50 rounded border border-emerald-200">
                    <p className="font-medium">{d.decision}</p>
                    <p className="text-sm text-emerald-700">Robustness: {(d.robustness_score * 100).toFixed(0)}%</p>
                    <p className="text-xs text-slate-500">Good in: {d.performs_well_in.join(', ')}</p>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h4 className="font-medium mb-3">Regret Analysis</h4>
              <Table className="text-sm">
                <TableHeader>
                  <TableRow>
                    <TableHead>Decision</TableHead>
                    <TableHead className="text-right">Minimax Regret</TableHead>
                    <TableHead className="text-right">Expected Regret</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.regret_analysis.min_max_regret.map((r, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-medium">{r.decision}</TableCell>
                      <TableCell className="text-right font-mono">{r.regret.toFixed(2)}</TableCell>
                      <TableCell className="text-right font-mono">{result.regret_analysis.expected_regret[i]?.regret.toFixed(2) || 'N/A'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          <div>
            <h4 className="font-medium mb-3">Strategic Recommendations</h4>
            <div className="space-y-2">
              {result.recommendations.map((r, i) => (
                <div key={i} className="p-3 bg-violet-50 rounded border border-violet-200 flex items-start gap-3">
                  <span className="flex-shrink-0 w-6 h-6 rounded-full bg-violet-100 text-violet-600 flex items-center justify-center text-sm font-bold">{r.priority}</span>
                  <div>
                    <p className="font-medium">{r.action}</p>
                    <p className="text-sm text-violet-700">{r.rationale}</p>
                    <p className="text-xs text-slate-500">{r.timeframe} • {r.implementation_complexity}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={onClose}>Close</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function DigitalTwinCard({ twin }: { twin: DigitalTwin }) {
  return (
    <Card className="h-full hover:shadow-md transition-shadow">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2"><Cpu className="h-4 w-4" /> {twin.name}</CardTitle>
        <p className="text-sm text-slate-500">{twin.physical_system?.type || 'Physical System'}</p>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-slate-600 line-clamp-2">{twin.description || 'No description'}</p>
        <div className="flex flex-wrap gap-1">
          <Badge variant="outline" className="text-xs">{twin.models?.length || 0} models</Badge>
          <Badge variant="outline" className="text-xs">{twin.alerts?.length || 0} alerts</Badge>
          <Badge variant="outline" className="text-xs">{twin.dashboards?.length || 0} dashboards</Badge>
        </div>
        <div className="flex gap-2 pt-2">
          <Button variant="outline" size="sm" className="flex-1"><Eye className="h-3.5 w-3.5 mr-1" />View</Button>
          <Button size="sm"><PlayIcon className="h-3.5 w-3.5 mr-1" />Sync</Button>
        </div>
      </CardContent>
    </Card>
  );
}

function StatCard({ label, value, icon, color }: { label: string; value: string | number; icon: React.ReactNode; color: string }) {
  const colors: Record<string, string> = {
    blue: 'bg-blue-100 text-blue-600',
    emerald: 'bg-emerald-100 text-emerald-600',
    amber: 'bg-amber-100 text-amber-600',
    violet: 'bg-violet-100 text-violet-600',
    red: 'bg-red-100 text-red-600',
    purple: 'bg-purple-100 text-purple-600',
  };

  return (
    <div className="p-4 bg-white rounded-lg border border-slate-200">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-500">{label}</p>
          <p className="text-2xl font-bold text-slate-900">{value}</p>
        </div>
        <div className={cn('p-2 rounded-full', colors[color] || 'bg-slate-100 text-slate-600')}>
          {icon}
        </div>
      </div>
    </div>
  );
}

function TrajectoryChart({ name, trajectories }: { name: string; trajectories: number[][] }) {
  const sample = trajectories.slice(0, 10);
  return (
    <div className="p-3 bg-slate-50 rounded border border-slate-200">
      <p className="font-medium text-sm mb-2">{name} ({trajectories.length} replications)</p>
      <div className="h-32 relative">
        <svg className="w-full h-full" viewBox="0 0 300 100" preserveAspectRatio="none">
          {sample.map((traj, i) => (
            <path key={i} d={traj.slice(0, 50).map((v, j) => `${j === 0 ? 'M' : 'L'} ${j * 6} ${50 - Math.min(Math.max(v * 10, 0), 50)}`).join(' ')} stroke={['#6366f1', '#ec4899', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#84cc16', '#f97316', '#ec4899'][i % 10]} strokeWidth="1.5" fill="none" opacity="0.7" />
          ))}
        </svg>
      </div>
    </div>
  );
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount || 0);
}

function getMockSimulations(): Simulation[] {
  return [
    {
      id: 'sim_1',
      name: 'Supply Chain Monte Carlo',
      description: 'Monte Carlo simulation of end-to-end supply chain with demand variability and lead time uncertainty',
      type: 'monte_carlo',
      status: 'completed',
      progress: 100,
      current_step: 'completed',
      replications_completed: 10000,
      replications_total: 10000,
      outputs: [
        { name: 'total_cost', type: 'scalar', values: [], aggregated: { mean: 12500000, median: 12400000, std: 850000, min: 10200000, max: 15800000, percentiles: { p5: 11200000, p25: 11800000, p50: 12400000, p75: 13100000, p95: 14200000 }, confidence_interval: [12350000, 12650000], standard_error: 8500, effective_sample_size: 10000 } },
        { name: 'service_level', type: 'scalar', values: [], aggregated: { mean: 0.92, median: 0.93, std: 0.05, min: 0.78, max: 0.99, percentiles: { p5: 0.83, p25: 0.89, p50: 0.93, p75: 0.96, p95: 0.98 }, confidence_interval: [0.918, 0.922], standard_error: 0.0005, effective_sample_size: 10000 } },
        { name: 'inventory_level', type: 'trajectory', values: [], aggregated: { mean: 45000, median: 44500, std: 12000, min: 15000, max: 85000, percentiles: { p5: 28000, p25: 35000, p50: 44500, p75: 54000, p95: 68000 }, confidence_interval: [44800, 45200], standard_error: 120, effective_sample_size: 10000 }, trajectories: Array(100).fill(0).map(() => Array(90).fill(0).map(() => Math.random() * 50000 + 20000)) },
      ],
      statistics: {
        total_events: 10000,
        avg_throughput: 1250,
        avg_wait_time: 2.3,
        avg_queue_length: 4.2,
        resource_utilization: { warehouse: 0.78, transport: 0.65, procurement: 0.55 },
        bottleneck_analysis: [
          { resource: 'procurement', utilization: 0.89, queue_length: 12.5, wait_time: 4.2, impact: 0.34 },
          { resource: 'warehouse', utilization: 0.78, queue_length: 5.2, wait_time: 1.8, impact: 0.21 },
        ],
        cost_analysis: [
          { category: 'holding', total: 4500000, breakdown: { safety_stock: 2800000, cycle_stock: 1700000 }, per_unit: 45 },
          { category: 'ordering', total: 1200000, breakdown: { admin: 800000, processing: 400000 }, per_unit: 12 },
        ],
        risk_metrics: { var_95: 2500000, var_99: 4200000, expected_shortfall: 5100000, probability_of_ruin: 0.002, max_drawdown: 0.15 },
      },
      convergence: { converged: true, gelman_rubin_rhat: 1.002, geweke_z: 0.15, effective_sample_size: 9850, autocorrelation: [0.12, 0.05, 0.02], trace_plots: [] },
      execution_time_seconds: 125,
      created_at: '2026-01-15T10:30:00Z',
      completed_at: '2026-01-15T10:32:05Z',
    },
    {
      id: 'sim_2',
      name: 'Inventory Optimization Stress Test',
      description: 'Stress testing inventory policies under demand shocks and supply disruptions',
      type: 'stress_test',
      status: 'completed',
      progress: 100,
      current_step: 'completed',
      replications_completed: 5000,
      replications_total: 5000,
      outputs: [
        { name: 'total_cost', type: 'scalar', values: [], aggregated: { mean: 18500000, median: 18200000, std: 3200000, min: 12000000, max: 28500000, percentiles: {}, confidence_interval: [18000000, 19000000], standard_error: 45000, effective_sample_size: 5000 } },
        { name: 'stockout_rate', type: 'scalar', values: [], aggregated: { mean: 0.18, median: 0.15, std: 0.12, min: 0.02, max: 0.65, percentiles: {}, confidence_interval: [0.17, 0.19], standard_error: 0.002, effective_sample_size: 5000 } },
      ],
      statistics: { total_events: 5000, avg_throughput: 890, avg_wait_time: 5.1, avg_queue_length: 8.7, resource_utilization: {}, bottleneck_analysis: [], cost_analysis: [], risk_metrics: { var_95: 8500000, var_99: 12000000, expected_shortfall: 15000000, probability_of_ruin: 0.05, max_drawdown: 0.35 } },
      convergence: { converged: true, gelman_rubin_rhat: 1.005, geweke_z: 0.28, effective_sample_size: 4800, autocorrelation: [0.18, 0.08, 0.03], trace_plots: [] },
      execution_time_seconds: 87,
      created_at: '2026-01-18T14:20:00Z',
      completed_at: '2026-01-18T14:21:27Z',
    },
  ];
}

function getMockWhatIf(): WhatIfScenario[] {
  return [
    {
      id: 'wi_1',
      name: 'Demand Increase 20%',
      description: 'What if demand increases by 20% across all products?',
      base_simulation_id: 'sim_1',
      parameter_changes: [
        { parameter: 'parameters.global.demand_multiplier', old_value: 1.0, new_value: 1.2, change_type: 'relative' },
      ],
      results: {
        comparison: [
          { metric: 'total_cost', base_value: 12500000, scenario_value: 14800000, absolute_change: 2300000, relative_change: 0.184, confidence_interval: [2100000, 2500000], significant: true },
          { metric: 'service_level', base_value: 0.92, scenario_value: 0.87, absolute_change: -0.05, relative_change: -0.054, confidence_interval: [-0.058, -0.046], significant: true },
          { metric: 'inventory_level', base_value: 45000, scenario_value: 52000, absolute_change: 7000, relative_change: 0.156, confidence_interval: [6500, 7500], significant: true },
        ],
        sensitivity: [{ parameter: 'demand_multiplier', sensitivity_index: 0.85, partial_rank: 1, total_rank: 1 }],
        recommendations: ['Increase safety stock by 15-20%', 'Expedite orders from key suppliers', 'Consider temporary warehouse expansion'],
      },
      created_at: '2026-01-16T10:00:00Z',
    },
    {
      id: 'wi_2',
      name: 'Lead Time Reduction',
      description: 'What if we reduce lead times by 30% through better logistics?',
      base_simulation_id: 'sim_1',
      parameter_changes: [
        { parameter: 'parameters.global.lead_time_multiplier', old_value: 1.0, new_value: 0.7, change_type: 'relative' },
      ],
      results: {
        comparison: [
          { metric: 'total_cost', base_value: 12500000, scenario_value: 11200000, absolute_change: -1300000, relative_change: -0.104, confidence_interval: [-1450000, -1150000], significant: true },
          { metric: 'service_level', base_value: 0.92, scenario_value: 0.95, absolute_change: 0.03, relative_change: 0.033, confidence_interval: [0.025, 0.035], significant: true },
          { metric: 'inventory_level', base_value: 45000, scenario_value: 38000, absolute_change: -7000, relative_change: -0.156, confidence_interval: [-7800, -6200], significant: true },
        ],
        sensitivity: [{ parameter: 'lead_time_multiplier', sensitivity_index: 0.72, partial_rank: 1, total_rank: 1 }],
        recommendations: ['Invest in logistics optimization', 'Negotiate faster shipping with carriers', 'Implement vendor-managed inventory'],
      },
      created_at: '2026-01-17T14:00:00Z',
    },
  ];
}

function getMockStressTests(): StressTestResult[] {
  return [
    {
      stress_test_id: 'st_1',
      stress_name: 'Demand Shock - 50% Drop',
      base_results: [],
      stressed_results: [],
      resilience: {
        overall_score: 0.72,
        performance_degradation: 0.35,
        recovery_time: 45,
        robustness: 0.65,
        adaptability: 0.78,
        key_metric_impacts: { total_cost: 0.42, service_level: -0.28, inventory_level: 0.65 },
      },
      recovery_analysis: { recovery_time_estimate: 45, recovery_trajectory: 'U-shaped', permanent_impact: 0.12, recovery_factors: ['safety_stock', 'alternative_suppliers', 'demand_recovery'] },
      passed: true,
    },
    {
      stress_test_id: 'st_2',
      stress_name: 'Supply Disruption - 80% Capacity Loss',
      base_results: [],
      stressed_results: [],
      resilience: {
        overall_score: 0.45,
        performance_degradation: 0.68,
        recovery_time: 90,
        robustness: 0.32,
        adaptability: 0.55,
        key_metric_impacts: { total_cost: 0.85, service_level: -0.55, inventory_level: 1.2 },
      },
      recovery_analysis: { recovery_time_estimate: 90, recovery_trajectory: 'L-shaped', permanent_impact: 0.25, recovery_factors: ['alternative_sourcing', 'strategic_reserves', 'demand_management'] },
      passed: false,
    },
  ];
}

function getMockDigitalTwins(): DigitalTwin[] {
  return [
    {
      id: 'dt_1',
      name: 'Mumbai Warehouse Twin',
      description: 'Real-time digital twin of Mumbai central warehouse with IoT sensor integration',
      physical_system: { type: 'warehouse', components: [], sensors: [], actuators: [] },
      synchronization: { mode: 'real_time', interval_seconds: 30 },
      models: [],
      alerts: [],
      dashboards: [],
    },
    {
      id: 'dt_2',
      name: 'Supply Chain Network Twin',
      description: 'End-to-end supply chain digital twin with supplier, logistics, and inventory visibility',
      physical_system: { type: 'supply_chain', components: [], sensors: [], actuators: [] },
      synchronization: { mode: 'near_real_time', interval_seconds: 300 },
      models: [],
      alerts: [],
      dashboards: [],
    },
  ];
}
