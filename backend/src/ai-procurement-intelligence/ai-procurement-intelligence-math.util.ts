/**
 * AI Procurement Intelligence - Mathematical Utilities
 * 
 * Pure mathematical functions for procurement intelligence calculations.
 * No external dependencies, fully testable, deterministic.
 */

export interface ScorecardWeights {
  delivery: number;
  quality: number;
  cost: number;
  service: number;
  innovation: number;
  sustainability: number;
  compliance: number;
  risk: number;
  relationship: number;
  technology: number;
}

export interface MetricCalculationInput {
  value: number;
  target: number;
  benchmark?: number;
  weight: number;
  type: 'higher_better' | 'lower_better' | 'target_range';
  minThreshold?: number;
  maxThreshold?: number;
}

export interface SpendAnalysisResult {
  totalSpend: number;
  managedSpend: number;
  unmanagedSpend: number;
  managedSpendPercentage: number;
  potentialSavings: number;
  categoryBreakdown: Record<string, number>;
  supplierConcentration: number;
  tailSpendPercentage: number;
  maverickSpendAmount: number;
}

export interface ForecastMetrics {
  mape: number;
  rmse: number;
  mae: number;
  bias: number;
}

export interface SavingsOpportunity {
  category: string;
  currentSpend: number;
  potentialSavings: number;
  savingsPercentage: number;
  confidence: number;
  effort: 'low' | 'medium' | 'high';
  description: string;
}

export interface SupplierRiskFactors {
  deliveryRisk: number;
  qualityRisk: number;
  financialRisk: number;
  complianceRisk: number;
  concentrationRisk: number;
  geopoliticalRisk: number;
  overallRisk: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
}

/**
 * Default scorecard weights for balanced evaluation
 */
export const DEFAULT_SCORECARD_WEIGHTS: ScorecardWeights = {
  delivery: 0.20,
  quality: 0.20,
  cost: 0.15,
  service: 0.10,
  innovation: 0.10,
  sustainability: 0.05,
  compliance: 0.05,
  risk: 0.05,
  relationship: 0.05,
  technology: 0.05,
};

/**
 * Calculate individual metric score based on value vs target
 */
export function calculateMetricScore(input: MetricCalculationInput): number {
  const { value, target, benchmark, weight, type, minThreshold, maxThreshold } = input;
  
  if (value === null || value === undefined || target === null || target === undefined) {
    return 0;
  }

  let rawScore: number;

  switch (type) {
    case 'higher_better':
      // Score = (value / target) * 100, capped at 100
      rawScore = Math.min(100, (value / target) * 100);
      break;
    
    case 'lower_better':
      // Score = (target / value) * 100, capped at 100
      rawScore = Math.min(100, (target / value) * 100);
      break;
    
    case 'target_range':
      if (minThreshold !== undefined && maxThreshold !== undefined) {
        if (value >= minThreshold && value <= maxThreshold) {
          rawScore = 100;
        } else if (value < minThreshold) {
          rawScore = Math.max(0, (value / minThreshold) * 100);
        } else {
          rawScore = Math.max(0, (maxThreshold / value) * 100);
        }
      } else {
        // Default to target as ideal
        const deviation = Math.abs(value - target) / target;
        rawScore = Math.max(0, 100 * (1 - deviation));
      }
      break;
    
    default:
      rawScore = 50;
  }

  // Apply benchmark adjustment if available
  if (benchmark !== undefined && benchmark > 0) {
    const benchmarkRatio = value / benchmark;
    const benchmarkAdjustment = benchmarkRatio > 1 ? Math.min(1.2, benchmarkRatio) : Math.max(0.8, benchmarkRatio);
    rawScore = rawScore * benchmarkAdjustment;
  }

  return Math.max(0, Math.min(100, rawScore));
}

/**
 * Calculate weighted scorecard overall score
 */
export function calculateWeightedScorecardScore(
  metrics: Array<{ score: number; weight: number }>
): number {
  let totalWeight = 0;
  let weightedSum = 0;

  for (const metric of metrics) {
    if (metric.score !== null && metric.score !== undefined && metric.weight > 0) {
      weightedSum += metric.score * metric.weight;
      totalWeight += metric.weight;
    }
  }

  return totalWeight > 0 ? weightedSum / totalWeight : 0;
}

/**
 * Calculate supplier risk score from multiple factors
 */
export function calculateSupplierRisk(factors: Omit<SupplierRiskFactors, 'overallRisk' | 'riskLevel'>): SupplierRiskFactors {
  const weights = {
    deliveryRisk: 0.25,
    qualityRisk: 0.20,
    financialRisk: 0.20,
    complianceRisk: 0.15,
    concentrationRisk: 0.10,
    geopoliticalRisk: 0.10,
  };

  const overallRisk = 
    factors.deliveryRisk * weights.deliveryRisk +
    factors.qualityRisk * weights.qualityRisk +
    factors.financialRisk * weights.financialRisk +
    factors.complianceRisk * weights.complianceRisk +
    factors.concentrationRisk * weights.concentrationRisk +
    factors.geopoliticalRisk * weights.geopoliticalRisk;

  let riskLevel: 'low' | 'medium' | 'high' | 'critical';
  if (overallRisk >= 75) riskLevel = 'critical';
  else if (overallRisk >= 50) riskLevel = 'high';
  else if (overallRisk >= 25) riskLevel = 'medium';
  else riskLevel = 'low';

  return {
    ...factors,
    overallRisk: Math.round(overallRisk * 100) / 100,
    riskLevel,
  };
}

/**
 * Calculate spend analysis metrics
 */
export function analyzeSpend(
  transactions: Array<{
    amount: number;
    category: string;
    supplier: string;
    department: string;
    isManaged: boolean;
    isMaverick: boolean;
    contractId?: string;
  }>
): SpendAnalysisResult {
  const totalSpend = transactions.reduce((sum, t) => sum + t.amount, 0);
  const managedSpend = transactions
    .filter(t => t.isManaged)
    .reduce((sum, t) => sum + t.amount, 0);
  const unmanagedSpend = totalSpend - managedSpend;
  const managedSpendPercentage = totalSpend > 0 ? (managedSpend / totalSpend) * 100 : 0;

  // Category breakdown
  const categoryMap = new Map<string, number>();
  for (const t of transactions) {
    categoryMap.set(t.category, (categoryMap.get(t.category) || 0) + t.amount);
  }
  const categoryBreakdown = Object.fromEntries(categoryMap);

  // Supplier concentration (Herfindahl-Hirschman Index)
  const supplierMap = new Map<string, number>();
  for (const t of transactions) {
    supplierMap.set(t.supplier, (supplierMap.get(t.supplier) || 0) + t.amount);
  }
  const supplierShares = Array.from(supplierMap.values()).map(v => v / totalSpend);
  const supplierConcentration = supplierShares.reduce((sum, s) => sum + s * s, 0) * 10000;

  // Tail spend (bottom 20% of suppliers by spend)
  const sortedSuppliers = Array.from(supplierMap.entries())
    .sort((a, b) => a[1] - b[1]);
  const tailSpendThreshold = totalSpend * 0.8;
  let cumulative = 0;
  let tailSpend = 0;
  for (const [, spend] of sortedSuppliers) {
    cumulative += spend;
    if (cumulative <= tailSpendThreshold) {
      tailSpend += spend;
    }
  }
  const tailSpendPercentage = totalSpend > 0 ? (tailSpend / totalSpend) * 100 : 0;

  // Maverick spend
  const maverickSpendAmount = transactions
    .filter(t => t.isMaverick)
    .reduce((sum, t) => sum + t.amount, 0);

  // Estimate potential savings (simplified heuristic)
  const potentialSavings = 
    unmanagedSpend * 0.15 + // 15% savings on unmanaged
    tailSpend * 0.10 +      // 10% savings on tail spend consolidation
    maverickSpendAmount * 0.20; // 20% savings on maverick control

  return {
    totalSpend,
    managedSpend,
    unmanagedSpend,
    managedSpendPercentage: Math.round(managedSpendPercentage * 100) / 100,
    potentialSavings: Math.round(potentialSavings * 100) / 100,
    categoryBreakdown,
    supplierConcentration: Math.round(supplierConcentration * 100) / 100,
    tailSpendPercentage: Math.round(tailSpendPercentage * 100) / 100,
    maverickSpendAmount: Math.round(maverickSpendAmount * 100) / 100,
  };
}

/**
 * Calculate forecast accuracy metrics
 */
export function calculateForecastMetrics(
  actual: number[],
  predicted: number[]
): ForecastMetrics {
  if (actual.length !== predicted.length || actual.length === 0) {
    return { mape: 0, rmse: 0, mae: 0, bias: 0 };
  }

  const n = actual.length;
  let mapeSum = 0;
  let rmseSum = 0;
  let maeSum = 0;
  let biasSum = 0;

  for (let i = 0; i < n; i++) {
    const a = actual[i];
    const p = predicted[i];
    
    if (a !== 0) {
      mapeSum += Math.abs((a - p) / a);
    }
    rmseSum += Math.pow(a - p, 2);
    maeSum += Math.abs(a - p);
    biasSum += (p - a);
  }

  return {
    mape: Math.round((mapeSum / n) * 10000) / 100,
    rmse: Math.round(Math.sqrt(rmseSum / n) * 10000) / 10000,
    mae: Math.round((maeSum / n) * 10000) / 10000,
    bias: Math.round((biasSum / n) * 10000) / 10000,
  };
}

/**
 * Identify savings opportunities from spend data
 */
export function identifySavingsOpportunities(
  categorySpend: Record<string, number>,
  supplierSpend: Record<string, number>,
  benchmarks: Record<string, { avgPrice: number; bestPrice: number }>
): SavingsOpportunity[] {
  const opportunities: SavingsOpportunity[] = [];
  const totalSpend = Object.values(categorySpend).reduce((a, b) => a + b, 0);

  for (const [category, spend] of Object.entries(categorySpend)) {
    const benchmark = benchmarks[category];
    if (!benchmark) continue;

    const savingsPercentage = ((benchmark.avgPrice - benchmark.bestPrice) / benchmark.avgPrice) * 100;
    const potentialSavings = spend * (savingsPercentage / 100);

    if (potentialSavings > 1000 && savingsPercentage > 5) { // Minimum thresholds
      opportunities.push({
        category,
        currentSpend: spend,
        potentialSavings: Math.round(potentialSavings * 100) / 100,
        savingsPercentage: Math.round(savingsPercentage * 100) / 100,
        confidence: Math.min(95, 50 + (spend / totalSpend) * 50),
        effort: potentialSavings > 50000 ? 'high' : potentialSavings > 10000 ? 'medium' : 'low',
        description: `Negotiate better rates for ${category} - benchmark shows ${savingsPercentage.toFixed(1)}% gap`,
      });
    }
  }

  return opportunities.sort((a, b) => b.potentialSavings - a.potentialSavings);
}

/**
 * Calculate procurement ROI for initiatives
 */
export function calculateProcurementROI(
  investment: number,
  annualSavings: number,
  years: number = 3,
  discountRate: number = 0.1
): { npv: number; roi: number; paybackMonths: number; irr: number } {
  let npv = -investment;
  for (let year = 1; year <= years; year++) {
    npv += annualSavings / Math.pow(1 + discountRate, year);
  }

  const roi = investment > 0 ? (npv / investment) * 100 : 0;
  const paybackMonths = annualSavings > 0 ? Math.round((investment / annualSavings) * 12) : Infinity;

  // Simplified IRR calculation (approximation)
  const irr = annualSavings > 0 ? Math.min(1, annualSavings / investment) * 100 : 0;

  return {
    npv: Math.round(npv * 100) / 100,
    roi: Math.round(roi * 100) / 100,
    paybackMonths,
    irr: Math.round(irr * 100) / 100,
  };
}

/**
 * Calculate contract utilization rate
 */
export function calculateContractUtilization(
  contractedVolume: number,
  actualVolume: number,
  contractedValue: number,
  actualValue: number
): { volumeUtilization: number; valueUtilization: number; leakage: number } {
  const volumeUtilization = contractedVolume > 0 ? (actualVolume / contractedVolume) * 100 : 0;
  const valueUtilization = contractedValue > 0 ? (actualValue / contractedValue) * 100 : 0;
  const leakage = contractedValue > 0 ? ((contractedValue - actualValue) / contractedValue) * 100 : 0;

  return {
    volumeUtilization: Math.round(volumeUtilization * 100) / 100,
    valueUtilization: Math.round(valueUtilization * 100) / 100,
    leakage: Math.round(leakage * 100) / 100,
  };
}

/**
 * Calculate category maturity score
 */
export function calculateCategoryMaturity(
  factors: {
    contractCoverage: number;      // % of spend under contract
    supplierCount: number;         // Number of qualified suppliers
    spendVisibility: number;       // % of spend with detailed data
    processStandardization: number; // 0-100 score
    technologyEnablement: number;   // 0-100 score
    talentCapability: number;       // 0-100 score
  }
): { score: number; level: 'initial' | 'developing' | 'defined' | 'managed' | 'optimized' } {
  const weights = {
    contractCoverage: 0.25,
    supplierCount: 0.15,
    spendVisibility: 0.20,
    processStandardization: 0.15,
    technologyEnablement: 0.15,
    talentCapability: 0.10,
  };

  // Normalize supplier count (more suppliers = better up to a point)
  const normalizedSuppliers = Math.min(100, factors.supplierCount * 10);

  const score = 
    factors.contractCoverage * weights.contractCoverage +
    normalizedSuppliers * weights.supplierCount +
    factors.spendVisibility * weights.spendVisibility +
    factors.processStandardization * weights.processStandardization +
    factors.technologyEnablement * weights.technologyEnablement +
    factors.talentCapability * weights.talentCapability;

  let level: 'initial' | 'developing' | 'defined' | 'managed' | 'optimized';
  if (score >= 80) level = 'optimized';
  else if (score >= 60) level = 'managed';
  else if (score >= 40) level = 'defined';
  else if (score >= 20) level = 'developing';
  else level = 'initial';

  return {
    score: Math.round(score * 100) / 100,
    level,
  };
}

/**
 * Exponential smoothing for demand forecasting
 */
export function exponentialSmoothing(
  data: number[],
  alpha: number = 0.3,
  beta: number = 0.1,
  gamma: number = 0.1,
  seasonLength: number = 12
): { level: number; trend: number; seasonal: number[]; forecast: number[] } {
  if (data.length < seasonLength * 2) {
    throw new Error('Insufficient data for seasonal exponential smoothing');
  }

  const n = data.length;
  const seasonal = new Array(seasonLength).fill(0);
  let level = data[0];
  let trend = 0;

  // Initialize seasonal indices
  const seasonAverages = new Array(seasonLength).fill(0);
  const seasonCounts = new Array(seasonLength).fill(0);
  
  for (let i = 0; i < n; i++) {
    const seasonIdx = i % seasonLength;
    seasonAverages[seasonIdx] += data[i];
    seasonCounts[seasonIdx]++;
  }
  
  for (let i = 0; i < seasonLength; i++) {
    seasonal[i] = seasonCounts[i] > 0 ? seasonAverages[i] / seasonCounts[i] : 1;
  }

  // Normalize seasonal indices
  const avgSeasonal = seasonal.reduce((a, b) => a + b, 0) / seasonLength;
  for (let i = 0; i < seasonLength; i++) {
    seasonal[i] /= avgSeasonal;
  }

  // Fit model
  for (let i = 0; i < n; i++) {
    const seasonIdx = i % seasonLength;
    const prevLevel = level;
    level = alpha * (data[i] / seasonal[seasonIdx]) + (1 - alpha) * (prevLevel + trend);
    trend = beta * (level - prevLevel) + (1 - beta) * trend;
    seasonal[seasonIdx] = gamma * (data[i] / level) + (1 - gamma) * seasonal[seasonIdx];
  }

  // Generate forecast
  const forecast: number[] = [];
  for (let h = 1; h <= seasonLength; h++) {
    const seasonIdx = (n + h - 1) % seasonLength;
    forecast.push((level + h * trend) * seasonal[seasonIdx]);
  }

  return { level, trend, seasonal, forecast };
}

/**
 * Calculate price elasticity impact
 */
export function calculatePriceElasticityImpact(
  currentPrice: number,
  proposedPrice: number,
  currentVolume: number,
  elasticity: number
): { newVolume: number; revenueChange: number; volumeChangePercent: number } {
  const priceChangePercent = ((proposedPrice - currentPrice) / currentPrice) * 100;
  const volumeChangePercent = -elasticity * priceChangePercent;
  const newVolume = currentVolume * (1 + volumeChangePercent / 100);
  
  const currentRevenue = currentPrice * currentVolume;
  const newRevenue = proposedPrice * newVolume;
  const revenueChange = newRevenue - currentRevenue;

  return {
    newVolume: Math.round(newVolume * 100) / 100,
    revenueChange: Math.round(revenueChange * 100) / 100,
    volumeChangePercent: Math.round(volumeChangePercent * 100) / 100,
  };
}

/**
 * Calculate total cost of ownership (TCO) comparison
 */
export function calculateTCO(
  options: Array<{
    name: string;
    unitPrice: number;
    annualVolume: number;
    setupCost: number;
    maintenanceCost: number;
    trainingCost: number;
    disposalCost: number;
    lifespanYears: number;
    riskCost: number;
  }>
): Array<{ name: string; totalCost: number; annualizedCost: number; breakdown: Record<string, number> }> {
  return options.map(opt => {
    const acquisitionCost = opt.unitPrice * opt.annualVolume * opt.lifespanYears;
    const totalCost = acquisitionCost + opt.setupCost + 
      (opt.maintenanceCost * opt.lifespanYears) + opt.trainingCost + 
      opt.disposalCost + (opt.riskCost * opt.lifespanYears);
    const annualizedCost = totalCost / opt.lifespanYears;

    return {
      name: opt.name,
      totalCost: Math.round(totalCost * 100) / 100,
      annualizedCost: Math.round(annualizedCost * 100) / 100,
      breakdown: {
        acquisition: Math.round(acquisitionCost * 100) / 100,
        setup: opt.setupCost,
        maintenance: Math.round(opt.maintenanceCost * opt.lifespanYears * 100) / 100,
        training: opt.trainingCost,
        disposal: opt.disposalCost,
        risk: Math.round(opt.riskCost * opt.lifespanYears * 100) / 100,
      },
    };
  }).sort((a, b) => a.totalCost - b.totalCost);
}