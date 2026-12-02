export interface OrchestrationContext {
  organizationId: string;
  jobId: string;
  executionId?: string;
  userId: string;
  timestamp: Date;
  metadata?: Record<string, any>;
}

export interface SupplyChainState {
  nodes: Record<string, NodeState>;
  edges: Record<string, EdgeState>;
  inventory: Record<string, InventoryState>;
  orders: OrderState[];
  forecasts: ForecastState[];
}

export interface NodeState {
  id: string;
  type: string;
  capacity: number;
  utilization: number;
  status: 'active' | 'degraded' | 'offline' | 'maintenance';
  attributes: Record<string, any>;
}

export interface EdgeState {
  id: string;
  sourceNodeId: string;
  targetNodeId: string;
  leadTimeDays: number;
  capacityUtilization: number;
  costPerUnit: number;
  status: 'operational' | 'degraded' | 'blocked';
}

export interface InventoryState {
  productId: string;
  locationId: string;
  quantity: number;
  availableForAllocation: number;
  reservedQuantity: number;
  inboundQuantity: number;
  onOrderQuantity: number;
  safetyStock: number;
  reorderPoint: number;
  lotSize: number;
}

export interface OrderState {
  id: string;
  customerId?: string;
  productId: string;
  quantity: number;
  orderedAt: Date;
  expectedDelivery: Date;
  actualDelivery?: Date;
  status: 'confirmed' | 'in_progress' | 'shipped' | 'delivered' | 'cancelled';
  items: OrderItem[];
}

export interface OrderItem {
  productId: string;
  quantity: number;
  unitPrice: number;
}

export interface ForecastState {
  productId: string;
  period: string;
  predictedDemand: number;
  confidenceLow: number;
  confidenceHigh: number;
  forecastModel: string;
  accuracyScore: number;
  featuresUsed: string[];
}

export interface OptimizationRequest {
  goal: 'cost' | 'speed' | 'sustainability' | 'risk' | 'balance';
  constraints: OptimizationConstraints;
  timeHorizon: number;
  budget?: number;
  serviceLevel?: number;
  sustainabilityTarget?: number;
}

export interface OptimizationConstraints {
  minServiceLevel: number;
  maxCost: number;
  minSustainabilityScore: number;
  maxRiskScore: number;
  resourceConstraints: Record<string, number>;
  timeWindowConstraints: Array<{
    nodeId: string;
    startTime: string;
    endTime: string;
  }>;
}

export interface SimulationResult {
  scenarios: ScenarioResult[];
  bestScenario: string;
  worstScenario: string;
  riskAnalysis: RiskAnalysis;
}

export interface ScenarioResult {
  scenarioId: string;
  name: string;
  probability: number;
  expectedCost: number;
  expectedServiceLevel: number;
  disruptions: string[];
  mitigationStrategies: string[];
}

export interface RiskAnalysis {
  overallRiskScore: number;
  riskFactors: RiskFactor[];
  mitigationRecommendations: MitigationRecommendation[];
}

export interface RiskFactor {
  name: string;
  score: number;
  impact: number;
  likelihood: number;
  mitigationPriority: 'high' | 'medium' | 'low';
}

export interface MitigationRecommendation {
  riskFactor: string;
  recommendedAction: string;
  expectedRiskReduction: number;
  implementationEffort: number;
  costEstimate: number;
}

export interface DisruptionEvent {
  id: string;
  type: string;
  severity: number;
  affectedObjects: string[];
  startTime: Date;
  estimatedEndTime?: Date;
  actualEndTime?: Date;
  status: 'detected' | 'assessing' | 'mitigating' | 'resolved' | 'closed';
  mitigationActions: MitigationAction[];
}

export interface MitigationAction {
  id: string;
  actionType: string;
  target: string;
  status: 'planned' | 'executing' | 'completed' | 'failed' | 'cancelled';
  startTime?: Date;
  endTime?: Date;
  resourcesRequired: string[];
  expectedImpact: {
    riskReduction: number;
    cost: number;
    timeToComplete: number;
  };
}

export interface KPICollection {
  organizationId: string;
  period: string;
  kpis: SupplyChainKPIs[];
  benchmarks: BenchmarkData[];
  recommendations: KPIRecommendations[];
}

export interface SupplyChainKPIs {
  name: string;
  value: number;
  unit: string;
  target: number;
  status: 'on_target' | 'below_target' | 'above_target' | 'critical';
  trend: 'improving' | 'stable' | 'declining';
  industryBenchmark?: number;
  yearOverYearChange?: number;
}

export interface BenchmarkData {
  category: string;
  metric: string;
  industryAverage: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
  yourValue: number;
  percentile: number;
  improvementOpportunity?: number;
}

export interface KPIRecommendations {
  kpiName: string;
  recommendation: string;
  priority: 'high' | 'medium' | 'low';
  estimatedImpact: {
    kpiImprovement: number;
    costBenefit: number;
  };
  actions: string[];
}