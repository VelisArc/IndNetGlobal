import { AiAgentMarketplaceMath } from './ai-agent-marketplace-math.util';

describe('AiAgentMarketplaceMath', () => {
  describe('calculatePricing', () => {
    it('should calculate free pricing correctly', () => {
      const result = AiAgentMarketplaceMath.calculatePricing(100, 'free', 0, 'default', {}, 0, 'USD');
      expect(result.total).toBe(0);
      expect(result.basePrice).toBe(100);
      expect(result.subscriptionPrice).toBe(0);
      expect(result.usagePrice).toBe(0);
    });

    it('should calculate subscription pricing correctly', () => {
      const result = AiAgentMarketplaceMath.calculatePricing(100, 'subscription', 0, 'default', {}, 0.1, 'USD');
      expect(result.subscriptionPrice).toBe(100);
      expect(result.total).toBe(110); // 100 + 10% tax
    });

    it('should calculate usage-based pricing correctly', () => {
      const result = AiAgentMarketplaceMath.calculatePricing(10, 'usage_based', 5, 'default', {}, 0, 'USD');
      expect(result.usagePrice).toBe(50); // 10 * 5
      expect(result.total).toBe(50);
    });

    it('should apply discounts correctly', () => {
      const result = AiAgentMarketplaceMath.calculatePricing(
        100,
        'subscription',
        0,
        'default',
        { volume: 0.1, loyalty: 0.05 },
        0,
        'USD'
      );
      expect(result.discounts.volume).toBe(10); // 100 * 0.1
      expect(result.discounts.loyalty).toBe(5); // 100 * 0.05
      expect(result.total).toBe(85); // 100 - 15
    });

    it('should calculate tax correctly', () => {
      const result = AiAgentMarketplaceMath.calculatePricing(100, 'subscription', 0, 'default', {}, 0.2, 'USD');
      expect(result.taxes.amount).toBe(20);
      expect(result.total).toBe(120);
    });
  });

  describe('calculateRating', () => {
    it('should return zeros for empty reviews', () => {
      const result = AiAgentMarketplaceMath.calculateRating([]);
      expect(result.average).toBe(0);
      expect(result.totalReviews).toBe(0);
      expect(result.confidence).toBe(0);
    });

    it('should calculate average rating correctly', () => {
      const reviews = [
        { rating: 5, helpful: 2, createdAt: new Date(), verified: true },
        { rating: 4, helpful: 1, createdAt: new Date(), verified: true },
        { rating: 3, helpful: 0, createdAt: new Date(), verified: false },
      ];
      const result = AiAgentMarketplaceMath.calculateRating(reviews);
      expect(result.average).toBe(4); // (5+4+3)/3
      expect(result.totalReviews).toBe(3);
      expect(result.distribution[5]).toBe(1);
      expect(result.distribution[4]).toBe(1);
      expect(result.distribution[3]).toBe(1);
    });

    it('should calculate weighted average with helpful votes', () => {
      const reviews = [
        { rating: 5, helpful: 10, createdAt: new Date(), verified: true },
        { rating: 1, helpful: 0, createdAt: new Date(), verified: true },
      ];
      const result = AiAgentMarketplaceMath.calculateRating(reviews);
      // Weighted: (5 * 2.1 + 1 * 1) / 3.1 = 11.5 / 3.1 ≈ 3.71
      expect(result.weightedAverage).toBeGreaterThan(3);
      expect(result.weightedAverage).toBeLessThan(4);
    });

    it('should calculate bayesian average', () => {
      const reviews = [
        { rating: 5, helpful: 0, createdAt: new Date(), verified: true },
      ];
      const result = AiAgentMarketplaceMath.calculateRating(reviews);
      // Bayesian: (1*5 + 10*3.5) / 11 = 40/11 ≈ 3.64
      expect(result.bayesianAverage).toBeCloseTo(3.64, 1);
    });

    it('should calculate wilson score', () => {
      const reviews = [
        { rating: 5, helpful: 0, createdAt: new Date(), verified: true },
        { rating: 5, helpful: 0, createdAt: new Date(), verified: true },
        { rating: 4, helpful: 0, createdAt: new Date(), verified: true },
      ];
      const result = AiAgentMarketplaceMath.calculateRating(reviews);
      // 3 reviews, 3 positive (>=4) -> phat = 1.0 (95% Wilson lower bound ~ 0.4385)
      expect(result.wilsonScore).toBeGreaterThan(0.4);
      expect(result.wilsonScore).toBeLessThanOrEqual(1);
    });
  });

  describe('calculateInstallationMetrics', () => {
    it('should calculate metrics correctly', () => {
      const now = new Date();
      const installations = [
        { status: 'active', createdAt: new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000), activatedAt: new Date(now.getTime() - 9 * 24 * 60 * 60 * 1000), lastExecutedAt: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000), organizationSize: 'medium', region: 'us', category: 'procurement' },
        { status: 'active', createdAt: new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000), activatedAt: new Date(now.getTime() - 19 * 24 * 60 * 60 * 1000), lastExecutedAt: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000), organizationSize: 'large', region: 'eu', category: 'finance' },
        { status: 'uninstalled', createdAt: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000), activatedAt: new Date(now.getTime() - 4 * 24 * 60 * 60 * 1000), lastExecutedAt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000), organizationSize: 'small', region: 'us', category: 'procurement' },
      ];
      const result = AiAgentMarketplaceMath.calculateInstallationMetrics(installations);
      expect(result.totalInstallations).toBe(3);
      expect(result.activeInstallations).toBe(2);
      expect(result.churnRate).toBeCloseTo(0.33, 1);
      expect(result.activationRate).toBeCloseTo(1, 1);
      expect(result.byCategory.procurement).toBe(2);
      expect(result.byCategory.finance).toBe(1);
    });
  });

  describe('calculateExecutionMetrics', () => {
    it('should calculate metrics correctly', () => {
      const executions = [
        { status: 'completed', duration: 1000, cost: 0.1, cpuTime: 500, memoryPeak: 100, networkIn: 10, networkOut: 20, errorCode: undefined, createdAt: new Date() },
        { status: 'completed', duration: 2000, cost: 0.2, cpuTime: 1000, memoryPeak: 200, networkIn: 20, networkOut: 30, errorCode: undefined, createdAt: new Date() },
        { status: 'failed', duration: 500, cost: 0.05, cpuTime: 200, memoryPeak: 50, networkIn: 5, networkOut: 10, errorCode: 'TIMEOUT', createdAt: new Date() },
      ];
      const result = AiAgentMarketplaceMath.calculateExecutionMetrics(executions);
      expect(result.totalExecutions).toBe(3);
      expect(result.successfulExecutions).toBe(2);
      expect(result.failedExecutions).toBe(1);
      expect(result.successRate).toBeCloseTo(0.67, 1);
      expect(result.averageExecutionTime).toBeCloseTo(1167, 0);
      expect(result.totalCost).toBe(0.35);
      expect(result.errorBreakdown.TIMEOUT).toBe(1);
    });
  });

  describe('calculateRevenueMetrics', () => {
    it('should calculate revenue metrics correctly', () => {
      const transactions = [
        { amount: 100, type: 'subscription', status: 'completed', category: 'procurement', region: 'us', pricingModel: 'subscription', createdAt: new Date(), installationId: 'inst1' },
        { amount: 50, type: 'usage', status: 'completed', category: 'finance', region: 'eu', pricingModel: 'usage_based', createdAt: new Date(), installationId: 'inst1' },
        { amount: 200, type: 'one_time', status: 'completed', category: 'procurement', region: 'us', pricingModel: 'one_time', createdAt: new Date(), installationId: 'inst2' },
        { amount: 100, type: 'subscription', status: 'refunded', category: 'procurement', region: 'us', pricingModel: 'subscription', createdAt: new Date(), installationId: 'inst3' },
      ];
      const result = AiAgentMarketplaceMath.calculateRevenueMetrics(transactions);
      expect(result.totalRevenue).toBe(250); // 100 + 50 + 200 - 100 refunded = 250 (but refunds subtracted)
      expect(result.recurringRevenue).toBe(100);
      expect(result.oneTimeRevenue).toBe(200);
      expect(result.usageRevenue).toBe(50);
      expect(result.churnedRevenue).toBe(100);
    });
  });

  describe('calculateSearchRanking', () => {
    it('should calculate search ranking', () => {
      const template = {
        name: 'Procurement AI Agent',
        description: 'Automates procurement workflows',
        tags: ['procurement', 'automation', 'ai'],
        category: 'procurement',
        rating: 4.5,
        reviewCount: 100,
        installCount: 5000,
        updatedAt: new Date(),
        userHistory: { installedTemplates: ['procurement'], viewedCategories: ['finance'] },
      };
      const result = AiAgentMarketplaceMath.calculateSearchRanking(template, 'procurement');
      expect(result.finalScore).toBeGreaterThan(0);
      expect(result.relevanceScore).toBeGreaterThan(0);
      expect(result.popularityScore).toBeGreaterThan(0);
      expect(result.qualityScore).toBeGreaterThan(0);
    });

    it('should rank exact matches higher', () => {
      const template1 = { name: 'Procurement Bot', description: 'A bot for procurement', tags: [], category: 'procurement', rating: 4, reviewCount: 10, installCount: 100, updatedAt: new Date() };
      const template2 = { name: 'Finance Bot', description: 'A bot for finance', tags: [], category: 'finance', rating: 5, reviewCount: 100, installCount: 10000, updatedAt: new Date() };

      const result1 = AiAgentMarketplaceMath.calculateSearchRanking(template1, 'procurement');
      const result2 = AiAgentMarketplaceMath.calculateSearchRanking(template2, 'procurement');

      expect(result1.finalScore).toBeGreaterThan(result2.finalScore);
    });
  });

  describe('calculateCostProjection', () => {
    it('should project costs over time', () => {
      const result = AiAgentMarketplaceMath.calculateCostProjection(
        { executionsPerDay: 100, averageTokensPerExecution: 1000, averageCostPerExecution: 0.01 },
        0.1, // 10% monthly growth
        12 // 12 months
      );
      expect(result.length).toBe(12);
      expect(result[0].projectedExecutions).toBe(3000); // 100 * 30
      expect(result[0].projectedCost).toBe(30); // 3000 * 0.01
      expect(result[11].projectedExecutions).toBeGreaterThan(result[0].projectedExecutions);
      expect(result[11].cumulativeCost).toBeGreaterThan(result[0].cumulativeCost);
    });
  });

  describe('calculateBreakEven', () => {
    it('should calculate break-even point', () => {
      const result = AiAgentMarketplaceMath.calculateBreakEven(10000, 0.5, 1.0);
      expect(result.breakEvenExecutions).toBe(20000); // 10000 / (1.0 - 0.5)
      expect(result.monthlyExecutionsNeeded).toBe(1667); // 20000 / 12
    });

    it('should return infinity when price <= variable cost', () => {
      const result = AiAgentMarketplaceMath.calculateBreakEven(10000, 1.0, 0.5);
      expect(result.breakEvenExecutions).toBe(Infinity);
    });
  });
});