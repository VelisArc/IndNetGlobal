'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress-bar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/data-table';
import {
  Network,
  Zap,
  AlertTriangle,
  MapPin,
  Truck,
  Warehouse,
  Factory,
  Ship,
  Plane,
  Train,
  BarChart3,
  LineChart,
  PieChart,
  Activity,
  Settings,
  RefreshCw,
  ChevronRight,
  Eye,
  Play,
  Pause,
  Square as Stop,
  RotateCcw,
  Download,
  Filter,
  Plus,
  Search,
  Calculator,
  Sparkles,
  TrendingUp,
  TrendingDown,
  Target,
  Shield,
  Bell,
  Layers,
  Globe,
  Check,
  Leaf,
} from '@/components/icons/lucide-fallback';

interface NetworkAnalytics {
  topology: any;
  cost: any;
  sustainability: any;
  risk: any;
  flows: any;
}

interface Node {
  id: string;
  node_type: string;
  external_id: string;
  name: string;
  location: any;
  capacity: any;
  performance_profile: any;
  risk_factors: any;
  status: string;
  created_at: string;
}

interface Edge {
  id: string;
  edge_type: string;
  source: Node;
  target: Node;
  transport_mode: any;
  distance: any;
  cost: any;
  capacity: any;
  service_level: any;
  status: string;
  created_at: string;
}

interface Flow {
  id: string;
  product_id: string;
  product_name: string;
  category: string;
  status: string;
  simulation_results: any;
  created_at: string;
}

interface Scenario {
  id: string;
  name: string;
  scenario_type: string;
  parameters: any;
  status: string;
  results: any;
  execution_log: any;
  created_at: string;
}

interface OptimizationRun {
  id: string;
  name: string;
  optimization_type: string;
  problem_definition: any;
  solution: any;
  status: string;
  business_interpretation: any;
  created_at: string;
}

interface Alert {
  id: string;
  alert_type: string;
  severity: string;
  title: string;
  description: string;
  node?: { name: string };
  edge?: { id: string };
  product_id: string;
  status: string;
  trigger_data: any;
  recommended_actions: any[];
  created_at: string;
}

interface Dashboard {
  id: string;
  name: string;
  dashboard_type: string;
  layout: any[];
  is_default: boolean;
}

const nodeTypeIcons: Record<string, any> = {
  supplier: Factory,
  manufacturing: Factory,
  warehouse: Warehouse,
  distribution_center: Warehouse,
  cross_dock: Truck,
  retail: MapPin,
  customer: MapPin,
  port: Ship,
  transport_hub: Train,
  virtual: Globe,
};

const nodeTypeColors: Record<string, string> = {
  supplier: 'bg-blue-100 text-blue-800',
  manufacturing: 'bg-purple-100 text-purple-800',
  warehouse: 'bg-green-100 text-green-800',
  distribution_center: 'bg-emerald-100 text-emerald-800',
  cross_dock: 'bg-orange-100 text-orange-800',
  retail: 'bg-pink-100 text-pink-800',
  customer: 'bg-indigo-100 text-indigo-800',
  port: 'bg-cyan-100 text-cyan-800',
  transport_hub: 'bg-yellow-100 text-yellow-800',
  virtual: 'bg-gray-100 text-gray-800',
};

const severityColors: Record<string, string> = {
  emergency: 'bg-red-100 text-red-800 border-red-200',
  critical: 'bg-red-100 text-red-800 border-red-200',
  high: 'bg-orange-100 text-orange-800 border-orange-200',
  warning: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  medium: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  low: 'bg-blue-100 text-blue-800 border-blue-200',
  info: 'bg-gray-100 text-gray-800 border-gray-200',
};

const statusColors: Record<string, string> = {
  active: 'bg-green-100 text-green-800',
  inactive: 'bg-gray-100 text-gray-800',
  maintenance: 'bg-yellow-100 text-yellow-800',
  decommissioned: 'bg-red-100 text-red-800',
  planned: 'bg-blue-100 text-blue-800',
  configured: 'bg-gray-100 text-gray-800',
  queued: 'bg-blue-100 text-blue-800',
  running: 'bg-yellow-100 text-yellow-800',
  completed: 'bg-green-100 text-green-800',
  failed: 'bg-red-100 text-red-800',
  cancelled: 'bg-gray-100 text-gray-800',
  open: 'bg-red-100 text-red-800',
  acknowledged: 'bg-yellow-100 text-yellow-800',
  investigating: 'bg-blue-100 text-blue-800',
  resolving: 'bg-orange-100 text-orange-800',
  resolved: 'bg-green-100 text-green-800',
  false_alarm: 'bg-gray-100 text-gray-800',
  suppressed: 'bg-gray-100 text-gray-800',
  formulated: 'bg-gray-100 text-gray-800',
  solving: 'bg-yellow-100 text-yellow-800',
  optimal: 'bg-green-100 text-green-800',
  feasible: 'bg-blue-100 text-blue-800',
  infeasible: 'bg-red-100 text-red-800',
  unbounded: 'bg-red-100 text-red-800',
  time_limit: 'bg-yellow-100 text-yellow-800',
  draft: 'bg-gray-100 text-gray-800',
  simulating: 'bg-yellow-100 text-yellow-800',
  optimized: 'bg-green-100 text-green-800',
  archived: 'bg-gray-100 text-gray-800',
};

const formatCurrency = (value: number) => {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
};

const formatNumber = (value: number) => {
  return new Intl.NumberFormat('en-IN').format(value);
};

export default function SupplyChainDigitalTwinPage() {
  const router = useRouter();
  const [analytics, setAnalytics] = useState<NetworkAnalytics | null>(null);
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [flows, setFlows] = useState<Flow[]>([]);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [optimizations, setOptimizations] = useState<OptimizationRun[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [dashboards, setDashboards] = useState<Dashboard[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const [analyticsRes, nodesRes, edgesRes, flowsRes, scenariosRes, optRes, alertsRes, dashboardsRes] = await Promise.all([
        api.get('/private/supply-chain-digital-twin/analytics/network'),
        api.get('/private/supply-chain-digital-twin/nodes?limit=50'),
        api.get('/private/supply-chain-digital-twin/edges?limit=50'),
        api.get('/private/supply-chain-digital-twin/flows?limit=20'),
        api.get('/private/supply-chain-digital-twin/scenarios?limit=20'),
        api.get('/private/supply-chain-digital-twin/optimization?limit=20'),
        api.get('/private/supply-chain-digital-twin/alerts?limit=20'),
        api.get('/private/supply-chain-digital-twin/dashboards'),
      ]);

      setAnalytics(analyticsRes.data);
      setNodes(nodesRes.data.items || []);
      setEdges(edgesRes.data.items || []);
      setFlows(flowsRes.data.items || []);
      setScenarios(scenariosRes.data.items || []);
      setOptimizations(optRes.data.items || []);
      setAlerts(alertsRes.data.items || []);
      setDashboards(dashboardsRes.data || []);
    } catch (error) {
      console.error('Failed to load data:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary border-t-transparent"></div>
      </div>
    );
  }

  const NodeTypeIcon = (type: string) => {
    const Icon = nodeTypeIcons[type] || Globe;
    return <Icon className="w-4 h-4" />;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Supply Chain Digital Twin</h1>
          <p className="text-gray-600 mt-1">Real-time network modeling, simulation, optimization & anomaly detection</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={loadData} disabled={loading}>
            <RefreshCw className="w-4 h-4 mr-2" /> Refresh
          </Button>
          <Button onClick={() => router.push('/workspace/supply-chain-digital-twin/nodes')}>
            <Plus className="w-4 h-4 mr-2" /> Add Node
          </Button>
          <Button onClick={() => router.push('/workspace/supply-chain-digital-twin/scenarios')}>
            <Zap className="w-4 h-4 mr-2" /> New Simulation
          </Button>
          <Button onClick={() => router.push('/workspace/supply-chain-digital-twin/optimization')}>
            <Calculator className="w-4 h-4 mr-2" /> Run Optimization
          </Button>
        </div>
      </div>

      {/* Executive KPIs */}
      {analytics && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Network Nodes</CardTitle>
              <Network className="w-4 h-4 text-gray-400" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-gray-900">{analytics.topology.total_nodes}</div>
              <div className="flex gap-1 mt-1 text-xs">
                {Object.entries(analytics.topology.nodes_by_type).map(([type, count]) => (
                  <Badge key={type} variant="outline" className={nodeTypeColors[type] || ''}>
                    {type}: {String(count)}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Transport Lanes</CardTitle>
              <Truck className="w-4 h-4 text-gray-400" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-gray-900">{analytics.topology.total_edges}</div>
              <p className="text-xs text-gray-500 mt-1">Density: {analytics.topology.network_density}% • Avg Degree: {analytics.topology.avg_degree}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Total Cost (Monthly)</CardTitle>
              <TrendingUp className="w-4 h-4 text-gray-400" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-gray-900">{formatCurrency(analytics.cost.total_transport_cost)}</div>
              <div className="flex gap-1 mt-1 text-xs">
                {Object.entries(analytics.cost.cost_by_mode).map(([mode, cost]) => (
                  <Badge key={mode} variant="outline">{mode}: {formatCurrency(cost as number)}</Badge>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Carbon Footprint</CardTitle>
              <Leaf className="w-4 h-4 text-gray-400" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-gray-900">{formatNumber(analytics.sustainability.total_carbon_footprint)} kg CO₂e</div>
              <p className="text-xs text-gray-500 mt-1">By mode: {Object.entries(analytics.sustainability.carbon_by_mode).map(([m, v]) => `${m}: ${formatNumber(v as number)}`).join(', ')}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-gray-600">Active Alerts</CardTitle>
              <Bell className="w-4 h-4 text-gray-400" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-gray-900">{alerts.filter(a => a.status === 'open').length}</div>
              <div className="flex gap-1 mt-1 text-xs">
                <Badge variant="destructive">{alerts.filter(a => a.severity === 'critical' || a.severity === 'emergency').length} Critical</Badge>
                <Badge variant="default">{alerts.filter(a => a.severity === 'warning' || a.severity === 'high').length} Warning</Badge>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-7">
          <TabsTrigger value="overview"><Network className="w-4 h-4 mr-2" /> Overview</TabsTrigger>
          <TabsTrigger value="nodes"><Layers className="w-4 h-4 mr-2" /> Nodes</TabsTrigger>
          <TabsTrigger value="edges"><Globe className="w-4 h-4 mr-2" /> Edges</TabsTrigger>
          <TabsTrigger value="flows"><Activity className="w-4 h-4 mr-2" /> Flows</TabsTrigger>
          <TabsTrigger value="scenarios"><Zap className="w-4 h-4 mr-2" /> Scenarios</TabsTrigger>
          <TabsTrigger value="optimization"><Calculator className="w-4 h-4 mr-2" /> Optimization</TabsTrigger>
          <TabsTrigger value="alerts"><Bell className="w-4 h-4 mr-2" /> Alerts</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Network Health */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Network className="w-4 h-4" /> Network Health</CardTitle>
              </CardHeader>
              <CardContent>
                {analytics && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-xs text-gray-500">Avg Service Level</p>
                        <p className="text-2xl font-bold">{analytics.flows.avg_service_level}%</p>
                        <Progress value={analytics.flows.avg_service_level} className="h-2 mt-1" />
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Avg Lead Time</p>
                        <p className="text-2xl font-bold">{analytics.flows.avg_lead_time} days</p>
                        <Progress value={Math.max(0, 100 - analytics.flows.avg_lead_time * 2)} className="h-2 mt-1" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-xs text-gray-500">Network Utilization</p>
                        <p className="text-2xl font-bold">{analytics.topology.network_density}%</p>
                        <Progress value={analytics.topology.network_density} className="h-2 mt-1" />
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Avg Node Risk</p>
                        <p className="text-2xl font-bold">{analytics.risk.avg_node_risk}%</p>
                        <Progress value={analytics.risk.avg_node_risk} className="h-2 mt-1" />
                      </div>
                    </div>
                    <div className="pt-2 border-t">
                      <p className="text-xs text-gray-500">High Risk Nodes: {analytics.risk.high_risk_nodes} • Single Points of Failure: {analytics.risk.single_points_of_failure}</p>
                    </div>
                  </div>
                )}
              </CardContent></Card>

            {/* Cost & Sustainability */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><TrendingUp className="w-4 h-4" /> Cost & Sustainability</CardTitle>
              </CardHeader>
              <CardContent>
                {analytics && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-xs text-gray-500">Transport Cost</p>
                        <p className="text-xl font-bold">{formatCurrency(analytics.cost.total_transport_cost)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Carbon Footprint</p>
                        <p className="text-xl font-bold">{formatNumber(analytics.sustainability.total_carbon_footprint)} kg CO₂e</p>
                      </div>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-2">Cost by Mode</p>
                      <div className="space-y-1">
                        {Object.entries(analytics.cost.cost_by_mode).map(([mode, cost]) => (
                          <div key={mode} className="flex justify-between text-sm">
                            <span className="capitalize">{mode.replace('_', ' ')}</span>
                            <span className="font-medium">{formatCurrency(cost as number)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-2">Carbon by Mode</p>
                      <div className="space-y-1">
                        {Object.entries(analytics.sustainability.carbon_by_mode).map(([mode, carbon]) => (
                          <div key={mode} className="flex justify-between text-sm">
                            <span className="capitalize">{mode.replace('_', ' ')}</span>
                            <span className="font-medium">{formatNumber(carbon as number)} kg</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </CardContent></Card>

            {/* Active Flows */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Activity className="w-4 h-4" /> Active Product Flows</CardTitle>
              </CardHeader>
              <CardContent>
                {flows.length > 0 ? (
                  <div className="space-y-2">
                    {flows.slice(0, 5).map((flow) => (
                      <div key={flow.id} className="p-3 bg-gray-50 rounded-lg">
                        <div className="flex justify-between items-start">
                          <div>
                            <p className="font-medium text-sm">{flow.product_name}</p>
                            <p className="text-xs text-gray-500">{flow.category} • {flow.product_id}</p>
                          </div>
                          <div className="text-right">
                            <Badge variant="outline" className={statusColors[flow.status] || ''}>{flow.status}</Badge>
                            {flow.simulation_results && (
                              <div className="text-xs text-gray-500 mt-1">
                                Lead: {flow.simulation_results.total_lead_time_days}d • SL: {flow.simulation_results.service_level_achieved}%
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500 text-sm">No active product flows. Run auto-generation to create flows from operational data.</p>
                )}
              </CardContent></Card>

            {/* Recent Scenarios */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Zap className="w-4 h-4" /> Recent Simulations</CardTitle>
              </CardHeader>
              <CardContent>
                {scenarios.length > 0 ? (
                  <div className="space-y-2">
                    {scenarios.slice(0, 5).map((s) => (
                      <div key={s.id} className="p-3 bg-gray-50 rounded-lg">
                        <div className="flex justify-between items-start">
                          <div>
                            <p className="font-medium text-sm">{s.name}</p>
                            <p className="text-xs text-gray-500">{s.scenario_type.replace('_', ' ')}</p>
                          </div>
                          <div className="text-right">
                            <Badge variant="outline" className={statusColors[s.status] || ''}>{s.status}</Badge>
                            {s.results?.kpis && (
                              <div className="text-xs text-gray-500 mt-1">
                                Cost Δ: {s.results.kpis.total_cost?.change_pct || 0}% • SL Δ: {s.results.kpis.avg_service_level?.change_pct || 0}%
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-500 text-sm">No simulations run yet</p>
                )}
              </CardContent></Card>
          </div>

          {/* Quick Actions */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Sparkles className="w-4 h-4" /> Quick Actions</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Button variant="outline" className="h-24 flex-col gap-2 text-left" onClick={() => router.push('/workspace/supply-chain-digital-twin/nodes')}>
                  <Plus className="w-8 h-8 text-primary" />
                  <span className="font-medium">Add Facility</span>
                  <span className="text-xs text-gray-500">Supplier, warehouse, plant</span>
                </Button>
                <Button variant="outline" className="h-24 flex-col gap-2 text-left" onClick={() => router.push('/workspace/supply-chain-digital-twin/scenarios')}>
                  <Zap className="w-8 h-8 text-primary" />
                  <span className="font-medium">Run Simulation</span>
                  <span className="text-xs text-gray-500">What-if analysis</span>
                </Button>
                <Button variant="outline" className="h-24 flex-col gap-2 text-left" onClick={() => router.push('/workspace/supply-chain-digital-twin/optimization')}>
                  <Calculator className="w-8 h-8 text-primary" />
                  <span className="font-medium">Optimize Network</span>
                  <span className="text-xs text-gray-500">Mathematical optimization</span>
                </Button>
                <Button variant="outline" className="h-24 flex-col gap-2 text-left" onClick={() => router.push('/workspace/supply-chain-digital-twin/alerts')}>
                  <Bell className="w-8 h-8 text-primary" />
                  <span className="font-medium">View Alerts</span>
                  <span className="text-xs text-gray-500">Real-time anomalies</span>
                </Button>
              </div>
            </CardContent></Card>
        </TabsContent>

        {/* Nodes Tab */}
        <TabsContent value="nodes" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4 mb-4">
            <Button onClick={() => router.push('/workspace/supply-chain-digital-twin/nodes/new')}>
              <Plus className="w-4 h-4 mr-2" /> Add Node
            </Button>
            <Button variant="outline" onClick={() => loadData()}>
              <RefreshCw className="w-4 h-4 mr-2" /> Sync from Operations
            </Button>
          </div>

          <Card>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>External ID</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Capacity</TableHead>
                    <TableHead>Performance</TableHead>
                    <TableHead>Risk</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {nodes.map((n) => {
                    const Icon = nodeTypeIcons[n.node_type] || Globe;
                    return (
                      <TableRow key={n.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Icon className="w-4 h-4" style={{ color: nodeTypeColors[n.node_type]?.replace('bg-', '').replace('-100', '-600').replace('text-', '') }} />
                            <span className="font-medium">{n.name}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={nodeTypeColors[n.node_type] || ''}>
                            <Icon className="w-3 h-3 mr-1" />
                            {n.node_type.replace('_', ' ')}
                          </Badge>
                        </TableCell>
                        <TableCell>{n.external_id}</TableCell>
                        <TableCell>
                          {n.location?.city}, {n.location?.state}, {n.location?.country}
                        </TableCell>
                        <TableCell>
                          {n.capacity?.storage_capacity ? `${formatNumber(n.capacity.storage_capacity)} m³` : '-'}
                          {n.capacity?.throughput_capacity && <span className="text-xs text-gray-500 ml-1">/{formatNumber(n.capacity.throughput_capacity)}/day</span>}
                        </TableCell>
                        <TableCell>
                          Reliability: {(n.performance_profile?.reliability * 100 || 0).toFixed(0)}%<br />
                          Quality: {n.performance_profile?.quality_rating || 0}/5
                        </TableCell>
                        <TableCell>
                          <Progress value={n.risk_factors ? ((n.risk_factors.natural_disaster_risk + n.risk_factors.geopolitical_risk + n.risk_factors.cyber_risk) / 3) * 100 : 0} className="h-2 w-24" />
                          <span className="text-xs ml-1">{(n.risk_factors ? ((n.risk_factors.natural_disaster_risk + n.risk_factors.geopolitical_risk + n.risk_factors.cyber_risk) / 3) * 100 : 0).toFixed(0)}%</span>
                        </TableCell>
                        <TableCell><Badge variant="outline" className={statusColors[n.status] || ''}>{n.status}</Badge></TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={() => router.push(`/workspace/supply-chain-digital-twin/nodes/${n.id}`)}>
                            <Eye className="w-4 h-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Edges Tab */}
        <TabsContent value="edges" className="space-y-4">
          <Card>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Source → Target</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Mode</TableHead>
                    <TableHead>Distance</TableHead>
                    <TableHead>Transit Time</TableHead>
                    <TableHead>Cost/km</TableHead>
                    <TableHead>Capacity</TableHead>
                    <TableHead>Service Level</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {edges.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          <span className="font-medium">{e.source?.name || 'Unknown'}</span>
                          <span className="text-xs text-gray-500">→ {e.target?.name || 'Unknown'}</span>
                        </div>
                      </TableCell>
                      <TableCell><Badge variant="outline">{e.edge_type}</Badge></TableCell>
                      <TableCell>{e.transport_mode?.primary || '-'}</TableCell>
                      <TableCell>{e.distance?.km} km</TableCell>
                      <TableCell>{e.distance?.transit_time_hours}h ± {e.distance?.transit_time_variability_hours}h</TableCell>
                      <TableCell>{formatCurrency(e.cost?.variable_cost_per_km || 0)}/km</TableCell>
                      <TableCell>{e.capacity?.max_weight_kg} kg / {e.capacity?.frequency_per_week}/wk</TableCell>
                      <TableCell>
                        <Progress value={(e.service_level?.on_time_reliability || 0) * 100} className="h-2 w-24" />
                        <span className="text-xs ml-1">{(e.service_level?.on_time_reliability * 100 || 0).toFixed(0)}%</span>
                      </TableCell>
                      <TableCell><Badge variant="outline" className={statusColors[e.status] || ''}>{e.status}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Flows Tab */}
        <TabsContent value="flows" className="space-y-4">
          <div className="flex gap-2 mb-4">
            <Button onClick={() => router.push('/workspace/supply-chain-digital-twin/flows/new')}>
              <Plus className="w-4 h-4 mr-2" /> Define Flow
            </Button>
            <Button variant="outline" onClick={() => autoGenerateFlows()}>
              <RotateCcw className="w-4 h-4 mr-2" /> Auto-Generate from Ops
            </Button>
          </div>

          <Card>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>BOM Items</TableHead>
                    <TableHead>Mfg Steps</TableHead>
                    <TableHead>Dist Steps</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Simulation Results</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {flows.map((f) => (
                    <TableRow key={f.id}>
                      <TableCell className="font-medium">{f.product_name}</TableCell>
                      <TableCell>{f.category || '-'}</TableCell>
                      <TableCell>{Array.isArray((f as any).bill_of_materials) ? (f as any).bill_of_materials.length : 0}</TableCell>
                      <TableCell>{Array.isArray((f as any).manufacturing_flow) ? (f as any).manufacturing_flow.length : 0}</TableCell>
                      <TableCell>{Array.isArray((f as any).distribution_flow) ? (f as any).distribution_flow.length : 0}</TableCell>
                      <TableCell><Badge variant="outline" className={statusColors[f.status] || ''}>{f.status}</Badge></TableCell>
                      <TableCell>
                        {f.simulation_results && (
                          <div className="text-xs space-y-1">
                            <div>Lead Time: {f.simulation_results.total_lead_time_days}d</div>
                            <div>Cost/Unit: {formatCurrency(f.simulation_results.total_cost_per_unit)}</div>
                            <div>Service Level: {f.simulation_results.service_level_achieved}%</div>
                            <div>Carbon: {formatNumber(f.simulation_results.carbon_footprint_per_unit)} kg</div>
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" onClick={() => router.push(`/workspace/supply-chain-digital-twin/flows/${f.id}`)}>
                            <Eye className="w-4 h-4" />
                          </Button>
                          {f.status === 'draft' && (
                            <Button variant="ghost" size="icon" onClick={() => runFlowSimulation(f.id)}>
                              <Play className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Scenarios Tab */}
        <TabsContent value="scenarios" className="space-y-4">
          <div className="flex gap-2 mb-4">
            <Button onClick={() => router.push('/workspace/supply-chain-digital-twin/scenarios/new')}>
              <Plus className="w-4 h-4 mr-2" /> New Scenario
            </Button>
          </div>

          <Card>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Parameters</TableHead>
                    <TableHead>Results</TableHead>
                    <TableHead>Duration</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {scenarios.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">{s.name}</TableCell>
                      <TableCell><Badge variant="outline">{s.scenario_type.replace('_', ' ')}</Badge></TableCell>
                      <TableCell>
                        <Badge variant="outline" className={statusColors[s.status] || ''}>{s.status}</Badge>
                        {s.status === 'running' && <span className="animate-pulse ml-1">●</span>}
                      </TableCell>
                      <TableCell className="text-xs">
                        {Object.entries(s.parameters || {}).map(([k, v]) => (
                          <div key={k}>{k}: {Array.isArray(v) ? v.length : 'object'}</div>
                        ))}
                      </TableCell>
                      <TableCell>
                        {s.results?.kpis && (
                          <div className="text-xs">
                            Cost: {s.results.kpis.total_cost?.change_pct || 0}%<br />
                            SL: {s.results.kpis.avg_service_level?.change_pct || 0}%<br />
                            Lead: {s.results.kpis.avg_lead_time?.change_pct || 0}%
                          </div>
                        )}
                      </TableCell>
                      <TableCell>{s.execution_log?.duration_seconds ? `${s.execution_log.duration_seconds}s` : '-'}</TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" onClick={() => router.push(`/workspace/supply-chain-digital-twin/scenarios/${s.id}`)}>
                            <Eye className="w-4 h-4" />
                          </Button>
                          {['configured', 'failed', 'cancelled'].includes(s.status) && (
                            <Button variant="ghost" size="icon" onClick={() => runScenario(s.id)}>
                              <Play className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Optimization Tab */}
        <TabsContent value="optimization" className="space-y-4">
          <div className="flex gap-2 mb-4">
            <Button onClick={() => router.push('/workspace/supply-chain-digital-twin/optimization/new')}>
              <Plus className="w-4 h-4 mr-2" /> New Optimization
            </Button>
          </div>

          <Card>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Objective</TableHead>
                    <TableHead>Solution</TableHead>
                    <TableHead>Business Impact</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {optimizations.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="font-medium">{o.name}</TableCell>
                      <TableCell><Badge variant="outline">{o.optimization_type.replace('_', ' ')}</Badge></TableCell>
                      <TableCell><Badge variant="outline" className={statusColors[o.status] || ''}>{o.status}</Badge></TableCell>
                      <TableCell className="text-xs">
                        {o.problem_definition?.objective_function || 'Minimize cost'}
                      </TableCell>
                      <TableCell>
                        {o.solution?.objective_value && (
                          <div className="text-xs">
                            Value: {formatNumber(o.solution.objective_value)}<br />
                            Gap: {(o.solution.gap * 100).toFixed(2)}%<br />
                            Time: {o.solution.solve_time_seconds}s
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        {o.business_interpretation && (
                          <div className="text-xs">
                            Savings: {formatCurrency(o.business_interpretation.cost_savings)}<br />
                            SL: +{o.business_interpretation.service_improvement}%<br />
                            Risk: -{o.business_interpretation.risk_reduction}%<br />
                            Carbon: -{o.business_interpretation.carbon_reduction}%
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" onClick={() => router.push(`/workspace/supply-chain-digital-twin/optimization/${o.id}`)}>
                          <Eye className="w-4 h-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Alerts Tab */}
        <TabsContent value="alerts" className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-4 mb-4">
            <Select value={''} onValueChange={() => {}} placeholder="Filter by severity">
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="">All Severity</SelectItem>
                <SelectItem value="emergency">Emergency</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
                <SelectItem value="warning">Warning</SelectItem>
                <SelectItem value="info">Info</SelectItem>
              </SelectContent>
            </Select>
            <Select value={''} onValueChange={() => {}} placeholder="Filter by type">
              <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="">All Types</SelectItem>
                <SelectItem value="inventory_stockout">Stockout</SelectItem>
                <SelectItem value="inventory_excess">Below Reorder</SelectItem>
                <SelectItem value="transport_delay">Transport Delay</SelectItem>
                <SelectItem value="capacity_exceeded">Capacity Exceeded</SelectItem>
                <SelectItem value="service_level_breach">SL Breach</SelectItem>
                <SelectItem value="disruption">Disruption</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Card>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Severity</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Title</TableHead>
                    <TableHead>Node/Edge</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Trigger</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {alerts.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>
                        <Badge variant="outline" className={severityColors[a.severity] || ''}>{a.severity}</Badge>
                      </TableCell>
                      <TableCell><Badge variant="outline">{a.alert_type.replace('_', ' ')}</Badge></TableCell>
                      <TableCell className="max-w-xs truncate">{a.title}</TableCell>
                      <TableCell>
                        {a.node ? (
                          <div className="flex items-center gap-1">
                            <Factory className="w-3 h-3" />
                            <span>{a.node.name}</span>
                          </div>
                        ) : a.edge ? (
                          <div className="flex items-center gap-1">
                            <Truck className="w-3 h-3" />
                            <span>Lane {a.edge.id.slice(0, 8)}</span>
                          </div>
                        ) : '-'}
                      </TableCell>
                      <TableCell>{a.product_id || '-'}</TableCell>
                      <TableCell><Badge variant="outline" className={statusColors[a.status] || ''}>{a.status}</Badge></TableCell>
                      <TableCell className="text-xs">
                        {a.trigger_data?.metric}: {a.trigger_data?.current_value} (threshold: {a.trigger_data?.threshold})
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" onClick={() => router.push(`/workspace/supply-chain-digital-twin/alerts/${a.id}`)}>
                            <Eye className="w-4 h-4" />
                          </Button>
                          {a.status === 'open' && (
                            <Button variant="ghost" size="icon" onClick={() => acknowledgeAlert(a.id)}>
                              <Check className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );

  async function autoGenerateFlows() {
    try {
      await api.post('/private/supply-chain-digital-twin/flows/auto-generate');
      loadData();
    } catch (error) {
      console.error('Failed to auto-generate flows:', error);
    }
  }

  async function runFlowSimulation(flowId: string) {
    try {
      await api.post(`/private/supply-chain-digital-twin/flows/${flowId}/simulate`);
      loadData();
    } catch (error) {
      console.error('Failed to run flow simulation:', error);
    }
  }

  async function runScenario(scenarioId: string) {
    try {
      await api.post(`/private/supply-chain-digital-twin/scenarios/${scenarioId}/run`);
      loadData();
    } catch (error) {
      console.error('Failed to run scenario:', error);
    }
  }

  async function acknowledgeAlert(alertId: string) {
    try {
      await api.patch(`/private/supply-chain-digital-twin/alerts/${alertId}/acknowledge`);
      loadData();
    } catch (error) {
      console.error('Failed to acknowledge alert:', error);
    }
  }
}