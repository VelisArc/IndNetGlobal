/**
 * AI Agent Marketplace Mathematical Utilities
 * Advanced algorithms for ranking, recommendation, pricing, and analytics
 */

export interface RankingFactors {
  downloads: number;
  installs: number;
  rating: number;
  reviewCount: number;
  recencyDays: number;
  verificationStatus: boolean;
  featuredStatus: boolean;
}

export interface RecommendationScore {
  itemId: string;
  score: number;
  factors: {
    contentSimilarity: number;
    collaborativeFiltering: number;
    popularity: number;
    recency: number;
    categoryMatch: number;
  };
}

export interface PricingOptimization {
  suggestedPrice: number;
  priceElasticity: number;
  revenueProjection: {
    monthly: number;
    yearly: number;
  };
  optimalTier: string;
}

export interface MarketplaceMetrics {
  totalItems: number;
  publishedItems: number;
  totalRevenue: number;
  averageRating: number;
  conversionRate: number;
  churnRate: number;
  ltv: number; // Lifetime Value
  cac: number; // Customer Acquisition Cost
}

/**
 * Calculate item ranking score using weighted factors
 * Based on Google Play/App Store ranking algorithms
 */
export function calculateRankingScore(factors: RankingFactors): number {
  const weights = {
    downloads: 0.25,
    installs: 0.20,
    rating: 0.25,
    reviewCount: 0.10,
    recency: 0.10,
    verification: 0.05,
    featured: 0.05,
  };

  // Normalize each factor to 0-1 scale
  const normalizedDownloads = Math.min(factors.downloads / 10000, 1);
  const normalizedInstalls = Math.min(factors.installs / 5000, 1);
  const normalizedRating = factors.rating / 5;
  const normalizedReviews = Math.min(factors.reviewCount / 100, 1);
  const normalizedRecency = Math.max(0, 1 - factors.recencyDays / 365);
  const verificationScore = factors.verificationStatus ? 1 : 0;
  const featuredScore = factors.featuredStatus ? 1 : 0;

  const score =
    weights.downloads * normalizedDownloads +
    weights.installs * normalizedInstalls +
    weights.rating * normalizedRating +
    weights.reviewCount * normalizedReviews +
    weights.recency * normalizedRecency +
    weights.verification * verificationScore +
    weights.featured * featuredScore;

  return Math.round(score * 10000) / 10000; // 4 decimal places
}

/**
 * Calculate trending score based on recent velocity
 */
export function calculateTrendingScore(
  currentMetrics: { installs: number; views: number; downloads: number },
  previousMetrics: { installs: number; views: number; downloads: number },
  timeWindowHours: number = 24,
): number {
  const installVelocity = (currentMetrics.installs - previousMetrics.installs) / timeWindowHours;
  const viewVelocity = (currentMetrics.views - previousMetrics.views) / timeWindowHours;
  const downloadVelocity = (currentMetrics.downloads - previousMetrics.downloads) / timeWindowHours;

  // Weighted velocity score
  const score = installVelocity * 0.5 + viewVelocity * 0.2 + downloadVelocity * 0.3;

  // Apply logarithmic scaling to prevent extreme values
  return score > 0 ? Math.log1p(score) : 0;
}

/**
 * Calculate personalized recommendation score using hybrid approach
 */
export function calculateRecommendationScore(
  userProfile: {
    installedTypes: string[];
    installedCategories: string[];
    preferredPriceRange: { min: number; max: number };
    ratingHistory: Array<{ itemId: string; rating: number }>;
  },
  item: {
    id: string;
    type: string;
    category: string;
    price: number;
    licenseType: string;
    averageRating: number;
    tags: string[];
  },
  collaborativeData: {
    similarUsers: Array<{ userId: string; similarity: number; installedItems: string[] }>;
    itemSimilarities: Array<{ itemId: string; similarity: number }>;
  },
): RecommendationScore {
  // Content-based filtering
  const typeMatch = userProfile.installedTypes.includes(item.type) ? 1 : 0;
  const categoryMatch = userProfile.installedCategories.includes(item.category) ? 1 : 0;
  const priceMatch = item.price >= userProfile.preferredPriceRange.min &&
    item.price <= userProfile.preferredPriceRange.max ? 1 : 0;

  const contentSimilarity = (typeMatch * 0.4 + categoryMatch * 0.4 + priceMatch * 0.2);

  // Collaborative filtering
  let collaborativeScore = 0;
  if (collaborativeData.similarUsers.length > 0) {
    const relevantUsers = collaborativeData.similarUsers.filter(u =>
      u.installedItems.includes(item.id),
    );
    if (relevantUsers.length > 0) {
      collaborativeScore = relevantUsers.reduce((sum, u) => sum + u.similarity, 0) / relevantUsers.length;
    }
  }

  // Item-item collaborative filtering
  let itemSimilarityScore = 0;
  if (collaborativeData.itemSimilarities.length > 0) {
    const userItems = userProfile.ratingHistory.map(r => r.itemId);
    const relevantSimilarities = collaborativeData.itemSimilarities.filter(s =>
      userItems.includes(s.itemId),
    );
    if (relevantSimilarities.length > 0) {
      itemSimilarityScore = relevantSimilarities.reduce((sum, s) => sum + s.similarity, 0) / relevantSimilarities.length;
    }
  }

  collaborativeScore = (collaborativeScore + itemSimilarityScore) / 2;

  // Popularity signal
  const popularity = Math.min(item.averageRating / 5, 1);

  // Recency signal (would need item creation date)
  const recency = 0.5; // Placeholder

  // Category match boost
  const categoryBoost = categoryMatch ? 1.2 : 1.0;

  const finalScore = (
    contentSimilarity * 0.35 +
    collaborativeScore * 0.35 +
    popularity * 0.15 +
    recency * 0.15
  ) * categoryBoost;

  return {
    itemId: item.id,
    score: Math.round(finalScore * 10000) / 10000,
    factors: {
      contentSimilarity: Math.round(contentSimilarity * 10000) / 10000,
      collaborativeFiltering: Math.round(collaborativeScore * 10000) / 10000,
      popularity: Math.round(popularity * 10000) / 10000,
      recency: Math.round(recency * 10000) / 10000,
      categoryMatch: categoryMatch ? 1 : 0,
    },
  };
}

/**
 * Optimize pricing using price elasticity modeling
 */
export function optimizePricing(
  historicalData: Array<{
    price: number;
    sales: number;
    revenue: number;
    period: string;
  }>,
  currentPrice: number,
  costStructure: {
    fixedCost: number;
    variableCostPerUnit: number;
  },
  marketFactors: {
    competitorPrices: number[];
    marketSize: number;
    priceSensitivity: number; // 0-1 scale
  },
): PricingOptimization {
  // Calculate price elasticity from historical data
  let totalElasticity = 0;
  let validPoints = 0;

  for (let i = 1; i < historicalData.length; i++) {
    const prev = historicalData[i - 1];
    const curr = historicalData[i];

    if (prev.price > 0 && curr.price > 0 && prev.sales > 0 && curr.sales > 0) {
      const priceChange = (curr.price - prev.price) / prev.price;
      const demandChange = (curr.sales - prev.sales) / prev.sales;

      if (priceChange !== 0) {
        const elasticity = demandChange / priceChange;
        totalElasticity += elasticity;
        validPoints++;
      }
    }
  }

  const avgElasticity = validPoints > 0 ? totalElasticity / validPoints : -1.5; // Default elasticity

  // Adjust for market factors
  const adjustedElasticity = avgElasticity * (1 + marketFactors.priceSensitivity * 0.5);

  // Calculate optimal price using marginal revenue = marginal cost
  // For linear demand: P = a - bQ, MR = a - 2bQ
  // Optimal where MR = MC
  const avgPrice = historicalData.reduce((sum, d) => sum + d.price, 0) / historicalData.length;
  const avgSales = historicalData.reduce((sum, d) => sum + d.sales, 0) / historicalData.length;

  // Estimate demand curve parameters
  const b = -adjustedElasticity * avgSales / avgPrice;
  const a = avgPrice + b * avgSales;

  // Marginal cost
  const mc = costStructure.variableCostPerUnit;

  // Optimal price: P* = (a + MC) / 2
  const optimalPrice = (a + mc) / 2;

  // Constrain to reasonable bounds
  const minPrice = costStructure.variableCostPerUnit * 1.2; // 20% margin minimum
  const maxPrice = Math.max(...marketFactors.competitorPrices) * 1.5; // 50% above highest competitor

  const suggestedPrice = Math.max(minPrice, Math.min(optimalPrice, maxPrice));

  // Revenue projections
  const projectedSales = a - b * suggestedPrice;
  const monthlyRevenue = projectedSales * suggestedPrice;
  const yearlyRevenue = monthlyRevenue * 12;

  // Determine optimal tier
  const tiers = ['basic', 'pro', 'enterprise'];
  const optimalTier = suggestedPrice > maxPrice * 0.7 ? 'enterprise' :
    suggestedPrice > maxPrice * 0.4 ? 'pro' : 'basic';

  return {
    suggestedPrice: Math.round(suggestedPrice * 100) / 100,
    priceElasticity: Math.round(adjustedElasticity * 100) / 100,
    revenueProjection: {
      monthly: Math.round(monthlyRevenue * 100) / 100,
      yearly: Math.round(yearlyRevenue * 100) / 100,
    },
    optimalTier,
  };
}

/**
 * Calculate marketplace health metrics
 */
export function calculateMarketplaceMetrics(
  items: Array<{
    status: string;
    price: number;
    licenseType: string;
    installCount: number;
    downloadCount: number;
    averageRating: number;
    reviewCount: number;
    createdAt: Date;
  }>,
  purchases: Array<{
    amount: number;
    status: string;
    createdAt: Date;
    organizationId: string;
  }>,
  installations: Array<{
    itemId: string;
    organizationId: string;
    status: string;
    installedAt: Date;
    uninstalledAt?: Date;
  }>,
): MarketplaceMetrics {
  const publishedItems = items.filter(i => i.status === 'published');
  const totalItems = items.length;

  const totalRevenue = purchases
    .filter(p => p.status === 'completed')
    .reduce((sum, p) => sum + p.amount, 0);

  const ratings = publishedItems.filter(i => i.reviewCount > 0).map(i => i.averageRating);
  const averageRating = ratings.length > 0
    ? ratings.reduce((sum, r) => sum + r, 0) / ratings.length
    : 0;

  // Conversion rate: installs / views (approximate using downloads)
  const totalDownloads = publishedItems.reduce((sum, i) => sum + i.downloadCount, 0);
  const totalInstalls = publishedItems.reduce((sum, i) => sum + i.installCount, 0);
  const conversionRate = totalDownloads > 0 ? totalInstalls / totalDownloads : 0;

  // Churn rate: uninstalls / active installations (monthly)
  const now = new Date();
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const activeInstallations = installations.filter(i =>
    i.status === 'active' && i.installedAt < monthAgo,
  ).length;
  const churnedInstallations = installations.filter(i =>
    i.status === 'uninstalled' && i.uninstalledAt && i.uninstalledAt > monthAgo,
  ).length;
  const churnRate = activeInstallations > 0 ? churnedInstallations / activeInstallations : 0;

  // LTV: Average revenue per user * average lifetime
  const uniqueOrgs = new Set(purchases.filter(p => p.status === 'completed').map(p => p.organizationId));
  const avgRevenuePerOrg = uniqueOrgs.size > 0
    ? totalRevenue / uniqueOrgs.size
    : 0;
  const avgLifetimeMonths = churnRate > 0 ? 1 / churnRate : 24; // Default 24 months
  const ltv = avgRevenuePerOrg * avgLifetimeMonths;

  // CAC: Simplified - would need marketing spend data
  const cac = uniqueOrgs.size > 0 ? totalRevenue * 0.3 / uniqueOrgs.size : 0; // Assume 30% of revenue is CAC

  return {
    totalItems,
    publishedItems: publishedItems.length,
    totalRevenue: Math.round(totalRevenue * 100) / 100,
    averageRating: Math.round(averageRating * 100) / 100,
    conversionRate: Math.round(conversionRate * 10000) / 10000,
    churnRate: Math.round(churnRate * 10000) / 10000,
    ltv: Math.round(ltv * 100) / 100,
    cac: Math.round(cac * 100) / 100,
  };
}

/**
 * Calculate Bayesian average rating (handles items with few reviews)
 */
export function calculateBayesianAverage(
  itemRating: number,
  itemReviewCount: number,
  globalAverageRating: number,
  globalAverageReviewCount: number,
  confidence: number = 10, // Minimum reviews for full confidence
): number {
  const weight = itemReviewCount / (itemReviewCount + confidence);
  return weight * itemRating + (1 - weight) * globalAverageRating;
}

/**
 * Calculate Wilson score interval for rating confidence
 */
export function calculateWilsonScore(
  positiveRatings: number,
  totalRatings: number,
  confidence: number = 0.95,
): { lower: number; upper: number; score: number } {
  if (totalRatings === 0) {
    return { lower: 0, upper: 1, score: 0.5 };
  }

  const z = confidence === 0.95 ? 1.96 : confidence === 0.99 ? 2.58 : 1.645;
  const p = positiveRatings / totalRatings;

  const denominator = 1 + z * z / totalRatings;
  const centre = p + z * z / (2 * totalRatings);
  const adjustment = z * Math.sqrt((p * (1 - p) + z * z / (4 * totalRatings)) / totalRatings);

  const lower = (centre - adjustment) / denominator;
  const upper = (centre + adjustment) / denominator;
  const score = (lower + upper) / 2;

  return { lower, upper, score };
}

/**
 * Detect fraudulent reviews using statistical anomalies
 */
export function detectFraudulentReviews(
  reviews: Array<{
    id: string;
    rating: number;
    userId: string;
    createdAt: Date;
    content?: string;
  }>,
  userActivity: Map<string, { reviewCount: number; avgRating: number; timeSpan: number }>,
): Array<{ reviewId: string; riskScore: number; reasons: string[] }> {
  const results: Array<{ reviewId: string; riskScore: number; reasons: string[] }> = [];

  // Calculate global stats
  const ratings = reviews.map(r => r.rating);
  const avgRating = ratings.reduce((a, b) => a + b, 0) / ratings.length;
  const ratingStdDev = Math.sqrt(
    ratings.reduce((sum, r) => sum + Math.pow(r - avgRating, 2), 0) / ratings.length,
  );

  for (const review of reviews) {
    const reasons: string[] = [];
    let riskScore = 0;

    // Check for extreme ratings
    if (review.rating === 1 || review.rating === 5) {
      const user = userActivity.get(review.userId);
      if (user) {
        const userExtremeRatio = user.reviewCount > 0
          ? Math.abs(user.avgRating - 3) / 2 // How far from neutral
          : 0;
        if (userExtremeRatio > 0.8) {
          reasons.push('User consistently gives extreme ratings');
          riskScore += 0.2;
        }
      }
    }

    // Check for rating deviation from global average
    const deviation = Math.abs(review.rating - avgRating);
    if (deviation > 2 * ratingStdDev) {
      reasons.push('Rating significantly deviates from global average');
      riskScore += 0.15;
    }

    // Check for review velocity (too many reviews in short time)
    const user = userActivity.get(review.userId);
    if (user && user.reviewCount > 10 && user.timeSpan < 24 * 60 * 60 * 1000) { // 10+ reviews in 24h
      reasons.push('Unusually high review velocity');
      riskScore += 0.25;
    }

    // Check for duplicate content patterns (simplified)
    if (review.content) {
      const similarReviews = reviews.filter(r =>
        r.id !== review.id &&
        r.content &&
        calculateTextSimilarity(r.content, review.content) > 0.8,
      );
      if (similarReviews.length > 0) {
        reasons.push('Content highly similar to other reviews');
        riskScore += 0.3;
      }
    }

    // Check for new accounts reviewing immediately
    // This would require account creation date

    results.push({
      reviewId: review.id,
      riskScore: Math.min(riskScore, 1),
      reasons,
    });
  }

  return results;
}

/**
 * Simple text similarity (Jaccard index on word sets)
 */
function calculateTextSimilarity(text1: string, text2: string): number {
  const words1 = new Set(text1.toLowerCase().split(/\s+/).filter(w => w.length > 2));
  const words2 = new Set(text2.toLowerCase().split(/\s+/).filter(w => w.length > 2));

  const intersection = new Set([...words1].filter(x => words2.has(x)));
  const union = new Set([...words1, ...words2]);

  return union.size > 0 ? intersection.size / union.size : 0;
}

/**
 * Calculate optimal inventory/stock for digital goods (license keys, etc.)
 */
export function calculateOptimalDigitalInventory(
  salesHistory: Array<{ period: string; sales: number }>,
  leadTimeDays: number = 0, // Instant for digital
  serviceLevel: number = 0.99,
  holdingCostRate: number = 0.01, // Per period
): { reorderPoint: number; orderQuantity: number; safetyStock: number } {
  // For digital goods, lead time is typically 0
  // But we calculate for license key pools or similar

  const sales = salesHistory.map(s => s.sales);
  const avgSales = sales.reduce((a, b) => a + b, 0) / sales.length;
  const stdDevSales = Math.sqrt(
    sales.reduce((sum, s) => sum + Math.pow(s - avgSales, 2), 0) / sales.length,
  );

  // Z-score for service level
  const z = serviceLevel >= 0.99 ? 2.33 : serviceLevel >= 0.95 ? 1.65 : 1.28;

  const safetyStock = z * stdDevSales * Math.sqrt(leadTimeDays / 30); // Monthly periods
  const reorderPoint = avgSales * (leadTimeDays / 30) + safetyStock;

  // EOQ (Economic Order Quantity) - adapted for digital
  const annualDemand = avgSales * 12;
  const orderCost = 10; // Fixed cost per batch
  const holdingCost = avgSales * holdingCostRate;

  const orderQuantity = holdingCost > 0
    ? Math.sqrt((2 * annualDemand * orderCost) / holdingCost)
    : annualDemand;

  return {
    reorderPoint: Math.ceil(reorderPoint),
    orderQuantity: Math.ceil(orderQuantity),
    safetyStock: Math.ceil(safetyStock),
  };
}

/**
 * A/B Testing statistical significance
 */
export function calculateABTestSignificance(
  control: { visitors: number; conversions: number },
  variant: { visitors: number; conversions: number },
): {
  pValue: number;
  significant: boolean;
  confidence: number;
  lift: number;
  controlRate: number;
  variantRate: number;
} {
  const controlRate = control.conversions / control.visitors;
  const variantRate = variant.conversions / variant.visitors;
  const lift = (variantRate - controlRate) / controlRate;

  // Pooled proportion
  const pooledRate = (control.conversions + variant.conversions) / (control.visitors + variant.visitors);
  const pooledSE = Math.sqrt(pooledRate * (1 - pooledRate) * (1 / control.visitors + 1 / variant.visitors));

  // Z-score
  const z = (variantRate - controlRate) / pooledSE;

  // Two-tailed p-value
  const pValue = 2 * (1 - normalCDF(Math.abs(z)));

  return {
    pValue,
    significant: pValue < 0.05,
    confidence: 1 - pValue,
    lift,
    controlRate,
    variantRate,
  };
}

/**
 * Normal CDF approximation
 */
function normalCDF(x: number): number {
  // Abramowitz and Stegun approximation
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp(-x * x / 2);
  const prob = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - prob : prob;
}

/**
 * Aggregate rating statistics for a set of reviews.
 * Returns the Bayesian-smoothed average plus distribution details used to
 * populate template analytics.
 */
export class AiAgentMarketplaceMath {
  static calculateRating(
    reviews: Array<{
      rating: number;
      helpful?: number;
      createdAt?: Date;
      verified?: boolean;
    }>,
  ): {
    average: number;
    totalReviews: number;
    weightedRating: number;
    distribution: Record<number, number>;
    verifiedPercentage: number;
  } {
    const totalReviews = reviews.length;
    const distribution: Record<number, number> = {};
    let sum = 0;
    let weightedSum = 0;
    let helpfulTotal = 0;
    let verifiedCount = 0;

    for (const review of reviews) {
      const rating = Number(review.rating) || 0;
      const helpful = Number(review.helpful) || 0;
      sum += rating;
      weightedSum += rating * (1 + helpful);
      helpfulTotal += helpful;
      if (review.verified) verifiedCount += 1;
      const bucket = Math.min(5, Math.max(1, Math.round(rating)));
      distribution[bucket] = (distribution[bucket] || 0) + 1;
    }

    if (totalReviews === 0) {
      return {
        average: 0,
        totalReviews: 0,
        weightedRating: 0,
        distribution: {},
        verifiedPercentage: 0,
      };
    }

    // Bayesian smoothing towards a neutral 3.5 prior
    const prior = 3.5;
    const priorWeight = 5;
    const smoothed = (sum + prior * priorWeight) / (totalReviews + priorWeight);

    return {
      average: Math.round(smoothed * 100) / 100,
      totalReviews,
      weightedRating: helpfulTotal > 0
        ? Math.round((weightedSum / helpfulTotal) * 100) / 100
        : Math.round((sum / totalReviews) * 100) / 100,
      distribution,
      verifiedPercentage: Math.round((verifiedCount / totalReviews) * 1000) / 10,
    };
  }

  static calculateInstallationMetrics(
    installations: Array<{
      status: string;
      createdAt?: Date;
      activatedAt?: Date;
      lastExecutedAt?: Date;
      organizationSize?: string;
      region?: string;
      category?: string;
    }>,
  ): {
    totalInstallations: number;
    activeInstallations: number;
    inactiveInstallations: number;
    failedInstallations: number;
    activationRate: number;
    averageActivationTimeHours: number;
    byRegion: Record<string, number>;
  } {
    const totalInstallations = installations.length;
    const activeInstallations = installations.filter((i) => i.status === 'active').length;
    const inactiveInstallations = installations.filter((i) => i.status === 'inactive').length;
    const failedInstallations = installations.filter((i) => i.status === 'failed').length;

    let activationTimeSum = 0;
    let activationTimeCount = 0;
    const byRegion: Record<string, number> = {};

    for (const installation of installations) {
      if (installation.region) {
        byRegion[installation.region] = (byRegion[installation.region] || 0) + 1;
      }
      if (installation.activatedAt && installation.createdAt) {
        activationTimeSum +=
          (new Date(installation.activatedAt).getTime() - new Date(installation.createdAt).getTime()) /
          (1000 * 60 * 60);
        activationTimeCount += 1;
      }
    }

    return {
      totalInstallations,
      activeInstallations,
      inactiveInstallations,
      failedInstallations,
      activationRate: totalInstallations > 0 ? activeInstallations / totalInstallations : 0,
      averageActivationTimeHours:
        activationTimeCount > 0
          ? Math.round((activationTimeSum / activationTimeCount) * 100) / 100
          : 0,
      byRegion,
    };
  }

  static calculateExecutionMetrics(
    executions: Array<{
      status: string;
      duration?: number;
      cost?: number;
      cpuTime?: number;
      memoryPeak?: number;
      networkIn?: number;
      networkOut?: number;
      errorCode?: string;
      createdAt?: Date;
    }>,
  ): {
    totalExecutions: number;
    successfulExecutions: number;
    failedExecutions: number;
    successRate: number;
    averageExecutionTime: number;
    totalCost: number;
    averageCpuTime: number;
    peakMemory: number;
    errorCodes: Record<string, number>;
  } {
    const totalExecutions = executions.length;
    const successfulExecutions = executions.filter((e) => e.status === 'completed').length;
    const failedExecutions = executions.filter(
      (e) => e.status === 'failed' || e.status === 'error',
    ).length;

    const durationSum = executions.reduce((sum, e) => sum + (Number(e.duration) || 0), 0);
    const cpuSum = executions.reduce((sum, e) => sum + (Number(e.cpuTime) || 0), 0);
    const totalCost = executions.reduce((sum, e) => sum + (Number(e.cost) || 0), 0);
    const peakMemory = executions.reduce((max, e) => Math.max(max, Number(e.memoryPeak) || 0), 0);
    const errorCodes: Record<string, number> = {};

    for (const execution of executions) {
      if (execution.errorCode) {
        errorCodes[execution.errorCode] = (errorCodes[execution.errorCode] || 0) + 1;
      }
    }

    return {
      totalExecutions,
      successfulExecutions,
      failedExecutions,
      successRate: totalExecutions > 0 ? successfulExecutions / totalExecutions : 0,
      averageExecutionTime: totalExecutions > 0 ? Math.round((durationSum / totalExecutions) * 100) / 100 : 0,
      totalCost: Math.round(totalCost * 100) / 100,
      averageCpuTime: totalExecutions > 0 ? Math.round((cpuSum / totalExecutions) * 100) / 100 : 0,
      peakMemory,
      errorCodes,
    };
  }
}

/**
 * Calculate cohort retention
 */
export function calculateCohortRetention(
  cohorts: Array<{
    cohortDate: Date;
    users: Array<{ userId: string; activityDates: Date[] }>;
  }>,
  maxPeriods: number = 12,
): Array<{ period: number; retentionRate: number; userCount: number }> {
  const results: Array<{ period: number; retentionRate: number; userCount: number }> = [];

  for (let period = 0; period <= maxPeriods; period++) {
    let totalUsers = 0;
    let retainedUsers = 0;

    for (const cohort of cohorts) {
      const periodStart = new Date(cohort.cohortDate);
      periodStart.setMonth(periodStart.getMonth() + period);
      const periodEnd = new Date(periodStart);
      periodEnd.setMonth(periodEnd.getMonth() + 1);

      const cohortUsers = cohort.users.length;
      totalUsers += cohortUsers;

      const retained = cohort.users.filter(user =>
        user.activityDates.some(d => d >= periodStart && d < periodEnd),
      ).length;

      retainedUsers += retained;
    }

    results.push({
      period,
      retentionRate: totalUsers > 0 ? retainedUsers / totalUsers : 0,
      userCount: totalUsers,
    });
  }

  return results;
}