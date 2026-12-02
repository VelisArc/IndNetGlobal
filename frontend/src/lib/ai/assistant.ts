'use client';

export interface AIMessage {
  id: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  timestamp: Date;
  toolCalls?: AIToolCall[];
  toolResults?: AIToolResult[];
  metadata?: Record<string, any>;
}

export interface AIToolCall {
  id: string;
  name: string;
  arguments: Record<string, any>;
}

export interface AIToolResult {
  toolCallId: string;
  name: string;
  result: any;
  error?: string;
}

export interface AIContext {
  userId: string;
  organizationId: string;
  currentPage?: string;
  selectedEntities?: Record<string, string[]>;
  timeRange?: { start: Date; end: Date };
  preferences?: AIPreferences;
}

export interface AIPreferences {
  language: string;
  responseLength: 'concise' | 'detailed' | 'comprehensive';
  includeDataSources: boolean;
  autoExecuteActions: boolean;
  notifyOnCompletion: boolean;
}

export interface AIAction {
  type: 'query' | 'mutation' | 'navigation' | 'notification' | 'export' | 'workflow';
  label: string;
  description: string;
  payload: Record<string, any>;
  requiresConfirmation: boolean;
  estimatedImpact?: string;
}

export interface AIInsight {
  id: string;
  type: 'trend' | 'anomaly' | 'opportunity' | 'risk' | 'recommendation' | 'alert';
  title: string;
  description: string;
  severity: 'info' | 'warning' | 'critical';
  confidence: number;
  dataSources: string[];
  actionable: boolean;
  suggestedActions: AIAction[];
  metadata: Record<string, any>;
  createdAt: Date;
}

export interface AISkill {
  name: string;
  description: string;
  category: string;
  parameters: Record<string, any>;
  examples: string[];
  requiredPermissions: string[];
}

export const AVAILABLE_SKILLS: AISkill[] = [
  {
    name: 'procurement_analysis',
    description: 'Analyze procurement spend, supplier performance, and purchasing patterns',
    category: 'Procurement',
    parameters: {
      timeRange: { type: 'string', enum: ['7d', '30d', '90d', '1y', 'custom'] },
      groupBy: { type: 'string', enum: ['supplier', 'category', 'month', 'quarter'] },
      metrics: { type: 'array', items: { type: 'string', enum: ['spend', 'orders', 'savings', 'leadTime', 'quality'] } },
    },
    examples: [
      'Show me top 10 suppliers by spend last quarter',
      'Analyze procurement savings trend for 2024',
      'Which categories have the highest lead times?',
    ],
    requiredPermissions: ['procurement:read', 'analytics:read'],
  },
  {
    name: 'supplier_risk_assessment',
    description: 'Evaluate supplier risk across financial, operational, and compliance dimensions',
    category: 'Supplier Management',
    parameters: {
      supplierIds: { type: 'array', items: { type: 'string' } },
      riskFactors: { type: 'array', items: { type: 'string', enum: ['financial', 'operational', 'compliance', 'geographic', 'concentration'] } },
      includeRecommendations: { type: 'boolean' },
    },
    examples: [
      'Assess risk for supplier SUP-001',
      'Which suppliers have high concentration risk?',
      'Show me suppliers with declining performance',
    ],
    requiredPermissions: ['suppliers:read', 'analytics:read'],
  },
  {
    name: 'demand_forecasting',
    description: 'Generate demand forecasts using historical data and ML models',
    category: 'Planning',
    parameters: {
      productIds: { type: 'array', items: { type: 'string' } },
      horizon: { type: 'number', minimum: 1, maximum: 365 },
      method: { type: 'string', enum: ['arima', 'prophet', 'lstm', 'ensemble'] },
      includeSeasonality: { type: 'boolean' },
      confidenceLevel: { type: 'number', minimum: 0.8, maximum: 0.99 },
    },
    examples: [
      'Forecast demand for product PROD-123 for next 90 days',
      'Predict seasonal demand for all electronic components',
      'Generate ensemble forecast for top 50 SKUs',
    ],
    requiredPermissions: ['inventory:read', 'analytics:read'],
  },
  {
    name: 'inventory_optimization',
    description: 'Optimize inventory levels, reorder points, and safety stock',
    category: 'Inventory',
    parameters: {
      warehouseIds: { type: 'array', items: { type: 'string' } },
      optimizationGoal: { type: 'string', enum: ['cost', 'service_level', 'balanced'] },
      serviceLevelTarget: { type: 'number', minimum: 0.9, maximum: 0.999 },
      considerLeadTimeVariability: { type: 'boolean' },
    },
    examples: [
      'Optimize safety stock for warehouse WH-001',
      'Calculate optimal reorder points for all A-class items',
      'Reduce inventory carrying cost by 15% while maintaining 95% service level',
    ],
    requiredPermissions: ['inventory:read', 'inventory:write'],
  },
  {
    name: 'contract_analysis',
    description: 'Analyze contracts for risks, obligations, and optimization opportunities',
    category: 'Legal & Compliance',
    parameters: {
      contractIds: { type: 'array', items: { type: 'string' } },
      analysisType: { type: 'string', enum: ['risk', 'obligations', 'renewals', 'pricing', 'compliance'] },
      extractKeyTerms: { type: 'boolean' },
    },
    examples: [
      'Identify auto-renewal clauses in all supplier contracts',
      'Find contracts expiring in next 90 days',
      'Analyze pricing terms for negotiation leverage',
    ],
    requiredPermissions: ['contracts:read', 'documents:read'],
  },
  {
    name: 'spend_analysis',
    description: 'Comprehensive spend analysis with categorization and savings identification',
    category: 'Finance',
    parameters: {
      timeRange: { type: 'string', enum: ['7d', '30d', '90d', '1y', 'custom'] },
      dimensions: { type: 'array', items: { type: 'string', enum: ['category', 'supplier', 'buyer', 'region', 'paymentTerm'] } },
      identifySavings: { type: 'boolean' },
      benchmarking: { type: 'boolean' },
    },
    examples: [
      'Show maverick spend analysis for last quarter',
      'Identify consolidation opportunities across business units',
      'Benchmark our prices against market rates',
    ],
    requiredPermissions: ['procurement:read', 'analytics:read', 'finance:read'],
  },
  {
    name: 'workflow_automation',
    description: 'Design and deploy procurement workflow automations',
    category: 'Automation',
    parameters: {
      trigger: { type: 'string', enum: ['po_created', 'approval_needed', 'delivery_overdue', 'invoice_received', 'contract_expiring'] },
      conditions: { type: 'array', items: { type: 'object' } },
      actions: { type: 'array', items: { type: 'object' } },
      testMode: { type: 'boolean' },
    },
    examples: [
      'Auto-approve POs under $5000 from preferred suppliers',
      'Send Slack notification when delivery is 3 days overdue',
      'Create renewal task 60 days before contract expiry',
    ],
    requiredPermissions: ['workflows:read', 'workflows:write'],
  },
  {
    name: 'sourcing_optimization',
    description: 'Optimize sourcing events, supplier selection, and award decisions',
    category: 'Sourcing',
    parameters: {
      rfqId: { type: 'string' },
      optimizationCriteria: { type: 'array', items: { type: 'string', enum: ['cost', 'quality', 'leadTime', 'risk', 'sustainability'] } },
      weights: { type: 'object' },
      constraints: { type: 'array', items: { type: 'object' } },
    },
    examples: [
      'Optimize award for RFQ-2024-001 with 60% cost, 30% quality, 10% sustainability',
      'Find Pareto-optimal supplier allocations',
      'Run what-if analysis for single vs multi-source strategy',
    ],
    requiredPermissions: ['sourcing:read', 'sourcing:write', 'analytics:read'],
  },
  {
    name: 'esg_reporting',
    description: 'Generate ESG reports and track sustainability metrics',
    category: 'Sustainability',
    parameters: {
      framework: { type: 'string', enum: ['GRI', 'SASB', 'TCFD', 'CSRD', 'custom'] },
      scope: { type: 'string', enum: ['scope1', 'scope2', 'scope3', 'all'] },
      timeRange: { type: 'string' },
      includeSupplierData: { type: 'boolean' },
    },
    examples: [
      'Generate Scope 3 emissions report for 2024',
      'Calculate carbon footprint per procurement category',
      'Track supplier diversity metrics',
    ],
    requiredPermissions: ['esg:read', 'procurement:read', 'suppliers:read'],
  },
  {
    name: 'predictive_maintenance',
    description: 'Predict equipment maintenance needs from asset and IoT data',
    category: 'Operations',
    parameters: {
      assetIds: { type: 'array', items: { type: 'string' } },
      predictionHorizon: { type: 'number' },
      failureModes: { type: 'array', items: { type: 'string' } },
      includeCostEstimate: { type: 'boolean' },
    },
    examples: [
      'Predict next failure for compressor CMP-001',
      'Schedule preventive maintenance for all critical assets',
      'Estimate maintenance budget for next quarter',
    ],
    requiredPermissions: ['operations:read', 'assets:read'],
  },
];

export function getSkillByName(name: string): AISkill | undefined {
  return AVAILABLE_SKILLS.find((s) => s.name === name);
}

export function getSkillsByCategory(category: string): AISkill[] {
  return AVAILABLE_SKILLS.filter((s) => s.category === category);
}

export function getAllCategories(): string[] {
  return [...new Set(AVAILABLE_SKILLS.map((s) => s.category))];
}

export function formatAIResponse(messages: AIMessage[]): string {
  return messages
    .map((m) => {
      const prefix = m.role === 'user' ? 'User' : m.role === 'assistant' ? 'Assistant' : m.role === 'tool' ? 'Tool' : 'System';
      return `[${prefix}] ${m.content}`;
    })
    .join('\n\n');
}

export function extractActionableInsights(messages: AIMessage[]): AIInsight[] {
  const insights: AIInsight[] = [];
  messages.forEach((msg) => {
    if (msg.metadata?.insights) {
      insights.push(...msg.metadata.insights);
    }
  });
  return insights;
}