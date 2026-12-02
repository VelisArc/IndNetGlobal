export interface PricingCalculation {
  basePrice: number;
  subscriptionPrice?: number;
  usagePrice?: number;
  tierPrices?: Record<string, number>;
  discounts: {
    volume: number;
    loyalty: number;
    promotional: number;
    partner: number;
  };
  taxes: {
    rate: number;
    amount: number;
    breakdown: Record<string, number>;
  };
  total: number;
  currency: string;
  period?: 'monthly' | 'yearly' | 'per_execution' | 'per_token';
}

export interface RatingCalculation {
  average: number;
  distribution: Record<number, number>;
  weightedAverage: number;
  bayesianAverage: number;
  wilsonScore: number;
  totalReviews: number;
  confidence: number;
  trends: {
    daily: Array<{ date: string; average: number; count: number }>;
    weekly: Array<{ week: string; average: number; count: number }>;
    monthly: Array<{ month: string; average: number; count: number }>;
  };
}

export interface InstallationMetrics {
  totalInstallations: number;
  activeInstallations: number;
  inactiveInstallations: number;
  churnRate: number;
  growthRate: number;
  activationRate: number;
  averageTimeToActivate: number;
  retention: {
    day1: number;
    day7: number;
    day30: number;
    day90: number;
  };
  byCategory: Record<string, number>;
  byRegion: Record<string, number>;
  byOrganizationSize: Record<string, number>;
}

export interface ExecutionMetrics {
  totalExecutions: number;
  successfulExecutions: number;
  failedExecutions: number;
  successRate: number;
  averageExecutionTime: number;
  medianExecutionTime: number;
  p95ExecutionTime: number;
  p99ExecutionTime: number;
  totalCost: number;
  averageCost: number;
  costPerExecution: number;
  throughput: {
    perSecond: number;
    perMinute: number;
    perHour: number;
    perDay: number;
  };
  errorBreakdown: Record<string, number>;
  latencyPercentiles: Record<string, number>;
  resourceUtilization: {
    cpu: number;
    memory: number;
    network: number;
    storage: number;
    gpu?: number;
  };
}

export interface RevenueMetrics {
  totalRevenue: number;
  recurringRevenue: number;
  oneTimeRevenue: number;
  usageRevenue: number;
  averageRevenuePerInstallation: number;
  averageRevenuePerExecution: number;
  churnedRevenue: number;
  expansionRevenue: number;
  netRevenueRetention: number;
  grossRevenueRetention: number;
  byPricingModel: Record<string, number>;
  byCategory: Record<string, number>;
  byRegion: Record<string, number>;
  trends: {
    daily: Array<{ date: string; revenue: number }>;
    weekly: Array<{ week: string; revenue: number }>;
    monthly: Array<{ month: string; revenue: number }>;
  };
}

export interface SearchRanking {
  relevanceScore: number;
  popularityScore: number;
  qualityScore: number;
  freshnessScore: number;
  personalizationScore: number;
  finalScore: number;
  factors: {
    textMatch: number;
    categoryMatch: number;
    tagMatch: number;
    ratingWeight: number;
    installCountWeight: number;
    recencyWeight: number;
    userHistoryWeight: number;
  };
}

export class AiAgentMarketplaceMath {
  static calculatePricing(
    basePrice: number,
    pricingModel: string,
    usage: number = 0,
    tier: string = 'default',
    discounts: Record<string, number> = {},
    taxRate: number = 0,
    currency: string = 'USD'
  ): PricingCalculation {
    let usagePrice = 0;
    let subscriptionPrice = 0;
    let tierPrices: Record<string, number> = {};

    switch (pricingModel) {
      case 'subscription':
        subscriptionPrice = basePrice;
        break;
      case 'usage_based':
        usagePrice = basePrice * usage;
        break;
      case 'freemium':
        subscriptionPrice = basePrice;
        usagePrice = basePrice * 0.1 * usage;
        break;
      case 'one_time':
        subscriptionPrice = basePrice;
        break;
      default:
        subscriptionPrice = 0;
        usagePrice = 0;
    }

    const volumeDiscount = discounts.volume || 0;
    const loyaltyDiscount = discounts.loyalty || 0;
    const promotionalDiscount = discounts.promotional || 0;
    const partnerDiscount = discounts.partner || 0;

    const subtotal =
      pricingModel === 'free'
        ? 0
        : pricingModel === 'subscription' || pricingModel === 'one_time'
          ? subscriptionPrice
          : pricingModel === 'usage_based'
            ? usagePrice
            : pricingModel === 'freemium'
              ? subscriptionPrice + usagePrice
              : basePrice;
    const totalDiscount = subtotal * (volumeDiscount + loyaltyDiscount + promotionalDiscount + partnerDiscount);
    const discountedSubtotal = subtotal - totalDiscount;
    const taxAmount = discountedSubtotal * taxRate;
    const total = discountedSubtotal + taxAmount;

    return {
      basePrice,
      subscriptionPrice,
      usagePrice,
      tierPrices,
      discounts: {
        volume: subtotal * volumeDiscount,
        loyalty: subtotal * loyaltyDiscount,
        promotional: subtotal * promotionalDiscount,
        partner: subtotal * partnerDiscount,
      },
      taxes: {
        rate: taxRate,
        amount: taxAmount,
        breakdown: { default: taxAmount },
      },
      total,
      currency,
      period: pricingModel === 'subscription' ? 'monthly' : pricingModel === 'usage_based' ? 'per_execution' : undefined,
    };
  }

  static calculateRating(reviews: Array<{ rating: number; helpful: number; createdAt: Date; verified: boolean }>): RatingCalculation {
    if (reviews.length === 0) {
      return {
        average: 0,
        distribution: {},
        weightedAverage: 0,
        bayesianAverage: 0,
        wilsonScore: 0,
        totalReviews: 0,
        confidence: 0,
        trends: { daily: [], weekly: [], monthly: [] },
      };
    }

    const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let weightedSum = 0;
    let totalWeight = 0;

    for (const review of reviews) {
      distribution[review.rating]++;
      const weight = 1 + review.helpful * 0.1 + (review.verified ? 0.5 : 0);
      weightedSum += review.rating * weight;
      totalWeight += weight;
    }

    const average = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
    const weightedAverage = totalWeight > 0 ? weightedSum / totalWeight : average;

    const C = 3.5;
    const m = 10;
    const bayesianAverage = (reviews.length * average + m * C) / (reviews.length + m);

    const positiveRatings = reviews.filter(r => r.rating >= 4).length;
    const totalRatings = reviews.length;
    const z = 1.96;
    const phat = positiveRatings / totalRatings;
    const wilsonScore = (phat + z * z / (2 * totalRatings) - z * Math.sqrt((phat * (1 - phat) + z * z / (4 * totalRatings)) / totalRatings)) / (1 + z * z / totalRatings);

    const confidence = Math.min(1, totalRatings / 100);

    return {
      average,
      distribution,
      weightedAverage,
      bayesianAverage,
      wilsonScore,
      totalReviews: totalRatings,
      confidence,
      trends: { daily: [], weekly: [], monthly: [] },
    };
  }

  static calculateInstallationMetrics(installations: Array<{
    status: string;
    createdAt: Date;
    activatedAt?: Date;
    lastExecutedAt?: Date;
    organizationSize: string;
    region: string;
    category: string;
  }>): InstallationMetrics {
    const total = installations.length;
    const active = installations.filter(i => i.status === 'active').length;
    const inactive = total - active;
    const churned = installations.filter(i => i.status === 'uninstalled').length;

    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

    const recentInstalls = installations.filter(i => i.createdAt >= thirtyDaysAgo).length;
    const olderInstalls = installations.filter(i => i.createdAt < thirtyDaysAgo && i.createdAt >= ninetyDaysAgo).length;
    const growthRate = olderInstalls > 0 ? (recentInstalls - olderInstalls) / olderInstalls : 0;

    const activated = installations.filter(i => i.activatedAt).length;
    const activationRate = total > 0 ? activated / total : 0;

    const activationTimes = installations
      .filter(i => i.activatedAt)
      .map(i => i.activatedAt!.getTime() - i.createdAt.getTime());
    const averageTimeToActivate = activationTimes.length > 0
      ? activationTimes.reduce((a, b) => a + b, 0) / activationTimes.length
      : 0;

    const day1Retained = installations.filter(i => {
      const dayAfter = new Date(i.createdAt.getTime() + 24 * 60 * 60 * 1000);
      return i.lastExecutedAt && i.lastExecutedAt >= dayAfter;
    }).length;

    const day7Retained = installations.filter(i => {
      const weekAfter = new Date(i.createdAt.getTime() + 7 * 24 * 60 * 60 * 1000);
      return i.lastExecutedAt && i.lastExecutedAt >= weekAfter;
    }).length;

    const day30Retained = installations.filter(i => {
      const monthAfter = new Date(i.createdAt.getTime() + 30 * 24 * 60 * 60 * 1000);
      return i.lastExecutedAt && i.lastExecutedAt >= monthAfter;
    }).length;

    const day90Retained = installations.filter(i => {
      const quarterAfter = new Date(i.createdAt.getTime() + 90 * 24 * 60 * 60 * 1000);
      return i.lastExecutedAt && i.lastExecutedAt >= quarterAfter;
    }).length;

    const byCategory: Record<string, number> = {};
    const byRegion: Record<string, number> = {};
    const byOrganizationSize: Record<string, number> = {};

    for (const inst of installations) {
      byCategory[inst.category] = (byCategory[inst.category] || 0) + 1;
      byRegion[inst.region] = (byRegion[inst.region] || 0) + 1;
      byOrganizationSize[inst.organizationSize] = (byOrganizationSize[inst.organizationSize] || 0) + 1;
    }

    return {
      totalInstallations: total,
      activeInstallations: active,
      inactiveInstallations: inactive,
      churnRate: total > 0 ? churned / total : 0,
      growthRate,
      activationRate,
      averageTimeToActivate,
      retention: {
        day1: activated > 0 ? day1Retained / activated : 0,
        day7: activated > 0 ? day7Retained / activated : 0,
        day30: activated > 0 ? day30Retained / activated : 0,
        day90: activated > 0 ? day90Retained / activated : 0,
      },
      byCategory,
      byRegion,
      byOrganizationSize,
    };
  }

  static calculateExecutionMetrics(executions: Array<{
    status: string;
    duration: number;
    cost: number;
    tokensUsed?: { total: number };
    cpuTime: number;
    memoryPeak: number;
    networkIn: number;
    networkOut: number;
    errorCode?: string;
    createdAt: Date;
  }>): ExecutionMetrics {
    const total = executions.length;
    const successful = executions.filter(e => e.status === 'completed').length;
    const failed = executions.filter(e => e.status === 'failed').length;
    const successRate = total > 0 ? successful / total : 0;

    const durations = executions.map(e => e.duration).sort((a, b) => a - b);
    const averageExecutionTime = durations.length > 0
      ? durations.reduce((a, b) => a + b, 0) / durations.length
      : 0;
    const medianExecutionTime = durations.length > 0
      ? durations[Math.floor(durations.length / 2)]
      : 0;
    const p95ExecutionTime = durations.length > 0
      ? durations[Math.floor(durations.length * 0.95)]
      : 0;
    const p99ExecutionTime = durations.length > 0
      ? durations[Math.floor(durations.length * 0.99)]
      : 0;

    const costs = executions.map(e => e.cost);
    const totalCost = Math.round(costs.reduce((a, b) => a + b, 0) * 1e6) / 1e6;
    const averageCost = total > 0 ? totalCost / total : 0;
    const costPerExecution = averageCost;

    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const recentExecutions = executions.filter(e => e.createdAt >= oneDayAgo).length;

    const errorBreakdown: Record<string, number> = {};
    for (const exec of executions) {
      if (exec.errorCode) {
        errorBreakdown[exec.errorCode] = (errorBreakdown[exec.errorCode] || 0) + 1;
      }
    }

    const latencyPercentiles: Record<string, number> = {
      p50: medianExecutionTime,
      p75: durations[Math.floor(durations.length * 0.75)] || 0,
      p90: durations[Math.floor(durations.length * 0.9)] || 0,
      p95: p95ExecutionTime,
      p99: p99ExecutionTime,
    };

    const totalCpu = executions.reduce((sum, e) => sum + e.cpuTime, 0);
    const totalMemory = executions.reduce((sum, e) => sum + e.memoryPeak, 0);
    const totalNetworkIn = executions.reduce((sum, e) => sum + e.networkIn, 0);
    const totalNetworkOut = executions.reduce((sum, e) => sum + e.networkOut, 0);

    return {
      totalExecutions: total,
      successfulExecutions: successful,
      failedExecutions: failed,
      successRate,
      averageExecutionTime,
      medianExecutionTime,
      p95ExecutionTime,
      p99ExecutionTime,
      totalCost,
      averageCost,
      costPerExecution,
      throughput: {
        perSecond: recentExecutions / 86400,
        perMinute: recentExecutions / 1440,
        perHour: recentExecutions / 24,
        perDay: recentExecutions,
      },
      errorBreakdown,
      latencyPercentiles,
      resourceUtilization: {
        cpu: total > 0 ? totalCpu / total : 0,
        memory: total > 0 ? totalMemory / total : 0,
        network: total > 0 ? (totalNetworkIn + totalNetworkOut) / total : 0,
        storage: 0,
      },
    };
  }

  static calculateRevenueMetrics(
    transactions: Array<{
      amount: number;
      type: 'subscription' | 'usage' | 'one_time';
      status: 'completed' | 'refunded' | 'failed';
      category: string;
      region: string;
      pricingModel: string;
      createdAt: Date;
      installationId: string;
    }>
  ): RevenueMetrics {
    const completed = transactions.filter(t => t.status === 'completed');
    const refunded = transactions.filter(t => t.status === 'refunded');

    const totalRevenue = completed.reduce((sum, t) => sum + t.amount, 0);
    const refundedAmount = refunded.reduce((sum, t) => sum + t.amount, 0);
    const netRevenue = totalRevenue - refundedAmount;

    const recurringRevenue = completed
      .filter(t => t.type === 'subscription')
      .reduce((sum, t) => sum + t.amount, 0);
    const oneTimeRevenue = completed
      .filter(t => t.type === 'one_time')
      .reduce((sum, t) => sum + t.amount, 0);
    const usageRevenue = completed
      .filter(t => t.type === 'usage')
      .reduce((sum, t) => sum + t.amount, 0);

    const uniqueInstallations = new Set(completed.map(t => t.installationId)).size;
    const averageRevenuePerInstallation = uniqueInstallations > 0 ? netRevenue / uniqueInstallations : 0;
    const averageRevenuePerExecution = completed.length > 0 ? netRevenue / completed.length : 0;

    const byPricingModel: Record<string, number> = {};
    const byCategory: Record<string, number> = {};
    const byRegion: Record<string, number> = {};

    for (const t of completed) {
      byPricingModel[t.pricingModel] = (byPricingModel[t.pricingModel] || 0) + t.amount;
      byCategory[t.category] = (byCategory[t.category] || 0) + t.amount;
      byRegion[t.region] = (byRegion[t.region] || 0) + t.amount;
    }

    return {
      totalRevenue: netRevenue,
      recurringRevenue,
      oneTimeRevenue,
      usageRevenue,
      averageRevenuePerInstallation,
      averageRevenuePerExecution,
      churnedRevenue: refundedAmount,
      expansionRevenue: 0,
      netRevenueRetention: 1,
      grossRevenueRetention: 1,
      byPricingModel,
      byCategory,
      byRegion,
      trends: { daily: [], weekly: [], monthly: [] },
    };
  }

  static calculateSearchRanking(
    template: {
      name: string;
      description: string;
      tags: string[];
      category: string;
      rating: number;
      reviewCount: number;
      installCount: number;
      updatedAt: Date;
      userHistory?: { installedTemplates: string[]; viewedCategories: string[] };
    },
    query: string,
    weights: {
      textMatch: number;
      categoryMatch: number;
      tagMatch: number;
      ratingWeight: number;
      installCountWeight: number;
      recencyWeight: number;
      userHistoryWeight: number;
    } = {
      textMatch: 0.3,
      categoryMatch: 0.15,
      tagMatch: 0.15,
      ratingWeight: 0.15,
      installCountWeight: 0.1,
      recencyWeight: 0.1,
      userHistoryWeight: 0.05,
    }
  ): SearchRanking {
    const queryLower = query.toLowerCase();
    const nameMatch = template.name.toLowerCase().includes(queryLower) ? 1 : 0;
    const descMatch = template.description.toLowerCase().includes(queryLower) ? 0.5 : 0;
    const textMatch = Math.min(1, nameMatch + descMatch);

    const categoryMatch = template.category.toLowerCase().includes(queryLower) ? 1 : 0;

    const tagMatch = template.tags.some(tag => tag.toLowerCase().includes(queryLower)) ? 1 : 0;

    const ratingWeight = Math.min(1, template.rating / 5);

    const installCountWeight = Math.min(1, Math.log10(template.installCount + 1) / 4);

    const daysSinceUpdate = (Date.now() - template.updatedAt.getTime()) / (1000 * 60 * 60 * 24);
    const recencyWeight = Math.max(0, 1 - daysSinceUpdate / 365);

    let userHistoryWeight = 0;
    if (template.userHistory) {
      const installedMatch = template.userHistory.installedTemplates.includes(template.category) ? 0.5 : 0;
      const viewedMatch = template.userHistory.viewedCategories.includes(template.category) ? 0.5 : 0;
      userHistoryWeight = installedMatch + viewedMatch;
    }

    const relevanceScore = textMatch * weights.textMatch +
      categoryMatch * weights.categoryMatch +
      tagMatch * weights.tagMatch;

    const popularityScore = installCountWeight * weights.installCountWeight;

    const qualityScore = ratingWeight * weights.ratingWeight;

    const freshnessScore = recencyWeight * weights.recencyWeight;

    const personalizationScore = userHistoryWeight * weights.userHistoryWeight;

    const finalScore = relevanceScore + popularityScore + qualityScore + freshnessScore + personalizationScore;

    return {
      relevanceScore,
      popularityScore,
      qualityScore,
      freshnessScore,
      personalizationScore,
      finalScore,
      factors: {
        textMatch,
        categoryMatch,
        tagMatch,
        ratingWeight,
        installCountWeight,
        recencyWeight,
        userHistoryWeight,
      },
    };
  }

  static calculateCostProjection(
    currentUsage: {
      executionsPerDay: number;
      averageTokensPerExecution: number;
      averageCostPerExecution: number;
    },
    growthRate: number,
    months: number
  ): Array<{ month: number; projectedExecutions: number; projectedCost: number; cumulativeCost: number }> {
    const results = [];
    let cumulativeCost = 0;
    let executionsPerDay = currentUsage.executionsPerDay;

    for (let month = 1; month <= months; month++) {
      const daysInMonth = 30;
      const projectedExecutions = executionsPerDay * daysInMonth;
      const projectedCost = projectedExecutions * currentUsage.averageCostPerExecution;
      cumulativeCost += projectedCost;

      results.push({
        month,
        projectedExecutions,
        projectedCost,
        cumulativeCost,
      });

      executionsPerDay *= (1 + growthRate);
    }

    return results;
  }

  static calculateBreakEven(
    fixedCosts: number,
    variableCostPerExecution: number,
    pricePerExecution: number
  ): { breakEvenExecutions: number; breakEvenMonths: number; monthlyExecutionsNeeded: number } {
    if (pricePerExecution <= variableCostPerExecution) {
      return {
        breakEvenExecutions: Infinity,
        breakEvenMonths: Infinity,
        monthlyExecutionsNeeded: Infinity,
      };
    }

    const contributionMargin = pricePerExecution - variableCostPerExecution;
    const breakEvenExecutions = fixedCosts / contributionMargin;
    const monthlyExecutionsNeeded = breakEvenExecutions / 12;
    const breakEvenMonths = 12;

    return {
      breakEvenExecutions: Math.ceil(breakEvenExecutions),
      breakEvenMonths,
      monthlyExecutionsNeeded: Math.ceil(monthlyExecutionsNeeded),
    };
  }
}