/**
 * Pure math utilities for AI Procurement Negotiation
 * All functions are pure, deterministic, and extensively tested
 */

export interface PricePoint {
  price: number;
  volume?: number;
  weight?: number;
}

export interface ConcessionAnalysis {
  originalValue: number;
  newValue: number;
  absoluteChange: number;
  percentageChange: number;
  direction: 'increase' | 'decrease';
}

export interface NegotiationPosition {
  min: number;
  target: number;
  max: number;
  current: number;
}

export interface ZOPA {
  exists: boolean;
  buyerRange: { min: number; max: number };
  supplierRange: { min: number; max: number };
  overlapRange?: { min: number; max: number };
  overlapSize?: number;
}

export interface ConcessionPlan {
  rounds: Array<{
    round: number;
    position: number;
    concession: number;
    cumulativeConcession: number;
    rationale: string;
  }>;
  finalPosition: number;
}

/**
 * Calculate weighted average price from multiple data points
 */
export function calculateWeightedAveragePrice(points: PricePoint[]): number {
  if (points.length === 0) return 0;
  
  let totalWeight = 0;
  let weightedSum = 0;
  
  for (const point of points) {
    const weight = point.weight ?? point.volume ?? 1;
    weightedSum += point.price * weight;
    totalWeight += weight;
  }
  
  return totalWeight > 0 ? weightedSum / totalWeight : 0;
}

/**
 * Calculate price variance and standard deviation
 */
export function calculatePriceStatistics(prices: number[]): {
  mean: number;
  median: number;
  variance: number;
  stdDev: number;
  min: number;
  max: number;
  range: number;
  coefficientOfVariation: number;
} {
  if (prices.length === 0) {
    return { mean: 0, median: 0, variance: 0, stdDev: 0, min: 0, max: 0, range: 0, coefficientOfVariation: 0 };
  }
  
  const sorted = [...prices].sort((a, b) => a - b);
  const n = sorted.length;
  const mean = sorted.reduce((sum, p) => sum + p, 0) / n;
  const median = n % 2 === 0 
    ? (sorted[n / 2 - 1] + sorted[n / 2]) / 2 
    : sorted[Math.floor(n / 2)];
  const variance = sorted.reduce((sum, p) => sum + Math.pow(p - mean, 2), 0) / n;
  const stdDev = Math.sqrt(variance);
  const min = sorted[0];
  const max = sorted[n - 1];
  const range = max - min;
  const coefficientOfVariation = mean !== 0 ? (stdDev / mean) * 100 : 0;
  
  return { mean, median, variance, stdDev, min, max, range, coefficientOfVariation };
}

/**
 * Calculate concession analysis between two values
 */
export function analyzeConcession(originalValue: number, newValue: number): ConcessionAnalysis {
  const absoluteChange = newValue - originalValue;
  const percentageChange = originalValue !== 0 ? (absoluteChange / originalValue) * 100 : 0;
  
  return {
    originalValue,
    newValue,
    absoluteChange,
    percentageChange: Math.round(percentageChange * 100) / 100,
    direction: absoluteChange > 0 ? 'increase' : absoluteChange < 0 ? 'decrease' : 'increase',
  };
}

/**
 * Calculate Zone of Possible Agreement (ZOPA)
 */
export function calculateZOPA(
  buyerMin: number,
  buyerMax: number,
  supplierMin: number,
  supplierMax: number
): ZOPA {
  // Ensure proper ordering
  const bMin = Math.min(buyerMin, buyerMax);
  const bMax = Math.max(buyerMin, buyerMax);
  const sMin = Math.min(supplierMin, supplierMax);
  const sMax = Math.max(supplierMin, supplierMax);
  
  // For price negotiations: buyer wants lower, supplier wants higher
  // ZOPA exists if buyer's max >= supplier's min
  const overlapMin = Math.max(bMin, sMin);
  const overlapMax = Math.min(bMax, sMax);
  const exists = overlapMin <= overlapMax;
  
  return {
    exists,
    buyerRange: { min: bMin, max: bMax },
    supplierRange: { min: sMin, max: sMax },
    overlapRange: exists ? { min: overlapMin, max: overlapMax } : undefined,
    overlapSize: exists ? overlapMax - overlapMin : undefined,
  };
}

/**
 * Calculate optimal opening anchor position
 */
export function calculateOpeningAnchor(
  targetPrice: number,
  marketPrice: number,
  aggressiveness: 'conservative' | 'moderate' | 'aggressive' = 'moderate',
  historicalDiscount?: number
): number {
  const multipliers = {
    conservative: 0.95,
    moderate: 0.85,
    aggressive: 0.75,
  };
  
  const multiplier = multipliers[aggressiveness];
  let anchor = targetPrice * multiplier;
  
  // Adjust based on market price
  if (marketPrice > 0) {
    const marketRatio = targetPrice / marketPrice;
    if (marketRatio < 0.8) {
      // Target is well below market - be less aggressive
      anchor = targetPrice * (multiplier + 0.1);
    } else if (marketRatio > 1.2) {
      // Target is above market - be more aggressive
      anchor = targetPrice * (multiplier - 0.05);
    }
  }
  
  // Adjust based on historical discount
  if (historicalDiscount !== undefined && historicalDiscount > 0) {
    const expectedPrice = marketPrice * (1 - historicalDiscount / 100);
    anchor = Math.min(anchor, expectedPrice * 0.95);
  }
  
  return Math.round(anchor * 100) / 100;
}

/**
 * Generate concession plan for a negotiation
 */
export function generateConcessionPlan(
  openingPosition: number,
  targetPosition: number,
  walkAwayPosition: number,
  maxRounds: number,
  strategy: 'gradual' | 'anchored' | 'reciprocal' | 'principled' = 'gradual'
): ConcessionPlan {
  const totalConcession = openingPosition - targetPosition;
  const maxConcession = openingPosition - walkAwayPosition;
  const availableConcession = Math.min(totalConcession, maxConcession);
  
  const rounds: ConcessionPlan['rounds'] = [];
  let cumulativeConcession = 0;
  let currentPosition = openingPosition;
  
  for (let round = 1; round <= maxRounds; round++) {
    let concession = 0;
    let rationale = '';
    
    switch (strategy) {
      case 'gradual':
        // Even distribution with slightly larger early concessions
        const remainingRounds = maxRounds - round + 1;
        const baseConcession = availableConcession / maxRounds;
        const frontLoadFactor = 1 + (0.2 * (maxRounds - round) / maxRounds);
        concession = Math.min(baseConcession * frontLoadFactor, availableConcession - cumulativeConcession);
        rationale = `Gradual concession round ${round} of ${maxRounds}`;
        break;
        
      case 'anchored':
        // Large initial concession, then minimal
        if (round === 1) {
          concession = availableConcession * 0.5;
          rationale = 'Anchoring concession to establish credibility';
        } else if (round === 2) {
          concession = availableConcession * 0.3;
          rationale = 'Secondary concession to show flexibility';
        } else {
          concession = Math.min(availableConcession * 0.1, availableConcession - cumulativeConcession);
          rationale = 'Minimal concession to close gap';
        }
        break;
        
      case 'reciprocal':
        // Match supplier concessions (simulated)
        const reciprocalRate = 0.8;
        concession = availableConcession / maxRounds * reciprocalRate;
        rationale = `Reciprocal concession matching expected supplier move`;
        break;
        
      case 'principled':
        // Based on objective criteria
        const principleConcession = availableConcession / maxRounds;
        concession = principleConcession;
        rationale = `Principled concession based on market data and fair value`;
        break;
    }
    
    concession = Math.max(0, Math.min(concession, availableConcession - cumulativeConcession));
    currentPosition -= concession;
    cumulativeConcession += concession;
    
    rounds.push({
      round,
      position: Math.round(currentPosition * 100) / 100,
      concession: Math.round(concession * 100) / 100,
      cumulativeConcession: Math.round(cumulativeConcession * 100) / 100,
      rationale,
    });
    
    if (cumulativeConcession >= availableConcession - 0.01 || currentPosition <= targetPosition) {
      break;
    }
  }
  
  return {
    rounds,
    finalPosition: Math.round(currentPosition * 100) / 100,
  };
}

/**
 * Calculate optimal counter-offer based on game theory
 */
export function calculateCounterOffer(
  currentOffer: number,
  ourPosition: NegotiationPosition,
  supplierPosition: NegotiationPosition,
  round: number,
  maxRounds: number,
  relationshipValue: number = 0.5
): {
  counterOffer: number;
  concession: number;
  rationale: string;
  confidence: number;
} {
  const zopa = calculateZOPA(
    ourPosition.min,
    ourPosition.max,
    supplierPosition.min,
    supplierPosition.max
  );
  
  if (!zopa.exists || !zopa.overlapRange) {
    return {
      counterOffer: ourPosition.current,
      concession: 0,
      rationale: 'No ZOPA - holding position',
      confidence: 0.1,
    };
  }
  
  const progress = round / maxRounds;
  const overlapMid = (zopa.overlapRange.min + zopa.overlapRange.max) / 2;
  
  // Adjust target based on relationship value
  const relationshipAdjustment = (relationshipValue - 0.5) * (ourPosition.target - ourPosition.min) * 0.2;
  const adjustedTarget = ourPosition.target + relationshipAdjustment;
  
  // Calculate concession based on round progress
  const totalNeededConcession = ourPosition.current - adjustedTarget;
  const idealConcession = totalNeededConcession * Math.min(progress * 1.2, 1);
  const actualConcession = Math.min(idealConcession, ourPosition.current - ourPosition.min);
  
  let counterOffer = ourPosition.current - actualConcession;
  
  // Ensure within bounds
  counterOffer = Math.max(ourPosition.min, Math.min(ourPosition.max, counterOffer));
  counterOffer = Math.max(zopa.overlapRange.min, Math.min(zopa.overlapRange.max, counterOffer));
  
  const concession = ourPosition.current - counterOffer;
  
  let rationale = '';
  if (round === 1) {
    rationale = 'Opening counter-offer anchored to market data';
  } else if (progress > 0.8) {
    rationale = 'Final rounds - moving toward target with minimal concession';
  } else {
    rationale = `Round ${round}: Calculated concession to progress toward target`;
  }
  
  const confidence = zopa.exists ? 0.7 + (0.2 * (1 - progress)) : 0.2;
  
  return {
    counterOffer: Math.round(counterOffer * 100) / 100,
    concession: Math.round(concession * 100) / 100,
    rationale,
    confidence: Math.round(confidence * 100) / 100,
  };
}

/**
 * Calculate price elasticity impact
 */
export function calculatePriceElasticity(
  basePrice: number,
  baseVolume: number,
  newPrice: number,
  elasticity: number = -1.5
): {
  predictedVolume: number;
  revenueImpact: number;
  volumeChangePercentage: number;
} {
  const priceChangePercentage = ((newPrice - basePrice) / basePrice) * 100;
  const volumeChangePercentage = priceChangePercentage * elasticity;
  const predictedVolume = baseVolume * (1 + volumeChangePercentage / 100);
  const baseRevenue = basePrice * baseVolume;
  const newRevenue = newPrice * predictedVolume;
  const revenueImpact = newRevenue - baseRevenue;
  
  return {
    predictedVolume: Math.max(0, Math.round(predictedVolume)),
    revenueImpact: Math.round(revenueImpact * 100) / 100,
    volumeChangePercentage: Math.round(volumeChangePercentage * 100) / 100,
  };
}

/**
 * Calculate Total Cost of Ownership (TCO)
 */
export function calculateTCO(params: {
  unitPrice: number;
  annualVolume: number;
  freightCostPerUnit?: number;
  dutyRate?: number;
  insuranceRate?: number;
  carryingCostRate?: number;
  averageInventoryDays?: number;
  qualityDefectRate?: number;
  reworkCostPerUnit?: number;
  paymentTermsDays?: number;
  costOfCapital?: number;
  warrantyCostPerUnit?: number;
  disposalCostPerUnit?: number;
}): {
  totalAnnualCost: number;
  costBreakdown: Record<string, number>;
  unitTCO: number;
} {
  const {
    unitPrice,
    annualVolume,
    freightCostPerUnit = 0,
    dutyRate = 0,
    insuranceRate = 0,
    carryingCostRate = 0.15,
    averageInventoryDays = 30,
    qualityDefectRate = 0,
    reworkCostPerUnit = 0,
    paymentTermsDays = 30,
    costOfCapital = 0.08,
    warrantyCostPerUnit = 0,
    disposalCostPerUnit = 0,
  } = params;
  
  const materialCost = unitPrice * annualVolume;
  const freightCost = (freightCostPerUnit || 0) * annualVolume;
  const dutyCost = materialCost * (dutyRate / 100);
  const insuranceCost = (materialCost + freightCost) * (insuranceRate / 100);
  
  const avgInventoryValue = (unitPrice * annualVolume * averageInventoryDays) / 365;
  const carryingCost = avgInventoryValue * carryingCostRate;
  
  const qualityCost = annualVolume * qualityDefectRate * (reworkCostPerUnit || unitPrice * 0.5);
  
  const cashFlowBenefit = materialCost * (costOfCapital / 365) * paymentTermsDays;
  
  const warrantyCost = warrantyCostPerUnit * annualVolume;
  const disposalCost = disposalCostPerUnit * annualVolume;
  
  const totalAnnualCost = 
    materialCost + 
    freightCost + 
    dutyCost + 
    insuranceCost + 
    carryingCost + 
    qualityCost - 
    cashFlowBenefit + 
    warrantyCost + 
    disposalCost;
  
  return {
    totalAnnualCost: Math.round(totalAnnualCost * 100) / 100,
    costBreakdown: {
      materialCost: Math.round(materialCost * 100) / 100,
      freightCost: Math.round(freightCost * 100) / 100,
      dutyCost: Math.round(dutyCost * 100) / 100,
      insuranceCost: Math.round(insuranceCost * 100) / 100,
      carryingCost: Math.round(carryingCost * 100) / 100,
      qualityCost: Math.round(qualityCost * 100) / 100,
      cashFlowBenefit: Math.round(cashFlowBenefit * 100) / 100,
      warrantyCost: Math.round(warrantyCost * 100) / 100,
      disposalCost: Math.round(disposalCost * 100) / 100,
    },
    unitTCO: Math.round((totalAnnualCost / annualVolume) * 100) / 100,
  };
}

/**
 * Calculate negotiation power index
 */
export function calculateNegotiationPowerIndex(factors: {
  buyerSpendShare: number; // 0-1
  supplierDependency: number; // 0-1
  alternativeSuppliers: number; // count
  switchingCost: number; // 0-1
  marketConcentration: number; // 0-1 (HHI normalized)
  informationAsymmetry: number; // 0-1
  relationshipStrength: number; // 0-1
  timePressure: number; // 0-1
}): {
  score: number;
  interpretation: 'very_strong' | 'strong' | 'balanced' | 'weak' | 'very_weak';
  factors: Record<string, number>;
} {
  const {
    buyerSpendShare,
    supplierDependency,
    alternativeSuppliers,
    switchingCost,
    marketConcentration,
    informationAsymmetry,
    relationshipStrength,
    timePressure,
  } = factors;
  
  // Normalize alternative suppliers (more = more power)
  const altSupplierScore = Math.min(alternativeSuppliers / 10, 1);
  
  const weights = {
    buyerSpendShare: 0.20,
    supplierDependency: -0.15, // Negative - supplier dependency reduces buyer power
    alternativeSuppliers: 0.20,
    switchingCost: -0.10, // Negative - high switching cost reduces power
    marketConcentration: -0.10, // Negative - concentrated market reduces power
    informationAsymmetry: -0.10, // Negative - asymmetry against buyer
    relationshipStrength: 0.05, // Slight positive
    timePressure: -0.10, // Negative - time pressure reduces power
  };
  
  const score = 
    buyerSpendShare * weights.buyerSpendShare +
    supplierDependency * weights.supplierDependency +
    altSupplierScore * weights.alternativeSuppliers +
    switchingCost * weights.switchingCost +
    marketConcentration * weights.marketConcentration +
    informationAsymmetry * weights.informationAsymmetry +
    relationshipStrength * weights.relationshipStrength +
    timePressure * weights.timePressure + 0.5; // Base 0.5
  
  const clampedScore = Math.max(0, Math.min(1, score));
  
  let interpretation: 'very_strong' | 'strong' | 'balanced' | 'weak' | 'very_weak';
  if (clampedScore >= 0.75) interpretation = 'very_strong';
  else if (clampedScore >= 0.6) interpretation = 'strong';
  else if (clampedScore >= 0.4) interpretation = 'balanced';
  else if (clampedScore >= 0.25) interpretation = 'weak';
  else interpretation = 'very_weak';
  
  return {
    score: Math.round(clampedScore * 100) / 100,
    interpretation,
    factors: {
      buyerSpendShare,
      supplierDependency,
      alternativeSuppliers: altSupplierScore,
      switchingCost,
      marketConcentration,
      informationAsymmetry,
      relationshipStrength,
      timePressure,
    },
  };
}

/**
 * Calculate optimal concession sequencing
 */
export function optimizeConcessionSequence(
  issues: Array<{
    id: string;
    name: string;
    valueToBuyer: number;
    valueToSupplier: number;
    buyerPriority: number; // 1-10
    supplierPriority: number; // 1-10
    concessionCost: number; // Cost to concede
  }>,
  maxTotalConcession: number
): Array<{
  issueId: string;
  sequence: number;
  recommendedConcession: number;
  tradeValue: number;
  rationale: string;
}> {
  // Calculate trade efficiency for each issue
  const scoredIssues = issues.map(issue => ({
    ...issue,
    tradeEfficiency: issue.valueToSupplier / (issue.concessionCost || 1),
    mutualValue: issue.valueToBuyer + issue.valueToSupplier,
    priorityGap: issue.supplierPriority - issue.buyerPriority, // Positive = supplier values more
  }));
  
  // Sort by trade efficiency (highest first) - concede on issues supplier values more
  scoredIssues.sort((a, b) => b.tradeEfficiency - a.tradeEfficiency);
  
  const sequence: Array<{
    issueId: string;
    sequence: number;
    recommendedConcession: number;
    tradeValue: number;
    rationale: string;
  }> = [];
  
  let remainingConcession = maxTotalConcession;
  
  scoredIssues.forEach((issue, index) => {
    if (remainingConcession <= 0) {
      sequence.push({
        issueId: issue.id,
        sequence: index + 1,
        recommendedConcession: 0,
        tradeValue: 0,
        rationale: 'Concession budget exhausted',
      });
      return;
    }
    
    const concession = Math.min(issue.concessionCost, remainingConcession);
    const tradeValue = issue.valueToSupplier * (concession / issue.concessionCost);
    
    sequence.push({
      issueId: issue.id,
      sequence: index + 1,
      recommendedConcession: Math.round(concession * 100) / 100,
      tradeValue: Math.round(tradeValue * 100) / 100,
      rationale: `High trade efficiency (${issue.tradeEfficiency.toFixed(2)}). Supplier priority: ${issue.supplierPriority}, Buyer priority: ${issue.buyerPriority}`,
    });
    
    remainingConcession -= concession;
  });
  
  return sequence;
}