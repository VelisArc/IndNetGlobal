'use client';

export interface SupplierScorecard {
  supplierId: string;
  supplierName: string;
  overallScore: number;
  grade: 'A+' | 'A' | 'A-' | 'B+' | 'B' | 'B-' | 'C+' | 'C' | 'C-' | 'D' | 'F';
  lastCalculated: Date;
  dimensions: ScorecardDimension[];
  trends: ScorecardTrend[];
  benchmarks: BenchmarkComparison[];
  riskFlags: RiskFlag[];
  recommendations: ScorecardRecommendation[];
}

export interface ScorecardDimension {
  id: string;
  name: string;
  category: 'quality' | 'delivery' | 'cost' | 'service' | 'innovation' | 'sustainability' | 'compliance' | 'financial';
  weight: number;
  score: number;
  maxScore: number;
  metrics: DimensionMetric[];
  trend: 'improving' | 'stable' | 'declining';
  percentile: number;
}

export interface DimensionMetric {
  id: string;
  name: string;
  description: string;
  value: number;
  target: number;
  unit: string;
  weight: number;
  score: number;
  dataSource: string;
  lastUpdated: Date;
  trend: 'improving' | 'stable' | 'declining';
  threshold: {
    excellent: number;
    good: number;
    acceptable: number;
    poor: number;
  };
}

export interface ScorecardTrend {
  period: string;
  overallScore: number;
  dimensions: Record<string, number>;
  date: Date;
}

export interface BenchmarkComparison {
  dimension: string;
  supplierScore: number;
  industryMedian: number;
  industryTopQuartile: number;
  industryBottomQuartile: number;
  percentile: number;
}

export interface RiskFlag {
  id: string;
  type: 'quality' | 'delivery' | 'financial' | 'compliance' | 'concentration' | 'geographic' | 'operational' | 'reputational';
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  detectedAt: Date;
  evidence: string[];
  mitigation?: string;
  status: 'open' | 'investigating' | 'mitigated' | 'accepted';
}

export interface ScorecardRecommendation {
  id: string;
  priority: 'high' | 'medium' | 'low';
  category: string;
  title: string;
  description: string;
  expectedImpact: string;
  effort: 'low' | 'medium' | 'high';
  relatedDimensions: string[];
  actionItems: string[];
}

export interface ScorecardWeights {
  quality: number;
  delivery: number;
  cost: number;
  service: number;
  innovation: number;
  sustainability: number;
  compliance: number;
  financial: number;
}

export const DEFAULT_WEIGHTS: ScorecardWeights = {
  quality: 0.25,
  delivery: 0.20,
  cost: 0.20,
  service: 0.15,
  innovation: 0.05,
  sustainability: 0.05,
  compliance: 0.05,
  financial: 0.05,
};

export const DIMENSION_DEFINITIONS: Record<string, Omit<ScorecardDimension, 'score' | 'metrics' | 'trend' | 'percentile'>> = {
  quality: {
    id: 'quality',
    name: 'Quality Performance',
    category: 'quality',
    weight: DEFAULT_WEIGHTS.quality,
    maxScore: 100,
  },
  delivery: {
    id: 'delivery',
    name: 'Delivery Reliability',
    category: 'delivery',
    weight: DEFAULT_WEIGHTS.delivery,
    maxScore: 100,
  },
  cost: {
    id: 'cost',
    name: 'Cost Competitiveness',
    category: 'cost',
    weight: DEFAULT_WEIGHTS.cost,
    maxScore: 100,
  },
  service: {
    id: 'service',
    name: 'Service & Responsiveness',
    category: 'service',
    weight: DEFAULT_WEIGHTS.service,
    maxScore: 100,
  },
  innovation: {
    id: 'innovation',
    name: 'Innovation & Improvement',
    category: 'innovation',
    weight: DEFAULT_WEIGHTS.innovation,
    maxScore: 100,
  },
  sustainability: {
    id: 'sustainability',
    name: 'Sustainability & ESG',
    category: 'sustainability',
    weight: DEFAULT_WEIGHTS.sustainability,
    maxScore: 100,
  },
  compliance: {
    id: 'compliance',
    name: 'Regulatory Compliance',
    category: 'compliance',
    weight: DEFAULT_WEIGHTS.compliance,
    maxScore: 100,
  },
  financial: {
    id: 'financial',
    name: 'Financial Health',
    category: 'financial',
    weight: DEFAULT_WEIGHTS.financial,
    maxScore: 100,
  },
};

export const QUALITY_METRICS: Omit<DimensionMetric, 'value' | 'score' | 'lastUpdated' | 'trend'>[] = [
  {
    id: 'defect_rate',
    name: 'Defect Rate (PPM)',
    description: 'Parts per million defective',
    target: 100,
    unit: 'PPM',
    weight: 0.30,
    dataSource: 'Quality NCR records',
    threshold: { excellent: 50, good: 100, acceptable: 500, poor: 1000 },
  },
  {
    id: 'first_pass_yield',
    name: 'First Pass Yield',
    description: 'Percentage of products passing inspection first time',
    target: 99.5,
    unit: '%',
    weight: 0.25,
    dataSource: 'Inspection records',
    threshold: { excellent: 99.8, good: 99.5, acceptable: 98.0, poor: 95.0 },
  },
  {
    id: 'customer_complaints',
    name: 'Customer Complaints',
    description: 'Number of valid quality complaints per period',
    target: 0,
    unit: 'count',
    weight: 0.20,
    dataSource: 'Complaint management system',
    threshold: { excellent: 0, good: 1, acceptable: 3, poor: 5 },
  },
  {
    id: 'certification_status',
    name: 'Certification Compliance',
    description: 'Active certifications (ISO 9001, IATF 16949, etc.)',
    target: 100,
    unit: '%',
    weight: 0.15,
    dataSource: 'Certification database',
    threshold: { excellent: 100, good: 100, acceptable: 80, poor: 50 },
  },
  {
    id: 'corrective_action_closure',
    name: 'Corrective Action Closure Rate',
    description: 'Percentage of CARs closed on time',
    target: 95,
    unit: '%',
    weight: 0.10,
    dataSource: 'Quality management system',
    threshold: { excellent: 100, good: 95, acceptable: 80, poor: 60 },
  },
];

export const DELIVERY_METRICS: Omit<DimensionMetric, 'value' | 'score' | 'lastUpdated' | 'trend'>[] = [
  {
    id: 'on_time_delivery',
    name: 'On-Time Delivery Rate',
    description: 'Percentage of orders delivered on or before promised date',
    target: 98,
    unit: '%',
    weight: 0.40,
    dataSource: 'PO tracking system',
    threshold: { excellent: 99, good: 98, acceptable: 95, poor: 90 },
  },
  {
    id: 'lead_time_accuracy',
    name: 'Lead Time Accuracy',
    description: 'Actual vs quoted lead time variance',
    target: 5,
    unit: '% variance',
    weight: 0.20,
    dataSource: 'PO tracking system',
    threshold: { excellent: 0, good: 5, acceptable: 15, poor: 30 },
  },
  {
    id: 'order_completeness',
    name: 'Order Completeness',
    description: 'Percentage of orders delivered complete without backorders',
    target: 99,
    unit: '%',
    weight: 0.15,
    dataSource: 'Receipt records',
    threshold: { excellent: 99.5, good: 99, acceptable: 97, poor: 93 },
  },
  {
    id: 'delivery_flexibility',
    name: 'Delivery Flexibility',
    description: 'Ability to accommodate expedited or changed deliveries',
    target: 80,
    unit: '%',
    weight: 0.15,
    dataSource: 'Expedite request records',
    threshold: { excellent: 90, good: 80, acceptable: 60, poor: 40 },
  },
  {
    id: 'advance_ship_notice',
    name: 'ASN Accuracy & Timeliness',
    description: 'Advance Ship Notice accuracy and on-time submission',
    target: 95,
    unit: '%',
    weight: 0.10,
    dataSource: 'EDI/ASN records',
    threshold: { excellent: 98, good: 95, acceptable: 90, poor: 80 },
  },
];

export const COST_METRICS: Omit<DimensionMetric, 'value' | 'score' | 'lastUpdated' | 'trend'>[] = [
  {
    id: 'price_competitiveness',
    name: 'Price Competitiveness Index',
    description: 'Supplier price vs market benchmark',
    target: 100,
    unit: 'index',
    weight: 0.35,
    dataSource: 'Market intelligence',
    threshold: { excellent: 90, good: 100, acceptable: 110, poor: 125 },
  },
  {
    id: 'total_cost_ownership',
    name: 'Total Cost of Ownership',
    description: 'All-in cost including logistics, quality, inventory',
    target: 100,
    unit: 'index',
    weight: 0.25,
    dataSource: 'TCO analysis',
    threshold: { excellent: 90, good: 100, acceptable: 115, poor: 130 },
  },
  {
    id: 'price_stability',
    name: 'Price Stability',
    description: 'Price variance over time (lower is better)',
    target: 3,
    unit: '% annual variance',
    weight: 0.20,
    dataSource: 'Price history',
    threshold: { excellent: 1, good: 3, acceptable: 8, poor: 15 },
  },
  {
    id: 'payment_terms',
    name: 'Payment Terms Value',
    description: 'Effective value of payment terms offered',
    target: 45,
    unit: 'days DPO',
    weight: 0.10,
    dataSource: 'Contract terms',
    threshold: { excellent: 60, good: 45, acceptable: 30, poor: 15 },
  },
  {
    id: 'volume_discounts',
    name: 'Volume Discount Realization',
    description: 'Actual vs contracted volume discounts achieved',
    target: 95,
    unit: '%',
    weight: 0.10,
    dataSource: 'Invoice analysis',
    threshold: { excellent: 100, good: 95, acceptable: 85, poor: 70 },
  },
];

export const SERVICE_METRICS: Omit<DimensionMetric, 'value' | 'score' | 'lastUpdated' | 'trend'>[] = [
  {
    id: 'response_time',
    name: 'Technical Response Time',
    description: 'Average time to respond to technical inquiries',
    target: 4,
    unit: 'hours',
    weight: 0.30,
    dataSource: 'Ticketing system',
    threshold: { excellent: 1, good: 4, acceptable: 8, poor: 24 },
  },
  {
    id: 'issue_resolution',
    name: 'Issue Resolution Rate',
    description: 'Percentage of issues resolved on first contact',
    target: 85,
    unit: '%',
    weight: 0.25,
    dataSource: 'CRM/Support system',
    threshold: { excellent: 95, good: 85, acceptable: 70, poor: 50 },
  },
  {
    id: 'proactive_communication',
    name: 'Proactive Communication',
    description: 'Frequency of proactive updates without prompting',
    target: 80,
    unit: '% of events',
    weight: 0.20,
    dataSource: 'Communication logs',
    threshold: { excellent: 95, good: 80, acceptable: 60, poor: 30 },
  },
  {
    id: 'account_management',
    name: 'Account Management Quality',
    description: 'Dedicated support, business reviews, strategic alignment',
    target: 80,
    unit: 'score',
    weight: 0.25,
    dataSource: 'Relationship surveys',
    threshold: { excellent: 90, good: 80, acceptable: 60, poor: 40 },
  },
];

export const INNOVATION_METRICS: Omit<DimensionMetric, 'value' | 'score' | 'lastUpdated' | 'trend'>[] = [
  {
    id: 'new_product_development',
    name: 'New Product Development Support',
    description: 'Active participation in NPD projects',
    target: 3,
    unit: 'projects/year',
    weight: 0.40,
    dataSource: 'NPD project records',
    threshold: { excellent: 5, good: 3, acceptable: 1, poor: 0 },
  },
  {
    id: 'process_improvement',
    name: 'Process Improvement Proposals',
    description: 'Supplier-initiated cost/quality improvements',
    target: 4,
    unit: 'proposals/year',
    weight: 0.30,
    dataSource: 'Improvement tracking',
    threshold: { excellent: 6, good: 4, acceptable: 2, poor: 0 },
  },
  {
    id: 'technology_adoption',
    name: 'Technology Adoption',
    description: 'Adoption of digital tools, automation, Industry 4.0',
    target: 70,
    unit: 'maturity score',
    weight: 0.30,
    dataSource: 'Technology assessment',
    threshold: { excellent: 85, good: 70, acceptable: 50, poor: 30 },
  },
];

export const SUSTAINABILITY_METRICS: Omit<DimensionMetric, 'value' | 'score' | 'lastUpdated' | 'trend'>[] = [
  {
    id: 'carbon_footprint',
    name: 'Carbon Footprint Reduction',
    description: 'Year-over-year Scope 1&2 emissions reduction',
    target: 5,
    unit: '% YoY reduction',
    weight: 0.35,
    dataSource: 'ESG reporting',
    threshold: { excellent: 10, good: 5, acceptable: 2, poor: 0 },
  },
  {
    id: 'waste_reduction',
    name: 'Waste Reduction',
    description: 'Landfill diversion rate',
    target: 90,
    unit: '% diverted',
    weight: 0.25,
    dataSource: 'Waste management reports',
    threshold: { excellent: 95, good: 90, acceptable: 75, poor: 50 },
  },
  {
    id: 'renewable_energy',
    name: 'Renewable Energy Usage',
    description: 'Percentage of energy from renewable sources',
    target: 50,
    unit: '%',
    weight: 0.20,
    dataSource: 'Energy procurement',
    threshold: { excellent: 75, good: 50, acceptable: 25, poor: 10 },
  },
  {
    id: 'supplier_diversity',
    name: 'Supplier Diversity Spend',
    description: 'Spend with diverse-owned suppliers',
    target: 15,
    unit: '% of total spend',
    weight: 0.20,
    dataSource: 'Diversity tracking',
    threshold: { excellent: 25, good: 15, acceptable: 8, poor: 3 },
  },
];

export const COMPLIANCE_METRICS: Omit<DimensionMetric, 'value' | 'score' | 'lastUpdated' | 'trend'>[] = [
  {
    id: 'regulatory_compliance',
    name: 'Regulatory Compliance',
    description: 'No violations of applicable regulations',
    target: 100,
    unit: '%',
    weight: 0.40,
    dataSource: 'Compliance audits',
    threshold: { excellent: 100, good: 100, acceptable: 95, poor: 85 },
  },
  {
    id: 'ethical_sourcing',
    name: 'Ethical Sourcing Compliance',
    description: 'Conflict minerals, labor standards, human rights',
    target: 100,
    unit: '%',
    weight: 0.30,
    dataSource: 'Due diligence reports',
    threshold: { excellent: 100, good: 100, acceptable: 90, poor: 75 },
  },
  {
    id: 'data_security',
    name: 'Data Security & Privacy',
    description: 'ISO 27001, GDPR, CCPA compliance',
    target: 100,
    unit: '%',
    weight: 0.30,
    dataSource: 'Security assessments',
    threshold: { excellent: 100, good: 100, acceptable: 90, poor: 75 },
  },
];

export const FINANCIAL_METRICS: Omit<DimensionMetric, 'value' | 'score' | 'lastUpdated' | 'trend'>[] = [
  {
    id: 'financial_stability',
    name: 'Financial Stability Score',
    description: 'Credit rating, debt ratios, profitability trends',
    target: 70,
    unit: 'score',
    weight: 0.40,
    dataSource: 'Credit reports, financial statements',
    threshold: { excellent: 85, good: 70, acceptable: 55, poor: 40 },
  },
  {
    id: 'revenue_concentration',
    name: 'Revenue Concentration Risk',
    description: 'Percentage of revenue from top 3 customers',
    target: 40,
    unit: '%',
    weight: 0.30,
    dataSource: 'Financial disclosures',
    threshold: { excellent: 30, good: 40, acceptable: 60, poor: 80 },
  },
  {
    id: 'liquidity',
    name: 'Liquidity Position',
    description: 'Current ratio, cash flow adequacy',
    target: 1.5,
    unit: 'ratio',
    weight: 0.30,
    dataSource: 'Financial statements',
    threshold: { excellent: 2.0, good: 1.5, acceptable: 1.0, poor: 0.7 },
  },
];

export function calculateMetricScore(metric: DimensionMetric): number {
  const { value, threshold } = metric;
  if (value <= threshold.excellent) return 100;
  if (value <= threshold.good) return 85;
  if (value <= threshold.acceptable) return 65;
  if (value <= threshold.poor) return 40;
  return Math.max(0, 40 - (value - threshold.poor) / threshold.poor * 40);
}

export function calculateDimensionScore(metrics: DimensionMetric[]): number {
  const totalWeight = metrics.reduce((sum, m) => sum + m.weight, 0);
  if (totalWeight === 0) return 0;
  return metrics.reduce((sum, m) => sum + m.score * m.weight, 0) / totalWeight;
}

export function calculateOverallScore(dimensions: ScorecardDimension[], weights: ScorecardWeights = DEFAULT_WEIGHTS): number {
  const totalWeight = Object.values(weights).reduce((sum, w) => sum + w, 0);
  if (totalWeight === 0) return 0;
  return dimensions.reduce((sum, d) => sum + d.score * weights[d.category as keyof ScorecardWeights], 0) / totalWeight;
}

export function getGrade(score: number): SupplierScorecard['grade'] {
  if (score >= 97) return 'A+';
  if (score >= 93) return 'A';
  if (score >= 90) return 'A-';
  if (score >= 87) return 'B+';
  if (score >= 83) return 'B';
  if (score >= 80) return 'B-';
  if (score >= 77) return 'C+';
  if (score >= 73) return 'C';
  if (score >= 70) return 'C-';
  if (score >= 60) return 'D';
  return 'F';
}

export function getGradeColor(grade: SupplierScorecard['grade']): string {
  if (grade.startsWith('A')) return 'text-emerald-600 bg-emerald-50 border-emerald-200';
  if (grade.startsWith('B')) return 'text-blue-600 bg-blue-50 border-blue-200';
  if (grade.startsWith('C')) return 'text-amber-600 bg-amber-50 border-amber-200';
  if (grade === 'D') return 'text-orange-600 bg-orange-50 border-orange-200';
  return 'text-red-600 bg-red-50 border-red-200';
}

export function getTrendIcon(trend: 'improving' | 'stable' | 'declining'): string {
  switch (trend) {
    case 'improving': return '↗';
    case 'stable': return '→';
    case 'declining': return '↘';
  }
}

export function getSeverityColor(severity: RiskFlag['severity']): string {
  switch (severity) {
    case 'critical': return 'text-red-600 bg-red-50 border-red-200';
    case 'high': return 'text-orange-600 bg-orange-50 border-orange-200';
    case 'medium': return 'text-amber-600 bg-amber-50 border-amber-200';
    case 'low': return 'text-blue-600 bg-blue-50 border-blue-200';
  }
}