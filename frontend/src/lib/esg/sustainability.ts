'use client';

export interface ESGMetric {
  id: string;
  name: string;
  category: 'environmental' | 'social' | 'governance';
  subcategory: string;
  unit: string;
  scope: 'scope1' | 'scope2' | 'scope3' | 'all';
  framework: ('GRI' | 'SASB' | 'TCFD' | 'CSRD' | 'CDP' | 'UN_SDGs')[];
  description: string;
  calculationMethod: string;
  dataSources: string[];
  frequency: 'real-time' | 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual';
  target?: number;
  baseline?: number;
  currentValue?: number;
  trend?: 'improving' | 'stable' | 'declining';
  lastReported?: Date;
}

export interface ESGScorecard {
  organizationId: string;
  period: { start: Date; end: Date };
  overallScore: number;
  grade: 'AAA' | 'AA' | 'A' | 'BBB' | 'BB' | 'B' | 'CCC' | 'CC' | 'C';
  environmental: PillarScore;
  social: PillarScore;
  governance: PillarScore;
  metrics: ESGMetricValue[];
  targets: ESGTarget[];
  initiatives: ESGInitiative[];
  risks: ESGRisk[];
  opportunities: ESGOpportunity[];
  lastCalculated: Date;
}

export interface PillarScore {
  score: number;
  grade: string;
  weight: number;
  metrics: ESGMetricValue[];
  trends: { period: string; score: number }[];
}

export interface ESGMetricValue {
  metricId: string;
  metricName: string;
  category: 'environmental' | 'social' | 'governance';
  value: number;
  unit: string;
  target?: number;
  baseline?: number;
  score: number;
  weight: number;
  trend: 'improving' | 'stable' | 'declining';
  percentile?: number;
  benchmark?: { median: number; topQuartile: number; bottomQuartile: number };
  dataQuality: 'high' | 'medium' | 'low' | 'estimated';
  lastUpdated: Date;
  evidence: string[];
}

export interface ESGTarget {
  id: string;
  metricId: string;
  name: string;
  description: string;
  targetValue: number;
  baselineValue: number;
  currentValue: number;
  unit: string;
  targetDate: Date;
  status: 'on_track' | 'at_risk' | 'off_track' | 'achieved' | 'not_started';
  progress: number;
  category: 'environmental' | 'social' | 'governance';
  owner: string;
  initiatives: string[];
}

export interface ESGInitiative {
  id: string;
  name: string;
  description: string;
  category: 'environmental' | 'social' | 'governance';
  status: 'planned' | 'in_progress' | 'completed' | 'on_hold' | 'cancelled';
  priority: 'high' | 'medium' | 'low';
  startDate: Date;
  targetEndDate: Date;
  actualEndDate?: Date;
  budget: number;
  spent: number;
  co2eReduction?: number;
  metricsImpacted: string[];
  owner: string;
  stakeholders: string[];
  milestones: ESGMilestone[];
}

export interface ESGMilestone {
  id: string;
  name: string;
  description: string;
  targetDate: Date;
  actualDate?: Date;
  status: 'pending' | 'in_progress' | 'completed' | 'delayed';
  deliverables: string[];
}

export interface ESGRisk {
  id: string;
  name: string;
  description: string;
  category: 'environmental' | 'social' | 'governance' | 'transition' | 'physical' | 'regulatory' | 'reputational';
  likelihood: 'very_low' | 'low' | 'medium' | 'high' | 'very_high';
  impact: 'negligible' | 'minor' | 'moderate' | 'major' | 'severe';
  riskScore: number;
  timeHorizon: 'short' | 'medium' | 'long';
  status: 'identified' | 'assessed' | 'mitigating' | 'monitored' | 'closed';
  mitigation?: string;
  owner: string;
  relatedMetrics: string[];
}

export interface ESGOpportunity {
  id: string;
  name: string;
  description: string;
  category: 'environmental' | 'social' | 'governance';
  potentialImpact: 'low' | 'medium' | 'high' | 'transformational';
  estimatedValue: number;
  investmentRequired: number;
  paybackPeriodMonths: number;
  status: 'identified' | 'evaluating' | 'approved' | 'in_progress' | 'completed';
  relatedMetrics: string[];
  owner: string;
}

export interface CarbonFootprint {
  organizationId: string;
  period: { start: Date; end: Date };
  scope1: number;
  scope2: number;
  scope3: Scope3Breakdown;
  total: number;
  intensity: number;
  intensityUnit: string;
  methodology: string;
  verificationStatus: 'unverified' | 'self_declared' | 'third_party_verified' | 'assured';
  verifiedBy?: string;
  verifiedAt?: Date;
  breakdown: EmissionSource[];
  targets: CarbonTarget[];
}

export interface Scope3Breakdown {
  purchasedGoodsAndServices: number;
  capitalGoods: number;
  fuelAndEnergyRelated: number;
  upstreamTransportation: number;
  wasteGenerated: number;
  businessTravel: number;
  employeeCommuting: number;
  upstreamLeasedAssets: number;
  downstreamTransportation: number;
  processingOfSoldProducts: number;
  useOfSoldProducts: number;
  endOfLifeTreatment: number;
  downstreamLeasedAssets: number;
  franchises: number;
  investments: number;
  total: number;
}

export interface EmissionSource {
  id: string;
  name: string;
  scope: 'scope1' | 'scope2' | 'scope3';
  category: string;
  emissions: number;
  unit: 'tCO2e';
  percentage: number;
  dataQuality: 'measured' | 'calculated' | 'estimated';
  methodology: string;
  subSources?: EmissionSource[];
}

export interface CarbonTarget {
  id: string;
  name: string;
  type: 'absolute' | 'intensity' | 'net_zero' | 'science_based';
  targetValue: number;
  baselineValue: number;
  baselineYear: number;
  targetYear: number;
  scope: 'scope1' | 'scope2' | 'scope3' | 'all';
  status: 'committed' | 'validated' | 'achieved' | 'expired';
  progress: number;
  sbtApproved?: boolean;
}

export interface SustainabilityReport {
  id: string;
  name: string;
  framework: 'GRI' | 'SASB' | 'TCFD' | 'CSRD' | 'CDP' | 'Integrated' | 'Custom';
  period: { start: Date; end: Date };
  status: 'draft' | 'review' | 'approved' | 'published';
  language: string;
  sections: ReportSection[];
  generatedAt: Date;
  generatedBy: string;
  approvedBy?: string;
  approvedAt?: Date;
  publishedAt?: Date;
  downloadUrl?: string;
}

export interface ReportSection {
  id: string;
  title: string;
  frameworkRef?: string;
  content: string;
  metrics: string[];
  charts: ReportChart[];
  tables: ReportTable[];
  order: number;
}

export interface ReportChart {
  id: string;
  type: 'line' | 'bar' | 'pie' | 'area' | 'scatter' | 'waterfall' | 'gauge';
  title: string;
  data: any;
  config: any;
}

export interface ReportTable {
  id: string;
  title: string;
  headers: string[];
  rows: string[][];
  footnotes: string[];
}

export interface SupplierESGProfile {
  supplierId: string;
  supplierName: string;
  overallScore: number;
  grade: string;
  environmental: { score: number; metrics: ESGMetricValue[] };
  social: { score: number; metrics: ESGMetricValue[] };
  governance: { score: number; metrics: ESGMetricValue[] };
  carbonFootprint: { scope1: number; scope2: number; scope3: number; total: number; intensity: number };
  certifications: string[];
  commitments: string[];
  lastAssessment: Date;
  assessmentMethod: 'self_declared' | 'questionnaire' | 'audit' | 'third_party' | 'platform_data';
  riskFlags: ESGRisk[];
  improvementPlan?: string;
}

export const ESG_METRICS_CATALOG: ESGMetric[] = [
  // Environmental
  {
    id: 'ghg_scope1',
    name: 'Scope 1 GHG Emissions',
    category: 'environmental',
    subcategory: 'climate_change',
    unit: 'tCO2e',
    scope: 'scope1',
    framework: ['GRI', 'SASB', 'TCFD', 'CSRD', 'CDP'],
    description: 'Direct greenhouse gas emissions from owned or controlled sources',
    calculationMethod: 'GHG Protocol Corporate Standard',
    dataSources: ['fuel_consumption', 'refrigerant_leaks', 'process_emissions'],
    frequency: 'monthly',
  },
  {
    id: 'ghg_scope2',
    name: 'Scope 2 GHG Emissions',
    category: 'environmental',
    subcategory: 'climate_change',
    unit: 'tCO2e',
    scope: 'scope2',
    framework: ['GRI', 'SASB', 'TCFD', 'CSRD', 'CDP'],
    description: 'Indirect GHG emissions from purchased electricity, heat, steam',
    calculationMethod: 'GHG Protocol Scope 2 Guidance (location-based & market-based)',
    dataSources: ['electricity_bills', 'renewable_energy_certificates', 'utility_data'],
    frequency: 'monthly',
  },
  {
    id: 'ghg_scope3_total',
    name: 'Scope 3 GHG Emissions Total',
    category: 'environmental',
    subcategory: 'climate_change',
    unit: 'tCO2e',
    scope: 'scope3',
    framework: ['GRI', 'SASB', 'TCFD', 'CSRD', 'CDP'],
    description: 'All other indirect emissions in value chain',
    calculationMethod: 'GHG Protocol Corporate Value Chain (Scope 3) Standard',
    dataSources: ['supplier_data', 'transport_data', 'waste_data', 'product_lifecycle'],
    frequency: 'annual',
  },
  {
    id: 'energy_consumption',
    name: 'Total Energy Consumption',
    category: 'environmental',
    subcategory: 'energy',
    unit: 'MWh',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD'],
    description: 'Total energy consumed within the organization',
    calculationMethod: 'Sum of all energy sources converted to MWh',
    dataSources: ['utility_meters', 'fuel_purchases', 'renewable_generation'],
    frequency: 'monthly',
  },
  {
    id: 'renewable_energy_pct',
    name: 'Renewable Energy Percentage',
    category: 'environmental',
    subcategory: 'energy',
    unit: '%',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD', 'CDP'],
    description: 'Percentage of energy from renewable sources',
    calculationMethod: 'Renewable energy consumed / Total energy consumed',
    dataSources: ['energy_purchase_contracts', 'RECs', 'on_site_generation'],
    frequency: 'monthly',
  },
  {
    id: 'water_withdrawal',
    name: 'Water Withdrawal',
    category: 'environmental',
    subcategory: 'water',
    unit: 'megaliters',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD', 'CDP'],
    description: 'Total volume of water withdrawn',
    calculationMethod: 'Sum of all water sources',
    dataSources: ['water_meters', 'utility_bills', 'permits'],
    frequency: 'monthly',
  },
  {
    id: 'water_consumption',
    name: 'Water Consumption',
    category: 'environmental',
    subcategory: 'water',
    unit: 'megaliters',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD'],
    description: 'Water withdrawn minus water discharged',
    calculationMethod: 'Withdrawal - Discharge',
    dataSources: ['water_meters', 'discharge_meters'],
    frequency: 'monthly',
  },
  {
    id: 'waste_generated',
    name: 'Total Waste Generated',
    category: 'environmental',
    subcategory: 'waste',
    unit: 'tonnes',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD'],
    description: 'Total weight of waste generated',
    calculationMethod: 'Sum of all waste streams',
    dataSources: ['waste_manifests', 'hauler_records', 'on_site_scales'],
    frequency: 'monthly',
  },
  {
    id: 'waste_diversion_rate',
    name: 'Waste Diversion Rate',
    category: 'environmental',
    subcategory: 'waste',
    unit: '%',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD'],
    description: 'Percentage of waste diverted from landfill',
    calculationMethod: '(Recycled + Composted + Reused) / Total Waste',
    dataSources: ['waste_manifests', 'recycling_records', 'composting_records'],
    frequency: 'monthly',
  },
  {
    id: 'hazardous_waste',
    name: 'Hazardous Waste Generated',
    category: 'environmental',
    subcategory: 'waste',
    unit: 'tonnes',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD'],
    description: 'Weight of hazardous waste generated',
    calculationMethod: 'Sum of hazardous waste streams',
    dataSources: ['hazardous_waste_manifests', 'regulatory_reports'],
    frequency: 'monthly',
  },

  // Social
  {
    id: 'total_workforce',
    name: 'Total Workforce',
    category: 'social',
    subcategory: 'employment',
    unit: 'headcount',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD'],
    description: 'Total number of employees',
    calculationMethod: 'Headcount at period end',
    dataSources: ['HRIS', 'payroll'],
    frequency: 'monthly',
  },
  {
    id: 'female_workforce_pct',
    name: 'Female Workforce Percentage',
    category: 'social',
    subcategory: 'diversity_inclusion',
    unit: '%',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD', 'UN_SDGs'],
    description: 'Percentage of female employees',
    calculationMethod: 'Female employees / Total employees',
    dataSources: ['HRIS'],
    frequency: 'quarterly',
  },
  {
    id: 'female_leadership_pct',
    name: 'Female Leadership Percentage',
    category: 'social',
    subcategory: 'diversity_inclusion',
    unit: '%',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD', 'UN_SDGs'],
    description: 'Percentage of women in leadership positions',
    calculationMethod: 'Female leaders / Total leaders',
    dataSources: ['HRIS', 'org_chart'],
    frequency: 'quarterly',
  },
  {
    id: 'employee_turnover',
    name: 'Employee Turnover Rate',
    category: 'social',
    subcategory: 'employment',
    unit: '%',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD'],
    description: 'Annual employee turnover rate',
    calculationMethod: 'Separations / Average headcount',
    dataSources: ['HRIS', 'exit_interviews'],
    frequency: 'quarterly',
  },
  {
    id: 'training_hours_per_employee',
    name: 'Training Hours per Employee',
    category: 'social',
    subcategory: 'training_development',
    unit: 'hours',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD'],
    description: 'Average training hours per employee per year',
    calculationMethod: 'Total training hours / Average headcount',
    dataSources: ['LMS', 'HRIS'],
    frequency: 'annual',
  },
  {
    id: 'lost_time_injury_rate',
    name: 'Lost Time Injury Rate (LTIR)',
    category: 'social',
    subcategory: 'health_safety',
    unit: 'per 200,000 hours',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD'],
    description: 'LTIR per 200,000 work hours',
    calculationMethod: '(LTIs * 200,000) / Total hours worked',
    dataSources: ['safety_system', 'HRIS'],
    frequency: 'monthly',
  },
  {
    id: 'supplier_diversity_spend',
    name: 'Supplier Diversity Spend',
    category: 'social',
    subcategory: 'supply_chain',
    unit: '%',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD', 'UN_SDGs'],
    description: 'Percentage of spend with diverse suppliers',
    calculationMethod: 'Diverse supplier spend / Total procurement spend',
    dataSources: ['procurement_system', 'supplier_diversity_certifications'],
    frequency: 'quarterly',
  },
  {
    id: 'community_investment',
    name: 'Community Investment',
    category: 'social',
    subcategory: 'community',
    unit: 'currency',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD', 'UN_SDGs'],
    description: 'Total community investment and donations',
    calculationMethod: 'Sum of charitable giving, volunteering value, in-kind',
    dataSources: ['finance_system', 'CSR_records'],
    frequency: 'annual',
  },

  // Governance
  {
    id: 'board_independence',
    name: 'Board Independence',
    category: 'governance',
    subcategory: 'board_composition',
    unit: '%',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD'],
    description: 'Percentage of independent board members',
    calculationMethod: 'Independent directors / Total directors',
    dataSources: ['board_charter', 'governance_docs'],
    frequency: 'annual',
  },
  {
    id: 'board_diversity',
    name: 'Board Diversity',
    category: 'governance',
    subcategory: 'board_composition',
    unit: '%',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD'],
    description: 'Percentage of women and underrepresented groups on board',
    calculationMethod: 'Diverse directors / Total directors',
    dataSources: ['board_charter', 'governance_docs'],
    frequency: 'annual',
  },
  {
    id: 'anti_corruption_training',
    name: 'Anti-Corruption Training Completion',
    category: 'governance',
    subcategory: 'ethics_compliance',
    unit: '%',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD'],
    description: 'Percentage of employees completing anti-corruption training',
    calculationMethod: 'Trained employees / Total employees',
    dataSources: ['LMS', 'compliance_records'],
    frequency: 'annual',
  },
  {
    id: 'whistleblower_reports',
    name: 'Whistleblower Reports',
    category: 'governance',
    subcategory: 'ethics_compliance',
    unit: 'count',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD'],
    description: 'Number of whistleblower reports received',
    calculationMethod: 'Count of substantiated reports',
    dataSources: ['ethics_hotline', 'compliance_records'],
    frequency: 'quarterly',
  },
  {
    id: 'data_privacy_incidents',
    name: 'Data Privacy Incidents',
    category: 'governance',
    subcategory: 'data_privacy',
    unit: 'count',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD'],
    description: 'Number of data privacy breaches or incidents',
    calculationMethod: 'Count of reportable incidents',
    dataSources: ['privacy_office', 'incident_management'],
    frequency: 'quarterly',
  },
  {
    id: 'esg_linked_compensation',
    name: 'ESG-Linked Executive Compensation',
    category: 'governance',
    subcategory: 'executive_compensation',
    unit: '%',
    scope: 'all',
    framework: ['GRI', 'SASB', 'CSRD', 'TCFD'],
    description: 'Percentage of executive compensation linked to ESG metrics',
    calculationMethod: 'ESG-linked portion / Total compensation',
    dataSources: ['compensation_policies', 'proxy_statements'],
    frequency: 'annual',
  },
];

export function getMetricsByCategory(category: ESGMetric['category']): ESGMetric[] {
  return ESG_METRICS_CATALOG.filter((m) => m.category === category);
}

export function getMetricsByFramework(framework: ESGMetric['framework'][number]): ESGMetric[] {
  return ESG_METRICS_CATALOG.filter((m) => m.framework.includes(framework));
}

export function getMetricById(id: string): ESGMetric | undefined {
  return ESG_METRICS_CATALOG.find((m) => m.id === id);
}

export function calculateESGScore(metrics: ESGMetricValue[]): { overall: number; environmental: number; social: number; governance: number } {
  const byCategory = metrics.reduce((acc, m) => {
    if (!acc[m.category]) acc[m.category] = [];
    acc[m.category].push(m);
    return acc;
  }, {} as Record<string, ESGMetricValue[]>);

  const calculateCategory = (catMetrics: ESGMetricValue[]) => {
    if (!catMetrics.length) return 0;
    const totalWeight = catMetrics.reduce((sum, m) => sum + m.weight, 0);
    return catMetrics.reduce((sum, m) => sum + m.score * m.weight, 0) / totalWeight;
  };

  const environmental = calculateCategory(byCategory.environmental || []);
  const social = calculateCategory(byCategory.social || []);
  const governance = calculateCategory(byCategory.governance || []);

  const overall = (environmental * 0.4 + social * 0.3 + governance * 0.3);

  return { overall, environmental, social, governance };
}

export function getESGGrade(score: number): ESGScorecard['grade'] {
  if (score >= 90) return 'AAA';
  if (score >= 80) return 'AA';
  if (score >= 70) return 'A';
  if (score >= 60) return 'BBB';
  if (score >= 50) return 'BB';
  if (score >= 40) return 'B';
  if (score >= 30) return 'CCC';
  if (score >= 20) return 'CC';
  return 'C';
}